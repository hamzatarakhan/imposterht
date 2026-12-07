-- Helper functions to check room capacity without recursive RLS evaluation
CREATE OR REPLACE FUNCTION public.count_room_players(p_room_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer
  FROM public.room_players
  WHERE room_id = p_room_id;
$$;

CREATE OR REPLACE FUNCTION public.count_guessing_room_players(p_room_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer
  FROM public.guessing_players
  WHERE room_id = p_room_id;
$$;

REVOKE EXECUTE ON FUNCTION public.count_room_players(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_room_players(uuid) TO anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.count_guessing_room_players(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_guessing_room_players(uuid) TO anon, authenticated, service_role;

-- 1. public.guessing_rooms
DROP POLICY IF EXISTS "Allow insert guessing_rooms" ON public.guessing_rooms;
DROP POLICY IF EXISTS "Allow read guessing_rooms" ON public.guessing_rooms;

CREATE POLICY "Create waiting guessing room"
ON public.guessing_rooms
FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'waiting'
  AND host_id IS NOT NULL
  AND code ~ '^[A-Z0-9]{6}$'
  AND total_rounds BETWEEN 1 AND 20
  AND current_round = 1
  AND turn_time BETWEEN 10 AND 300
  AND player1_word IS NULL
  AND player2_word IS NULL
  AND round_winner_id IS NULL
);

CREATE POLICY "Read active guessing rooms"
ON public.guessing_rooms
FOR SELECT
TO anon, authenticated
USING (
  status IN ('waiting', 'playing', 'round_result', 'finished')
  AND updated_at > now() - interval '24 hours'
);

-- 2. public.guessing_players
DROP POLICY IF EXISTS "Allow insert guessing_players" ON public.guessing_players;
DROP POLICY IF EXISTS "Allow read guessing_players" ON public.guessing_players;

CREATE POLICY "Join waiting guessing room"
ON public.guessing_players
FOR INSERT
TO anon, authenticated
WITH CHECK (
  wins = 0
  AND char_length(trim(name)) BETWEEN 1 AND 50
  AND char_length(avatar) <= 10
  AND EXISTS (
    SELECT 1
    FROM public.guessing_rooms gr
    WHERE gr.id = guessing_players.room_id
      AND gr.status = 'waiting'
      AND (
        (guessing_players.is_host = true AND gr.host_id = guessing_players.player_id)
        OR (guessing_players.is_host = false AND gr.host_id <> guessing_players.player_id)
      )
  )
  AND public.count_guessing_room_players(guessing_players.room_id) < 2
);

CREATE POLICY "Read players of active guessing rooms"
ON public.guessing_players
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.guessing_rooms gr
    WHERE gr.id = guessing_players.room_id
      AND gr.updated_at > now() - interval '24 hours'
  )
);

-- 3. public.countries_rooms
DROP POLICY IF EXISTS "Allow insert countries_rooms" ON public.countries_rooms;
DROP POLICY IF EXISTS "Allow read countries_rooms" ON public.countries_rooms;

CREATE POLICY "Create active countries room"
ON public.countries_rooms
FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'playing'
  AND host_id IS NOT NULL
  AND code ~ '^[A-Z0-9]{6}$'
);

CREATE POLICY "Read active countries rooms"
ON public.countries_rooms
FOR SELECT
TO anon, authenticated
USING (
  status = 'playing'
  AND updated_at > now() - interval '24 hours'
);

-- 4. public.countries_players (inserts handled exclusively via SECURITY DEFINER host RPC)
DROP POLICY IF EXISTS "Allow insert countries_players" ON public.countries_players;
DROP POLICY IF EXISTS "Allow read countries_players" ON public.countries_players;

CREATE POLICY "Read players of active countries rooms"
ON public.countries_players
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.countries_rooms cr
    WHERE cr.id = countries_players.room_id
      AND cr.status = 'playing'
      AND cr.updated_at > now() - interval '24 hours'
  )
);

-- 5. public.countries_burned (inserts handled exclusively via SECURITY DEFINER host RPC)
DROP POLICY IF EXISTS "Allow insert countries_burned" ON public.countries_burned;
DROP POLICY IF EXISTS "Allow read countries_burned" ON public.countries_burned;

CREATE POLICY "Read burned countries of active rooms"
ON public.countries_burned
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.countries_rooms cr
    WHERE cr.id = countries_burned.room_id
      AND cr.status = 'playing'
      AND cr.updated_at > now() - interval '24 hours'
  )
);

-- 6. public.room_players
DROP POLICY IF EXISTS "Anyone can join room" ON public.room_players;
DROP POLICY IF EXISTS "Players readable via view" ON public.room_players;

CREATE POLICY "Join waiting imposter room"
ON public.room_players
FOR INSERT
TO anon, authenticated
WITH CHECK (
  is_imposter = false
  AND has_seen_role = false
  AND votes = 0
  AND voted_for IS NULL
  AND score = 0
  AND char_length(trim(name)) BETWEEN 1 AND 50
  AND char_length(avatar) <= 10
  AND EXISTS (
    SELECT 1
    FROM public.rooms r
    WHERE r.id = room_players.room_id
      AND r.status = 'waiting'
      AND (
        (room_players.is_host = true AND r.host_id = room_players.player_id)
        OR room_players.is_host = false
      )
      AND public.count_room_players(r.id) < r.player_count
  )
);

CREATE POLICY "Read players of active imposter rooms"
ON public.room_players
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.rooms r
    WHERE r.id = room_players.room_id
      AND r.updated_at > now() - interval '24 hours'
  )
);

-- 7. public.mafia_results
DROP POLICY IF EXISTS "Anyone can add mafia results" ON public.mafia_results;
DROP POLICY IF EXISTS "Anyone can read mafia results" ON public.mafia_results;

CREATE POLICY "Add valid mafia result"
ON public.mafia_results
FOR INSERT
TO anon, authenticated
WITH CHECK (
  char_length(trim(group_name)) BETWEEN 1 AND 40
  AND char_length(trim(player_name)) BETWEEN 1 AND 20
  AND (winner IS NULL OR winner IN ('mafia', 'town'))
);

CREATE POLICY "Read recent mafia results"
ON public.mafia_results
FOR SELECT
TO anon, authenticated
USING (
  char_length(trim(group_name)) BETWEEN 1 AND 40
  AND created_at >= now() - interval '365 days'
);