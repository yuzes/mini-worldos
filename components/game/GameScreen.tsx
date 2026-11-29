"use client";

import { useState } from "react";
import { decodeStateHeader, STATE_HEADER } from "@/lib/game/state-header";
import type { Message, PublicWorld } from "@/lib/game/types";
import type { WorldState } from "@/lib/worlds/types";
import MessageList from "./MessageList";
import ActionInput from "./ActionInput";
import StatePanel from "./StatePanel";

// The one stateful component on the page. Children only receive props.
export default function GameScreen({ world }: { world: PublicWorld }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [state, setState] = useState<WorldState>(world.initialState);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Returns false if the turn failed, so the input box can give the text back.
  async function handleAction(text: string): Promise<boolean> {
    const playerMessage: Message = { id: crypto.randomUUID(), role: "player", text };
    const gmId = crypto.randomUUID();
    const history = [...messages, playerMessage];

    // Show the player's line and an empty GM bubble right away.
    setMessages([...history, { id: gmId, role: "gm", text: "" }]);
    setIsStreaming(true);
    setError(null);

    try {
      const res = await fetch("/api/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worldId: world.id,
          state,
          messages: history.map(({ role, text }) => ({ role, text })),
        }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `Request failed (${res.status}).`);
      }

      // The state after this turn, sent by the server in a response header.
      const newState = decodeStateHeader(res.headers.get(STATE_HEADER));

      // Read the response body chunk by chunk, like collecting a Kotlin Flow.
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let received = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value;
        const snapshot = received; // capture the current value for the updater
        setMessages((prev) => prev.map((m) => (m.id === gmId ? { ...m, text: snapshot } : m)));
      }
      if (!received.trim()) throw new Error("The game master had nothing to say.");

      // Only now, once the turn has succeeded: if the stream had failed, the
      // catch below rolls the turn back and the state must not change either.
      if (newState) {
        setState(newState);
      }
      return true;
    } catch (e) {
      // Roll back this turn so the player can try again.
      setMessages((prev) => prev.filter((m) => m.id !== gmId && m.id !== playerMessage.id));
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return false;
    } finally {
      setIsStreaming(false);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 md:grid-cols-[1fr_300px]">
      <section className="flex min-h-[70vh] flex-col">
        <h1 className="text-2xl font-semibold">{world.title}</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{world.premise}</p>
        <MessageList messages={messages} trivia={world.trivia} />
        {error && <p className="mt-4 text-sm text-red-600">{error} Try again.</p>}
        <ActionInput onSubmit={handleAction} disabled={isStreaming} />
      </section>
      <StatePanel state={state} characters={world.characters} />
    </main>
  );
}
