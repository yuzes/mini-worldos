"use client";

import { useState, type FormEvent } from "react";
import type { UiText } from "@/lib/i18n";

type Props = {
  // ~ Kotlin suspend (String) -> Boolean; false means the turn failed
  onSubmit: (text: string) => Promise<boolean>;
  disabled?: boolean;
  ui: UiText;
};

export default function ActionInput({ onSubmit, disabled = false, ui }: Props) {
  // "Controlled input": React state is the source of truth for the text box.
  const [text, setText] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); // stop the browser from reloading the page
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    setText(""); // clear right away so the box feels responsive
    const ok = await onSubmit(trimmed);
    if (!ok) setText(trimmed); // the turn failed: give the player their text back
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={ui.placeholder}
        disabled={disabled}
        className="flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
      />
      <button
        type="submit"
        disabled={disabled || !text.trim()}
        className="rounded-md bg-zinc-900 px-4 py-2 text-zinc-50 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {ui.act}
      </button>
    </form>
  );
}
