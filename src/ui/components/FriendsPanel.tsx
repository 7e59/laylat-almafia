import React, { useEffect, useState } from 'react';
import { playConfirm } from '../../audio/soundEngine';
import {
  enablePushNotifications,
  getPushPermissionState,
  isAndroidFirebaseConfigured,
  isCapacitorNativeAndroid,
  resolvePushPermissionState,
  type PushPermissionState,
} from '../../services/pushService';
import {
  isPlaceholderDisplayName,
  isSocialConfigured,
  respondToFriendRequest,
  sendFriendRequestByCode,
  sendFriendRequestById,
  updateSocialDisplayName,
  type FriendEntry,
  type RecentPlayerEntry,
  type SocialProfile,
} from '../../services/socialClient';
import { CheckIcon, CloseIcon, UsersIcon } from '../icons/Icons';

interface FriendsPanelProps {
  profile: SocialProfile | null;
  currentDisplayName?: string;
  friends: FriendEntry[];
  incomingRequests: FriendEntry[];
  recentPlayers: RecentPlayerEntry[];
  onlineIds: Set<string>;
  onRefresh: () => void;
}

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  profile,
  currentDisplayName,
  friends,
  incomingRequests,
  recentPlayers,
  onlineIds,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'friends' | 'recent'>('friends');
  const [codeInput, setCodeInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [pushState, setPushState] = useState<PushPermissionState>(() =>
    getPushPermissionState()
  );
  const [enablingPush, setEnablingPush] = useState(false);
  const [busy, setBusy] = useState(false);
  const androidInAppOnly =
    isCapacitorNativeAndroid() && !isAndroidFirebaseConfigured();

  useEffect(() => {
    let active = true;
    void resolvePushPermissionState().then((resolved) => {
      if (active) setPushState(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (profile?.id) {
      onRefresh();
    }
  }, [profile?.id]);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((cur) => (cur === msg ? null : cur));
    }, 3500);
  };

  const showPushStatus = (msg: string) => {
    setPushStatusMsg(msg);
    window.setTimeout(() => {
      setPushStatusMsg((cur) => (cur === msg ? null : cur));
    }, 4000);
  };

  if (!isSocialConfigured()) {
    return (
      <div className="surface-card stack-xs" style={{ padding: 14 }}>
        <div className="row-center" style={{ gap: 8, color: 'var(--brass)' }}>
          <UsersIcon size={16} />
          <span style={{ fontWeight: 600, fontSize: 14 }}>الأصدقاء والدعوات الفورية</span>
        </div>
        <span className="text-muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
          اللعبة تعمل حالياً بالوضع المباشر بالرمز وQR. لتفعيل قائمة الأصدقاء وإشعارات الدعوات والتطبيق مغلق، أضف مفاتيح Supabase في ملف <code>.env</code> (راجع <code>SETUP_ONLINE_INVITES.md</code>).
        </span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="surface-card" style={{ padding: 14, textAlign: 'center' }}>
        <span className="text-muted" style={{ fontSize: 13 }}>
          جاري تجهيز هويتك وقائمة الأصدقاء…
        </span>
      </div>
    );
  }

  const friendProfileIds = new Set(friends.map((f) => f.profileId));

  const handleCopyFriendCode = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(profile.friend_code);
      }
      playConfirm();
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleEnablePush = async () => {
    if (enablingPush) return;
    setEnablingPush(true);
    try {
      const res = await enablePushNotifications(profile.id);
      setPushState(res.state);
      if (res.ok) playConfirm();
      showPushStatus(res.message);
    } finally {
      setEnablingPush(false);
    }
  };

  const syncOwnNameBeforeSocialAction = async () => {
    if (profile && currentDisplayName && !isPlaceholderDisplayName(currentDisplayName)) {
      await updateSocialDisplayName(profile.id, currentDisplayName);
    }
  };

  const handleAddByCode = async () => {
    if (!codeInput.trim() || busy) return;
    setBusy(true);
    try {
      await syncOwnNameBeforeSocialAction();
      const res = await sendFriendRequestByCode(profile.id, codeInput);
      if (res.ok) {
        playConfirm();
        setCodeInput('');
        onRefresh();
      }
      showStatus(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (friendshipId: string, accept: boolean) => {
    await syncOwnNameBeforeSocialAction();
    const ok = await respondToFriendRequest(friendshipId, accept);
    if (ok) {
      playConfirm();
      onRefresh();
    }
  };

  const handleAddRecent = async (peer: RecentPlayerEntry) => {
    await syncOwnNameBeforeSocialAction();
    const res = await sendFriendRequestById(profile.id, peer.profileId, peer.displayName);
    if (res.ok) {
      playConfirm();
      onRefresh();
    }
    showStatus(res.message);
  };

  return (
    <section className="stack-sm">
      {/* Compact Identity Card */}
      <div className="surface-card brass-tint stack-xs" style={{ padding: 14 }}>
        <div className="row-between" style={{ gap: 8 }}>
          <div className="stack-xs" style={{ gap: 2 }}>
            <span className="text-muted" style={{ fontSize: 12 }}>
              هويتي (كود الصديق)
            </span>
            <span
              className="heading-lg tabular"
              dir="ltr"
              style={{ fontSize: 18, color: 'var(--brass)', whiteSpace: 'nowrap' }}
            >
              {profile.friend_code}
            </span>
          </div>
          <div className="row-center" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 40, paddingInline: 12, fontSize: 12.5 }}
              onClick={handleCopyFriendCode}
            >
              {copiedCode ? 'تم النسخ' : 'نسخ الكود'}
            </button>
            {androidInAppOnly ? (
              <span
                className="row-center"
                style={{
                  gap: 5,
                  minHeight: 40,
                  paddingInline: 10,
                  borderRadius: 8,
                  fontSize: 12,
                  color: 'var(--brass)',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--brass-border)',
                }}
              >
                <CheckIcon size={14} />
                <span>الإشعارات داخل التطبيق مفعّلة</span>
              </span>
            ) : pushState === 'granted' ? null : (
              <button
                type="button"
                className="btn btn-secondary"
                style={{
                  minHeight: 40,
                  paddingInline: 12,
                  fontSize: 12.5,
                  borderColor: 'var(--brass-border)',
                  color: 'var(--brass)',
                }}
                disabled={enablingPush}
                onClick={handleEnablePush}
              >
                {enablingPush ? 'جاري التفعيل…' : 'تفعيل الإشعارات'}
              </button>
            )}
          </div>
        </div>
        {pushStatusMsg && (
          <div
            role="status"
            aria-live="polite"
            style={{
              fontSize: 12,
              lineHeight: 1.5,
              color: 'var(--brass)',
              paddingTop: 6,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {pushStatusMsg}
          </div>
        )}
        {pushState === 'ios_needs_pwa' && (
          <span className="text-muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
            لتصلك الدعوات على الآيفون، أضف اللعبة للشاشة الرئيسية أولاً عبر زر المشاركة.
          </span>
        )}
      </div>

      {/* Friends & Recent Players Tabs */}
      <div className="surface-card stack-sm" style={{ padding: 14 }}>
        <div className="segment-row">
          <button
            type="button"
            className={`segment-btn ${tab === 'friends' ? 'active' : ''}`}
            style={{ fontSize: 13 }}
            onClick={() => setTab('friends')}
          >
            الأصدقاء ({friends.length})
          </button>
          <button
            type="button"
            className={`segment-btn ${tab === 'recent' ? 'active' : ''}`}
            style={{ fontSize: 13 }}
            onClick={() => setTab('recent')}
          >
            لعبت معهم مؤخراً ({recentPlayers.length})
          </button>
        </div>

        {statusMsg && (
          <div role="status" className="text-muted" style={{ fontSize: 12.5, color: 'var(--brass)' }}>
            {statusMsg}
          </div>
        )}

        {tab === 'friends' ? (
          <div className="stack-sm">
            {/* Add friend by code */}
            <form
              className="player-input-row"
              onSubmit={(e) => {
                e.preventDefault();
                void handleAddByCode();
              }}
            >
              <input
                type="text"
                name="friendCode"
                aria-label="كود الصديق"
                autoComplete="off"
                spellCheck={false}
                dir="ltr"
                className="text-input tabular"
                style={{ height: 44, fontSize: 14, textTransform: 'uppercase' }}
                maxLength={8}
                placeholder="MAF-XXXX"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              />
              <button
                type="submit"
                className="btn btn-secondary"
                style={{ minHeight: 44, paddingInline: 14, fontSize: 13 }}
                disabled={!codeInput.trim() || busy}
              >
                إضافة
              </button>
            </form>

            {/* Incoming requests */}
            {incomingRequests.length > 0 && (
              <div className="stack-xs">
                <span className="text-muted" style={{ fontSize: 12 }}>
                  طلبات صداقة واردة
                </span>
                {incomingRequests.map((req) => (
                  <div key={req.friendshipId} className="player-row" style={{ minHeight: 48 }}>
                    <div className="stack-xs" style={{ gap: 1 }}>
                      <span className="player-name" style={{ fontSize: 14 }}>
                        <bdi>{req.displayName}</bdi>
                      </span>
                      <span className="text-muted tabular" dir="ltr" style={{ fontSize: 11.5 }}>
                        {req.friendCode}
                      </span>
                    </div>
                    <div className="row-center" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 40, paddingInline: 12, fontSize: 12.5 }}
                        onClick={() => void handleRespond(req.friendshipId, true)}
                      >
                        <CheckIcon size={14} />
                        <span>قبول</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 40, height: 40 }}
                        aria-label="رفض"
                        onClick={() => void handleRespond(req.friendshipId, false)}
                      >
                        <CloseIcon size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Accepted friends */}
            {friends.length === 0 ? (
              <span className="text-muted" style={{ fontSize: 13, textAlign: 'center', paddingBlock: 8 }}>
                لا يوجد أصدقاء بعد — شارك كودك أو أضف صديقاً بكوده
              </span>
            ) : (
              <div className="stack-xs">
                {friends.map((fr) => {
                  const isOnline = onlineIds.has(fr.profileId);
                  return (
                    <div key={fr.friendshipId} className="player-row" style={{ minHeight: 44 }}>
                      <div className="row-center" style={{ gap: 8 }}>
                        <span
                          aria-label={isOnline ? 'متصل الآن' : 'غير متصل'}
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: isOnline ? 'var(--success)' : 'var(--border-strong)',
                            flexShrink: 0,
                          }}
                        />
                        <span className="player-name" style={{ fontSize: 14 }}>
                          <bdi>{fr.displayName}</bdi>
                        </span>
                      </div>
                      <span className="text-muted" style={{ fontSize: 12 }}>
                        {isOnline ? 'متصل الآن' : fr.friendCode}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="stack-xs">
            {recentPlayers.length === 0 ? (
              <span className="text-muted" style={{ fontSize: 13, textAlign: 'center', paddingBlock: 8 }}>
                سيظهر هنا تلقائياً من تلعب معهم في الغرف الجماعية
              </span>
            ) : (
              recentPlayers.map((peer) => {
                const alreadyFriend = friendProfileIds.has(peer.profileId);
                const isOnline = onlineIds.has(peer.profileId);
                return (
                  <div key={peer.profileId} className="player-row" style={{ minHeight: 44 }}>
                    <div className="row-center" style={{ gap: 8 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: isOnline ? 'var(--success)' : 'var(--border-strong)',
                          flexShrink: 0,
                        }}
                      />
                      <span className="player-name" style={{ fontSize: 14 }}>
                        <bdi>{peer.displayName}</bdi>
                      </span>
                    </div>
                    {alreadyFriend ? (
                      <span className="text-muted" style={{ fontSize: 12 }}>
                        صديق
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: 32, paddingInline: 10, fontSize: 12 }}
                        onClick={() => void handleAddRecent(peer)}
                      >
                        إضافة صديق
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
};
