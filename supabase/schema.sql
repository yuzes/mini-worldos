-- Mini WorldOS database schema. Run once in the Supabase SQL Editor.
-- Only the server touches the database, with the secret key (service_role).
-- No grants to anon/authenticated: the publishable key can read nothing.

-- ---------------------------------------------------------------------------
-- sessions: one playthrough of one world. From step 2.10 on, `state` here is
-- the source of truth; the browser no longer sends the state.
-- ---------------------------------------------------------------------------
create table public.sessions (
  id          uuid primary key default gen_random_uuid(),
  world_id    text not null,
  state       jsonb not null,                -- current WorldState
  summary     text not null default '',      -- compressed memory of older turns
  summary_through integer not null default 0, -- turns 1..N are folded into summary
  turn_count  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- turns: one row per player action. Holds the story (to restore the chat on
-- refresh) and the numbers (tokens, latency, cost) for the README and evals.
-- ---------------------------------------------------------------------------
create table public.turns (
  id                       bigint generated always as identity primary key,
  session_id               uuid not null references public.sessions (id) on delete cascade,
  turn_number              integer not null,
  player_text              text not null,
  narration                text not null,
  -- referee
  outcome                  text not null,
  status                   text not null check (status in ('applied', 'rejected', 'invalid')),
  change                   jsonb,                -- the applied StateChange, null if none
  state_after              jsonb not null,
  attempts                 smallint not null,
  -- numbers
  model                    text not null,
  referee_ms               integer,
  referee_input_tokens     integer,
  referee_output_tokens    integer,
  narration_first_chunk_ms integer,
  narration_ms             integer,
  narration_input_tokens   integer,
  narration_output_tokens  integer,
  cost_usd                 numeric(10, 6),
  created_at               timestamptz not null default now(),
  unique (session_id, turn_number)          -- also gives the index for loading a session
);

-- ---------------------------------------------------------------------------
-- eval_runs: one row per eval case per run (stage 3).
-- ---------------------------------------------------------------------------
create table public.eval_runs (
  id              bigint generated always as identity primary key,
  run_id          text not null,               -- groups the cases of one run
  case_id         text not null,
  model           text not null,
  prompt_version  text not null,
  format_ok       boolean,
  judge_score     smallint check (judge_score between 1 and 5),
  judge_notes     text,
  latency_ms      integer,
  cost_usd        numeric(10, 6),
  details         jsonb,                       -- anything else worth keeping
  created_at      timestamptz not null default now()
);

-- Row Level Security on, no policies: default deny for every key except the
-- secret key, which bypasses RLS. (The project already turns RLS on for new
-- tables; saying it here keeps the file correct on any project.)
alter table public.sessions  enable row level security;
alter table public.turns     enable row level security;
alter table public.eval_runs enable row level security;

-- New tables are not exposed to the Data API until granted. Grant only the
-- server's role.
grant select, insert, update, delete on public.sessions, public.turns, public.eval_runs to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Usage totals for the spending guard (lib/db/limits.ts). Days are UTC.
-- Functions in the public schema are callable by everyone by default:
-- revoke that, and allow only the server's role.
-- ---------------------------------------------------------------------------
create or replace function public.usage_totals()
returns table (total_cost numeric, turns_today bigint, sessions_today bigint)
language sql
stable
set search_path = ''
as $$
  select
    coalesce((select sum(t.cost_usd) from public.turns t), 0),
    (select count(*) from public.turns t where t.created_at >= date_trunc('day', now())),
    (select count(*) from public.sessions s where s.created_at >= date_trunc('day', now()));
$$;

revoke execute on function public.usage_totals() from public, anon, authenticated;
grant execute on function public.usage_totals() to service_role;
