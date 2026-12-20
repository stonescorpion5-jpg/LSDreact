import { useState } from 'react';
import { router } from 'expo-router';
import Svg, { Line } from 'react-native-svg';
import { maxSplSweep, splSweep, sweep, limits, features } from '../acoustics';
import { Text, View, Pressable } from 'react-native';
import { ResponseChart } from '../ResponseChart';
import { useLibrary } from '../store';
import { accent, Choice, fontFamily, line, Page, SplitPanels, s } from '../ui';

const strokes = [
  { color: '#1764e8', dash: undefined },
  { color: '#e04b13', dash: [7, 3] },
  { color: '#008566', dash: [2, 3] },
  { color: '#823bd4', dash: [8, 3, 2, 3] },
  { color: '#d01f70', dash: undefined },
  { color: '#0084a8', dash: [4, 3] },
  { color: '#ad7100', dash: [9, 3] },
  { color: '#b92531', dash: [5, 2, 1, 2] },
];
const modes = ['Max SPL', 'SPL', 'Relative'] as const;
const descriptions = {
  SPL: 'Estimated dB SPL at 1 m · 1 W total · Frequency (Hz)',
  Relative:
    'Ideal response (dB) vs frequency (Hz). 0 dB is the mass-controlled reference, not maximum SPL.',
  'Max SPL':
    'Estimated dB SPL at 1 m · Limited by rated power and Xmax at each frequency (Hz). Excludes port losses and power compression.',
};
export default function Simulate() {
  const { data, save } = useLibrary();
  const [mode, setMode] = useState<(typeof modes)[number]>('Max SPL');

  const curves = data.designs.map((d, i) => {
    const driver = data.drivers.find((v) => v.id === d.driverId)!;
    const points =
      mode === 'Max SPL'
        ? maxSplSweep(d, driver)
        : mode === 'SPL'
          ? splSweep(d, driver)
          : sweep(d, driver);
    const { band, ib } = features(d.type);
    const speaker = `${d.nod} × ${driver.brand} ${driver.model}`;
    const volume = ib
      ? 'No box volume'
      : band
        ? `${(d.vb + d.frontVolume!).toFixed(2)} L net (${d.vb.toFixed(2)} L rear + ${d.frontVolume!.toFixed(2)} L front)`
        : `${d.vb.toFixed(2)} L net`;
    return { ...d, points, speaker, volume, ...strokes[i % strokes.length] };
  });
  const visible = curves.filter((d) => d.isDisplayed && d.points.length);
  return (
    <Page title="Simulate" maxWidth="100%">
      <SplitPanels
        largerPanel="main"
        mainOnRight
        main={
          <View style={s.card}>
            <Text style={s.heading}>Frequency response</Text>
            <Text style={s.note}>{descriptions[mode]}</Text>
            <Choice items={modes} value={mode} select={setMode} />
            {visible.length ? (
              <ResponseChart curves={visible} />
            ) : (
              <Text style={s.note}>
                {curves.length
                  ? 'No enabled curves for this view.'
                  : 'Create a design to see its response.'}
              </Text>
            )}
          </View>
        }
        side={
          <>
            {curves.map((d) => (
              <View key={d.id} style={[s.card, s.row]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Edit ' + d.name}
                  accessibilityHint={`${d.speaker}, ${d.type}, ${d.volume}`}
                  style={{ flex: 1, minWidth: 0 }}
                  onPress={() => router.navigate({ pathname: '/design', params: { editId: d.id } })}
                >
                  <View style={s.row}>
                    {d.points.length ? (
                      <Svg width={40} height={10}>
                        <Line
                          x1={0}
                          x2={40}
                          y1={5}
                          y2={5}
                          strokeWidth={1.25}
                          stroke={d.color}
                          strokeDasharray={d.dash}
                        />
                      </Svg>
                    ) : null}
                    <Text style={[s.heading, { flexShrink: 1 }]}>{d.name}</Text>
                  </View>
                  <Text style={s.note}>
                    {d.speaker}
                    {'\n'}
                    {d.type}
                    {d.isobaric ? ' · Isobaric' : ''}
                    {' · '}{d.volume}
                    {!d.points.length
                      ? '\nSizing only'
                      : mode === 'Relative'
                        ? '\n−3 dB vs ' +
                          (features(d.type).band ? 'peak' : '0 dB') +
                          ': ' +
                          limits(d.points, features(d.type).band)
                        : ''}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={d.name}
                  accessibilityState={{
                    checked: !!d.points.length && !!d.isDisplayed,
                    disabled: !d.points.length,
                  }}
                  disabled={!d.points.length}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  onPress={() =>
                    save({
                      ...data,
                      designs: data.designs.map((item) =>
                        item.id === d.id ? { ...item, isDisplayed: !item.isDisplayed } : item,
                      ),
                    })
                  }
                >
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderWidth: 1,
                      borderColor: d.points.length ? accent : line,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: d.points.length && d.isDisplayed ? accent : 'white',
                    }}
                  >
                    {d.points.length && d.isDisplayed ? (
                      <Text style={{ fontFamily, color: 'white', fontWeight: 'bold' }}>✓</Text>
                    ) : null}
                  </View>
                </Pressable>
              </View>
            ))}
          </>
        }
      />
    </Page>
  );
}
