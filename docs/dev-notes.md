# Dev notes

Problems found while building, how they showed up, and what fixed them.
Source material for the README's "pitfalls" section and for interviews.

## Model behaviour

- **The referee let the player use items they did not have.** "I throw dynamite
  at the jail" succeeded once even though the inventory had no dynamite: the
  model simply did not list it in `itemsLost`, so the server never checked it.
  Fix: a required `itemsUsed` field; the server rejects any action that needs an
  item the player does not carry. A prompt rule alone was not enough.
- **Same input, different verdict.** The dynamite action failed in one run and
  succeeded in the next. One run of a test case proves little: evals must run
  each case several times and report rates.
- **The model ignores some instructions; the server has to back them up.** Told
  not to set `daysPassed` when the player sleeps, the model set it anyway.
  `applyStateChange` takes the max of the two instead of the sum, so a night
  never skips two days.
- **Rule errors fed back to the model fix most bad answers.** When the server
  rejects a state change, the errors go back to the model for one retry. In
  testing, buying an $80 horse with $40 and working at 0 stamina were both
  rejected on the first try and corrected on the second.

## Front end

- **React Strict Mode exposed a race when starting a game.** In development
  React runs effects twice. Both runs found no saved game and each created one;
  localStorage kept whichever response came back last, which was not always the
  game on screen. After a refresh the player was back in an empty game. Seen in
  the database as two sessions created in the same millisecond. Fix: while a
  load is in flight, a second call reuses the same promise.
- **Flash of the default state on refresh.** For about 0.1 s after a refresh,
  the state panel showed the world's starting state, then jumped to the saved
  one when the session loaded. Cause: `state` starts as `world.initialState`
  and the saved game arrives later, from an effect. Fix: until the session id
  is known, the chat and the panel show a loading line instead.
- **Tailwind cannot build class names from runtime values.** A width computed
  at runtime (the stamina bar) has to go in `style`, not in `className`.

## Setup

- **An empty API key looked filled.** A check that printed `KEY=<redacted>`
  printed it for empty values too. Check the value's length instead.

## Evals

- **The first judge was too strict.** With "be strict", the LLM judge passed
  36% of narrations, but reading its reasons showed most failures were
  nitpicks ("you take a moment to breathe", "where you tucked the deed").
  It also flagged things it could not know were fine: items the player
  carries, and facts from the world setting (Whitaker staying at the hotel).
  Fix: fail only for problems that change what is true in the game, list
  what does and does not count, and give the judge the state and the public
  character list. Same 11 cases: 82% after, and the remaining failures were
  real. Lesson: read the judge's reasons before trusting its numbers.
- **A case needs exactly one right answer.** One case's history said the
  hotel desk was empty, then expected the booking to succeed. The referee
  reasonably said nobody was there to book with. That measures the case, not
  the model.
- **Hand-written cases did not reproduce the real failures; replays did.**
  Short, clean versions of the three playtest failures passed every time.
  Replaying the real playtest (the real history and state before turn N,
  the player's real words) failed the same way as the playtest: turns 6, 10
  and 11 were charged again in 3 of 3 runs. The long history of the
  narrator's own prose is part of the trigger.
- **"No new facts" was the wrong rule for a narrator.** Inventing a room
  number or a blacksmith is the narrator's job; it failed 78% of turns. The
  harmful case is a detail that contradicts what is established (a 5-cent
  whiskey when the price list says 15; a creek "down to a trickle" when it
  is the one creek that never runs dry). The criterion became "consistent",
  and the judge now gets the whole world setting, so it stops flagging the
  setting's own facts (the drought, the stage, the town's name) as invented.
- **Charging for drinks never ordered: two fixes that did not work, one that
  did.** v2a added prompt rules ("earlier purchases are already paid"): no
  change, the replays still charged 3 of 3. The outcome text even said "the
  player asks Rosa about the claim", while moneyCentsDelta said -15. v2b
  added a `payment` field before the amount, with a code rule that a charge
  must name what it is for: the model wrote `payment: "whiskey"`. The model
  was not careless with a field; it believed a drink was still open. The
  cause was what the referee read as history: only the narrator's prose,
  and in turn 9 the narration left the paid drink unserved. v2c gives the
  referee its own past outcomes as history instead: turns 10 and 11 went
  from 0 of 3 to 3 of 3. The narrator still gets the prose.
- **A successful retry used to hide why it retried.** `resolveTurn` now keeps
  the earlier attempt's rule errors. First finding: buying an $80 horse with
  $40 was first proposed as -8000 cents and only fixed after the rules
  refused it.
