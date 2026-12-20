import Svg, { Path } from 'react-native-svg';
import { Platform } from 'react-native';
import type { Kind } from './acoustics';
import { ink } from './ui';

// Cross-section paths from the approved standard and clamshell icon set.
const paths: Record<Kind, { standard: string; isobaric: string }> = {
  'Ported': {
    standard:
      'M52 18 V10 H8 V54 H52 V50 M52 44 V36 ' +
      'M52 18 L42 24 V30 L52 36 M42 24 H37 V30 H42 ' +
      'M38 44 H52 M38 50 H52',
    isobaric:
      'M44 18 V10 H6 V54 H44 V50 M44 44 V36 ' +
      'M44 18 L35 24 V30 L44 36 M35 24 H30 V30 H35 ' +
      'M48 18 L57 24 V30 L48 36 M57 24 H62 V30 H57 ' +
      'M44 18 H48 M44 36 H48 ' +
      'M30 44 H44 M30 50 H44',
  },
  'Sealed': {
    standard:
      'M52 18 V10 H8 V54 H52 V36 ' +
      'M52 18 L42 24 V30 L52 36 M42 24 H37 V30 H42',
    isobaric:
      'M44 18 V10 H6 V54 H44 V36 ' +
      'M44 18 L35 24 V30 L44 36 M35 24 H30 V30 H35 ' +
      'M48 18 L57 24 V30 L48 36 M57 24 H62 V30 H57 ' +
      'M44 18 H48 M44 36 H48',
  },
  'Bandpass 4': {
    standard:
      'M58 44 V10 H6 V54 H58 V50 ' +
      'M31 10 V18 M31 36 V54 ' +
      'M31 18 L21 24 V30 L31 36 M21 24 H16 V30 H21 ' +
      'M44 44 H58 M44 50 H58',
    isobaric:
      'M58 44 V10 H6 V54 H58 V50 ' +
      'M28 10 V18 M28 36 V54 ' +
      'M28 18 L19 24 V30 L28 36 M19 24 H14 V30 H19 ' +
      'M32 18 L41 24 V30 L32 36 M41 24 H46 V30 H41 ' +
      'M28 18 H32 M28 36 H32 ' +
      'M44 44 H58 M44 50 H58',
  },
  'Bandpass 6 parallel': {
    standard:
      'M58 44 V10 H6 V44 M6 50 V54 H58 V50 ' +
      'M31 10 V18 M31 36 V54 ' +
      'M31 18 L21 24 V30 L31 36 M21 24 H16 V30 H21 ' +
      'M6 44 H20 M6 50 H20 ' +
      'M44 44 H58 M44 50 H58',
    isobaric:
      'M58 44 V10 H6 V44 M6 50 V54 H58 V50 ' +
      'M28 10 V18 M28 36 V54 ' +
      'M28 18 L19 24 V30 L28 36 M19 24 H14 V30 H19 ' +
      'M32 18 L41 24 V30 L32 36 M41 24 H46 V30 H41 ' +
      'M28 18 H32 M28 36 H32 ' +
      'M6 44 H19 M6 50 H19 ' +
      'M44 44 H58 M44 50 H58',
  },
  'Bandpass 6 series': {
    standard:
      'M58 44 V10 H6 V54 H58 V50 ' +
      'M31 10 V18 M31 36 V44 M31 50 V54 ' +
      'M31 18 L21 24 V30 L31 36 M21 24 H16 V30 H21 ' +
      'M21 44 H36 M21 50 H36 ' +
      'M44 44 H58 M44 50 H58',
    isobaric:
      'M58 44 V10 H6 V54 H58 V50 ' +
      'M28 10 V18 M28 36 V44 M28 50 V54 ' +
      'M28 18 L19 24 V30 L28 36 M19 24 H14 V30 H19 ' +
      'M32 18 L41 24 V30 L32 36 M41 24 H46 V30 H41 ' +
      'M28 18 H32 M28 36 H32 ' +
      'M19 44 H33 M19 50 H33 ' +
      'M44 44 H58 M44 50 H58',
  },
  'Infinite baffle': {
    standard:
      'M36 6 V23 M36 41 V58 ' +
      'M36 23 L26 29 V35 L36 41 M26 29 H21 V35 H26',
    isobaric:
      'M30 6 V23 M30 41 V58 ' +
      'M30 23 L21 29 V35 L30 41 M21 29 H16 V35 H21 ' +
      'M34 23 L43 29 V35 L34 41 M43 29 H48 V35 H43 ' +
      'M30 23 H34 M30 41 H34',
  },
  'Passive radiator': {
    standard:
      'M8 23 V10 H52 V23 M52 41 V54 H8 V41 ' +
      'M52 23 L42 29 V35 L52 41 M42 29 H37 V35 H42 ' +
      'M8 23 L18 29 V35 L8 41 M18 31 H22 V33 H18',
    isobaric:
      'M44 23 V10 H6 V23 M6 41 V54 H44 V41 ' +
      'M44 23 L35 29 V35 L44 41 M35 29 H30 V35 H35 ' +
      'M48 23 L57 29 V35 L48 41 M57 29 H62 V35 H57 ' +
      'M44 23 H48 M44 41 H48 ' +
      'M6 23 L16 29 V35 L6 41 M16 31 H20 V33 H16',
  },
};

export function EnclosureIcon({ type, isobaric = false }: { type: Kind; isobaric?: boolean }) {
  const path = paths[type];
  return (
    <Svg
      width={64}
      height={64}
      viewBox="0 0 64 64"
      accessible={Platform.OS === 'web' ? undefined : false}
      aria-hidden={Platform.OS === 'web' ? true : undefined}
      style={{ flexShrink: 0 }}
    >
      <Path
        d={isobaric ? path.isobaric : path.standard}
        fill="none"
        stroke={ink}
        strokeWidth={2.4}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}
