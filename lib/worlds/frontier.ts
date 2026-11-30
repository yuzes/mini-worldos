import type { World } from "./types";

export const frontier: World = {
  id: "frontier",
  title: "Dry Creek, 1876",
  tagline: "You own the only creek that never runs dry. Everyone wants it.",
  cover: {
    src: "/worlds/frontier.webp",
    alt: "A dusty frontier main street at golden hour: a newcomer holding a deed faces the Silver Spur saloon as a stagecoach raises dust",
  },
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
  player: {
    background:
      "A newcomer who has just stepped off the afternoon stage with $40, a Colt revolver and the deed to the Willow Creek claim: the only water in the valley that has not failed. Everyone who matters in town will want that deed.",
    zh: {
      background:
        "刚坐下午的驿站马车到镇上的外乡人，身上有 40 美元、一把柯尔特左轮，还有 Willow Creek 那块地的地契。那里是山谷里唯一没干的水源，镇上有头有脸的人都会盯上这张地契。",
    },
  },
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
  meters: [
    {
      id: "money",
      label: { en: "Money", zh: "钱" },
      min: 0,
      max: 999_999,
      display: "money",
      spendable: true,
      // Concrete examples matter to the cheap model: without "sitting at
      // the bar", the eval's replays were charged for drinks again.
      guide: [
        "In cents: 4000 is $40.00. Use the prices in the world rules.",
        "A drink, a room or a meal bought in an earlier turn is already paid. Asking questions, talking or sitting at the bar costs nothing.",
        "Example: a $45 horse with 4000 cents fails, and money does not change.",
      ],
    },
    {
      id: "stamina",
      label: { en: "Stamina", zh: "体力" },
      min: 0,
      max: 100,
      display: "bar",
      maxDrop: 20,
      maxRise: 0,
      refillOnSleep: true,
      atMin: "onlySleep",
      guide: [
        "What this turn costs: talking, watching, thinking 0 to -1; walking around town -2; work or a long ride -10; a fight, a chase or breaking into the jail -20.",
      ],
    },
  ],
  currency: { prefix: "$", suffix: "", perMajor: 100 },
  dayLabel: { en: "Day {n}", zh: "第 {n} 天" },
  examples: {
    outcome: "The player buys a whiskey from Rosa for 15 cents.",
    itemUse: 'Shooting needs "Colt revolver" and "cartridges".',
    secretsInAction: "Crowe takes note of who keeps cash; Harlan avoids crossing Vance.",
    keyEvent: "Promised Vance an answer about the creek by Sunday",
  },
  narration: {
    zhKeepNames: "Rosa, Dry Creek, Silver Spur",
    zhMoneyExample: "15 美分",
  },
  ui: {
    starterHint: {
      en: "What do you do? Try: “Walk into the Silver Spur and order a whiskey.”",
      zh: "你要做什么？可以直接用中文输入，比如：“走进 Silver Spur 酒馆，点一杯威士忌。”",
    },
    waiting: { en: "While the dust settles…", zh: "等待的时候……" },
  },
  zh: {
    tagline: "你手里的小溪是山谷里唯一不会干的水源。所有人都想要它。",
    premise:
      "1876 年夏天，怀俄明领地，大旱的第三年。Dry Creek 是一个大约 300 人的养牛小镇：一条尘土飞扬的大街，一家酒馆、一家杂货店、一座监狱，还有一座没有牧师的教堂。你刚坐下午的驿站马车到镇上，手里有一张 Willow Creek 旁 160 英亩宅地的地契。那条小溪是山谷里唯一还没干的水源。最大的牧场主需要这里的水救他的牛群，一个铁路测量员在悄悄收购沿河的土地，还有一伙偷牛贼夜里接连袭击偏远的牧场。",
  },
  // Half real history around 1876, half in-game tips. Drafted by a model,
  // reviewed by hand, then fixed here like the price list.
  trivia: [
    {
      question: "Which territory was the first in the US to give women the vote?",
      answer: "Wyoming Territory, in 1869. You are standing in it.",
      zh: { question: "美国哪个领地最早给了女性投票权？", answer: "怀俄明领地，1869 年。你现在就站在这里。" },
    },
    {
      question: "What new invention, patented in 1874, began fencing off the open range?",
      answer: "Barbed wire, patented by Joseph Glidden.",
      zh: { question: "1874 年获得专利的哪项发明，开始把开放的牧场围了起来？", answer: "铁丝网，专利属于 Joseph Glidden。" },
    },
    {
      question: "Your Colt revolver's model came out in what year?",
      answer: "1873: the Colt Single Action Army, soon called the Peacemaker.",
      zh: { question: "你那把柯尔特左轮的型号是哪一年推出的？", answer: "1873 年：柯尔特单动式陆军左轮，很快被叫作“和平缔造者”。" },
    },
    {
      question: "Where was the golden spike driven to finish the first transcontinental railroad?",
      answer: "Promontory Summit, Utah Territory, on May 10, 1869.",
      zh: { question: "第一条横贯美洲大陆的铁路，最后一颗金道钉是在哪里钉下的？", answer: "犹他领地的 Promontory Summit，1869 年 5 月 10 日。" },
    },
    {
      question: "What put the Pony Express out of business after only 18 months?",
      answer: "The transcontinental telegraph, finished in October 1861.",
      zh: { question: "驿马快递（Pony Express）为什么只撑了 18 个月？", answer: "因为横贯大陆的电报线在 1861 年 10 月建成了。" },
    },
    {
      question: "In 1873, Levi Strauss and Jacob Davis patented what?",
      answer: "Work pants reinforced with copper rivets: the first blue jeans.",
      zh: { question: "1873 年，Levi Strauss 和 Jacob Davis 拿到了什么专利？", answer: "用铜铆钉加固的工装裤，也就是最早的牛仔裤。" },
    },
    {
      question: "How much does a night at the Dry Creek hotel cost?",
      answer: "75 cents. A whiskey at the Silver Spur is 15.",
      zh: { question: "Dry Creek 的旅馆住一晚多少钱？", answer: "75 美分。Silver Spur 酒馆的一杯威士忌是 15 美分。" },
    },
    {
      question: "What is the only way to restore your stamina?",
      answer: "A full night's sleep. It also moves the story to the next day.",
      zh: { question: "恢复体力的唯一办法是什么？", answer: "好好睡一整晚。睡醒后故事也会进入第二天。" },
    },
    {
      question: "Why does everyone in town care about your deed?",
      answer: "Willow Creek is the only water in the valley that has not run dry.",
      zh: { question: "为什么镇上的人都盯着你的地契？", answer: "Willow Creek 是山谷里唯一一条还没干的水源。" },
    },
    {
      question: "Can you buy a horse on your first day?",
      answer: "Not yet: the cheapest horse is $45, and you arrived with $40.",
      zh: { question: "第一天能买得起马吗？", answer: "还不行：最便宜的马要 45 美元，你到镇上时只有 40 美元。" },
    },
  ],
  initialState: {
    day: 1,
    location: "Main street, in front of the stage office",
    meters: { money: 4000, stamina: 100 }, // $40.00, full stamina
    inventory: {
      "deed to Willow Creek claim": 1,
      "Colt revolver": 1,
      cartridges: 12,
      canteen: 1,
      "letter of introduction": 1,
    },
    relationships: { harlan: 0, vance: 0, rosa: 0, whitaker: 0, crowe: 0 },
    events: ["Arrived in Dry Creek on the afternoon stage with a deed to the Willow Creek claim"],
    // A small town: the player knows everyone by name from the start.
    met: ["harlan", "vance", "rosa", "whitaker", "crowe"],
    ended: null,
  },
};
