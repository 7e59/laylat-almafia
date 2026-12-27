import React, { useState } from 'react';
import {
  computeCumulativeTitles,
  type GroupStatsMap,
} from '../../storage/persistence';
import { CloseIcon, TrophyIcon } from '../icons/Icons';

interface CumulativeTitlesModalProps {
  open: boolean;
  stats: GroupStatsMap;
  onReset: () => void;
  onClose: () => void;
}

export const CumulativeTitlesModal: React.FC<CumulativeTitlesModalProps> = ({
  open,
  stats,
  onReset,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;

  const titles = computeCumulativeTitles(stats);
  const hasStats = Object.keys(stats).length > 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titles-modal-title"
      onClick={() => {
        setConfirmReset(false);
        onClose();
      }}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div className="row-center" style={{ color: 'var(--brass)' }}>
            <TrophyIcon size={20} />
            <h2 id="titles-modal-title" className="heading-lg" style={{ fontSize: 19 }}>
              ألقاب الشلة التراكمية
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setConfirmReset(false);
              onClose();
            }}
            aria-label="إغلاق"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <p className="text-muted" style={{ margin: 0, fontSize: 12 }}>
          ألقاب مرحة تُحسب تلقائياً من تاريخ الجلسات بدون أي نظام نقاط
        </p>

        {titles.length === 0 ? (
          <div className="surface-card" style={{ textAlign: 'center' }}>
            <span className="text-secondary">
              لا توجد ألقاب مسجّلة بعد. العبوا جولة بأسماء حقيقية لتظهر ألقاب الشلة هنا.
            </span>
          </div>
        ) : (
          <div className="stack-xs" style={{ maxHeight: '52dvh', overflowY: 'auto' }}>
            {titles.map((entry) => (
              <div
                key={entry.title}
                className="surface-card brass-tint"
                style={{ padding: '12px 14px' }}
              >
                <div className="row-between">
                  <span style={{ fontWeight: 600, color: 'var(--brass)', fontSize: 15 }}>
                    {entry.title}
                  </span>
                  <span style={{ fontWeight: 600, fontSize: 15 }}>
                    <bdi>{entry.playerName}</bdi>
                  </span>
                </div>
                <div className="text-muted" style={{ marginTop: 4, fontSize: 12 }}>
                  {entry.detail}
                </div>
              </div>
            ))}
          </div>
        )}

        {hasStats && !confirmReset && (
          <button
            type="button"
            className="btn btn-ghost btn-full"
            style={{ minHeight: 40, fontSize: 14 }}
            onClick={() => setConfirmReset(true)}
          >
            تصفير الإحصائيات
          </button>
        )}

        {confirmReset && (
          <div className="surface-card accent-tint stack-xs">
            <span style={{ fontSize: 14, fontWeight: 500 }}>
              هل أنت متأكد من تصفير جميع ألقاب وإحصائيات الشلة؟
            </span>
            <div className="row-between">
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, minHeight: 40, fontSize: 14 }}
                onClick={() => {
                  onReset();
                  setConfirmReset(false);
                }}
              >
                نعم، تصفير
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1, minHeight: 40, fontSize: 14 }}
                onClick={() => setConfirmReset(false)}
              >
                إلغاء
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
