import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Line icons drawn for this app: 24px grid, 1.8 stroke, round caps.
type P = { size?: number; color: string };

const base = (size: number, color: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: color,
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const HomeIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </Svg>
);

export const ListIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x={5} y={3.5} width={14} height={17} rx={2} />
    <Path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
  </Svg>
);

export const CalendarIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x={4} y={5} width={16} height={15} rx={2} />
    <Path d="M4 9.5h16M8.5 3v4M15.5 3v4" />
  </Svg>
);

export const UserIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx={12} cy={8.5} r={3.5} />
    <Path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
  </Svg>
);

export const PlusIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 5v14M5 12h14" />
  </Svg>
);

export const BackIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M19 12H5M11 18l-6-6 6-6" />
  </Svg>
);

export const CloseIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const ChevronIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="m9 6 6 6-6 6" />
  </Svg>
);

export const ChevronDownIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="m6 9 6 6 6-6" />
  </Svg>
);

export const CheckIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)} strokeWidth={2.4}>
    <Path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
);

export const AlertIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)} strokeWidth={2.2}>
    <Path d="M12 7.5v6M12 17h.01" />
  </Svg>
);

export const CardIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x={3} y={5.5} width={18} height={13} rx={2.5} />
    <Path d="M3 10h18M7 14.5h3" />
  </Svg>
);

export const PixIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="m12 3.5 3.2 3.2a2 2 0 0 0 1.4.6h1.3M12 3.5 8.8 6.7a2 2 0 0 1-1.4.6H6.1M12 20.5l3.2-3.2a2 2 0 0 1 1.4-.6h1.3M12 20.5l-3.2-3.2a2 2 0 0 0-1.4-.6H6.1M3.5 12l2.6-2.6v5.2zM20.5 12l-2.6-2.6v5.2z" />
  </Svg>
);

export const ContactlessIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)} strokeWidth={2}>
    <Path d="M8 9.5a4 4 0 0 1 0 5M11.5 7.5a7.5 7.5 0 0 1 0 9M15 5.5a11 11 0 0 1 0 13" />
  </Svg>
);

export const ShareIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 13v5.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V13" />
  </Svg>
);

export const CopyIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x={8.5} y={8.5} width={11} height={11} rx={2} />
    <Path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
  </Svg>
);

export const LogoutIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M14 4.5h3.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 4M6 12h9" />
  </Svg>
);

export const EyeIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <Circle cx={12} cy={12} r={3} />
  </Svg>
);

export const EyeOffIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M4 4l16 16M10.3 6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.7 3.4M6.6 7.6C4 9.3 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </Svg>
);

export const BackspaceIcon = ({ size = 26, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M9 5.5h10.5A1.5 1.5 0 0 1 21 7v10a1.5 1.5 0 0 1-1.5 1.5H9L3 12z" />
    <Path d="m11.5 9.5 5 5M16.5 9.5l-5 5" />
  </Svg>
);

/** Brand mark: a rounded tile with a stylized "A" made of a contactless arc. */
export const LogoMark = ({ size = 32, color, tile }: P & { tile: string }) => (
  <Svg width={size} height={size} viewBox="0 0 32 32">
    <Rect width={32} height={32} rx={9} fill={tile} />
    <Path d="M9.5 22.5 16 9l6.5 13.5M12.2 17.5h7.6" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>
);
