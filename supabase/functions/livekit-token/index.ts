import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Base64url encode
function base64url(data: Uint8Array): string {
  return btoa(String.fromCharCode(...data))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function strToBase64url(str: string): string {
  return base64url(new TextEncoder().encode(str));
}

async function createLiveKitToken(
  apiKey: string,
  apiSecret: string,
  roomName: string,
  participantName: string,
  participantIdentity: string
): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);

  const payload = {
    iss: apiKey,
    sub: participantIdentity,
    name: participantName,
    nbf: now,
    exp: now + 3600, // 1 hour
    iat: now,
    video: {
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    },
  };

  const encodedHeader = strToBase64url(JSON.stringify(header));
  const encodedPayload = strToBase64url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(apiSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  );

  const encodedSignature = base64url(new Uint8Array(signature));
  return `${signingInput}.${encodedSignature}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { roomId, playerId, playerSecret } = await req.json();

    if (
      typeof roomId !== 'string' || !UUID.test(roomId) ||
      typeof playerId !== 'string' || !UUID.test(playerId) ||
      typeof playerSecret !== 'string' || playerSecret.length < 32 || playerSecret.length > 128
    ) {
      return new Response(
        JSON.stringify({ error: 'Missing or invalid roomId, playerId, or playerSecret' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Only someone who is in the room right now, and holds that player's private key, gets a voice token.
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: verified } = await supabase.rpc('verify_player_secret', { p_player_id: playerId, p_secret: playerSecret });
    const [imposter, guessing] = verified
      ? await Promise.all([
          supabase.from('room_players').select('name').eq('room_id', roomId).eq('player_id', playerId).maybeSingle(),
          supabase.from('guessing_players').select('name').eq('room_id', roomId).eq('player_id', playerId).maybeSingle(),
        ])
      : [{ data: null }, { data: null }];
    const member = imposter.data ?? guessing.data;
    if (!member) {
      return new Response(
        JSON.stringify({ error: 'Not a player in this room' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const playerName = String(member.name).slice(0, 50);

    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');
    const livekitUrl = Deno.env.get('LIVEKIT_URL');

    if (!apiKey || !apiSecret || !livekitUrl) {
      return new Response(
        JSON.stringify({ error: 'LiveKit not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = await createLiveKitToken(
      apiKey,
      apiSecret,
      `room-${roomId}`,
      playerName,
      playerId
    );

    return new Response(
      JSON.stringify({ token, url: livekitUrl }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('LiveKit token error:', err);
    return new Response(
      JSON.stringify({ error: 'Failed to generate token' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
