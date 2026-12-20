import { startTransition, useRef, useState } from 'react';
import { Platform, Text, View, type GestureResponderEvent, type ViewProps } from 'react-native';
import { accent, line, s } from './ui';

export type VolumeRange = { lower: number; upper?: number };

export function volumeBounds(range: VolumeRange | undefined, maximum: number) {
  const upper = Math.min(range?.upper ?? maximum, maximum);
  return { lower: Math.min(range?.lower ?? 0, upper), upper };
}

export function matchesVolume(volume: number | undefined, range: VolumeRange | undefined, maximum: number) {
  const { lower, upper } = volumeBounds(range, maximum);
  if (lower === 0 && upper === maximum) return true;
  return volume !== undefined && volume >= lower && (upper === maximum || volume <= upper);
}

type Bound = 'lower' | 'upper';
type RangeKeyEvent = Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
const inset = 12;
const filterUpdateInterval = 100;
type Bounds = ReturnType<typeof volumeBounds>;
type Drag = {
  pageX: number;
  value: number;
  bound: Bound;
  coincident: boolean;
  bounds: Bounds;
  changed: boolean;
  lastUpdate: number;
};

export function VolumeRangeFilter({
  label,
  maximum,
  range,
  onChange,
}: {
  label: string;
  maximum: number;
  range?: VolumeRange;
  onChange: (range?: VolumeRange) => void;
}) {
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState<Bound>();
  const [preview, setPreview] = useState<Bounds>();
  const drag = useRef<Drag | null>(null);
  const { lower, upper } = preview ?? volumeBounds(range, maximum);
  const upperLabel = upper === maximum ? `${maximum}+` : String(upper);
  const trackWidth = Math.max(width - inset * 2, 1);
  const position = (value: number) => inset + (value / maximum) * trackWidth;

  function publish({ lower, upper }: Bounds) {
    onChange(lower === 0 && upper === maximum ? undefined : {
      lower,
      upper: upper === maximum ? undefined : upper,
    });
  }

  function change(bound: Bound, value: number, timestamp = 0) {
    const gesture = drag.current;
    const current = gesture?.bounds ?? { lower, upper };
    const next = {
      lower: bound === 'lower' ? Math.max(0, Math.min(current.upper, Math.round(value))) : current.lower,
      upper: bound === 'upper' ? Math.min(maximum, Math.max(current.lower, Math.round(value))) : current.upper,
    };
    if (next.lower === current.lower && next.upper === current.upper) return;
    if (!gesture) {
      publish(next);
      return;
    }

    // Keep the thumb and readout local while the expensive driver list updates less often.
    gesture.bounds = next;
    gesture.changed = true;
    setPreview(next);
    if (timestamp - gesture.lastUpdate >= filterUpdateInterval) {
      gesture.lastUpdate = timestamp;
      startTransition(() => publish(next));
    }
  }

  function start(event: GestureResponderEvent) {
    const { locationX, pageX } = event.nativeEvent;
    const lowerDistance = Math.abs(locationX - position(lower));
    const upperDistance = Math.abs(locationX - position(upper));
    const bound: Bound = lowerDistance < upperDistance || (lowerDistance === upperDistance && locationX < position(lower)) ? 'lower' : 'upper';
    const nearThumb = Math.min(lowerDistance, upperDistance) <= inset;
    const value = nearThumb ? (bound === 'lower' ? lower : upper) : (locationX - inset) / trackWidth * maximum;
    drag.current = {
      pageX,
      value,
      bound,
      coincident: lower === upper && nearThumb,
      bounds: { lower, upper },
      changed: false,
      lastUpdate: event.timeStamp,
    };
    if (!nearThumb) change(bound, value, event.timeStamp);
  }

  function move(event: GestureResponderEvent) {
    const gesture = drag.current;
    if (!gesture) return;
    const delta = event.nativeEvent.pageX - gesture.pageX;
    if (gesture.coincident && delta !== 0) {
      gesture.bound = delta < 0 ? 'lower' : 'upper';
      gesture.coincident = false;
    }
    change(gesture.bound, gesture.value + delta / trackWidth * maximum, event.timeStamp);
  }

  function finish() {
    const gesture = drag.current;
    drag.current = null;
    if (gesture?.changed) publish(gesture.bounds);
    setPreview(undefined);
  }

  function keyboard(event: RangeKeyEvent, bound: Bound) {
    const value = bound === 'lower' ? lower : upper;
    switch (event.nativeEvent.key) {
      case 'ArrowLeft':
      case 'ArrowDown': change(bound, value - 1); break;
      case 'ArrowRight':
      case 'ArrowUp': change(bound, value + 1); break;
      case 'Home': change(bound, 0); break;
      case 'End': change(bound, maximum); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <View style={{ flex: 1, flexBasis: 260, gap: 4 }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text style={s.note}>{label}</Text>
        <Text style={s.note}>{lower} – {upperLabel} L</Text>
      </View>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={start}
        onResponderMove={move}
        onResponderRelease={finish}
        onResponderTerminate={finish}
        onResponderTerminationRequest={() => false}
        style={{ height: 44, justifyContent: 'center', ...Platform.select({ web: { touchAction: 'none' } }) }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', left: inset, right: inset, height: 4, backgroundColor: line }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: position(lower), width: position(upper) - position(lower), height: 4, backgroundColor: accent }} />
        {(['lower', 'upper'] as const).map((bound) => {
          const value = bound === 'lower' ? lower : upper;
          const valueText = bound === 'upper' && upper === maximum ? `${maximum} litres and above` : `${value} litres`;
          return (
            <View
              key={bound}
              pointerEvents="none"
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={`${label} ${bound === 'lower' ? 'minimum' : 'maximum'}`}
              accessibilityValue={{ min: bound === 'lower' ? 0 : lower, max: bound === 'lower' ? upper : maximum, now: value, text: valueText }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(event) => change(bound, value + (event.nativeEvent.actionName === 'increment' ? 1 : -1))}
              {...(Platform.OS === 'web' ? {
                'aria-valuemin': bound === 'lower' ? 0 : lower,
                'aria-valuemax': bound === 'lower' ? upper : maximum,
                'aria-valuenow': value,
                'aria-valuetext': valueText,
                tabIndex: 0 as const,
                onKeyDown: (event: RangeKeyEvent) => keyboard(event, bound),
                onFocus: () => setFocused(bound),
                onBlur: () => setFocused(undefined),
              } : {})}
              style={{ position: 'absolute', left: position(value) - inset, width: inset * 2, height: inset * 2, borderRadius: inset, backgroundColor: 'white', borderWidth: focused === bound ? 3 : 2, borderColor: accent }}
            />
          );
        })}
      </View>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text style={s.note}>0 L</Text>
        <Text style={s.note}>{maximum}+ L</Text>
      </View>
    </View>
  );
}
