import React, { useState } from 'react';
import { isSoundMuted, setSoundMuted } from '../../audio/soundEngine';
import { BackIcon, ExitIcon, VolumeOffIcon, VolumeOnIcon } from '../icons/Icons';

interface TopBarProps {
  title?: string;
  onBack?: () => void;
  onExit?: () => void;
  startSlot?: React.ReactNode;
  endSlot?: React.ReactNode;
  showSoundToggle?: boolean;
  borderless?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  onBack,
  onExit,
  startSlot,
  endSlot,
  showSoundToggle = true,
  borderless = false,
}) => {
  const [muted, setMuted] = useState(() => isSoundMuted());

  const toggleSound = () => {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
  };

  return (
    <header className={`top-bar ${borderless ? 'borderless' : ''}`}>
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
        {showSoundToggle && (
          <button
            type="button"
            className="icon-btn"
            onClick={toggleSound}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
          >
            {muted ? <VolumeOffIcon size={17} /> : <VolumeOnIcon size={17} />}
          </button>
        )}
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
