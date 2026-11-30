# Ideas for after the first version

Not in scope for the first demo. Collected while building, with the reasoning,
so they can become a roadmap or an interview answer to "what would you add?".

## A second world (backlog)

Done: the engine is world-agnostic (meters, currency, day label, examples,
groups, endings; see "Worlds are data" in the README). Adding a world is one
data file (`lib/worlds/<id>.ts`), one line in `lib/worlds/index.ts`, and a
few eval cases for its own rules. Still to build when a world needs it:

- **Time loops:** reset to the start at day N, keeping only events marked as
  memories.
- **Skills or spells** as their own list (for now they can be items).
- **Companions** who travel with the player, and a map.
- **Story endings** the referee declares (not only a meter at its minimum).
- **Generic eval cases** written once and filled in per world (a cheap
  purchase, something unaffordable, sleeping, a secret).

Candidate settings, compared on contrast with the
Old West, fit with the state system, eval-ability and IP or content risk:
a Mars colony (resources as hard numbers), Sengoku Japan or ancient Rome
(factions and loyalty), a modern office (social reputation and time), and an
original time-loop town (what resets vs what the player keeps). Settings from
existing franchises are better recreated as original worlds with the same
appeal than shipped in a public repo.

## Known failures left from the v2 evals (backlog)

Found by `npm run eval`; details in `docs/dev-notes.md`.

- **Replay turn 6 still charges for the room again** (0 of 3). The player's
  words were "book a room", so charging is defensible; the real error was
  turn 5 judging "goto hotel" as checking in, which v2 gets right. Probably
  best fixed by the room key item: renting gives "hotel room key", and a
  player who carries one is not charged again.
- **Retries on impossible actions** (buying an $80 horse with $40, working
  at stamina 0): the rules catch them and the state ends up right, but it
  costs a second model call. When the only errors are "cannot afford",
  "exhausted" or "does not carry", the server could answer with a fixed
  "this fails" outcome instead of asking the model again.
- **The narrator does not show the decided result** (replay turn 9: the
  outcome serves the drink, the narration holds it back; 0 of 3).
- **Easy English** still slips in rare words and idioms.
- **Out-of-period items** (the player "shows a smartphone"): the narration
  makes it real.
- **The fallback outcome after two rejected attempts** shows the rule text
  to the narrator ("The player is exhausted (stamina 0) and can only
  sleep"); it should be a plain in-world sentence.
- **Kamurocho, cheap narrator** (judge 38%):
  - Sleep turns stop before the player sleeps. Likely the narrator rule
    "never end with the day ending", which a sleep turn has to break.
  - The title deed and registered seal are "in the safe" or "in the desk
    drawer", while the state lists them as carried. Either the judge reads
    inventory as "what the player has", or the world says where they are kept.
  - "A moment of frustrated habit" when reaching for a mobile phone implies
    the player owns one.
  - Next step: run the same cases with the strong narrator before changing
    prompts; it may be the model, not the instructions.

## Eval tooling (backlog)

- **A test set for the judge.** A dozen saved narrations labelled pass or
  fail by hand (the smartphone made real, Rosa joking "Debug?", a 5-cent
  whiskey). Every judge change is re-scored on them with `--rescore`, and the
  agreement with the labels is the judge's own score. Cents per change,
  instead of a full run, and it answers "why trust the judge?".
- **Record cached input tokens.** The judge's instructions and world setting
  are identical on every call and come first, so the provider may already
  bill them at the cached rate. Log `cachedInputTokens` with the cost to
  know, and price it in `costUsd`.
- **Shorter judge reasons.** One sentence per criterion instead of up to
  400 characters cuts output tokens, billed at 5 times the input price.
  Costs some insight when calibrating, so maybe only for official runs.
- **Judge sees only the last few turns plus the summary.** Saves ~$0.05 per
  full run (replays only); small, but free.
- **Store results in the `eval_runs` table** as well as JSON files, so
  versions can be compared with SQL.

## Characters the story invents

Today the cast is fixed: only the five characters in the world file have state
(relationships). The narrator can still invent people (a hotel clerk, "Old Man
Miller", appeared in a playtest), but they live only in the chat history and
the summary: the server rejects relationship changes for unknown character ids.

Next step: let the referee add characters through a `newCharacters` field
(id, name, role). The server validates it (max ~10 per game, unique ids, never
overriding the cast) and adds them to the session's state, so they get a
relationship value and can be checked like everyone else. Closer to how a
world that grows with the player should work.

## Collectible key-scene images

Generate an image only at authored milestones (a duel, selling the deed, each
ending), not every turn. A fixed milestone list gives a gallery with "7 / 12
collected" and locked silhouettes, which is what makes collecting fun. The
referee reports `unlockedMilestone`; the server checks prerequisites and that
it is not unlocked twice. Deciding "was this milestone reached?" has a right
answer, so it also makes a precise eval case (false and missed unlocks).

Cost (checked 2026-11-28, Gemini API pricing): about $0.02 to $0.13 per image,
versus about $0.0013 for a whole text turn. Images every turn would cost 15 to
100 times the text; images at a dozen milestones per game stay cheap.

## Paid extras: voice and more images

Text stays free; extras with a real marginal cost are paid. Voice for NPC
lines only (not the whole narration), one fixed voice per character. Offer
them at natural breaks (a milestone, the end of a chapter, an ending), never
mid-scene, and let players try one for free first. Sell specific things ("this
scene's image"), not random draws.

Rough cost (2026-11-28): text-to-speech about $0.03 per minute of audio, so
voicing a full turn is about $0.03 to $0.05.

## Smaller items

- Prettier with format-on-save, so formatting stops coming up in reviews.
- A Postgres function that saves a turn and moves the session in one
  transaction (today it is two writes with an optimistic lock).
- Anonymous player id in a cookie, to share a gallery across games in one
  browser; Supabase Auth later for accounts across devices.
