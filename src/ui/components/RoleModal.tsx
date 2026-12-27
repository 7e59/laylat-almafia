import React from 'react';
import { ROLES } from '../../engine/roles';
import type { RoleId } from '../../engine/types';
import { CloseIcon, RoleCrest } from '../icons/Icons';

interface RoleModalProps {
  roleId: RoleId | null;
  onClose: () => void;
}

export const RoleModal: React.FC<RoleModalProps> = ({ roleId, onClose }) => {
  if (!roleId) return null;
  const role = ROLES[roleId];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-modal-title"
      onClick={onClose}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div className="row-center">
            <div className="role-crest-box" style={{ width: 44, height: 44 }}>
              <RoleCrest role={role.id} size={22} />
            </div>
            <div className="stack-xs" style={{ gap: 4 }}>
              <h2 id="role-modal-title" className="heading-lg" style={{ fontSize: 20 }}>
                {role.name}
              </h2>
              <span className={`team-tag ${role.team}`}>{role.teamLabel}</span>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="إغلاق"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <p className="text-secondary" style={{ margin: 0, lineHeight: 1.75 }}>
          {role.fullDesc}
        </p>

        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={onClose}
        >
          حسناً
        </button>
      </div>
    </div>
  );
};
