"use client";

import { LANGUAGE_LABELS, LANGUAGES } from "@/lib/game/language";
import { setLanguage, useLanguage } from "@/lib/game/use-language";

// EN / Easy EN / 中文. The choice applies to the interface and to the story
// from the next turn on; earlier turns keep the language they were told in.
export default function LanguageSwitch() {
  const language = useLanguage();
  return (
    <div className="flex shrink-0 overflow-hidden rounded-md border border-zinc-300 text-sm dark:border-zinc-700">
      {LANGUAGES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLanguage(l)}
          aria-pressed={language === l}
          className={
            language === l
              ? "bg-zinc-900 px-2.5 py-1 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
              : "px-2.5 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          }
        >
          {LANGUAGE_LABELS[l]}
        </button>
      ))}
    </div>
  );
}
