// Supabase Edge Function: send-invite-push
// Verifies sender JWT, saves room_invites record (enforcing 30s rate limit),
// and dispatches Web Push (VAPID) + optional Android FCM HTTP v1 notifications.
//
// Required Edge Function Secrets:
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (auto-provided)
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (e.g. mailto:admin@example.com)
// Optional Secret for Android APK Push:
//   FCM_SERVICE_ACCOUNT_JSON (Firebase service account JSON string)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface InviteRequestBody {
  roomCode: string;
  receiverId: string;
  senderName?: string;
}

interface PushSubRow {
  id: string;
  platform: 'web' | 'android';
  web_subscription: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  } | null;
  fcm_token: string | null;
}

function base64UrlEncode(input: Uint8Array): string {
  let str = '';
  for (let i = 0; i < input.length; i++) str += String.fromCharCode(input[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getFcmAccessToken(serviceAccountJson: string): Promise<{ token: string; projectId: string } | null> {
  try {
    const sa = JSON.parse(serviceAccountJson) as {
      project_id: string;
      client_email: string;
      private_key: string;
    };
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
    const claim = base64UrlEncode(
      new TextEncoder().encode(
        JSON.stringify({
          iss: sa.client_email,
          scope: 'https://www.googleapis.com/auth/firebase.messaging',
          aud: 'https://oauth2.googleapis.com/token',
          iat: now,
          exp: now + 3600,
        })
      )
    );

    const pemBody = sa.private_key
      .replace(/-----BEGIN PRIVATE KEY-----/, '')
      .replace(/-----END PRIVATE KEY-----/, '')
      .replace(/\s+/g, '');
    const keyDer = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey(
      'pkcs8',
      keyDer.buffer,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      new TextEncoder().encode(`${header}.${claim}`)
    );
    const jwt = `${header}.${claim}.${base64UrlEncode(new Uint8Array(sigBuf))}`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
    });
    if (!tokenRes.ok) return null;
    const json = (await tokenRes.json()) as { access_token?: string };
    if (!json.access_token) return null;
    return { token: json.access_token, projectId: sa.project_id };
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // 1. Verify sender identity via JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as InviteRequestBody;
    const roomCode = (body.roomCode ?? '').replace(/\D/g, '').slice(0, 4);
    const receiverId = body.receiverId;
    if (roomCode.length !== 4 || !receiverId || receiverId === user.id) {
      return new Response(JSON.stringify({ error: 'بيانات الدعوة غير صالحة' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const senderName = (body.senderName ?? '').trim().slice(0, 24) || 'صديقك';

    // 1.5 Verify sender is allowed to invite receiver (accepted friend or recent player)
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const [{ data: friendRel }, { data: recentRel }] = await Promise.all([
      adminClient
        .from('friendships')
        .select('status')
        .or(
          `and(user_id.eq.${user.id},friend_id.eq.${receiverId}),and(user_id.eq.${receiverId},friend_id.eq.${user.id})`
        )
        .limit(1),
      adminClient
        .from('recent_players')
        .select('peer_profile_id')
        .eq('user_id', user.id)
        .eq('peer_profile_id', receiverId)
        .limit(1),
    ]);
    const isBlocked = Boolean(friendRel?.some((r) => r.status === 'blocked'));
    const isAcceptedFriend = Boolean(friendRel?.some((r) => r.status === 'accepted'));
    const isRecentPeer = Boolean(recentRel && recentRel.length > 0);
    if (isBlocked || (!isAcceptedFriend && !isRecentPeer)) {
      return new Response(
        JSON.stringify({ error: 'يمكنك دعوة الأصدقاء أو من لعبت معهم مؤخراً فقط' }),
        {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // 2. Insert invite using userClient (enforces RLS + 30s rate limit trigger)
    const { data: invite, error: inviteErr } = await userClient
      .from('room_invites')
      .insert({
        room_code: roomCode,
        sender_id: user.id,
        receiver_id: receiverId,
        sender_name: senderName,
        status: 'pending',
      })
      .select()
      .single();

    if (inviteErr) {
      const isRateLimit = inviteErr.message?.includes('RATE_LIMIT');
      return new Response(
        JSON.stringify({
          error: isRateLimit
            ? 'يرجى الانتظار 30 ثانية قبل إرسال دعوة أخرى لهذا اللاعب'
            : inviteErr.message,
        }),
        {
          status: isRateLimit ? 429 : 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // 3. Fetch receiver's push subscriptions via service role
    const { data: subs } = await adminClient
      .from('push_subscriptions')
      .select('id, platform, web_subscription, fcm_token')
      .eq('user_id', receiverId);

    const pushTitle = 'دعوة لليلة المافيا';
    const pushBody = `${senderName} يدعوك للغرفة ${roomCode}`;
    const targetUrl = `?room=${roomCode}&autoJoin=1`;

    let webSent = 0;
    let fcmSent = 0;
    const staleIds: string[] = [];

    const vapidPub = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPriv = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSub = Deno.env.get('VAPID_SUBJECT') || 'mailto:laylat-almafia@opensource.local';

    if (vapidPub && vapidPriv && subs && subs.length > 0) {
      webpush.setVapidDetails(vapidSub, vapidPub, vapidPriv);
      const webSubs = (subs as PushSubRow[]).filter(
        (s) => s.platform === 'web' && s.web_subscription?.endpoint
      );
      await Promise.all(
        webSubs.map(async (sub) => {
          try {
            await webpush.sendNotification(
              sub.web_subscription!,
              JSON.stringify({
                title: pushTitle,
                body: pushBody,
                roomCode,
                url: targetUrl,
              })
            );
            webSent += 1;
          } catch (err: unknown) {
            const status = (err as { statusCode?: number })?.statusCode;
            if (status === 404 || status === 410) {
              staleIds.push(sub.id);
            }
          }
        })
      );
    }

    // Optional Android FCM HTTP v1 API push
    const fcmSaJson = Deno.env.get('FCM_SERVICE_ACCOUNT_JSON');
    const fcmStatuses: number[] = [];
    if (fcmSaJson && subs && subs.length > 0) {
      const fcmSubs = (subs as PushSubRow[]).filter(
        (s) => s.platform === 'android' && s.fcm_token
      );
      if (fcmSubs.length > 0) {
        const fcmAuth = await getFcmAccessToken(fcmSaJson);
        if (fcmAuth) {
          await Promise.all(
            fcmSubs.map(async (sub) => {
              try {
                const fcmRes = await fetch(
                  `https://fcm.googleapis.com/v1/projects/${fcmAuth.projectId}/messages:send`,
                  {
                    method: 'POST',
                    headers: {
                      Authorization: `Bearer ${fcmAuth.token}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      message: {
                        token: sub.fcm_token,
                        notification: { title: pushTitle, body: pushBody },
                        data: { roomCode, autoJoin: '1', url: targetUrl },
                        android: {
                          priority: 'HIGH',
                          notification: {
                            channel_id: 'laylat_almafia_invites',
                            sound: 'default',
                          },
                        },
                      },
                    }),
                  }
                );
                fcmStatuses.push(fcmRes.status);
                if (fcmRes.ok) {
                  fcmSent += 1;
                } else if (fcmRes.status === 404 || fcmRes.status === 410) {
                  staleIds.push(sub.id);
                }
              } catch {
                fcmStatuses.push(0);
              }
            })
          );
        }
      }
    }

    if (staleIds.length > 0) {
      await adminClient.from('push_subscriptions').delete().in('id', staleIds);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        invite,
        pushed: { web: webSent, android: fcmSent, fcmStatuses },
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
