import { z } from "zod";
import { getWorld } from "@/lib/worlds";
import { createSession, getRecentTurns, getSession } from "@/lib/db/sessions";
import { turnsToMessages } from "@/lib/game/history";
import { ACCESS_DENIED, requestHasAccess } from "@/lib/access";
import { checkLimits } from "@/lib/db/limits";

const MAX_RESTORED_TURNS = 200; // chat shown after a refresh

function log(event: string, data: Record<string, unknown>) {
  console.log(JSON.stringify({ event, ...data }));
}

function unavailable(error: unknown) {
  log("session_error", { message: error instanceof Error ? error.message : String(error) });
  return Response.json({ error: "Saved games are unavailable right now." }, { status: 503 });
}

// POST /api/session  { worldId }  -> start a new game of that world.
export async function POST(req: Request) {
  if (!(await requestHasAccess(req))) return Response.json(ACCESS_DENIED, { status: 401 });
  const parsed = z.object({ worldId: z.string().max(100) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const world = getWorld(parsed.data.worldId);
  if (!world) return Response.json({ error: "Unknown world" }, { status: 404 });

  try {
    const blocked = await checkLimits("session");
    if (blocked) return Response.json({ error: blocked }, { status: 429 });
    const session = await createSession(world.id, world.initialState);
    return Response.json({ sessionId: session.id, state: session.state, messages: [] });
  } catch (error) {
    return unavailable(error);
  }
}

// GET /api/session?id=...  -> load a saved game: its state and its chat.
export async function GET(req: Request) {
  if (!(await requestHasAccess(req))) return Response.json(ACCESS_DENIED, { status: 401 });
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get("id"));
  if (!id.success) return Response.json({ error: "Invalid id" }, { status: 400 });

  try {
    const session = await getSession(id.data);
    if (!session) return Response.json({ error: "Saved game not found" }, { status: 404 });
    const turns = await getRecentTurns(session.id, MAX_RESTORED_TURNS);
    return Response.json({
      sessionId: session.id,
      worldId: session.worldId,
      state: session.state,
      messages: turnsToMessages(turns),
    });
  } catch (error) {
    return unavailable(error);
  }
}
