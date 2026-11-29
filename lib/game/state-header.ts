import { WorldStateSchema, type WorldState } from "./state";

// The new state travels to the browser in a response header. The referee runs
// before the narration starts, so the state is known before the first word
// streams, and the text stream itself stays plain prose.
//
// HTTP headers must be ASCII, so the JSON is percent-encoded
// (encodeURIComponent). Shared by the server (encode) and the browser (decode).

export const STATE_HEADER = "X-Game-State";

export function encodeStateHeader(state: WorldState): string {
  return encodeURIComponent(JSON.stringify(state));
}

// Returns null if the header is missing or not a valid state, so the caller
// can keep the old state instead of showing garbage.
export function decodeStateHeader(value: string | null): WorldState | null {
  if (!value) return null;
  try {
    const parsed = WorldStateSchema.safeParse(JSON.parse(decodeURIComponent(value)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null; // bad percent-encoding or bad JSON
  }
}
