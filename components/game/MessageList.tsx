import type { Message } from "@/lib/game/types";
import type { Trivia } from "@/lib/worlds/types";
import TriviaCard from "./TriviaCard";

// No "use client" needed: it is imported by GameScreen, so it already
// runs in the browser. It has no state of its own; it just renders props.
//
// While the game master's reply is still empty (the referee is deciding), a
// TriviaCard fills the bubble. Each turn adds a new <li> with a new key, so
// React creates a new TriviaCard and a new random question every turn.
export default function MessageList({ messages, trivia }: { messages: Message[]; trivia: Trivia[] }) {
  if (messages.length === 0) {
    return (
      <p className="mt-8 flex-1 text-zinc-500">What do you do? Try: “Walk into the Silver Spur and order a whiskey.”</p>
    );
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
          {m.text || <TriviaCard trivia={trivia} />}
        </li>
      ))}
    </ol>
  );
}
