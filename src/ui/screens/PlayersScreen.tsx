import React, { useState } from 'react';
import { playConfirm } from '../../audio/soundEngine';
import type { SavedPlayerGroup } from '../../engine/types';
import type { GroupStatsMap } from '../../storage/persistence';
import { CumulativeTitlesModal } from '../components/CumulativeTitlesModal';
import { TopBar } from '../components/TopBar';
import { BookmarkIcon, ShuffleIcon, TrashIcon, TrophyIcon } from '../icons/Icons';

interface PlayersScreenProps {
  names: string[];
  groups: SavedPlayerGroup[];
  groupStats: GroupStatsMap;
  onResetGroupStats: () => void;
  onChangeName: (index: number, value: string) => void;
  onShuffleNames: () => void;
  onSaveGroup: (groupName: string) => void;
  onLoadGroup: (group: SavedPlayerGroup) => void;
  onDeleteGroup: (id: string) => void;
  onBack: () => void;
  onStartGame: () => void;
}

export const PlayersScreen: React.FC<PlayersScreenProps> = ({
  names,
  groups,
  groupStats,
  onResetGroupStats,
  onChangeName,
  onShuffleNames,
  onSaveGroup,
  onLoadGroup,
  onDeleteGroup,
  onBack,
  onStartGame,
}) => {
  const [saveOpen, setSaveOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [titlesOpen, setTitlesOpen] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [groupNotice, setGroupNotice] = useState<string | null>(null);

  const showGroupNotice = (msg: string) => {
    setGroupNotice(msg);
    window.setTimeout(() => {
      setGroupNotice((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  const isDefaultName = (val: string) =>
    val.trim() === '' || /^لاعب\s+\d+$/.test(val.trim());
  const customCount = names.filter((n) => !isDefaultName(n)).length;

  const handleSaveSubmit = () => {
    const clean = groupTitle.trim();
    if (!clean) return;
    onSaveGroup(clean);
    playConfirm();
    setGroupTitle('');
    setSaveOpen(false);
    showGroupNotice(`تم حفظ مجموعة «${clean}»`);
  };

  return (
    <>
      <TopBar title="اللاعبون" onBack={onBack} />
      <main className="screen" style={{ paddingTop: 16 }}>
        <div className="row-between">
          <span className="text-secondary tabular">
            {customCount > 0 ? `${customCount} من ${names.length} أسماء مخصصة` : `${names.length} لاعبين`}
          </span>
          <div className="row-center">
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, paddingInline: 10, fontSize: 13 }}
              onClick={() => setTitlesOpen(true)}
            >
              <TrophyIcon size={15} />
              <span>الألقاب</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, paddingInline: 10, fontSize: 13 }}
              onClick={() => {
                playConfirm();
                onShuffleNames();
              }}
            >
              <ShuffleIcon size={15} />
              <span>خلط</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, paddingInline: 10, fontSize: 13 }}
              onClick={() => setSaveOpen((p) => !p)}
            >
              <BookmarkIcon size={15} />
              <span>حفظ</span>
            </button>
          </div>
        </div>

        {saveOpen && (
          <div className="surface-card stack-xs">
            <span className="text-secondary" style={{ fontSize: 14 }}>
              اسم المجموعة (مثل: العائلة أو الأصدقاء)
            </span>
            <div className="player-input-row">
              <input
                type="text"
                className="text-input"
                style={{ height: 42 }}
                value={groupTitle}
                maxLength={24}
                placeholder="اكتب اسم المجموعة"
                onChange={(e) => setGroupTitle(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: 42, paddingInline: 16, fontSize: 14 }}
                disabled={!groupTitle.trim()}
                onClick={handleSaveSubmit}
              >
                حفظ
              </button>
            </div>
          </div>
        )}

        {groups.length > 0 && (
          <section className="stack-xs">
            <div className="row-between">
              <span className="text-muted">المجموعات المحفوظة</span>
              {groupNotice && (
                <span role="status" style={{ fontSize: 12, color: 'var(--brass)', fontWeight: 500 }}>
                  {groupNotice}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {groups.map((grp) => {
                const isActive = activeGroupId === grp.id;
                return (
                  <div
                    key={grp.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      backgroundColor: isActive ? 'var(--brass-soft)' : 'var(--bg-surface)',
                      border: `1px solid ${isActive ? 'var(--brass-border)' : 'var(--border-strong)'}`,
                      borderRadius: 999,
                      paddingInlineStart: 14,
                      paddingInlineEnd: 8,
                      height: 38,
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        fontSize: 13.5,
                        fontWeight: isActive ? 600 : 500,
                        color: isActive ? 'var(--brass)' : 'var(--text-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                      onClick={() => {
                        playConfirm();
                        setActiveGroupId(grp.id);
                        onLoadGroup(grp);
                        showGroupNotice(`تم تحميل مجموعة «${grp.name}»`);
                      }}
                    >
                      <bdi>{grp.name}</bdi>
                      <span className="text-muted tabular" style={{ fontSize: 12 }}>
                        ({grp.names.length})
                      </span>
                    </button>
                    <span
                      aria-hidden="true"
                      style={{
                        width: 1,
                        height: 16,
                        backgroundColor: 'var(--border-subtle)',
                      }}
                    />
                    <button
                      type="button"
                      style={{
                        color: 'var(--text-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                      }}
                      aria-label={`حذف مجموعة ${grp.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activeGroupId === grp.id) setActiveGroupId(null);
                        onDeleteGroup(grp.id);
                        showGroupNotice(`تم حذف مجموعة «${grp.name}»`);
                      }}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {groups.length === 0 && groupNotice && (
          <span role="status" style={{ fontSize: 12, color: 'var(--brass)', fontWeight: 500 }}>
            {groupNotice}
          </span>
        )}

        <div className="stack-sm">
          {names.map((name, index) => {
            const displayValue = isDefaultName(name) ? '' : name;
            return (
              <div key={index} className="player-input-row">
                <span className="seat-badge">{index + 1}</span>
                <input
                  type="text"
                  className="text-input"
                  value={displayValue}
                  maxLength={24}
                  placeholder={`لاعب ${index + 1}`}
                  aria-label={`اسم اللاعب ${index + 1}`}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => onChangeName(index, e.target.value)}
                />
              </div>
            );
          })}
        </div>

        <div className="screen-footer">
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={onStartGame}
          >
            ابدأ اللعبة
          </button>
        </div>
      </main>
      <CumulativeTitlesModal
        open={titlesOpen}
        stats={groupStats}
        onReset={onResetGroupStats}
        onClose={() => setTitlesOpen(false)}
      />
    </>
  );
};
