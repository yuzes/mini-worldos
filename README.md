# Walk-In Worlds

**AI text adventures where you can do anything.** Pick a world, type whatever
you want to do, and an AI game master plays out what happens, while the
server keeps the world's state consistent: money, items, stamina,
relationships, days. (The repo and the site are still called mini-worldos.)
Built in a weekend to learn Next.js and to do
LLM product work properly: structured output, server-side validation, memory,
evals, cost and latency.

- **Live demo:** https://mini-worldos.vercel.app (access code on request: the
  demo calls paid model APIs)
- **Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind ·
  Vercel AI SDK · zod · Supabase (Postgres) · Vercel
- **Models:** Gemini 3.1 Flash-Lite (cheap, default) and GPT-6.2 Sol (strong)

<img src="docs/home.webp" alt="The home page: two world cards with generated cover art, Dry Creek 1876 (a dusty frontier main street) and Kamurocho 1988 (a neon Tokyo street in the rain)" width="520">

Two worlds, each one data file:

- **Dry Creek, 1876**: a drought-stricken cattle town where you hold the deed
  to the only creek that never runs dry. Five characters with their own goals
  and secrets want it.
- **Kamurocho, 1988**: bubble-era Tokyo, inspired by Yakuza 0 (a
  non-commercial fan project). You own a cabaret club in a building that
  stands in the way of a billion-yen redevelopment; 20 characters and groups
  want your signature. Daily running costs, nightly takings, and a beating
  that wakes you up in a back-room clinic with half your cash.

Narration comes in English, plain English for learners, or Chinese.

## How a turn works

Each turn is two model calls. The **referee** decides what the action does, as
data; the server checks it against the rules; then the **narrator** tells the
decided result as prose. The narrator cannot change the state, so a good story
can never smuggle in a free whiskey.

```mermaid
flowchart TD
    A["Browser: sessionId, action, language"] --> B["/api/turn<br/>access code, spending limits"]
    B --> C[("Supabase<br/>state, recent turns, summary")]
    C --> D["Referee call (structured output)<br/>outcome + stateChange"]
    D --> E{"applyStateChange<br/>rules, all or nothing"}
    E -- "rejected: errors fed back, one retry" --> D
    E -- applied --> F["Narrator call (streamed)<br/>outcome + state after the turn"]
    F --> G["Save the turn<br/>(optimistic lock)"]
    G --> H["Stream ends; browser applies<br/>the new state from a header"]
    G -. "after the response" .-> I["Fold older turns<br/>into the summary"]
```

Design choices, and why:

- **The server owns the state.** The browser sends only `{sessionId, action,
  language}`. State and history come from Postgres, so editing a request in
  devtools cannot add money. Two tabs racing on one game are caught by a
  unique `(session_id, turn_number)` and an optimistic lock.
- **All or nothing.** A state change is applied like a transaction: "-15 cents
  and +1 whiskey" both pass or neither does. Money is integer cents. Items an
  action needs must be carried. Relationships move at most 3 a turn. At
  stamina 0 the player can only sleep.
- **Rejections go back to the model.** If the rules refuse a change, the
  referee sees its answer and the reasons, and gets one retry. After two
  failures the turn keeps the old state and says the action did not work.
- **The referee reads its own decisions.** Its history is its past outcomes,
  not the narrator's prose. This was an eval finding (below).
- **Memory.** The last 8 to 17 turns go to the models word for word; every 10
  turns the oldest ones are folded into a running summary by the cheap model,
  in `after()`, so the player never waits for it.
- **A public demo that cannot run up a bill.** An access code (SHA-256 in an
  HttpOnly cookie, compared in constant time), and limits checked in Postgres
  before any model call: $20 in total, 300 turns and 100 new games per UTC
  day. If the usage cannot be read, the turn is refused.

## Worlds are data

The engine names no world. A world is one file (`lib/worlds/<id>.ts`) that
declares:

- **Setting and rules:** premise, world rules (prices, technology), and
  characters with goals and secrets. A character can be a group (a clan, a
  house, the Senate) with its own relationship value.
- **Meters:** the numbers the world tracks, each with its rules as flags.
  Dry Creek has money (spendable: a payment must name what it buys, and
  cannot overdraw) and stamina (drops at most 20 a turn, refills with sleep,
  at 0 the player can only sleep). A Mars colony could add oxygen with
  `atMin: "gameOver"`: at 0 the game ends and the screen says so.
- **How it reads:** currency format, day label ("Day {n}", "Sol {n}"),
  examples for the referee's instructions, tone guidelines, the starter hint
  and Chinese naming rules.

The referee's rules, the JSON schema it fills in (one field per meter), the
rules engine and the state panel are generated from these declarations. The
refactor was checked with the eval: Dry Creek stayed at 88% on the code
checks, with the same failing cases. Saves from before meters existed are
converted when they are read.

## Evals

`npm run eval` plays fixed single-turn cases through the same referee and
narrator code the app uses (in memory, no database), N times each since models
are not deterministic, and grades every run two ways:

- **Code checks** on the referee's decision, exact and free: money changed by
  exactly -15, `slept` is false, the action needed the revolver, Vance likes
  the player less, no retry was needed.
- **An LLM judge** (GPT-6.2 Sol) on the narration, with the reason before the
  verdict: does it tell the decided outcome, stay consistent with the world
  and earlier turns, leave the player's choices to the player, keep secrets,
  use the right language, plus one focus per case.

It records time to first word and cost per turn, and writes everything to
`eval/results/` with the git commit it ran on; the commit is the prompt
version. `--rescore` re-checks a saved run after a case is fixed, without
generating new text.

**26 cases**: 21 hand-written (sleep, money, items, stamina, relationships, key
events, secrets, a prompt injection, an out-of-period smartphone, memory via
the summary, Chinese and plain English) and **5 replays of a real playtest**:
the real history and state before the turn that went wrong, and the player's
real words. The short hand-written versions of those failures passed every
time; the replays failed like the playtest did.

### Prompt versions (cheap model, 26 cases × 3 runs)

| | v1 | v2a | v2b | v2c |
| --- | --- | --- | --- | --- |
| Change | baseline | prompt rules | + `payment` field and rule | + referee reads its own outcomes |
| Code checks pass | 81% | 81% | 81% | **88%** |
| Replays: charged for drinks never ordered (turns 10, 11) | 0/3, 0/3 | 0/3, 0/3 | 0/3, 0/3 | **3/3, 3/3** |
| Judge: all criteria pass | 62% | 54% | 49% | 62% |
| First word p50 / p95 | 2.1 / 3.4 s | 2.1 / 3.2 s | 2.1 / 3.3 s | 2.2 / 3.3 s |
| Cost per turn | $0.0014 | $0.0015 | $0.0015 | $0.0015 |

The fix took three tries. In the replays the referee wrote "the player asks
Rosa about the claim" and still charged 15 cents. Stricter prompt rules (v2a)
changed nothing. Making it name the payment before the amount (v2b) only got
`payment: "whiskey"`: it believed a drink was still open. It was reading the
narrator's prose as history, and in an earlier turn the narration had left a
paid drink unserved. Giving the referee its own past outcomes instead (v2c)
fixed it.

### Models (prompt v2c, 26 cases × 3 runs)

| | Cheap | Strong referee + cheap narrator | Strong |
| --- | --- | --- | --- |
| Code checks pass | 88% | **100%** | **100%** |
| Retries (extra model call) | 8% | 0% | 0% |
| Judge: all criteria pass | 62% | 46% | **95%** |
| First word p50 / p95 | **2.2 / 3.3 s** | 3.6 / 7.6 s | 3.4 / 4.5 s |
| Cost per turn | **$0.0015** | $0.0070 | $0.0113 |

The strong model gets every state decision right, including the ones the
cheap model misses (buying an $80 horse with $40, working at stamina 0, the
room charged twice), for 7.5 times the cost and about 1.2 s more before the
first word. Mixing them was not the sweet spot: the state was right, but the
cheap narrator followed the strong referee's outcomes less closely than its
own model's.

In production (cheap model, a real 11-turn playtest): 2.0 to 2.6 s to the
first word and $0.0013 to $0.0015 per turn, referee and narration together.

### How far to trust these numbers

- **The code checks need no judge**; they carry the comparisons above.
- **Judge scores move about ±8 points between runs.** v2a and v2b used the
  same narrator prompt and scored 54% and 49%. Differences smaller than that
  are noise.
- **The judge is GPT grading GPT's prose** in the strong column, and may
  favor it. A cross-check with Gemini Flash-Lite as judge ranked the models
  the same way but passed narrations that make a smartphone real in 1876, so
  it is too lenient to measure the size of the gap.
- **The judge needed calibrating.** The first version passed 36%: its reasons
  were mostly nitpicks, and it flagged facts from the world setting it had not
  been shown. Reading the judge's reasons before trusting its numbers was the
  most useful habit of the project.
- 26 cases × 3 runs is small. Each failure listed above was read by hand.

## What I learned

1. **Replays beat hand-written cases.** Clean, short versions of real failures
   passed every time. The long history of the model's own prose was part of
   the trigger, so the cases now replay a real playtest.
2. **When a prompt rule does not change the behavior, look at the input.** The
   model was not ignoring the rule; it was answering a different question,
   because its history said a drink was unpaid. The fix was what it reads,
   not how it is told.
3. **A case needs exactly one right answer.** "Order a drink" was checked as a
   15-cent whiskey; the strong model chose a 5-cent beer. One case's history
   said the hotel desk was empty and then expected a booking. Both measured
   the case, not the model.
4. **"Don't invent facts" is the wrong rule for a narrator.** Inventing a room
   number is its job. The harmful case is a detail that contradicts what is
   established: a 5-cent whiskey when the price list says 15.
5. **React Strict Mode runs effects twice in development**, which created two
   saved games in the same millisecond. A shared in-flight promise fixed it.

More in [`docs/dev-notes.md`](docs/dev-notes.md); the remaining failures and
next steps are in [`docs/ideas.md`](docs/ideas.md).

## Run it locally

Requires Node 20+, a Supabase project, and a Gemini and an OpenAI API key.

```bash
npm install
cp .env.example .env.local     # fill in the keys; never commit this file
# Run supabase/schema.sql in the Supabase SQL Editor (tables, RLS, usage function)
npm run db:check               # checks the database connection and tables
npm run dev                    # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm test` | 43 unit tests (rules for every meter flag, game over, old saves, retries with a fake model, history, memory, access) |
| `npm run eval` | all eval cases, 3 runs each (about $0.65 with the cheap model) |
| `npm run eval -- --case replay --n 1 --judge off` | a quick check of some cases |
| `npm run eval -- --model strong` | the strong model as game master |

`TURN_MODEL=strong` switches the app to the strong model; `REFEREE_MODEL` and
`NARRATOR_MODEL` set the two calls separately.

## Layout

```
app/api/turn/route.ts   one turn: limits, referee, rules, narration stream, save
app/api/session/        new game, load a saved game
lib/worlds/types.ts     the world format: meters, currency, examples, labels
lib/game/state.ts       state schema, state change schema, applyStateChange
lib/game/resolve.ts     referee call and the retry with rule errors
lib/game/prompt.ts      referee, narrator and summary instructions
lib/game/memory.ts      when and how older turns are folded into the summary
lib/worlds/frontier.ts  the world: setting, prices, characters, secrets
lib/db/                 Supabase access, spending limits
eval/                   cases, checks, judge, runner, playtest replay, results
```
