-- Which team won each game, for the Mafia game history.
ALTER TABLE public.mafia_results ADD COLUMN IF NOT EXISTS winner text CHECK (winner IN ('mafia', 'town'));
