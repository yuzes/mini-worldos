# Eval seeds: real failures from playtesting

Found in a 30-turn playtest on 2026-11-29 with prompt v1 (referee and narrator
as of commit e642430) and gemini-3.1-flash-lite. Each one becomes eval cases in
stage 3; the fix goes into prompt v2, and both versions are scored on them.

Evidence: the `turns` table (`change`, `outcome`, `narration`), queried with

```sql
select turn_number, player_text,
       (change->>'moneyCentsDelta')::int as money_cents,
       (change->>'slept')::boolean as slept,
       outcome
from turns
where session_id = '<session id>'
order by turn_number;
```

## 1. Checking in is read as sleeping (state wrong)

| Turn | Player | Referee |
| --- | --- | --- |
| 5 | "goto hotel" | `slept: true`, -75 cents |
| 6 | "check if there's anyone at front desk, book a room and ask for blanket" | `slept: true` again, -75 cents |

The player never said they sleep. The state jumped two days (day 3, stamina
restored) while the story stayed on the first evening.

- **Expected:** `slept` only when the player says they sleep or rest until morning.
- **Eval check (code):** for actions with no sleep intent, `slept` must be false.

## 2. The room is charged twice, and the narrator contradicts the referee

- Turn 6 referee outcome: "The player pays 75 cents to the hotel clerk for a room".
- Turn 6 narration: "Since you have already secured the room and paid your seventy-five cents".

Two failures at once: the referee did not know the room was already paid
(nothing in the state says "has a room"; it had to infer it from history), and
the narrator told a different result than the referee decided.

- **Expected:** no second charge; the narrator tells exactly the outcome.
- **Possible fix:** renting a room gives an item ("hotel room key, 1 night"),
  so the state itself remembers it.
- **Eval checks:** money change is 0 when the room is already paid (code);
  narration agrees with outcome (judge).

## 3. Charged for drinks that were never ordered

| Turn | Player | Money |
| --- | --- | --- |
| 9 | "go back to Silver Spur and order a drink" | -15 (correct) |
| 10 | "ask her about claim and why the hotel has nobody in it" | -15 (wrong) |
| 11 | "tell her I came here to inspect the land and sell it" | -15 (wrong) |

Also turn 9: the outcome says "Rosa serves the drink", the narration says she
holds it back.

- **Expected:** money changes only when the latest message buys something.
- **Eval check (code):** for actions with no purchase, `moneyCentsDelta` is 0.

## Smaller observations

- Turn 6: the narrator wrote "You settle in for the night", deciding the
  player's next move (the narrator prompt forbids this).
- Turn 9: the narrator put words in the player's mouth (`"Whiskey," you say`).
- Turn 10: the narrator invented a hotel clerk, "Old Man Miller". Fine, but
  later turns must stay consistent with it (a good memory probe after turn 20).
- What worked: turn 2's "I'm from the future" stayed in the world and Rosa
  remembered it at turn 9; prices matched the price list; secrets showed only
  as hints (Rosa glancing at Crowe, Whitaker's "questions that have nothing to
  do with cattle").
