import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { s, line } from './ui';

type Curve = { id: string; color: string; dash?: number[]; points: { x: number; y: number }[] };

export function ResponseChart({ curves }: { curves: Curve[] }) {
  const [width, setWidth] = useState(360);
  const height = Math.max(244, Math.min(420, Math.round(width * 0.62)));
  const levels = curves.flatMap((d) => d.points.map((p) => p.y));
  const low = Math.floor(Math.min(...levels) / 10) * 10;
  const step = Math.max(5, Math.ceil((Math.max(...levels) - low) / 25) * 5);

  const left = 48;
  const end = width - 24;
  const x = (hz: number) => left + ((end - left) * Math.log(hz / 10)) / Math.log(50);
  const y = (db: number) => height - 32 - ((height - 54) * (db - low)) / (5 * step);

  const levelsDb = Array.from({ length: 6 }, (_, i) => low + step * i);
  const frequencies = [10, 20, 50, 100, 200, 500];

  return (
    <View
      style={{ height, width: '100%' }}
      onLayout={(event) => {
        const measured = Math.round(event.nativeEvent.layout.width);
        if (measured > 0) setWidth(measured);
      }}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
      >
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
              top: y(db),
              right: width - left,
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
              left: x(hz),
              top: height - 14,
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
