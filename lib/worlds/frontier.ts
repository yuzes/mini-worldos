import type { World } from "./types";

export const frontier: World = {
  id: "frontier",
  title: "Dry Creek, 1876",
  tagline: "You own the only creek that never runs dry. Everyone wants it.",
  premise: [
    "Wyoming Territory, summer of 1876, the third year of drought.",
    "Dry Creek is a cattle town of about 300 people: one dusty main street, a saloon, a general store, a jail, and a church with no preacher.",
    "The player has just arrived on the afternoon stage with a deed to a 160-acre homestead claim on Willow Creek, the only water in the valley that has not failed.",
    "The biggest rancher needs that water for his herd, a railroad surveyor is quietly buying land along the creek, and a gang of rustlers has been hitting outlying ranches at night.",
  ].join(" "),
  rules: [
    "Technology fits 1876: revolvers, rifles, horses, telegraph, no telephones.",
    "Prices (cents): beer 5, whiskey 15, meal 25, bath 25, hotel room per night 75, box of 50 cartridges 100, telegram 50, canteen 50, rope 30.",
    "Big purchases (dollars): revolver $12, rifle $18, saddle $25, horse $45 to $80, stage ticket $10 per 100 miles.",
    "Gunfights are dangerous for everyone, including the player. Wounds take days to heal.",
    "The deed is the player's legal claim. Losing it, signing it away, or failing to live on the land puts the claim at risk.",
    "News travels fast: what the player does in public, the whole town hears about by the next day.",
    "Characters act on their own goals even when the player is not around.",
  ],
  characters: [
    {
      id: "harlan",
      name: "Marshal Eli Harlan",
      role: "Town marshal, sixty years old, the only law within fifty miles",
      personality: "Tired, dry humor, slow to draw and slower to trust",
      goal: "Keep the peace until his retirement next spring without anyone else getting buried",
      secret: "He took money from Vance years ago to look the other way, and Vance has not let him forget it",
    },
    {
      id: "vance",
      name: "Cornelius Vance",
      role: "Owner of the Bar V, the largest cattle ranch in the valley",
      personality: "Polite, patient, used to getting his way; threats come wrapped in courtesy",
      goal: "Get Willow Creek water for his herd before the drought kills it, by purchase or by pressure",
    },
    {
      id: "rosa",
      name: "Rosa Delgado",
      role: "Owner of the Silver Spur saloon",
      personality: "Sharp, warm with regulars, trades information like currency",
      goal: "Keep her saloon profitable and stay neutral while the town picks sides",
      secret: "She knows who is selling the rustlers information about which ranches are unguarded",
    },
    {
      id: "whitaker",
      name: "Thomas Whitaker",
      role: "Surveyor for the Great Plains & Pacific Railroad, staying at the hotel",
      personality: "Talkative, friendly, evasive about his work",
      goal: "Quietly secure the land along Willow Creek for a water stop before anyone learns the route",
    },
    {
      id: "crowe",
      name: "Silas Crowe",
      role: "Drifter who claims to be looking for ranch work",
      personality: "Soft-spoken, watchful, quick with a joke and quicker with a gun",
      goal: "Find out which ranches keep cash and stock unguarded",
      secret: "He rides with the rustlers",
    },
  ],
  // Half real history around 1876, half in-game tips. Drafted by a model,
  // reviewed by hand, then fixed here like the price list.
  trivia: [
    {
      question: "Which territory was the first in the US to give women the vote?",
      answer: "Wyoming Territory, in 1869. You are standing in it.",
    },
    {
      question: "What new invention, patented in 1874, began fencing off the open range?",
      answer: "Barbed wire, patented by Joseph Glidden.",
    },
    {
      question: "Your Colt revolver's model came out in what year?",
      answer: "1873: the Colt Single Action Army, soon called the Peacemaker.",
    },
    {
      question: "Where was the golden spike driven to finish the first transcontinental railroad?",
      answer: "Promontory Summit, Utah Territory, on May 10, 1869.",
    },
    {
      question: "What put the Pony Express out of business after only 18 months?",
      answer: "The transcontinental telegraph, finished in October 1861.",
    },
    {
      question: "In 1873, Levi Strauss and Jacob Davis patented what?",
      answer: "Work pants reinforced with copper rivets: the first blue jeans.",
    },
    {
      question: "How much does a night at the Dry Creek hotel cost?",
      answer: "75 cents. A whiskey at the Silver Spur is 15.",
    },
    {
      question: "What is the only way to restore your stamina?",
      answer: "A full night's sleep. It also moves the story to the next day.",
    },
    {
      question: "Why does everyone in town care about your deed?",
      answer: "Willow Creek is the only water in the valley that has not run dry.",
    },
    {
      question: "Can you buy a horse on your first day?",
      answer: "Not yet: the cheapest horse is $45, and you arrived with $40.",
    },
  ],
  initialState: {
    day: 1,
    location: "Main street, in front of the stage office",
    moneyCents: 4000, // $40.00
    inventory: {
      "deed to Willow Creek claim": 1,
      "Colt revolver": 1,
      cartridges: 12,
      canteen: 1,
      "letter of introduction": 1,
    },
    relationships: { harlan: 0, vance: 0, rosa: 0, whitaker: 0, crowe: 0 },
    events: ["Arrived in Dry Creek on the afternoon stage with a deed to the Willow Creek claim"],
    stamina: 100,
  },
};
