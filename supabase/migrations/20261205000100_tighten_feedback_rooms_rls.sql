-- 1. public.app_feedback
DROP POLICY IF EXISTS "Anyone can insert feedback" ON public.app_feedback;

CREATE POLICY "Submit valid app feedback"
ON public.app_feedback
FOR INSERT
TO anon, authenticated
WITH CHECK (
  rating IN ('amazing', 'more_amazing', 'khoz3boli', 'salat_nabi', 'needs_improvement')
  AND (
    (rating = 'needs_improvement' AND improvement_text IS NOT NULL AND char_length(trim(improvement_text)) BETWEEN 1 AND 1000)
    OR (rating <> 'needs_improvement' AND (improvement_text IS NULL OR char_length(trim(improvement_text)) BETWEEN 1 AND 1000))
  )
  AND (submitter_name IS NULL OR char_length(trim(submitter_name)) BETWEEN 1 AND 100)
  AND (app_version IS NULL OR char_length(app_version) <= 50)
  AND (rounds_completed IS NULL OR (rounds_completed >= 0 AND rounds_completed <= 100000))
);

-- 2. public.rooms
DROP POLICY IF EXISTS "Anyone can create rooms" ON public.rooms;
DROP POLICY IF EXISTS "Rooms readable via view" ON public.rooms;

CREATE POLICY "Create waiting imposter room"
ON public.rooms
FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'waiting'
  AND host_id IS NOT NULL
  AND code ~ '^[A-Z0-9]{6}$'
  AND player_count BETWEEN 3 AND 20
  AND imposter_count >= 1
  AND imposter_count < player_count
  AND discussion_time BETWEEN 10 AND 600
  AND char_length(trim(category)) BETWEEN 1 AND 50
  AND (categories IS NULL OR char_length(categories) <= 1000)
  AND current_player_index = 0
  AND secret_word IS NULL
  AND winner IS NULL
  AND timer_started_at IS NULL
  AND timer_remaining IS NULL
  AND (word_guess_status IS NULL OR word_guess_status = 'none')
  AND word_guessed IS NULL
  AND word_guess_options IS NULL
);

CREATE POLICY "Read active imposter rooms"
ON public.rooms
FOR SELECT
TO anon, authenticated
USING (
  status IN ('waiting', 'playing', 'voting', 'finished')
  AND updated_at > now() - interval '24 hours'
);