import type { Message } from "@/lib/game/types";
import type { Trivia } from "@/lib/worlds/types";
import TriviaCard from "./TriviaCard";
import type { Language } from "@/lib/game/language";
import type { UiText } from "@/lib/i18n";

// No "use client" needed: it is imported by GameScreen, so it already
// runs in the browser. It has no state of its own; it just renders props.
//
// While the game master's reply is still empty (the referee is deciding), a
// TriviaCard fills the bubble. Each turn adds a new <li> with a new key, so
// React creates a new TriviaCard and a new random question every turn.
type Props = {
  messages: Message[];
  trivia: Trivia[];
  ui: UiText;
  language: Language;
  starterHint: string; // the world's sample first action
  waitingLabel: string; // the world's label over the trivia card
};

export default function MessageList({ messages, trivia, ui, language, starterHint, waitingLabel }: Props) {
  if (messages.length === 0) {
    return <p className="mt-8 flex-1 text-zinc-500">{starterHint}</p>;
  }

  return (
    <ol className="mt-6 flex flex-1 flex-col gap-4">
      {messages.map((m) => (
        <li
          key={m.id}
          className={
            m.role === "player"
              ? "self-end max-w-[80%] rounded-lg bg-zinc-900 px-4 py-2 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
              : "max-w-[90%] whitespace-pre-wrap leading-7"
          }
        >
          {m.text || <TriviaCard trivia={trivia} ui={ui} language={language} label={waitingLabel} />}
        </li>
      ))}
    </ol>
  );
}
