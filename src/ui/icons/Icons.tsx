import React from 'react';
import type { RoleId } from '../../engine/types';

interface IconProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true,
});

export const BackIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, `icon-directional ${className ?? ''}`)}>
    <path d="M15 18l-6-6 6-6" />
  </svg>
);

export const ExitIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, `icon-directional ${className ?? ''}`)}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="M16 17l5-5-5-5" />
    <path d="M21 12H9" />
  </svg>
);

export const InfoIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.8c0 1.7-2.4 2.2-2.4 3.7" />
    <circle cx="12" cy="17.2" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);

export const ChevronDownIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const EyeIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
    <circle cx="12" cy="12" r="2.75" />
  </svg>
);

export const BallotIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="3" y="10" width="18" height="10" rx="2" />
    <path d="M7 10V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v5" />
    <path d="M9.5 14.5l1.7 1.7 3.3-3.4" />
  </svg>
);

export const UsersIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 19c0-3.2 2.7-5 6-5s6 1.8 6 5" />
    <circle cx="17" cy="9" r="2.4" />
    <path d="M17 14.2c2.2.3 4 1.8 4 4.8" />
  </svg>
);

export const MoonIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.4 6.4 0 0 0 10.5 10.5z" />
  </svg>
);

export const SunIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

export const SunriseIcon: React.FC<IconProps> = ({ size = 28, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M3 18h18" />
    <path d="M6 18a6 6 0 0 1 12 0" />
    <path d="M12 6v3M5.6 10.6l2 2M18.4 10.6l-2 2" />
  </svg>
);

export const ChatIcon: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 3V6z" />
    <circle cx="9" cy="10.5" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="12" cy="10.5" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="15" cy="10.5" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

export const SkullIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 3a7 7 0 0 0-7 7c0 2.4 1.2 4.5 3 5.7V18a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3c1.8-1.2 3-3.3 3-5.7a7 7 0 0 0-7-7z" />
    <circle cx="9.5" cy="11" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="14.5" cy="11" r="1.2" fill="currentColor" stroke="none" />
    <path d="M10 19v-2M14 19v-2" />
  </svg>
);

export const CheckIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export const ClockIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const BookIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16z" />
    <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const SwipeUpIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 18V6" />
    <path d="M7 11l5-5 5 5" />
  </svg>
);

export const TrophyIcon: React.FC<IconProps> = ({ size = 28, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
    <path d="M7 6H4v2a3 3 0 0 0 3 3" />
    <path d="M17 6h3v2a3 3 0 0 1-3 3" />
    <path d="M12 14v5M8 20h8" />
  </svg>
);

export const VolumeOnIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M11 5L6 9H3v6h3l5 4V5z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
);

export const VolumeOffIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M11 5L6 9H3v6h3l5 4V5z" />
    <path d="M16 9l5 6M21 9l-5 6" />
  </svg>
);

export const ShuffleIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M16 3h5v5" />
    <path d="M4 20L21 3" />
    <path d="M21 16v5h-5" />
    <path d="M15 15l6 6" />
    <path d="M4 4l5 5" />
  </svg>
);

export const BookmarkIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M6 4h12v17l-6-4-6 4V4z" />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" />
  </svg>
);

export const MicIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0" />
    <path d="M12 18v3M8.5 21h7" />
  </svg>
);

export const ShareIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="M8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6" />
  </svg>
);

export const SettingsIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 .92-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51.92H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

/**
 * Original geometric SVG Role Crests for all 13 roles.
 */
export const RoleCrest: React.FC<{ role: RoleId; size?: number }> = ({
  role,
  size = 26,
}) => {
  const props = baseProps(size);
  switch (role) {
    case 'citizen':
      return (
        <svg {...props}>
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5" />
        </svg>
      );
    case 'mafia':
      return (
        <svg {...props}>
          <path d="M4 13h16" />
          <path d="M6.5 13l1.5-6h8l1.5 6" />
          <path d="M8.5 17.5h7" />
          <circle cx="9.5" cy="15.2" r="0.7" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="15.2" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'doctor':
      return (
        <svg {...props}>
          <rect x="4" y="6" width="16" height="14" rx="2.5" />
          <path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6" />
          <path d="M12 10v6M9 13h6" />
        </svg>
      );
    case 'detective':
      return (
        <svg {...props}>
          <circle cx="10.5" cy="10.5" r="5.5" />
          <path d="M14.8 14.8L20 20" />
          <circle cx="10.5" cy="10.5" r="2" />
        </svg>
      );
    case 'bodyguard':
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3z" />
          <path d="M12 8v7" />
          <path d="M9 11h6" />
        </svg>
      );
    case 'hunter':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
        </svg>
      );
    case 'mayor':
      return (
        <svg {...props}>
          <path d="M3 10l9-5 9 5" />
          <path d="M5 10v8M10 10v8M14 10v8M19 10v8" />
          <path d="M3 18h18M3 21h18" />
        </svg>
      );
    case 'sniper':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
          <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'lovers':
      return (
        <svg {...props}>
          <path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 7.8a4 4 0 0 1 7 2.7C19 15.6 12 20 12 20z" />
        </svg>
      );
    case 'godfather':
      return (
        <svg {...props}>
          <path d="M4 17l1.5-9 4.5 3.5L12 6l2 5.5L18.5 8 20 17H4z" />
          <path d="M5 20h14" />
        </svg>
      );
    case 'spy':
      return (
        <svg {...props}>
          <path d="M3 12s3.5-5.5 9-5.5S21 12 21 12s-3.5 5.5-9 5.5S3 12 3 12z" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M4 4l16 16" />
        </svg>
      );
    case 'silencer':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M6.5 6.5l11 11" />
          <path d="M9.5 15h5" />
        </svg>
      );
    case 'muter':
      return (
        <svg {...props}>
          <path d="M4 9v6h3l5 4V5L7 9H4z" />
          <path d="M16 9l5 6M21 9l-5 6" />
        </svg>
      );
    case 'serial_killer':
      return (
        <svg {...props}>
          <path d="M19 5L9.5 14.5" />
          <path d="M19 5l-2 7-5-5 7-2z" />
          <path d="M7.5 12.5l4 4" />
          <path d="M5 19l4.5-4.5" />
        </svg>
      );
    case 'jester':
      return (
        <svg {...props}>
          <path d="M4 16c1.5-5 4-8 8-8s6.5 3 8 8" />
          <path d="M12 8V4.5" />
          <circle cx="12" cy="4" r="1" />
          <circle cx="5" cy="9" r="1" />
          <circle cx="19" cy="9" r="1" />
          <path d="M7 19h10" />
        </svg>
      );
    case 'gambler':
      return (
        <svg {...props}>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <circle cx="8.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="8.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
  }
};

export const CoffeeIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M17 8h1a4 4 0 0 1 0 8h-1" />
    <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8z" />
    <path d="M6 2v3" />
    <path d="M10 2v3" />
    <path d="M14 2v3" />
  </svg>
);

export const HelpCircleIcon: React.FC<IconProps> = ({ size = 17, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 0 1 4.8.9c0 1.6-2.3 2.1-2.3 3.4" />
    <circle cx="12" cy="17.2" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);
