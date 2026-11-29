import "server-only";
import { db } from "./supabase";

// Spending guard for the public demo. Even if the access code leaks, the
// worst case is the budget below. Limits can be changed in Vercel without a
// code change. Days are UTC days.

function limit(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

type UsageRow = { total_cost: number | string | null; turns_today: number | string; sessions_today: number | string };

// Returns a message for the player if this action is over a limit, else null.
// Throws if usage cannot be read: callers then refuse the action (fail closed),
// since an unknown spend is not a safe spend.
export async function checkLimits(kind: "turn" | "session"): Promise<string | null> {
  const { data, error } = await db().rpc("usage_totals");
  if (error) throw new Error(`usage_totals: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as UsageRow | undefined;
  const totalCost = Number(row?.total_cost ?? 0);
  const turnsToday = Number(row?.turns_today ?? 0);
  const sessionsToday = Number(row?.sessions_today ?? 0);

  if (totalCost >= limit("SPEND_LIMIT_USD", 20)) {
    return "This demo has used up its budget. Thanks for playing! / 试玩额度已经用完了，感谢试玩！";
  }
  if (kind === "turn" && turnsToday >= limit("DAILY_TURN_LIMIT", 300)) {
    return "Today's turns are used up. Please come back tomorrow. / 今天的回合数已经用完，请明天再来。";
  }
  if (kind === "session" && sessionsToday >= limit("DAILY_SESSION_LIMIT", 100)) {
    return "No new games can start today. Please come back tomorrow. / 今天不能再开新游戏了，请明天再来。";
  }
  return null;
}
