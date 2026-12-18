/** Hand-rolled stroke icon set (lucide-style), no external dependency. */
import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

function base(size: number | undefined, className: string | undefined) {
  return {
    width: size ?? 17,
    height: size ?? 17,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
  };
}

export const IconFolderOpen: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.2 3.9A2 2 0 0 0 7.5 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const IconX: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export const IconShield: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M12 22s8-3.5 8-9.5V5.5L12 2 4 5.5v7C4 18.5 12 22 12 22Z" />
    <path d="m9 11.5 2.2 2.2L15.5 9.5" />
  </svg>
);

export const IconPencil: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconColumns: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9.5 4v16M14.5 4v16" />
  </svg>
);

export const IconRows: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 9.5h18M3 14.5h18" />
  </svg>
);

export const IconSwap: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7" />
  </svg>
);

export const IconDownload: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

export const IconSun: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

export const IconMoon: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
  </svg>
);

export const IconStar: React.FC<IconProps & { filled?: boolean }> = (p) => (
  <svg {...base(p.size, p.className)} fill={p.filled ? 'currentColor' : 'none'}>
    <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z" />
  </svg>
);

export const IconTable: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 10h18M9 4v16M15 4v16" />
  </svg>
);

export const IconGear: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.4 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.4-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" />
  </svg>
);

export const IconHelp: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.2 9a2.9 2.9 0 0 1 5.6 1c0 1.8-2.8 2.2-2.8 4" />
    <path d="M12 17.5h.01" />
  </svg>
);

export const IconAlert: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M10.3 3.9 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);

export const IconCheckCircle: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12.2 2.4 2.4 4.6-5" />
  </svg>
);

export const IconInfo: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8h.01M12 11v5" />
  </svg>
);

export const IconCopy: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="m4 12.5 5 5L20 6.5" />
  </svg>
);

export const IconChevronLeft: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);

export const IconChevronRight: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export const IconRefresh: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M21 12a9 9 0 1 1-2.6-6.3M21 3v6h-6" />
  </svg>
);

export const IconEye: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const IconHistory: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const IconFile: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
    <path d="M14 2v6h6" />
  </svg>
);

export const IconSortAsc: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="m6 15 6-6 6 6" />
  </svg>
);

export const IconSortDesc: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const IconSortNeutral: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)} opacity={0.55}>
    <path d="m8 10 4-4 4 4M8 14l4 4 4-4" />
  </svg>
);

export const IconDatabase: React.FC<IconProps> = (p) => (
  <svg {...base(p.size, p.className)}>
    <ellipse cx="12" cy="5" rx="8" ry="3" />
    <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
  </svg>
);

export const IconBrand: React.FC<IconProps> = (p) => (
  <svg width={(p.size ?? 20)} height={(p.size ?? 20)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={p.className}>
    <rect x="4" y="3" width="16" height="18" rx="2.5" />
    <path d="M4 9h16M4 15h16" />
    <path d="M9 6h.01M9 12h.01M9 18h.01" strokeWidth={2.6} />
  </svg>
);
