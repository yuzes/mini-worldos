// Eval runner: plays each case N times through the same referee and narrator
// the app uses, but in memory (no database, no HTTP), then grades each run
// with code checks and an LLM judge.
//
//   npm run eval                          all cases, 3 runs each
//   npm run eval -- --case seed1,seed2    only ids starting with these
//   npm run eval -- --world kamurocho     only one world's cases
//   npm run eval -- --n 1 --judge off     quick and cheap
//   npm run eval -- --model strong        the strong model as game master
//   npm run eval -- --referee strong --narrator cheap
//                                         a different model for each call
//   npm run eval -- --rescore <file> --case inject
//                                         recheck a saved run, re-judge one case
//   npm run eval -- --rescore <file> --judge cheap --out <new file>
//                                         the same narrations, another judge
//
// Keep the cost down: the LLM judge is ~80% of a full run (about $0.53 of
// $0.65 with the cheap model), so turn it on only for official numbers.
//   - Fixing the referee: --judge off; the code checks measure it.
//   - Iterating on a fix: only the affected cases, e.g. --case replay --n 3.
//   - Changing the judge: --rescore the same narrations, only the disputed
//     cases; never regenerate them.
//   - Official numbers for a version: everything, 3 runs, judge on. Once.
//
// Results go to eval/results/<time>-<label>-<model>.json.

import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { streamText } from "ai";
import { costUsd, MODELS, type ModelConfig, type ModelKey } from "@/lib/ai/models";
import { turnsToModelHistory, turnsToRefereeHistory } from "@/lib/game/history";
import { buildInstructions } from "@/lib/game/prompt";
import { resolveTurn, type TurnResolution } from "@/lib/game/resolve";
import { applyStateChange, rulesFor, WorldStateSchema } from "@/lib/game/state";
import { getWorld } from "@/lib/worlds";
import { cases, type EvalCase } from "./cases";
import { CRITERIA, judgeNarration, type Judgement } from "./judge";

// Each case runs in its own world (default: Dry Creek).
function worldOf(c: EvalCase) {
  const world = getWorld(c.world ?? "frontier");
  if (!world) throw new Error(`Case ${c.id}: unknown world ${c.world}`);
  return world;
}

const { values: args } = parseArgs({
  options: {
    n: { type: "string", default: "3" },
    case: { type: "string" },
    world: { type: "string" }, // only this world's cases, e.g. kamurocho
    model: { type: "string", default: "cheap" },
    referee: { type: "string" }, // overrides --model for the referee call
    narrator: { type: "string" }, // overrides --model for the narrator call
    judge: { type: "string", default: "strong" }, // cheap | strong | off
    label: { type: "string", default: "v1" }, // prompt version, written into the results
    concurrency: { type: "string", default: "4" },
    // Re-score a saved results file: recompute code checks from its saved
    // state changes, and re-judge its narrations (only --case ones, if
    // given) without generating anything new.
    rescore: { type: "string" },
    out: { type: "string" }, // where a re-scored file goes; default: in place
  },
});

const isModelKey = (v: string): v is ModelKey => v === "cheap" || v === "strong";
if (!isModelKey(args.model)) throw new Error(`--model must be cheap or strong, got ${args.model}`);
if (args.judge !== "off" && !isModelKey(args.judge)) throw new Error(`--judge must be cheap, strong or off`);
const pick = (v: string | undefined, name: string): ModelConfig => {
  if (v === undefined) return MODELS[args.model as ModelKey];
  if (!isModelKey(v)) throw new Error(`--${name} must be cheap or strong, got ${v}`);
  return MODELS[v];
};
const refereeModel = pick(args.referee, "referee"); // --model sets both calls
const narratorModel = pick(args.narrator, "narrator");
// "cheap", "strong", or "strong+cheap" (referee+narrator), for file names and logs
const modelTag =
  refereeModel.key === narratorModel.key ? refereeModel.key : `${refereeModel.key}+${narratorModel.key}`;
const judgeModel: ModelConfig | null = args.judge === "off" ? null : MODELS[args.judge as ModelKey];
const runsPerCase = Number(args.n);
const concurrency = Number(args.concurrency);

const prefixes = args.case?.split(",").map((s) => s.trim()) ?? [];
const selected = cases
  .filter((c) => !prefixes.length || prefixes.some((p) => c.id.startsWith(p)))
  .filter((c) => !args.world || (c.world ?? "frontier") === args.world);
if (selected.length === 0) throw new Error(`No case matches --case ${args.case ?? "*"} --world ${args.world ?? "*"}`);

// --- One run ---------------------------------------------------------------

// Typos in a case's state fail loudly here instead of making odd results.
const startState = (c: EvalCase) => {
  const { initialState } = worldOf(c);
  return WorldStateSchema.parse({ ...initialState, ...c.state, meters: { ...initialState.meters, ...c.state?.meters } });
};

// What the judge reads as "earlier in the story".
const earlierText = (c: EvalCase) =>
  [c.summary ? `Summary: ${c.summary}` : "", ...(c.history ?? []).map((h) => `Player: ${h.player}\nNarration: ${h.narration}`)]
    .filter(Boolean)
    .join("\n\n");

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
    const world = worldOf(c);
    const before = startState(c);
    const pastTurns = (c.history ?? []).map((h, i) => ({
      turnNumber: i + 1,
      playerText: h.player,
      narration: h.narration,
      outcome: h.outcome,
      ledger: h.ledger,
    }));
    const history = turnsToModelHistory(pastTurns, c.action); // the narrator's view
    const language = c.language ?? "en";

    // 1. Referee, with its own past decisions as history (as in the app)
    const r = await resolveTurn({
      world,
      state: before,
      summary: c.summary,
      history: turnsToRefereeHistory(pastTurns, c.action),
      model: refereeModel,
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
      model: narratorModel.model,
      providerOptions: narratorModel.providerOptions,
      instructions: buildInstructions(world, r.state, r.outcome, c.summary ?? "", language),
      messages: history,
      maxOutputTokens: 600,
      temperature: narratorModel.temperature,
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
    const refereeCost = costUsd(refereeModel.id, r.inputTokens, r.outputTokens);
    const narratorCost = costUsd(narratorModel.id, usage.inputTokens, usage.outputTokens);
    record.turnCostUsd = refereeCost === null || narratorCost === null ? null : refereeCost + narratorCost;

    // 3. Judge
    if (judgeModel) {
      const j = await judgeNarration({
        world,
        action: c.action,
        outcome: r.outcome,
        narration,
        stateAfter: r.state,
        earlier: earlierText(c),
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


// --- Summary -----------------------------------------------------------------

const judgePassed = (j: Judgement) => CRITERIA.every((k) => j[k] === null || j[k].pass);
const pct = (part: number, whole: number) => (whole === 0 ? "-" : `${Math.round((100 * part) / whole)}%`);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
function percentile(xs: number[], p: number): number | null {
  if (xs.length === 0) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

// Prints one line per case and returns the totals.
function report(runs: RunRecord[]) {
  const caseIds = [...new Set(runs.map((r) => r.caseId))];
  const anyJudged = runs.some((r) => r.judgement);
  console.log("\ncase                          code   judge  notes");
  for (const id of caseIds) {
    const mine = runs.filter((r) => r.caseId === id);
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
      `${id.padEnd(30)}${`${codePass}/${ok.length}`.padEnd(7)}` +
        `${anyJudged ? `${judged.filter((r) => judgePassed(r.judgement!)).length}/${judged.length}` : "-"}`.padEnd(7) +
        [...notes].join(", "),
    );
  }

  const ok = runs.filter((r) => !r.error);
  const judged = ok.filter((r) => r.judgement);
  const firstWord = ok.map((r) => r.firstWordMs).filter((x): x is number => typeof x === "number");
  const turnCosts = ok.map((r) => r.turnCostUsd).filter((x): x is number => typeof x === "number");
  const judgeCosts = ok.map((r) => r.judgeCostUsd).filter((x): x is number => typeof x === "number");
  const summary = {
    runs: runs.length,
    errors: runs.length - ok.length,
    codePassRate: pct(ok.filter((r) => r.failedChecks.length === 0).length, ok.length),
    judgePassRate: anyJudged ? pct(judged.filter((r) => judgePassed(r.judgement!)).length, judged.length) : null,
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
  return summary;
}

// --- Re-score a saved results file -----------------------------------------
// Fixing a case's checks or a judge criterion should not need new narrations:
// new ones bring new randomness, and the comparison is lost. Code checks are
// recomputed from the saved state change; the judge re-grades the saved prose.

async function rescore(file: string) {
  const saved = JSON.parse(readFileSync(file, "utf8")) as { runs: RunRecord[]; [key: string]: unknown };
  const byId = new Map(cases.map((c) => [c.id, c]));
  const rejudge = new Set(selected.map((c) => c.id));
  console.log(
    `Re-scoring ${file}: code checks for all runs, judge ${judgeModel?.id ?? "off"} for ` +
      `${prefixes.length ? [...rejudge].join(", ") : "all cases"}`,
  );

  const runs = await pool(saved.runs, concurrency, async (r): Promise<RunRecord> => {
    const c = byId.get(r.caseId);
    if (!c || r.error || !r.status || !r.outcome) return r;
    const world = worldOf(c);
    const before = startState(c);
    const applied = r.change ? applyStateChange(before, r.change, rulesFor(world)) : null;
    const resolution: TurnResolution = {
      status: r.status,
      outcome: r.outcome,
      change: r.change ?? null,
      state: applied?.ok ? applied.state : before,
      attempts: r.attempts ?? 1,
      errors: r.ruleErrors ?? [],
      inputTokens: 0,
      outputTokens: 0,
      ms: 0,
    };
    const failedChecks = c.checks.flatMap((check) => {
      const message = check.run(resolution, before);
      return message ? [{ name: check.name, message }] : [];
    });
    if (!judgeModel || !rejudge.has(c.id) || !r.narration) return { ...r, failedChecks };

    const j = await judgeNarration({
      world,
      action: c.action,
      outcome: r.outcome,
      narration: r.narration,
      stateAfter: resolution.state,
      earlier: earlierText(c),
      language: c.language ?? "en",
      focus: c.judgeFocus,
      model: judgeModel,
    });
    return {
      ...r,
      failedChecks,
      judgement: j.judgement,
      judgeError: j.error,
      judgeCostUsd: costUsd(judgeModel.id, j.inputTokens, j.outputTokens),
    };
  });

  const summary = report(runs);
  const out = args.out ?? file;
  const rescored = { at: new Date().toISOString(), commit, judge: judgeModel?.id ?? null, cases: prefixes };
  const history = Array.isArray(saved.rescored) ? saved.rescored : [];
  const judgeModelId = judgeModel && !prefixes.length ? judgeModel.id : saved.judgeModel;
  writeFileSync(
    out,
    JSON.stringify({ ...saved, judgeModel: judgeModelId, rescored: [...history, rescored], summary, runs }, null, 2),
  );
  console.log(`\nSaved ${out}`);
}

// --- Run -----------------------------------------------------------------------

if (args.rescore) {
  await rescore(args.rescore);
} else {
  const jobs = selected.flatMap((c) => Array.from({ length: runsPerCase }, (_, i) => ({ c, run: i + 1 })));
  console.log(
    `${selected.length} cases x ${runsPerCase} runs = ${jobs.length} runs | referee ${refereeModel.id}, narrator ${narratorModel.id} | ` +
      `judge ${judgeModel?.id ?? "off"} | label ${args.label} | commit ${commit}` +
      (uncommitted.length ? ` + uncommitted: ${uncommitted.join(", ")}` : ""),
  );
  const startedAt = new Date();
  const runs = await pool(jobs, concurrency, ({ c, run }) => runOnce(c, run));
  const summary = report(runs);

  mkdirSync("eval/results", { recursive: true });
  const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
  const file = `eval/results/${stamp}-${args.label}-${modelTag}.json`;
  writeFileSync(
    file,
    JSON.stringify(
      {
        label: args.label,
        commit,
        uncommitted,
        gameModel: modelTag === refereeModel.key ? refereeModel.id : `${refereeModel.id}+${narratorModel.id}`,
        refereeModel: refereeModel.id,
        narratorModel: narratorModel.id,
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
}
