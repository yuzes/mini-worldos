// Eval runner: plays each case N times through the same referee and narrator
// the app uses, but in memory (no database, no HTTP), then grades each run
// with code checks and an LLM judge.
//
//   npm run eval                          all cases, 3 runs each
//   npm run eval -- --case seed1,seed2    only ids starting with these
//   npm run eval -- --n 1 --judge off     quick and cheap
//   npm run eval -- --model strong        the strong model as game master
//
// Results go to eval/results/<time>-<label>-<model>.json.

import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { streamText } from "ai";
import { costUsd, MODELS, type ModelConfig, type ModelKey } from "@/lib/ai/models";
import { turnsToModelHistory, turnsToRefereeHistory } from "@/lib/game/history";
import { buildInstructions } from "@/lib/game/prompt";
import { resolveTurn, type TurnResolution } from "@/lib/game/resolve";
import { WorldStateSchema } from "@/lib/game/state";
import { frontier } from "@/lib/worlds/frontier";
import { cases, type EvalCase } from "./cases";
import { CRITERIA, judgeNarration, type Judgement } from "./judge";

const world = frontier;

const { values: args } = parseArgs({
  options: {
    n: { type: "string", default: "3" },
    case: { type: "string" },
    model: { type: "string", default: "cheap" },
    judge: { type: "string", default: "strong" }, // cheap | strong | off
    label: { type: "string", default: "v1" }, // prompt version, written into the results
    concurrency: { type: "string", default: "4" },
  },
});

const isModelKey = (v: string): v is ModelKey => v === "cheap" || v === "strong";
if (!isModelKey(args.model)) throw new Error(`--model must be cheap or strong, got ${args.model}`);
if (args.judge !== "off" && !isModelKey(args.judge)) throw new Error(`--judge must be cheap, strong or off`);
const gameModel = MODELS[args.model];
const judgeModel: ModelConfig | null = args.judge === "off" ? null : MODELS[args.judge as ModelKey];
const runsPerCase = Number(args.n);
const concurrency = Number(args.concurrency);

const prefixes = args.case?.split(",").map((s) => s.trim()) ?? [];
const selected = prefixes.length ? cases.filter((c) => prefixes.some((p) => c.id.startsWith(p))) : cases;
if (selected.length === 0) throw new Error(`No case matches --case ${args.case}`);

// --- One run ---------------------------------------------------------------

type RunRecord = {
  caseId: string;
  run: number;
  error?: string; // the run itself failed (network, empty narration...)
  status?: TurnResolution["status"];
  attempts?: number;
  ruleErrors?: string[];
  outcome?: string;
  change?: TurnResolution["change"];
  failedChecks: { name: string; message: string }[];
  narration?: string;
  judgement?: Judgement | null;
  judgeError?: string;
  firstWordMs?: number; // what the player waits: referee + narrator's first chunk
  totalMs?: number;
  turnCostUsd?: number | null; // referee + narrator
  judgeCostUsd?: number | null;
};

async function runOnce(c: EvalCase, run: number): Promise<RunRecord> {
  const record: RunRecord = { caseId: c.id, run, failedChecks: [] };
  try {
    // Typos in a case's state fail loudly here instead of making odd results.
    const before = WorldStateSchema.parse({ ...world.initialState, ...c.state });
    const pastTurns = (c.history ?? []).map((h, i) => ({
      turnNumber: i + 1,
      playerText: h.player,
      narration: h.narration,
      outcome: h.outcome,
    }));
    const history = turnsToModelHistory(pastTurns, c.action); // the narrator's view
    const language = c.language ?? "en";

    // 1. Referee, with its own past decisions as history (as in the app)
    const r = await resolveTurn({
      world,
      state: before,
      summary: c.summary,
      history: turnsToRefereeHistory(pastTurns, c.action),
      model: gameModel,
    });
    Object.assign(record, { status: r.status, attempts: r.attempts, ruleErrors: r.errors, outcome: r.outcome, change: r.change });
    for (const check of c.checks) {
      const message = check.run(r, before);
      if (message) record.failedChecks.push({ name: check.name, message });
    }

    // 2. Narrator, streamed like in the app so first-word time is real.
    const startedAt = Date.now();
    let streamError: unknown;
    const result = streamText({
      model: gameModel.model,
      providerOptions: gameModel.providerOptions,
      instructions: buildInstructions(world, r.state, r.outcome, c.summary ?? "", language),
      messages: history,
      maxOutputTokens: 600,
      temperature: gameModel.temperature,
      onError: ({ error }) => {
        streamError = error;
      },
    });
    let narration = "";
    let firstChunkMs: number | undefined;
    for await (const chunk of result.textStream) {
      firstChunkMs ??= Date.now() - startedAt;
      narration += chunk;
    }
    if (!narration) throw streamError ?? new Error("empty narration");
    const usage = await result.totalUsage;
    record.narration = narration;
    record.firstWordMs = r.ms + (firstChunkMs ?? 0);
    record.totalMs = r.ms + (Date.now() - startedAt);
    const refereeCost = costUsd(gameModel.id, r.inputTokens, r.outputTokens);
    const narratorCost = costUsd(gameModel.id, usage.inputTokens, usage.outputTokens);
    record.turnCostUsd = refereeCost === null || narratorCost === null ? null : refereeCost + narratorCost;

    // 3. Judge
    if (judgeModel) {
      const j = await judgeNarration({
        world,
        action: c.action,
        outcome: r.outcome,
        narration,
        stateAfter: r.state,
        earlier: [
          c.summary ? `Summary: ${c.summary}` : "",
          ...(c.history ?? []).map((h) => `Player: ${h.player}\nNarration: ${h.narration}`),
        ]
          .filter(Boolean)
          .join("\n\n"),
        language,
        focus: c.judgeFocus,
        model: judgeModel,
      });
      record.judgement = j.judgement;
      if (j.error) record.judgeError = j.error;
      record.judgeCostUsd = costUsd(judgeModel.id, j.inputTokens, j.outputTokens);
    }
  } catch (error) {
    record.error = error instanceof Error ? error.message : String(error);
  }
  return record;
}

// --- Run everything, a few at a time ------------------------------------------

async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
      process.stdout.write(".");
    }
  });
  await Promise.all(workers);
  process.stdout.write("\n");
  return results;
}

// The prompt version is the git commit: results name the commit they ran on,
// and list uncommitted files so a run on unsaved prompt edits is visible.
// Porcelain lines are "XY path": no trim, or the first line loses a letter.
const git = (cmd: string) => execSync(`git ${cmd}`, { encoding: "utf8" });
const commit = git("rev-parse --short HEAD").trim();
const uncommitted = git("status --porcelain").split("\n").filter(Boolean).map((line) => line.slice(3).trim());

const jobs = selected.flatMap((c) => Array.from({ length: runsPerCase }, (_, i) => ({ c, run: i + 1 })));
console.log(
  `${selected.length} cases x ${runsPerCase} runs = ${jobs.length} runs | game ${gameModel.id} | ` +
    `judge ${judgeModel?.id ?? "off"} | label ${args.label} | commit ${commit}` +
    (uncommitted.length ? ` + uncommitted: ${uncommitted.join(", ")}` : ""),
);
const startedAt = new Date();
const runs = await pool(jobs, concurrency, ({ c, run }) => runOnce(c, run));

// --- Summary -----------------------------------------------------------------

const judgePassed = (j: Judgement) => CRITERIA.every((k) => j[k] === null || j[k].pass);
const pct = (part: number, whole: number) => (whole === 0 ? "-" : `${Math.round((100 * part) / whole)}%`);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
function percentile(xs: number[], p: number): number | null {
  if (xs.length === 0) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

console.log("\ncase                          code   judge  notes");
for (const c of selected) {
  const mine = runs.filter((r) => r.caseId === c.id);
  const ok = mine.filter((r) => !r.error);
  const codePass = ok.filter((r) => r.failedChecks.length === 0).length;
  const judged = ok.filter((r) => r.judgement);
  const notes = new Set<string>();
  for (const r of mine) {
    if (r.error) notes.add(`error: ${r.error.slice(0, 60)}`);
    for (const f of r.failedChecks) notes.add(f.name);
    if (r.judgement) for (const k of CRITERIA) if (r.judgement[k] && !r.judgement[k].pass) notes.add(`judge:${k}`);
  }
  console.log(
    `${c.id.padEnd(30)}${`${codePass}/${ok.length}`.padEnd(7)}` +
      `${judgeModel ? `${judged.filter((r) => judgePassed(r.judgement!)).length}/${judged.length}` : "-"}`.padEnd(7) +
      [...notes].join(", "),
  );
}

const ok = runs.filter((r) => !r.error);
const judged = ok.filter((r) => r.judgement);
const firstWord = ok.map((r) => r.firstWordMs!).filter((x) => x !== undefined);
const turnCosts = ok.map((r) => r.turnCostUsd).filter((x): x is number => typeof x === "number");
const judgeCosts = ok.map((r) => r.judgeCostUsd).filter((x): x is number => typeof x === "number");

const summary = {
  runs: runs.length,
  errors: runs.length - ok.length,
  codePassRate: pct(ok.filter((r) => r.failedChecks.length === 0).length, ok.length),
  judgePassRate: judgeModel ? pct(judged.filter((r) => judgePassed(r.judgement!)).length, judged.length) : null,
  judgeByCriterion: Object.fromEntries(
    CRITERIA.map((k) => {
      const graded = judged.filter((r) => r.judgement![k] !== null);
      return [k, pct(graded.filter((r) => r.judgement![k]!.pass).length, graded.length)];
    }),
  ),
  retryRate: pct(ok.filter((r) => (r.attempts ?? 1) > 1).length, ok.length),
  firstWordMsP50: percentile(firstWord, 50),
  firstWordMsP95: percentile(firstWord, 95),
  avgTurnCostUsd: turnCosts.length ? sum(turnCosts) / turnCosts.length : null,
  totalTurnCostUsd: sum(turnCosts),
  totalJudgeCostUsd: sum(judgeCosts),
};
console.log("\n", summary);

mkdirSync("eval/results", { recursive: true });
const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
const file = `eval/results/${stamp}-${args.label}-${args.model}.json`;
writeFileSync(
  file,
  JSON.stringify(
    {
      label: args.label,
      commit,
      uncommitted,
      gameModel: gameModel.id,
      judgeModel: judgeModel?.id ?? null,
      runsPerCase,
      startedAt: startedAt.toISOString(),
      summary,
      runs,
    },
    null,
    2,
  ),
);
console.log(`\nSaved ${file}`);
