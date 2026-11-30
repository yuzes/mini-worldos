# Ideas for after the first version

Not in scope for the first demo. Collected while building, with the reasoning,
so they can become a roadmap or an interview answer to "what would you add?".

## A second world (backlog)

Adding a world is mostly one data file (`lib/worlds/<id>.ts`) plus one line in
`lib/worlds/index.ts`: saves, referee, narrator, rule checks, memory and
languages all read from the world's data. Before a second world, move the
few frontier-specific pieces out of the code and into the world file:

- Currency: `formatMoney`, both prompts and the `moneyCentsDelta` description
  assume dollars and cents. Add `currency` to `World` (symbol, major and minor
  unit names).
- Examples: the referee prompt and the `itemsUsed` description use whiskey,
  the Colt revolver, the jail, Crowe and Harlan. Add `examples` to `World`
  (a sample action and outcome, an item use, stamina costs, a character acting
  on a secret).
- The Chinese narration rule names Rosa and the Silver Spur; the empty-chat
  hint suggests ordering a whiskey. Both should come from the world.

About 30 minutes for the refactor, 30 to 45 for a new world drafted by a
model and reviewed by hand. Candidate settings, compared on contrast with the
Old West, fit with the state system, eval-ability and IP or content risk:
a Mars colony (resources as hard numbers), Sengoku Japan or ancient Rome
(factions and loyalty), a modern office (social reputation and time), and an
original time-loop town (what resets vs what the player keeps). Settings from
existing franchises are better recreated as original worlds with the same
appeal than shipped in a public repo.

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
