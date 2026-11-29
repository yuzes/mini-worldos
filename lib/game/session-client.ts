// Browser-side helpers for saved games. The session id lives in localStorage
// (one per world), so a refresh can load the game back from the server.
import type { Message } from "./types";
import { WorldStateSchema, type WorldState } from "./state";

export type LoadedSession = { sessionId: string; state: WorldState; messages: Message[] };

const storageKey = (worldId: string) => `mini-worldos:session:${worldId}`;

// localStorage can be missing or throw (private mode, blocked storage):
// then we simply start a new game each time instead of crashing.
function readSavedId(worldId: string): string | null {
  try {
    return localStorage.getItem(storageKey(worldId));
  } catch {
    return null;
  }
}

function writeSavedId(worldId: string, sessionId: string) {
  try {
    localStorage.setItem(storageKey(worldId), sessionId);
  } catch {
    // ignore: the game still works, it just will not survive a refresh
  }
}

// Access cookie missing or expired: back to the access-code page. A full page
// load on purpose (not router.push): the next request must carry the new cookie.
export function goToUnlock() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load is the point here
  window.location.href = `/unlock?next=${encodeURIComponent(window.location.pathname)}`;
}

async function readSession(res: Response): Promise<LoadedSession> {
  if (res.status === 401) goToUnlock();
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? `Request failed (${res.status}).`);
  return {
    sessionId: String(data.sessionId),
    state: WorldStateSchema.parse(data.state), // never trust a response blindly
    messages: Array.isArray(data.messages) ? data.messages : [],
  };
}

// Start a fresh game of this world and remember it.
export async function startNewSession(worldId: string): Promise<LoadedSession> {
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ worldId }),
  });
  const session = await readSession(res);
  writeSavedId(worldId, session.sessionId);
  return session;
}

// Requests still in flight, per world. In development React runs effects
// twice; without this, both runs would start a game, and localStorage could
// keep the one the screen is NOT using (so a refresh "restarts" the game).
// Now the second call simply gets the first call's promise.
const pending = new Map<string, Promise<LoadedSession>>();

// Continue the saved game of this world, or start one if there is none
// (or the saved one no longer exists).
export function loadOrStartSession(worldId: string): Promise<LoadedSession> {
  const inFlight = pending.get(worldId);
  if (inFlight) return inFlight;
  const request = loadOrStart(worldId).finally(() => pending.delete(worldId));
  pending.set(worldId, request);
  return request;
}

async function loadOrStart(worldId: string): Promise<LoadedSession> {
  const savedId = readSavedId(worldId);
  if (savedId) {
    const res = await fetch(`/api/session?id=${encodeURIComponent(savedId)}`);
    if (res.ok) return readSession(res);
    if (res.status !== 404 && res.status !== 400) await readSession(res); // throws the server's error
  }
  return startNewSession(worldId);
}
