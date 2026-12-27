-- Krikbuzz Live Initial Schema

-- 1. Profiles (extends auth.users with server-enforced role & leaderboard points)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  total_points integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Matches
CREATE TABLE IF NOT EXISTS public.matches (
  id text PRIMARY KEY,
  title text NOT NULL,
  team_batting text NOT NULL,
  team_bowling text NOT NULL,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'paused', 'completed')),
  inning integer NOT NULL DEFAULT 1,
  total_overs integer NOT NULL DEFAULT 20,
  target_runs integer,
  current_seq integer NOT NULL DEFAULT 0,
  cycle_start_seq integer NOT NULL DEFAULT 1,
  sim_running boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Balls (monotonic seq per match)
CREATE TABLE IF NOT EXISTS public.balls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id text NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  seq integer NOT NULL,
  inning integer NOT NULL DEFAULT 1,
  over_num integer NOT NULL,
  ball_in_over integer NOT NULL,
  is_legal boolean NOT NULL DEFAULT true,
  runs_bat integer NOT NULL DEFAULT 0,
  extras integer NOT NULL DEFAULT 0,
  extra_type text CHECK (extra_type IN ('wide', 'noball', 'bye', 'legbye')),
  is_wicket boolean NOT NULL DEFAULT false,
  wicket_type text,
  batter text NOT NULL,
  bowler text NOT NULL,
  commentary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq
  ON public.balls (match_id, seq);

CREATE INDEX IF NOT EXISTS idx_balls_match_inning_over
  ON public.balls (match_id, inning, over_num);

-- 4. Predictions (one locked prediction per fan per upcoming over)
CREATE TABLE IF NOT EXISTS public.predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id text NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  inning integer NOT NULL,
  over_num integer NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('0-4', '5-8', '9-12', '13+')),
  actual_runs integer,
  points_awarded integer,
  locked_at timestamptz NOT NULL DEFAULT now(),
  scored_at timestamptz,
  UNIQUE (match_id, user_id, inning, over_num)
);

CREATE INDEX IF NOT EXISTS idx_predictions_lookup
  ON public.predictions (match_id, inning, over_num)
  WHERE scored_at IS NULL;

-- 5. Fan Chat Messages
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id text NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  username text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_match_created
  ON public.chat_messages (match_id, created_at DESC);

-- Enable Row Level Security on all public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.balls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Profiles: readable by anyone for leaderboard display; users cannot self-escalate role
CREATE POLICY "Profiles are publicly readable"
  ON public.profiles FOR SELECT
  TO anon, authenticated
  USING (true);

-- Matches: publicly readable
CREATE POLICY "Matches are publicly readable"
  ON public.matches FOR SELECT
  TO anon, authenticated
  USING (true);

-- Balls: publicly readable
CREATE POLICY "Balls are publicly readable"
  ON public.balls FOR SELECT
  TO anon, authenticated
  USING (true);

-- Predictions: users can read their own predictions, and anyone can read scored predictions
CREATE POLICY "Users can read own or scored predictions"
  ON public.predictions FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id OR scored_at IS NOT NULL);

-- Chat messages: publicly readable
CREATE POLICY "Chat messages are publicly readable"
  ON public.chat_messages FOR SELECT
  TO anon, authenticated
  USING (true);

-- Seed default demo match
INSERT INTO public.matches (id, title, team_batting, team_bowling, status, inning, total_overs, current_seq, cycle_start_seq, sim_running)
VALUES ('demo', 'IND vs AUS - Live T20 Showcase', 'IND', 'AUS', 'live', 1, 20, 0, 1, true)
ON CONFLICT (id) DO NOTHING;
