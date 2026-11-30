"use client";

import { useState } from "react";
import type { Trivia } from "@/lib/worlds/types";
import type { Language } from "@/lib/game/language";
import type { UiText } from "@/lib/i18n";

// Shown inside the game master's empty bubble while the referee is deciding.
// It disappears by itself when the first word of the story arrives.
type Props = { trivia: Trivia[]; ui: UiText; language: Language; label: string };

export default function TriviaCard({ trivia, ui, language, label }: Props) {
  // Picked once, on the first render (lazy initializer), so it never flickers.
  const [item] = useState(() => trivia[Math.floor(Math.random() * trivia.length)]);
  const [revealed, setRevealed] = useState(false);
  if (!item) return null; // no trivia in this world: show nothing
  const text = language === "zh" && item.zh ? item.zh : item;

  return (
    <div className="rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 font-medium">{text.question}</p>
      {revealed ? (
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">{text.answer}</p>
      ) : (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="mt-2 rounded-md border border-zinc-300 px-3 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          {ui.showAnswer}
        </button>
      )}
    </div>
  );
}
