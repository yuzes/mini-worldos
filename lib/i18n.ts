import type { Language } from "@/lib/game/language";

// Interface text. "plain" uses the English text: only the story gets simpler.
const en = {
  newGame: "New game",
  confirmNewGame: "Start a new game? Your current progress in this world will be lost.",
  loadingGame: "Loading your game…",
  loading: "Loading…",
  tryAgain: "Try again.",
  couldNotLoad: "Could not load the game.",
  couldNotStart: "Could not start a new game.",
  emptyHint: "What do you do? Try: “Walk into the Silver Spur and order a whiskey.”",
  placeholder: "What do you do?",
  act: "Act",
  day: (n: number) => `Day ${n}`,
  stamina: "Stamina",
  inventory: "Inventory",
  people: "People",
  keyEvents: "Key events",
  triviaLabel: "While the dust settles…",
  showAnswer: "Show answer",
};

export type UiText = typeof en;

const zh: UiText = {
  newGame: "新游戏",
  confirmNewGame: "开始新游戏吗？这个世界里当前的进度会丢失。",
  loadingGame: "正在读取存档…",
  loading: "读取中…",
  tryAgain: "请再试一次。",
  couldNotLoad: "存档读取失败。",
  couldNotStart: "无法开始新游戏。",
  emptyHint: "你要做什么？可以直接用中文输入，比如：“走进 Silver Spur 酒馆，点一杯威士忌。”",
  placeholder: "你要做什么？",
  act: "行动",
  day: (n: number) => `第 ${n} 天`,
  stamina: "体力",
  inventory: "随身物品",
  people: "人物",
  keyEvents: "关键事件",
  triviaLabel: "等待的时候……",
  showAnswer: "看答案",
};

export function uiText(language: Language): UiText {
  return language === "zh" ? zh : en;
}
