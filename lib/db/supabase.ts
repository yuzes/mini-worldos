// Importing this file from a Client Component fails the build: the secret
// key can never end up in browser code by accident.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}: set it in .env.local (local) or in Vercel (deployed)`);
  return value;
}

let client: SupabaseClient | null = null;

// The server's database client, created on first use (so `next build` works
// even where the variables are not set). Uses the secret key, which bypasses
// Row Level Security: only server code may call this.
export function db(): SupabaseClient {
  if (!client) {
    client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
      // No user logins here: nothing to store or refresh.
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
