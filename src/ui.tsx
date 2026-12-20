import { Children, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

export const fontFamily = Platform.select({
  web: '-apple-system, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  ios: 'System',
  default: 'sans-serif',
});

export const ink = '#171717',
  accent = '#000000',
  muted = '#565656',
  line = '#dedede',
  surface = '#f4f4f4';
export const designIconPath = 'M4 2h16v20H4z M12 5v2 M12 10a4.5 4.5 0 1 0 .01 0';
export const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  card: {
    backgroundColor: 'white',
    borderRadius: 0,
    borderWidth: 1,
    borderColor: line,
    padding: 16,
    gap: 12,
  },
  details: { gap: 12 },
  heading: { fontFamily, fontSize: 19, fontWeight: '700', color: ink },
  note: { fontFamily, fontSize: 15, lineHeight: 22, color: muted },
  label: { fontFamily, color: accent, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  error: {
    fontFamily,
    color: ink,
    fontWeight: '600',
    borderLeftWidth: 3,
    borderLeftColor: ink,
    paddingLeft: 10,
    fontSize: 15,
  },
  field: {
    fontFamily,
    padding: 12,
    borderRadius: 0,
    backgroundColor: surface,
    fontSize: 16,
    color: ink,
    minHeight: 46,
  },
});
export function Page({
  title,
  children,
  maxWidth = 760,
}: {
  title: string;
  children: ReactNode;
  maxWidth?: number | '100%';
}) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: 'white' }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: '100%',
          maxWidth,
          alignSelf: 'center',
          padding: 18,
          gap: 14,
          paddingBottom: 54,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <Text style={{ fontFamily, fontSize: 18, lineHeight: 20, fontWeight: '800', color: ink, flexShrink: 1 }}>
              Loudspeaker{'\n'}Designer
            </Text>
            <Svg
              width={42}
              height={42}
              viewBox="0 0 24 24"
              accessible={Platform.OS === 'web' ? undefined : false}
              aria-hidden={Platform.OS === 'web' ? true : undefined}
            >
              <Path
                d={designIconPath}
                fill="none"
                stroke={ink}
                strokeWidth={1.8}
                strokeLinejoin="miter"
                strokeLinecap="square"
              />
            </Svg>
          </View>
          <Text
            accessibilityRole="header"
            style={{ fontFamily, fontSize: 30, fontWeight: '800', color: ink, textAlign: 'right', flexShrink: 1 }}
          >
            {title}
          </Text>
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function CardGrid({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(0);
  const gap = 14;
  const columns = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const cardWidth = columns === 1 ? '100%' : Math.floor((width - gap * (columns - 1)) / columns);
  return (
    <View
      style={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap }}
      onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
    >
      {Children.map(children, (child) => (
        <View style={[s.card, { width: cardWidth, minWidth: 0 }]}>{child}</View>
      ))}
    </View>
  );
}

// Keep both panels mounted when resizing so form state and focus are preserved.
export function SplitPanels({
  main,
  side,
  largerPanel,
  mainOnRight = false,
  splitAt = 960,
}: {
  main: ReactNode;
  side: ReactNode;
  largerPanel?: 'main' | 'side';
  mainOnRight?: boolean;
  splitAt?: number;
}) {
  const [width, setWidth] = useState(0);
  const split = width >= splitAt;
  const mainFlex = largerPanel === 'main' ? 2 : 1;
  const sideFlex = largerPanel === 'side' ? 2 : 1;
  const direction = split ? (mainOnRight ? 'row-reverse' : 'row') : 'column';
  return (
    <View
      style={{ flexDirection: direction, gap: 14, alignItems: 'stretch' }}
      onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
    >
      <View style={{ gap: 14, minWidth: 0, flex: split ? mainFlex : undefined }}>{main}</View>
      <View style={{ gap: 14, minWidth: 0, flex: split ? sideFlex : undefined }}>{side}</View>
    </View>
  );
}

export function Button({
  label,
  onPress,
  primary,
  danger,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: danger ? 'white' : primary ? accent : '#ebebeb',
        borderWidth: danger ? 1 : 0,
        borderColor: '#999999',
        opacity: pressed ? 0.65 : 1,
        paddingHorizontal: 15,
        paddingVertical: 12,
        minHeight: 44,
        borderRadius: 0,
        justifyContent: 'center',
        maxWidth: '100%',
      })}
    >
      <Text
        style={{
          fontFamily,
          fontWeight: '600',
          textAlign: 'center',
          color: primary ? 'white' : ink,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  value,
  onChange,
  text = false,
}: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  text?: boolean;
}) {
  return (
    <View
      style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, flexBasis: text ? '100%' : 128, gap: 5 }}
    >
      <Text style={s.note}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[s.field, !onChange && { color: muted, backgroundColor: '#e8e8e8' }]}
        readOnly={!onChange}
        value={value}
        onChangeText={(v) => onChange?.(text ? v : v.replace(',', '.'))}
        keyboardType={text ? 'default' : 'decimal-pad'}
      />
    </View>
  );
}
export function Choice<T extends string>({
  items,
  value,
  select,
  label = (item) => item,
}: {
  items: readonly T[];
  value: T;
  select: (v: T) => void;
  label?: (item: T) => string;
}) {
  return (
    <View style={s.row}>
      {items.map((item) => (
        <Button
          key={item}
          label={label(item)}
          primary={value === item}
          onPress={() => select(item)}
        />
      ))}
    </View>
  );
}
export function Confirm({ label, action }: { label: string; action: () => void }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <View style={s.row}>
      <Button
        danger
        label={'Confirm ' + label.toLowerCase()}
        onPress={() => {
          setAsking(false);
          action();
        }}
      />
      <Button label="Cancel" onPress={() => setAsking(false)} />
    </View>
  ) : (
    <Button danger label={label} onPress={() => setAsking(true)} />
  );
}
export function Dropdown<T extends string>({
  label,
  options,
  value,
  select,
}: {
  label: string;
  options: { label: string; value: T }[];
  value: T;
  select: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.note}>{label}</Text>
      {Platform.OS === 'web' ? (
        <select
          aria-label={label}
          value={value}
          onChange={(event) => select(event.target.value as T)}
          style={{ ...s.field, border: 0, width: '100%' }}
        >
          {!current ? (
            <option value={value} disabled>
              Choose {label.toLowerCase()}
            </option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityValue={{ text: current?.label }}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
            style={[
              s.row,
              { backgroundColor: surface, padding: 12, borderRadius: 0, minHeight: 46 },
            ]}
          >
            <Text style={{ fontFamily, flex: 1, color: ink, fontSize: 16 }}>
              {current?.label ?? 'Choose ' + label.toLowerCase()}
            </Text>
            <Text style={{ fontFamily, color: accent }}>{open ? '▲' : '▼'}</Text>
          </Pressable>
          {open ? (
            <ScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 240 }}
            >
              {options.map((option) => (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: option.value === value }}
                  style={{
                    padding: 14,
                    backgroundColor: option.value === value ? '#e8e8e8' : 'white',
                  }}
                  onPress={() => {
                    select(option.value);
                    setOpen(false);
                  }}
                >
                  <Text style={{ fontFamily, color: ink, fontSize: 16 }}>{option.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
        </>
      )}
    </View>
  );
}

export function CountInput({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: string;
  step: number;
  onChange: (v: string) => void;
}) {
  const count = Number(value);
  function adjust(up: boolean) {
    const units = count / step;
    const next = step * (up ? Math.floor(units) + 1 : Math.ceil(units) - 1);
    if (Number.isSafeInteger(next)) onChange(String(Math.max(step, next)));
  }
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.note}>{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: surface,
          borderRadius: 0,
          alignItems: 'center',
        }}
      >
        <TextInput
          accessibilityLabel={label}
          keyboardType="number-pad"
          value={value}
          style={[s.field, { flex: 1 }]}
          onChangeText={(v) => {
            if (/^\d*$/.test(v)) onChange(v);
          }}
        />
        <View>
          {[true, false].map((up) => (
            <Pressable
              key={String(up)}
              accessibilityRole="button"
              accessibilityLabel={(up ? 'Increase' : 'Decrease') + ' number of drivers'}
              disabled={!up && count <= step}
              onPress={() => adjust(up)}
              style={({ pressed }) => ({
                width: 48,
                height: Platform.OS === 'web' ? 24 : 34,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed || (!up && count <= step) ? 0.4 : 1,
              })}
            >
              <Text style={{ fontFamily, color: accent, fontSize: 13 }}>{up ? '▲' : '▼'}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
