import type { Language } from "@/lib/game/language";

// Interface text that is the same in every world. "plain" uses the English
// text: only the story gets simpler. World-specific text (the day label, the
// starter hint, meter names) lives in the world's data.
const en = {
  newGame: "New game",
  confirmNewGame: "Start a new game? Your current progress in this world will be lost.",
  loadingGame: "Loading your game…",
  loading: "Loading…",
  tryAgain: "Try again.",
  couldNotLoad: "Could not load the game.",
  couldNotStart: "Could not start a new game.",
  placeholder: "What do you do?",
  act: "Act",
  inventory: "Inventory",
  people: "Relationships",
  keyEvents: "Key events",
  showAnswer: "Show answer",
  gameOver: "The story has ended.",
  playAgain: "Start a new game to play again.",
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
  placeholder: "你要做什么？",
  act: "行动",
  inventory: "随身物品",
  people: "关系",
  keyEvents: "关键事件",
  showAnswer: "看答案",
  gameOver: "故事结束了。",
  playAgain: "开始新游戏可以再玩一次。",
};

export function uiText(language: Language): UiText {
  return language === "zh" ? zh : en;
}
