import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

export interface SocialProfile {
  id: string;
  display_name: string;
  friend_code: string;
  last_seen_at: string;
}

export interface FriendEntry {
  friendshipId: string;
  profileId: string;
  displayName: string;
  friendCode: string;
  status: 'pending' | 'accepted' | 'blocked';
  direction: 'incoming' | 'outgoing' | 'accepted';
}

export interface RecentPlayerEntry {
  profileId: string;
  displayName: string;
  friendCode: string;
  lastPlayedAt: string;
}

export interface IncomingRoomInvite {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  expiresAt: string;
}

export const INVITE_COOLDOWN_MS = 30_000;
export const ROOM_DISPLAY_NAME_KEY = 'laylat_almafia_display_name_v1';
const inviteCooldownMap = new Map<string, number>();

export function isPlaceholderDisplayName(name?: string | null): boolean {
  const clean = (name ?? '').trim();
  return !clean || clean === 'لاعب' || clean === 'المضيف';
}

export function loadSavedDisplayName(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return (localStorage.getItem(ROOM_DISPLAY_NAME_KEY) ?? '').trim().slice(0, 24);
  } catch {
    return '';
  }
}

export function saveSavedDisplayName(name: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const clean = name.trim().slice(0, 24);
    if (!clean || isPlaceholderDisplayName(clean)) return;
    localStorage.setItem(ROOM_DISPLAY_NAME_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

/**
 * Prioritizes a friend's live in-room session name when they are already in the room
 * (especially if their stored Supabase profile name is still the default "لاعب").
 */
export function resolveFriendDisplayName(
  storedName: string,
  liveRoomName?: string | null
): string {
  const live = (liveRoomName ?? '').trim();
  if (live && !isPlaceholderDisplayName(live)) {
    return live;
  }
  return storedName.trim() || 'لاعب';
}

let cachedClient: SupabaseClient | null = null;

function getEnvConfig(): { url: string; anonKey: string } | null {
  const url = (import.meta.env?.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function isSocialConfigured(): boolean {
  return getEnvConfig() !== null;
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getEnvConfig();
  if (!cfg) return null;
  if (!cachedClient) {
    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

/**
 * Pure URL parser for `?room=XXXX&autoJoin=1` and `?room=XXXX&tv=1` links
 * (shared by App, RoomScreen, Push click & tests).
 */
export function parseRoomUrlParams(search: string): {
  roomCode: string;
  autoJoin: boolean;
  tvMode: boolean;
} {
  try {
    const params = new URLSearchParams(search);
    const roomCode = (params.get('room') ?? '').replace(/\D/g, '').slice(0, 4);
    const autoJoin =
      roomCode.length === 4 &&
      (params.get('autoJoin') === '1' || params.get('autoJoin') === 'true');
    const tvMode =
      roomCode.length === 4 &&
      (params.get('tv') === '1' || params.get('tv') === 'true');
    return { roomCode: roomCode.length === 4 ? roomCode : '', autoJoin, tvMode };
  } catch {
    return { roomCode: '', autoJoin: false, tvMode: false };
  }
}

/**
 * Client-side 30s rate-limit helpers (mirrors DB trigger `enforce_room_invite_rate_limit`).
 */
export function getInviteCooldownRemainingSec(
  receiverId: string,
  nowMs = Date.now()
): number {
  const lastTs = inviteCooldownMap.get(receiverId);
  if (!lastTs) return 0;
  const diff = INVITE_COOLDOWN_MS - (nowMs - lastTs);
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export function recordInviteCooldown(receiverId: string, nowMs = Date.now()): void {
  inviteCooldownMap.set(receiverId, nowMs);
}

export function clearInviteCooldowns(): void {
  inviteCooldownMap.clear();
}

/**
 * Silently signs in anonymously via Supabase Auth (no email/password UI) and returns user profile.
 * Returns null cleanly when offline or when Supabase env keys are not configured.
 */
export async function ensureSilentIdentity(
  preferredName?: string
): Promise<SocialProfile | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const preferredClean = (preferredName ?? '').trim().slice(0, 24);
  const localSaved = loadSavedDisplayName();
  const bestCandidate = !isPlaceholderDisplayName(preferredClean)
    ? preferredClean
    : !isPlaceholderDisplayName(localSaved)
    ? localSaved
    : '';

  try {
    let {
      data: { session },
    } = await client.auth.getSession();

    if (!session) {
      const signInRes = await client.auth.signInAnonymously({
        options: bestCandidate
          ? { data: { display_name: bestCandidate } }
          : undefined,
      });
      if (signInRes.error || !signInRes.data.session) return null;
      session = signInRes.data.session;
    }

    const userId = session.user.id;
    const { data: existing } = await client
      .from('profiles')
      .select('id, display_name, friend_code, last_seen_at')
      .eq('id', userId)
      .maybeSingle();

    if (existing) {
      const patch: Record<string, string> = { last_seen_at: new Date().toISOString() };
      if (bestCandidate && bestCandidate !== existing.display_name) {
        patch.display_name = bestCandidate;
      } else if (!bestCandidate && !isPlaceholderDisplayName(existing.display_name)) {
        saveSavedDisplayName(existing.display_name);
      }
      const { data: updated, error: updErr } = await client
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select('id, display_name, friend_code, last_seen_at')
        .single();
      if (updErr) {
        console.warn('[social] profile sync failed:', updErr.message);
      }
      return (updated as SocialProfile | null) ?? (existing as SocialProfile);
    }

    const { data: inserted } = await client
      .from('profiles')
      .insert({
        id: userId,
        display_name: bestCandidate || 'لاعب',
      })
      .select('id, display_name, friend_code, last_seen_at')
      .single();

    return (inserted as SocialProfile | null) ?? null;
  } catch {
    return null;
  }
}

export async function updateSocialDisplayName(
  profileId: string,
  name: string
): Promise<{ ok: boolean; displayName?: string; error?: string }> {
  const client = getSupabaseClient();
  const clean = name.trim().slice(0, 24);
  if (!clean || isPlaceholderDisplayName(clean)) {
    return { ok: false, error: 'empty_or_placeholder' };
  }
  saveSavedDisplayName(clean);
  if (!client || !profileId) return { ok: false, error: 'not_configured' };
  try {
    const { error } = await client
      .from('profiles')
      .update({ display_name: clean, last_seen_at: new Date().toISOString() })
      .eq('id', profileId);
    if (error) {
      console.warn('[social] updateSocialDisplayName error:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true, displayName: clean };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'network_error';
    return { ok: false, error: msg };
  }
}

export async function fetchFriendsAndRequests(profileId: string): Promise<{
  accepted: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
}> {
  const empty = { accepted: [], incoming: [], outgoing: [] };
  const client = getSupabaseClient();
  if (!client) return empty;

  try {
    const { data: rows, error } = await client
      .from('friendships')
      .select('id, user_id, friend_id, status')
      .or(`user_id.eq.${profileId},friend_id.eq.${profileId}`)
      .neq('status', 'blocked');

    if (error || !rows || rows.length === 0) return empty;

    const otherIds = Array.from(
      new Set(rows.map((r) => (r.user_id === profileId ? r.friend_id : r.user_id)))
    );

    const { data: profiles } = await client
      .from('profiles')
      .select('id, display_name, friend_code')
      .in('id', otherIds);

    const profileMap = new Map(
      (profiles ?? []).map((p) => [p.id as string, p as { id: string; display_name: string; friend_code: string }])
    );

    const accepted: FriendEntry[] = [];
    const incoming: FriendEntry[] = [];
    const outgoing: FriendEntry[] = [];

    for (const r of rows) {
      const otherId = r.user_id === profileId ? r.friend_id : r.user_id;
      const prof = profileMap.get(otherId);
      if (!prof) continue;
      if (r.status === 'accepted') {
        accepted.push({
          friendshipId: r.id,
          profileId: otherId,
          displayName: prof.display_name,
          friendCode: prof.friend_code,
          status: 'accepted',
          direction: 'accepted',
        });
      } else if (r.status === 'pending') {
        const isIncoming = r.friend_id === profileId;
        const entry: FriendEntry = {
          friendshipId: r.id,
          profileId: otherId,
          displayName: prof.display_name,
          friendCode: prof.friend_code,
          status: 'pending',
          direction: isIncoming ? 'incoming' : 'outgoing',
        };
        if (isIncoming) incoming.push(entry);
        else outgoing.push(entry);
      }
    }

    return { accepted, incoming, outgoing };
  } catch {
    return empty;
  }
}

export async function fetchRecentPlayers(
  profileId: string
): Promise<RecentPlayerEntry[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data: rows, error } = await client
      .from('recent_players')
      .select('peer_profile_id, last_played_at')
      .eq('user_id', profileId)
      .order('last_played_at', { ascending: false })
      .limit(15);

    if (error || !rows || rows.length === 0) return [];
    const peerIds = rows.map((r) => r.peer_profile_id as string);
    const { data: profiles } = await client
      .from('profiles')
      .select('id, display_name, friend_code')
      .in('id', peerIds);

    const map = new Map(
      (profiles ?? []).map((p) => [p.id as string, p as { id: string; display_name: string; friend_code: string }])
    );

    return rows
      .map((r) => {
        const prof = map.get(r.peer_profile_id as string);
        if (!prof) return null;
        return {
          profileId: prof.id,
          displayName: prof.display_name,
          friendCode: prof.friend_code,
          lastPlayedAt: r.last_played_at as string,
        };
      })
      .filter((x): x is RecentPlayerEntry => x !== null);
  } catch {
    return [];
  }
}

export async function recordRecentPlayers(
  myProfileId: string,
  peerProfileIds: string[]
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const uniquePeers = Array.from(new Set(peerProfileIds)).filter(
    (id) => Boolean(id) && id !== myProfileId
  );
  if (uniquePeers.length === 0) return;

  try {
    const nowIso = new Date().toISOString();
    await client.from('recent_players').upsert(
      uniquePeers.map((peerId) => ({
        user_id: myProfileId,
        peer_profile_id: peerId,
        last_played_at: nowIso,
      })),
      { onConflict: 'user_id,peer_profile_id' }
    );
  } catch {
    // ignore offline errors
  }
}

export async function sendFriendRequestByCode(
  myProfileId: string,
  rawCode: string
): Promise<{ ok: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, message: 'ميزة الأصدقاء تتطلب ضبط اتصال Supabase أولاً' };
  }
  const normalized = rawCode.trim().toUpperCase();
  if (!/^MAF-[A-Z0-9]{4}$/.test(normalized)) {
    return { ok: false, message: 'أدخل كود صديق صحيح مثل MAF-7K4P' };
  }

  try {
    const { data: rpcRows, error } = await client.rpc(
      'lookup_profile_by_friend_code',
      { p_code: normalized }
    );
    const target = Array.isArray(rpcRows)
      ? (rpcRows[0] as { id: string; display_name: string } | undefined)
      : (rpcRows as { id: string; display_name: string } | null);

    if (error || !target) {
      return { ok: false, message: 'لم يتم العثور على لاعب بهذا الكود' };
    }
    if (target.id === myProfileId) {
      return { ok: false, message: 'لا يمكنك إضافة نفسك كصديق' };
    }
    return sendFriendRequestById(myProfileId, target.id, target.display_name);
  } catch {
    return { ok: false, message: 'تعذّر إرسال الطلب — تحقق من الاتصال بالإنترنت' };
  }
}

export async function sendFriendRequestById(
  myProfileId: string,
  targetProfileId: string,
  targetName?: string
): Promise<{ ok: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, message: 'ميزة الأصدقاء غير مفعّلة حالياً' };
  }
  if (myProfileId === targetProfileId) {
    return { ok: false, message: 'لا يمكنك إضافة نفسك كصديق' };
  }
  try {
    const { error } = await client.from('friendships').insert({
      user_id: myProfileId,
      friend_id: targetProfileId,
      status: 'pending',
    });
    if (error) {
      if (error.code === '23505') {
        return { ok: false, message: 'يوجد طلب صداقة سابق أو أنتما أصدقاء بالفعل' };
      }
      return { ok: false, message: 'تعذّر إرسال طلب الصداقة' };
    }
    return {
      ok: true,
      message: targetName
        ? `تم إرسال طلب صداقة إلى ${targetName}`
        : 'تم إرسال طلب الصداقة بنجاح',
    };
  } catch {
    return { ok: false, message: 'تعذّر إرسال طلب الصداقة' };
  }
}

export async function respondToFriendRequest(
  friendshipId: string,
  accept: boolean
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    if (accept) {
      const { error } = await client
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friendshipId);
      return !error;
    }
    const { error } = await client
      .from('friendships')
      .delete()
      .eq('id', friendshipId);
    return !error;
  } catch {
    return false;
  }
}

export async function sendRoomInvite(params: {
  senderId: string;
  receiverId: string;
  roomCode: string;
  senderName: string;
}): Promise<{ ok: boolean; message: string; cooldownSec?: number }> {
  const remaining = getInviteCooldownRemainingSec(params.receiverId);
  if (remaining > 0) {
    return {
      ok: false,
      message: `يرجى الانتظار ${remaining} ثانية قبل إعادة الدعوة`,
      cooldownSec: remaining,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      message: 'خدمة الإشعارات غير مهيّأة — يمكنك استخدام زر واتساب',
    };
  }

  try {
    // Prefer Edge Function so Web Push + FCM notifications are dispatched too
    const fnRes = await client.functions.invoke('send-invite-push', {
      body: {
        roomCode: params.roomCode,
        receiverId: params.receiverId,
        senderName: params.senderName,
      },
    });

    if (!fnRes.error) {
      recordInviteCooldown(params.receiverId);
      return { ok: true, message: 'تم إرسال الدعوة والإشعار بنجاح' };
    }

    // Fallback to direct DB insert (still delivers instant Realtime in-app banner!)
    const { error: dbErr } = await client.from('room_invites').insert({
      room_code: params.roomCode,
      sender_id: params.senderId,
      receiver_id: params.receiverId,
      sender_name: params.senderName.trim().slice(0, 24) || 'صديقك',
      status: 'pending',
    });

    if (dbErr) {
      if (dbErr.message?.includes('RATE_LIMIT')) {
        recordInviteCooldown(params.receiverId);
        return {
          ok: false,
          message: 'يرجى الانتظار 30 ثانية قبل إرسال دعوة أخرى لهذا اللاعب',
          cooldownSec: 30,
        };
      }
      return { ok: false, message: 'تعذّر إرسال الدعوة — جرّب المشاركة عبر واتساب' };
    }

    recordInviteCooldown(params.receiverId);
    return { ok: true, message: 'تم إرسال الدعوة الفورية بنجاح' };
  } catch {
    return { ok: false, message: 'تعذّر إرسال الدعوة — تحقق من الاتصال بالإنترنت' };
  }
}

export async function markInviteStatus(
  inviteId: string,
  status: 'accepted' | 'expired'
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('room_invites').update({ status }).eq('id', inviteId);
  } catch {
    // ignore
  }
}

export function subscribeToPresenceAndInvites(params: {
  profileId: string;
  onOnlineIdsChange: (onlineIds: Set<string>) => void;
  onIncomingInvite: (invite: IncomingRoomInvite) => void;
  onFriendshipsChanged?: () => void;
}): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const channels: RealtimeChannel[] = [];

  try {
    // 1. Presence channel for live green dot next to online friends
    const presenceChannel = client.channel('laylat-almafia-presence', {
      config: { presence: { key: params.profileId } },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        const ids = new Set<string>(Object.keys(state));
        params.onOnlineIdsChange(ids);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await presenceChannel.track({
              user_id: params.profileId,
              online_at: new Date().toISOString(),
            });
          } catch {
            // ignore
          }
        }
      });
    channels.push(presenceChannel);

    // 2. Live incoming room_invites + friendship updates
    const eventsChannel = client
      .channel(`laylat-almafia-user-${params.profileId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'room_invites',
          filter: `receiver_id=eq.${params.profileId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            room_code?: string;
            sender_id?: string;
            sender_name?: string;
            expires_at?: string;
            status?: string;
          };
          if (!row?.id || !row?.room_code || row.status !== 'pending') return;
          if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return;
          params.onIncomingInvite({
            id: row.id,
            roomCode: row.room_code,
            senderId: row.sender_id ?? '',
            senderName: row.sender_name ?? 'صديقك',
            expiresAt: row.expires_at ?? new Date(Date.now() + 15 * 60_000).toISOString(),
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'friendships',
        },
        () => {
          params.onFriendshipsChanged?.();
        }
      )
      .subscribe();
    channels.push(eventsChannel);
  } catch {
    // ignore realtime failures gracefully
  }

  return () => {
    for (const ch of channels) {
      try {
        void client.removeChannel(ch);
      } catch {
        // ignore
      }
    }
  };
}
