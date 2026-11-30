"use client";

import { useEffect, useState } from "react";
import { decodeStateHeader, STATE_HEADER } from "@/lib/game/state-header";
import { goToUnlock, loadOrStartSession, startNewSession } from "@/lib/game/session-client";
import { useLanguage } from "@/lib/game/use-language";
import { uiText } from "@/lib/i18n";
import type { Message, PublicWorld } from "@/lib/game/types";
import { localized, type WorldState } from "@/lib/worlds/types";
import MessageList from "./MessageList";
import ActionInput from "./ActionInput";
import StatePanel from "./StatePanel";
import LanguageSwitch from "./LanguageSwitch";

// The one stateful component on the page. Children only receive props.
export default function GameScreen({ world }: { world: PublicWorld }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [state, setState] = useState<WorldState>(world.initialState);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const language = useLanguage();
  const ui = uiText(language);


  const [sessionId, setSessionId] = useState<string | null>(null);
  useEffect(() => {
    let ignore = false;
    loadOrStartSession(world.id).then(
      result => {
        if (ignore) return;
        setSessionId(result.sessionId);
        setState(result.state);
        setMessages(result.messages);
      })
      .catch((e) => {
        if (ignore) return;
        setError(e instanceof Error ? e.message : "Could not load the game.");
      });
    return () => { ignore = true; };
  }, [world.id]);

  // Returns false if the turn failed, so the input box can give the text back.
  async function handleAction(text: string): Promise<boolean> {
    if (!sessionId) return false;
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
          sessionId,
          action: text,
          language,
        }),
      });
      if (res.status === 401) goToUnlock(); // access cookie expired or missing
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

  // The ending, in the interface language when the world has a translation.
  const endingMeter = world.meters.find((m) => m.ending?.en === state.ended);
  const endingText = state.ended
    ? endingMeter?.ending
      ? localized(endingMeter.ending, language)
      : state.ended
    : null;

  async function handleNewGame() {
    if (!window.confirm(ui.confirmNewGame)) return;
    setError(null);
    try {
      const s = await startNewSession(world.id);
      setSessionId(s.sessionId);
      setState(s.state);
      setMessages(s.messages);
    } catch (e) {
      setError(e instanceof Error ? e.message : ui.couldNotStart);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 md:grid-cols-[1fr_300px]">
      <section className="flex min-h-[70vh] flex-col">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-2xl font-semibold">{world.title}</h1>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <LanguageSwitch />
            <button
              type="button"
              onClick={handleNewGame}
              disabled={isStreaming || sessionId === null}
              className="shrink-0 rounded-md border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
            {ui.newGame}
            </button>
          </div>
        </div>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          {language === "zh" && world.zh ? world.zh.premise : world.premise}
        </p>
        {/* Until the saved game has loaded, show nothing from it: otherwise the
            starting state flashes for a moment before the saved one arrives. */}
        {sessionId === null ? (
          <p className="mt-8 flex-1 text-zinc-500">{ui.loadingGame}</p>
        ) : (
          <MessageList
            messages={messages}
            trivia={world.trivia}
            ui={ui}
            language={language}
            starterHint={localized(world.ui.starterHint, language)}
            waitingLabel={localized(world.ui.waiting, language)}
          />
        )}
        {error && (
          <p className="mt-4 text-sm text-red-600">
            {error} {ui.tryAgain}
          </p>
        )}
        {endingText && (
          <div className="mt-4 rounded-lg border border-zinc-300 p-4 text-sm dark:border-zinc-700">
            <p className="font-medium">{ui.gameOver}</p>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">
              {endingText} {ui.playAgain}
            </p>
          </div>
        )}
        <ActionInput onSubmit={handleAction} disabled={isStreaming || sessionId === null || endingText !== null} ui={ui} />
      </section>
      {sessionId === null ? (
        <aside className="h-fit rounded-lg border border-zinc-200 p-4 text-sm text-zinc-500 dark:border-zinc-800">
          {ui.loading}
        </aside>
      ) : (
        <StatePanel world={world} state={state} ui={ui} language={language} />
      )}
    </main>
  );
}
