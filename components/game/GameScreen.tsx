"use client";

import { useState } from "react";
import type { Message, PublicWorld } from "@/lib/game/types";
import type { WorldState } from "@/lib/worlds/types";
import MessageList from "./MessageList";
import ActionInput from "./ActionInput";
import StatePanel from "./StatePanel";

// The one stateful component on the page. Children only receive props.
export default function GameScreen({ world }: { world: PublicWorld }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [state] = useState<WorldState>(world.initialState); // setter comes in stage 2

  function handleAction(text: string) {
    const playerMessage: Message = { id: crypto.randomUUID(), role: "player", text };
    // Placeholder until /api/turn exists.
    const gmMessage: Message = {
      id: crypto.randomUUID(),
      role: "gm",
      text: "(The game master will answer here once /api/turn is connected.)",
    };
    // Never mutate state in place; pass a new array so React sees the change.
    setMessages((prev) => [...prev, playerMessage, gmMessage]);
  }

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 md:grid-cols-[1fr_300px]">
      <section className="flex min-h-[70vh] flex-col">
        <h1 className="text-2xl font-semibold">{world.title}</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{world.premise}</p>
        <MessageList messages={messages} />
        <ActionInput onSubmit={handleAction} />
      </section>
      <StatePanel state={state} characters={world.characters} />
    </main>
  );
}
