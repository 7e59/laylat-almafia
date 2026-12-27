import React from 'react';
import { BackIcon, ExitIcon } from '../icons/Icons';

interface TopBarProps {
  title?: string;
  onBack?: () => void;
  onExit?: () => void;
  startSlot?: React.ReactNode;
  endSlot?: React.ReactNode;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  onBack,
  onExit,
  startSlot,
  endSlot,
}) => {
  return (
    <header className="top-bar">
      <div className="top-bar-slot">
        {onBack && (
          <button
            type="button"
            className="icon-btn"
            onClick={onBack}
            aria-label="رجوع"
          >
            <BackIcon size={20} />
          </button>
        )}
        {startSlot}
      </div>

      {title ? <h1 className="top-bar-title">{title}</h1> : <span />}

      <div className="top-bar-slot end">
        {endSlot}
        {onExit && (
          <button
            type="button"
            className="icon-btn danger"
            onClick={onExit}
            aria-label="إنهاء اللعبة"
          >
            <ExitIcon size={18} />
          </button>
        )}
      </div>
    </header>
  );
};
