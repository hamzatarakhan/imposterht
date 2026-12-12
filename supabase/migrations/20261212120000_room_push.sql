-- "The room is open" notifications. Only the room-push edge function (service role) touches these tables.
-- group_key is a random id that travels inside the room, so only people who have been in a room with the group know it.
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  group_key uuid NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_key, endpoint)
);
CREATE INDEX IF NOT EXISTS push_subscriptions_endpoint_idx ON public.push_subscriptions (endpoint);
-- Last alert per group, so nobody can spam it.
CREATE TABLE IF NOT EXISTS public.push_calls (
  group_key uuid PRIMARY KEY,
  last_sent timestamptz NOT NULL DEFAULT now()
);
-- The app's push signing keys: one row, created by the function on first use.
CREATE TABLE IF NOT EXISTS public.push_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  public_key text NOT NULL,
  private_key text NOT NULL
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions, public.push_calls, public.push_config FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.push_subscriptions, public.push_calls, public.push_config TO service_role;
