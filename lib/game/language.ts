// Which language the story is told in. Only the narration changes: the
// referee, the state and the summary stay in English, so item names and
// checks are the same in every language.

export const LANGUAGES = ["en", "plain", "zh"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = { en: "EN", plain: "Easy EN", zh: "中文" };

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

// Lines for the "How to write each turn" section of the narrator's prompt.
// The second argument comes from the world: names with an official Chinese
// form, names to keep as they are, and how Chinese narration writes money.
export function narrationStyle(
  language: Language,
  world: { zhNames?: Record<string, string>; zhKeepNames?: string; zhMoneyExample?: string },
): string[] {
  const table = Object.entries(world.zhNames ?? {}).map(([en, zh]) => `${en} = ${zh}`);
  switch (language) {
    case "plain":
      return [
        "Plain English for language learners: everyday words, short sentences (most under 15 words), no idioms, slang or rare words. Second person, present tense.",
        "If a simpler word exists, use it: hot, not oppressive; drinking slowly, not nursing a drink.",
        "100 to 160 words.",
      ];
    case "zh":
      return [
        "Write in Simplified Chinese (简体中文), second person (你), present tense. Use the natural, modern Chinese people actually speak: no classical or literary phrasing, no stiff translation from English.",
        (table.length ? `Use these Chinese names, as Chinese players know them: ${table.join("; ")}. ` : "") +
          (world.zhKeepNames
            ? `Keep these names exactly as given: ${world.zhKeepNames}.`
            : "Keep any other name exactly as given.") +
          (world.zhMoneyExample ? ` Write money like this: ${world.zhMoneyExample}.` : ""),
        "180 to 300 Chinese characters.",
      ];
    default:
      return ["English, second person, present tense.", "120 to 200 words."];
  }
}
