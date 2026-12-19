import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { s, line } from './ui';

type Curve = { id: string; color: string; dash?: number[]; points: { x: number; y: number }[] };
export function ResponseChart({ curves, wide = false }: { curves: Curve[]; wide?: boolean }) {
  const [width, setWidth] = useState(360);
  const levels = curves.flatMap((d) => d.points.map((p) => p.y));
  const low = Math.floor(Math.min(...levels) / 10) * 10;
  const step = Math.max(5, Math.ceil((Math.max(...levels) - low) / 25) * 5);
  const left = wide ? 36 : 48;
  const end = width - (wide ? 20 : 24);
  const x = (hz: number) => left + ((end - left) * Math.log(hz / 10)) / Math.log(50);
  const y = (db: number) => 212 - (190 * (db - low)) / (5 * step);
  const levelsDb = Array.from({ length: 6 }, (_, i) => low + step * i);
  const frequencies = [10, 20, 50, 100, 200, 500];

  return (
    <View
      style={wide ? { height: 244, marginHorizontal: -12 } : { aspectRatio: 360 / 244, width: '100%' }}
      onLayout={wide ? (event) => setWidth(event.nativeEvent.layout.width) : undefined}
    >
      {/* Match the percentage-positioned labels even before layout reports the width. */}
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} 244`} preserveAspectRatio="none">
        {levelsDb.map((db) => (
          <Line key={db} x1={left} x2={end} y1={y(db)} y2={y(db)} stroke={line} />
        ))}
        {curves.map((d) => (
          <Polyline
            key={d.id}
            fill="none"
            stroke={d.color}
            strokeDasharray={d.dash}
            strokeWidth={1.25}
            points={d.points.map((p) => x(p.x) + ',' + y(p.y)).join(' ')}
          />
        ))}
      </Svg>
      {/* Native text keeps the caption's font and size as the SVG scales. */}
      {levelsDb.map((db) => (
        <Text
          key={'db' + db}
          style={[
            s.note,
            {
              position: 'absolute',
              top: `${(100 * y(db)) / 244}%`,
              right: `${(100 * (width - left)) / width}%`,
              marginTop: -s.note.lineHeight / 2,
              marginRight: 5,
            },
          ]}
        >
          {db}
        </Text>
      ))}
      {frequencies.map((hz) => (
        <Text
          key={'hz' + hz}
          style={[
            s.note,
            {
              position: 'absolute',
              left: `${(100 * x(hz)) / width}%`,
              top: '94%',
              width: 40,
              marginLeft: -20,
              marginTop: -s.note.lineHeight / 2,
              textAlign: 'center',
            },
          ]}
        >
          {hz}
        </Text>
      ))}
    </View>
  );
}
