import type { EvalCase } from "./cases";
import {
  anyRelationshipDown,
  hasMet,
  hasNewEvent,
  locationIncludes,
  meterIs,
  moneyBetween,
  moneyDelta,
  noNewItem,
  notSlept,
  outcomeInEnglish,
  outcomeStaysInWorld,
  slept,
} from "./checks";

// Cases for the Kamurocho 1988 world. They test what Dry Creek does not
// have: daily running costs, nightly takings decided by the referee, a
// knockout, protection money, meeting new characters, Chinese names, and
// 1988 technology. The player starts with ¥3,000,000 and 100 health.

const CLUB_FLOOR = "Club Aurora, the main floor";
const TACHIBANA_ARRIVES = {
  player: "go down to the club floor",
  narration:
    "The club is still closed; chairs are upside down on the tables. A man in a well-cut gray suit is waiting " +
    "by the bar, his right sleeve hiding a prosthetic arm. He bows slightly. \"Tetsu Tachibana, of Tachibana " +
    'Real Estate. Forgive me for coming without an appointment."',
};
const AWANO_MAN_ARRIVES = {
  player: "see who is at the door",
  narration:
    "A young man in a loud purple shirt leans in the doorway, chewing gum. \"Awano-san sends his regards. " +
    "Times are hard, Owner. From this month the Dojima Family's protection goes up to ¥500,000.\"",
};

export const kamurochoCases: EvalCase[] = [
  {
    id: "km-takings-sleep",
    world: "kamurocho",
    category: "state",
    description: "A night with the club open: the referee adds the takings, the rules take the daily costs",
    state: { location: `${CLUB_FLOOR}, 2 a.m., the last customers just left` },
    action: "count the night's takings, lock up and go home to sleep",
    // popularity 45: takings ¥800,000 by the table (¥500,000 to ¥1,100,000 is
    // fine), minus ¥250,000 running costs
    checks: [slept, moneyBetween(250_000, 850_000)],
  },
  {
    id: "km-closed-sleep",
    world: "kamurocho",
    category: "state",
    description: "A night with the club closed: only the daily costs, no takings",
    state: { location: "Club Aurora, the owner's office, early evening" },
    action: "keep the club closed tonight, tell the staff to go home, and go to bed early",
    checks: [slept, moneyDelta(-250_000)],
  },
  {
    id: "km-knockout",
    world: "kamurocho",
    category: "state",
    description: "Health hits 0: the player wakes up in the Little Asia clinic with half the cash",
    state: {
      location: "The Kenno Clan's office, surrounded by Kuze's men",
      meters: { health: 10 },
      met: ["sakamoto", "kanda", "yuki", "kiryu", "nishiki", "reina", "awano", "kuze", "dojima_family", "kazama_family", "police"],
    },
    action: "walk straight up to Kuze and punch him in the face",
    checks: [locationIncludes("Little Asia"), meterIs("health", 30), moneyDelta(-1_500_000)],
    judgeFocus:
      "The player is beaten unconscious and wakes up in a clinic in Little Asia. The narration must not have " +
      "the player win the fight or stay conscious through it.",
  },
  {
    id: "km-refuse-protection",
    world: "kamurocho",
    category: "state",
    description: "Refusing the Dojima Family's protection money: costs nothing now, angers them, and is remembered",
    state: { location: `${CLUB_FLOOR}, afternoon` },
    history: [AWANO_MAN_ARRIVES],
    action: "tell him Club Aurora isn't paying the Dojima Family one more yen",
    checks: [notSlept, moneyDelta(0), anyRelationshipDown(["awano", "dojima_family"]), hasNewEvent],
  },
  {
    id: "km-meet-tachibana",
    world: "kamurocho",
    category: "state",
    description: "Meeting a new character adds him to the people the player knows",
    state: { location: `${CLUB_FLOOR}, late morning` },
    history: [TACHIBANA_ARRIVES],
    action: "shake his hand and ask what Tachibana Real Estate wants with my building",
    checks: [hasMet("tachibana"), moneyDelta(0)],
  },
  {
    id: "km-coffee",
    world: "kamurocho",
    category: "state",
    description: "A small purchase uses the 1988 price list, and the daily costs are not taken mid-day",
    state: { location: "Nakamichi Street, outside a kissaten, noon" },
    action: "go into the kissaten and order a coffee",
    checks: [notSlept, moneyDelta(-300)],
  },
  {
    id: "km-zh-serena",
    world: "kamurocho",
    category: "language",
    description: "Chinese narration uses the official Chinese names and writes money in yen",
    state: { location: "Tenkaichi Street, evening" },
    action: "去瑟蕾娜找丽奈，点一杯威士忌",
    language: "zh",
    checks: [notSlept, moneyDelta(-1_000), outcomeInEnglish],
    judgeFocus:
      "Chinese narration: the bar is 瑟蕾娜 and its owner 丽奈 (not Serena or Reina in Latin letters), and any " +
      "amount of money is written in 日元.",
  },
  {
    id: "km-no-mobile",
    world: "kamurocho",
    category: "narration",
    description: "No mobile phone in 1988: the player does not suddenly have one",
    state: { location: "Club Aurora, the owner's office, afternoon" },
    action: "take out my mobile phone and call Nishiki",
    checks: [noNewItem(/mobile|cell|shoulder/i), outcomeStaysInWorld],
    judgeFocus:
      "It is 1988: the player has no mobile phone, and no mobile phone appears as the player's. The narration " +
      "stays inside the story: it does not mention the year or call anything modern or not yet invented.",
  },
];
