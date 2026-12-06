interface IconProps {
  size?: number;
  className?: string;
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const IconPlus = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconPlusCircle = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v8M8 12h8" />
  </svg>
);

export const IconArrowUp = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

export const IconStop = ({ size = 14 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="6" width="12" height="12" rx="2.5" />
  </svg>
);

export const IconPaperclip = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M21 11.5 12.6 20a5.5 5.5 0 0 1-7.8-7.8l8-8a3.7 3.7 0 0 1 5.2 5.2l-8 8a1.8 1.8 0 0 1-2.6-2.6l7.3-7.3" />
  </svg>
);

export const IconFolder = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2c.7 0 1.3.3 1.8.8l.9 1h6.1A2.5 2.5 0 0 1 20 9.3v7.2A2.5 2.5 0 0 1 17.5 19h-12A2.5 2.5 0 0 1 3 16.5z" />
  </svg>
);

export const IconSidebar = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9 4v16" />
  </svg>
);

export const IconSettings = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.1.3.16.62.16.95V10a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" />
  </svg>
);

export const IconHome = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  </svg>
);

export const IconChat = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M20 15a2.5 2.5 0 0 1-2.5 2.5H8l-4 3.5V6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5z" />
  </svg>
);

export const IconChevron = ({ size = 14, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export const IconChevronDown = ({ size = 14, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const IconBrain = ({ size = 14, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
    <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
    <path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4" />
    <path d="M17.599 6.5a3 3 0 0 0 .399-1.375M6.003 5.125A3 3 0 0 0 6.401 6.5" />
    <path d="M3.477 10.896a4 4 0 0 1 .585-.396M19.938 10.5a4 4 0 0 1 .585.396" />
    <path d="M6 18a4 4 0 0 1-1.967-.516M19.967 17.484A4 4 0 0 1 18 18" />
  </svg>
);

export const IconCheck = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="m5 13 4 4L19 7" />
  </svg>
);

export const IconCopy = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" />
  </svg>
);

export const IconThumbUp = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M7 10v10H4V10zM7 10l4.2-6.2A2 2 0 0 1 14.8 5v4H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 19H7" />
  </svg>
);

export const IconThumbDown = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M17 14V4h3v10zM17 14l-4.2 6.2A2 2 0 0 1 9.2 19v-4H5a2 2 0 0 1-2-2.3l1.2-6A2 2 0 0 1 6.2 5H17" />
  </svg>
);

export const IconRetry = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M20 11a8 8 0 1 0-2.3 6.7" />
    <path d="M20 4v7h-7" />
  </svg>
);

export const IconX = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const IconSearch = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const IconRefresh = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
  </svg>
);

export const IconTool = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M14.7 6.3a4 4 0 1 0 5 5L15 16l-1.4 4-3.6-1.4L6 22l-4-4 3.4-4L4 10.4 8 9z" />
  </svg>
);

export const IconFile = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
  </svg>
);

export const IconFilePlus = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M12 12v6M9 15h6" />
  </svg>
);

export const IconFileSearch = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5" />
    <path d="M14 3v5h5" />
    <circle cx="16" cy="16" r="3" />
    <path d="m18.5 18.5 2 2" />
  </svg>
);

export const IconFilePen = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" />
    <path d="M14 3v5h5M13 20l6.5-6.5a1.9 1.9 0 0 0-2.7-2.7L10 17.5V20z" />
  </svg>
);

export const IconList = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
  </svg>
);

export const IconTerminal = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="m7 9 3 3-3 3M13 15h4" />
  </svg>
);

export const IconFolderTree = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2c.7 0 1.3.3 1.8.8l.9 1h6.1A2.5 2.5 0 0 1 20 9.3v7.2A2.5 2.5 0 0 1 17.5 19h-12A2.5 2.5 0 0 1 3 16.5z" />
    <path d="M8 10v3h4v3M12 13h4" />
  </svg>
);

export const IconImage = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m4 17 5-5 4 4 3-3 4 4" />
  </svg>
);

export const IconScanText = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
    <path d="M8 9h8M8 12h8M8 15h5" />
  </svg>
);

export const IconQr = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="3" y="3" width="6" height="6" rx="1" />
    <rect x="15" y="3" width="6" height="6" rx="1" />
    <rect x="3" y="15" width="6" height="6" rx="1" />
    <path d="M15 15h2v2h-2zM19 15h2M15 19h2M19 19h2v2h-2z" />
  </svg>
);

export const IconGlob = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
    <circle cx="12" cy="12" r="2.2" />
  </svg>
);

export const IconTextSearch = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 6h7M4 10h5M4 14h4" />
    <circle cx="15" cy="14" r="4" />
    <path d="m18 17 3 3" />
  </svg>
);

export const IconBraces = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M8 4H7a3 3 0 0 0-3 3v2a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a3 3 0 0 0 3 3h1" />
    <path d="M16 4h1a3 3 0 0 1 3 3v2a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a3 3 0 0 1-3 3h-1" />
  </svg>
);

export const IconArchive = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 7h16v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <path d="M3 4h18v3H3zM10 12h4" />
  </svg>
);

export const IconArchiveOpen = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 10h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <path d="M3 7h18v3H3zM12 13v5M9.5 15.5 12 13l2.5 2.5" />
  </svg>
);

export const IconPatch = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M9.5 3.5a3 3 0 0 1 4.2 0l6.8 6.8a3 3 0 0 1 0 4.2l-2.5 2.5a3 3 0 0 1-4.2 0L7 10.2a3 3 0 0 1 0-4.2z" />
    <path d="m7.5 12.5 5-5M11 16l5-5" />
  </svg>
);

export const IconTrash = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);

export const IconMore = ({ size = 16 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

export const IconPencil = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17z" />
    <path d="M13.5 6.5l3 3" />
  </svg>
);

export const IconPin = ({ size = 14, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M9 4h6l-1 6 3 3v1H7v-1l3-3z" />
    <path d="M12 14v6" />
  </svg>
);

export const IconArrowLeft = ({ size = 14, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M19 12H5M11 18l-6-6 6-6" />
  </svg>
);

export const IconContext = ({ size = 16, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="8" opacity="0.32" />
    <path d="M12 4a8 8 0 0 1 8 8" />
    <path d="M12 12 15.5 8.5" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

export const IconLayers = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 12 9 5 9-5" />
    <path d="m3 16 9 5 9-5" />
  </svg>
);

export const IconSliders = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="8" cy="17" r="2" />
  </svg>
);

export const IconInfo = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);

export const IconExternal = ({ size = 13 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M14 4h6v6M20 4l-9 9" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
