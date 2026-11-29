// Checks that the database is reachable and the schema and grants are right.
// Run: npm run db:check   (reads .env.local; never prints the key)
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  process.exit(1);
}
console.log(`Project: ${new URL(url).host}`);
console.log(`Key type: ${key.startsWith("sb_secret_") ? "secret key (correct)" : "NOT a sb_secret_ key: check which key you copied"}`);

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let ok = true;
const report = (label, error) => {
  console.log(`${error ? "FAIL" : "ok  "}  ${label}${error ? `: ${error.message}` : ""}`);
  if (error) ok = false;
};

// 1. Each table exists and can be read.
for (const table of ["sessions", "turns", "eval_runs"]) {
  const { error } = await db.from(table).select("*", { count: "exact", head: true });
  report(`read ${table}`, error);
}

// 2. Write path: a session, a turn that references it, then clean up.
//    Deleting the session also deletes the turn (on delete cascade).
const { data: session, error: e1 } = await db
  .from("sessions")
  .insert({ world_id: "db-check", state: { check: true } })
  .select("id")
  .single();
report("insert into sessions", e1);
if (session) {
  const { error: e2 } = await db.from("turns").insert({
    session_id: session.id,
    turn_number: 1,
    player_text: "check",
    narration: "check",
    outcome: "check",
    status: "applied",
    state_after: {},
    attempts: 1,
    model: "check",
  });
  report("insert into turns (foreign key, identity id)", e2);
  const { error: e3 } = await db.from("sessions").delete().eq("id", session.id);
  report("delete session (cascades to its turns)", e3);
}

console.log(ok ? "\nAll good: the app can use the database." : "\nSomething failed: paste this output to Claude.");
process.exit(ok ? 0 : 1);
