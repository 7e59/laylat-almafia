import React from 'react';

export interface NoirAvatarDef {
  id: string;
  label: string;
}

export const NOIR_AVATARS: NoirAvatarDef[] = [
  { id: 'fedora', label: 'قبعة محقق' },
  { id: 'glasses', label: 'نظارة داكنة' },
  { id: 'mask', label: 'قناع الظل' },
  { id: 'coat', label: 'معطف نوار' },
  { id: 'cat', label: 'قط أسود' },
  { id: 'watch', label: 'ساعة جيب' },
  { id: 'magnifier', label: 'عدسة مكبرة' },
  { id: 'rose', label: 'وردة داكنة' },
  { id: 'crow', label: 'غراب الليل' },
  { id: 'key', label: 'مفتاح سري' },
];

export function getDefaultAvatarId(index: number): string {
  const safe = Math.abs(Math.floor(index)) % NOIR_AVATARS.length;
  return NOIR_AVATARS[safe].id;
}

export const NoirAvatar: React.FC<{
  avatarId?: string;
  fallbackIndex?: number;
  size?: number;
  className?: string;
}> = ({ avatarId, fallbackIndex = 0, size = 22, className }) => {
  const id = avatarId || getDefaultAvatarId(fallbackIndex);
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };

  switch (id) {
    case 'glasses':
      return (
        <svg {...props}>
          <rect x="2.5" y="9" width="7.5" height="5.5" rx="2" fill="currentColor" fillOpacity="0.18" />
          <rect x="14" y="9" width="7.5" height="5.5" rx="2" fill="currentColor" fillOpacity="0.18" />
          <path d="M10 11.5h4" />
          <path d="M2.5 10.5L4.5 7M21.5 10.5L19.5 7" />
        </svg>
      );
    case 'mask':
      return (
        <svg {...props}>
          <path d="M3 10.5C3 8.5 6 7 12 7s9 1.5 9 3.5c0 3.2-2.2 6-5.5 6-1.7 0-2.6-1-3.5-2-.9 1-1.8 2-3.5 2C5.2 16.5 3 13.7 3 10.5z" fill="currentColor" fillOpacity="0.14" />
          <ellipse cx="8.5" cy="11.5" rx="1.6" ry="1.1" />
          <ellipse cx="15.5" cy="11.5" rx="1.6" ry="1.1" />
        </svg>
      );
    case 'coat':
      return (
        <svg {...props}>
          <path d="M8 4l4 4 4-4 4 3-2 4v9H6v-9L4 7l4-3z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 8v12" />
          <circle cx="9.8" cy="13" r="0.6" fill="currentColor" stroke="none" />
          <circle cx="9.8" cy="16.5" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'cat':
      return (
        <svg {...props}>
          <path d="M5 10L6.5 4.5 10 8h4l3.5-3.5L19 10c0 4.5-3 8.5-7 8.5S5 14.5 5 10z" fill="currentColor" fillOpacity="0.15" />
          <circle cx="9.5" cy="11.8" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="11.8" r="1" fill="currentColor" stroke="none" />
          <path d="M11 14.5l1 .8 1-.8" />
        </svg>
      );
    case 'watch':
      return (
        <svg {...props}>
          <circle cx="12" cy="13.5" r="7" fill="currentColor" fillOpacity="0.12" />
          <path d="M10 3.5h4M12 3.5v3" />
          <path d="M12 10v3.5l2.5 1.5" />
        </svg>
      );
    case 'magnifier':
      return (
        <svg {...props}>
          <circle cx="10.5" cy="10.5" r="6" fill="currentColor" fillOpacity="0.12" />
          <path d="M15 15l5.5 5.5" strokeWidth="2" />
          <path d="M8.5 8.5a3 3 0 0 1 3.5-.5" />
        </svg>
      );
    case 'rose':
      return (
        <svg {...props}>
          <path d="M12 13c3 0 5-2 5-5 0-2-1.5-4-5-4S7 6 7 8c0 3 2 5 5 5z" fill="currentColor" fillOpacity="0.16" />
          <path d="M12 13v8" />
          <path d="M12 17c-2 0-3.5-1-4-2.5M12 18.5c2 0 3.5-1 4-2.5" />
        </svg>
      );
    case 'crow':
      return (
        <svg {...props}>
          <path d="M4 18c2-4.5 5.5-7 9-8.5l2-3.5 4.5 1-2.5 2.5c0 4-3 7.5-8 8.5H4z" fill="currentColor" fillOpacity="0.16" />
          <circle cx="14.5" cy="7.8" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'key':
      return (
        <svg {...props}>
          <circle cx="8.5" cy="10.5" r="4.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M12.2 12.2L20 20M17 17l2-2M14.5 14.5l2-2" />
        </svg>
      );
    case 'fedora':
    default:
      return (
        <svg {...props}>
          <path d="M2.5 15.5c4 1.3 15 1.3 19 0" />
          <path d="M6 15l1.6-6.8c.4-1.3 1.7-1.9 3-1.2l1.4.8 1.4-.8c1.3-.7 2.6-.1 3 1.2L18 15" fill="currentColor" fillOpacity="0.15" />
          <path d="M6.8 12.6h10.4" />
        </svg>
      );
  }
};
