-- Host removes a player from the lobby (e.g. a stale name left by a refresh).
CREATE OR REPLACE FUNCTION public.kick_player_secure(p_room_id uuid, p_host_player_id uuid, p_target_player_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM room_players WHERE room_id = p_room_id AND player_id = p_host_player_id AND is_host) THEN
    RETURN false;
  END IF;
  DELETE FROM room_players WHERE room_id = p_room_id AND player_id = p_target_player_id AND NOT is_host;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE rooms SET updated_at = now() WHERE id = p_room_id;
  RETURN true;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.kick_player_secure(uuid, uuid, uuid) TO anon, authenticated;
