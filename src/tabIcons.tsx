import type { ReactNode } from "react";
import Svg, { Circle, Path } from "react-native-svg";

type IconProps = { color: string; size?: number };

function Frame({ size = 22, children }: { size?: number; children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {children}
    </Svg>
  );
}

/** Mihrab / prayer niche — home. */
export function PrayerIcon({ color, size }: IconProps) {
  return (
    <Frame size={size}>
      <Path
        d="M6 21V10.5C6 7.5 8.5 5 12 5s6 2.5 6 5.5V21"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M9 21v-5.2c0-1.5 1.3-2.8 3-2.8s3 1.3 3 2.8V21"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      <Path d="M12 5V3.5" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Frame>
  );
}

/** Open mushaf. */
export function MushafIcon({ color, size }: IconProps) {
  return (
    <Frame size={size}>
      <Path
        d="M4.5 6.5C6.8 5.2 9.2 5.2 12 6.5c2.8-1.3 5.2-1.3 7.5 0V18c-2.3-1.1-4.7-1.1-7.5 0-2.8-1.1-5.2-1.1-7.5 0V6.5Z"
        stroke={color}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <Path d="M12 6.5V18" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Frame>
  );
}

/** Compass / qibla. */
export function QiblaIcon({ color, size }: IconProps) {
  return (
    <Frame size={size}>
      <Circle cx={12} cy={12} r={8} stroke={color} strokeWidth={1.7} />
      <Path d="M12 5.5v2.2" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
      <Path d="M12 9.2 14.6 15H9.4L12 9.2Z" stroke={color} strokeWidth={1.7} strokeLinejoin="round" />
    </Frame>
  );
}

/** Dhikr beads. */
export function AdhkarIcon({ color, size }: IconProps) {
  return (
    <Frame size={size}>
      <Circle cx={8} cy={10} r={2.1} stroke={color} strokeWidth={1.6} />
      <Circle cx={12} cy={7.2} r={2.1} stroke={color} strokeWidth={1.6} />
      <Circle cx={16} cy={10} r={2.1} stroke={color} strokeWidth={1.6} />
      <Circle cx={14.2} cy={14.5} r={2.1} stroke={color} strokeWidth={1.6} />
      <Circle cx={9.8} cy={14.5} r={2.1} stroke={color} strokeWidth={1.6} />
      <Path d="M12 18.2v2" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Frame>
  );
}

/** Settings gear. */
export function SettingsIcon({ color, size }: IconProps) {
  return (
    <Frame size={size}>
      <Circle cx={12} cy={12} r={2.8} stroke={color} strokeWidth={1.7} />
      <Path
        d="M12 3.4v1.8M12 18.8v1.8M4.6 7l1.6.9M17.8 16.1l1.6.9M4.6 17l1.6-.9M17.8 7.9l1.6-.9M3.4 12h1.8M18.8 12h1.8"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
    </Frame>
  );
}
