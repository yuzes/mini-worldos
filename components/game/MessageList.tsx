import type { Message } from "@/lib/game/types";

// No "use client" needed: it is imported by GameScreen, so it already
// runs in the browser. It has no state of its own; it just renders props.
export default function MessageList({ messages }: { messages: Message[] }) {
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
          {m.text || <span className="text-zinc-400">…</span>}
        </li>
      ))}
    </ol>
  );
}
