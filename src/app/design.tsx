import { Fragment, useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import type { BottomTabNavigationProp } from 'expo-router/tabs';
import { ResponseChart } from '../ResponseChart';
import { EnclosureIcon } from '../EnclosureIcon';
import { butterworthQtc, sealedStartVolume } from '../lib/calculations';
import {
  maxSplSweep,
  types,
  features,
  calculate,
  radiator,
  designPort,
  portScale,
  type PortShape,
  effectiveVas,
  volumeFactor,
} from '../acoustics';
import { Pressable, Text, TextInput, View } from 'react-native';
import { positive, rebuild, upsert, type Design, type Driver } from '../model';
import { useToast } from '../toast';
import { useLibrary } from '../store';
import { accent, Button, CardGrid, Choice, Confirm, CountInput, Dropdown, Field, Page, SplitPanels, s } from '../ui';

function useValidationToast(message: string, key: string, kind: 'error' | 'warning') {
  const { show, dismiss } = useToast();
  useFocusEffect(useCallback(() => {
    if (!message) return;
    const timer = setTimeout(() => show(message, kind, { key }), 500);
    return () => {
      clearTimeout(timer);
      dismiss(key);
    };
  }, [message, key, kind, show, dismiss]));
}

const litresPerCubicFoot = 28.316846592;
// Each entry records the driver configuration it was entered for. Saved
// volumes are already totals, while recommendations are for one driver.
type Volume = { text: string; unit: 'L' | 'ft³'; factor: number };
function litres(value: number, factor = 1): Volume {
  return { text: String(value), unit: 'L', factor };
}
function inLitres(value: Volume, factor: number) {
  return (
    Number(value.text) * (value.unit === 'L' ? 1 : litresPerCubicFoot) * (factor / value.factor)
  );
}

const unitNames = { L: 'litres', 'ft³': 'cubic feet', cm: 'centimetres', in: 'inches' };
type LengthUnit = 'cm' | 'in';
function UnitToggle<T extends keyof typeof unitNames>({
  label,
  options,
  unit,
  select,
}: {
  label: string;
  options: readonly T[];
  unit: T;
  select: (next: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {options.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="button"
          accessibilityLabel={label + ' in ' + unitNames[option]}
          accessibilityState={{ selected: option === unit }}
          onPress={() => select(option)}
          style={{
            backgroundColor: option === unit ? accent : '#ebebeb',
            width: 38,
            height: 32,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Text style={[s.note, { fontWeight: '600', color: option === unit ? 'white' : accent }]}>
            {option}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function VolumeField({
  factor,
  label,
  value,
  onChange,
}: {
  label: string;
  value: Volume;
  factor: number;
  onChange: (v: Volume) => void;
}) {
  const [unit, select] = useState(value.unit);
  // Preserve the original entry so switching units never rounds the design itself.
  const converted = inLitres(value, factor) / (unit === 'L' ? 1 : litresPerCubicFoot);
  const display =
    (unit === value.unit && factor === value.factor) || !value.text || !Number.isFinite(converted)
      ? value.text
      : String(Number(converted.toPrecision(7)));
  return (
    <View style={{ flexGrow: 1, flexBasis: 152, gap: 5 }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text style={s.note}>{label}</Text>
        <UnitToggle label={label} options={['L', 'ft³'] as const} unit={unit} select={select} />
      </View>
      <TextInput
        accessibilityLabel={label + ' (' + unit + ')'}
        style={s.field}
        keyboardType="decimal-pad"
        value={display}
        onChangeText={(text) => onChange({ text: text.replace(',', '.'), unit, factor })}
      />
    </View>
  );
}

type PortEntry = { text: string; unit: LengthUnit; shape: PortShape };
function portDiameter(entry: PortEntry) {
  return (Number(entry.text) * (entry.unit === 'cm' ? 1 : 2.54)) / portScale(entry.shape);
}
function portEntry(cm: number): PortEntry {
  return { text: String(cm), unit: 'cm', shape: 'Round' };
}

function PortSection({
  title,
  shape,
  changeShape,
  entry,
  changeEntry,
  count,
  changeCount,
  unit,
  selectUnit,
  spec,
  automatic,
}: {
  title: string;
  shape: PortShape;
  changeShape: (shape: PortShape) => void;
  entry?: PortEntry;
  changeEntry: (entry?: PortEntry) => void;
  count: string;
  changeCount: (value: string) => void;
  unit: LengthUnit;
  selectUnit: (u: LengthUnit) => void;
  spec?: ReturnType<typeof designPort>;
  automatic: boolean;
}) {
  const scale = unit === 'cm' ? 1 : 2.54;
  const size = entry ? portDiameter(entry) * portScale(shape) : spec?.size;
  const display =
    entry && entry.unit === unit && entry.shape === shape
      ? entry.text
      : size && Number.isFinite(size)
        ? String(Number((size / scale).toFixed(4)))
        : '';
  return (
    <View style={{ gap: 10 }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text style={s.label}>{title}</Text>
        <UnitToggle label={title} options={['cm', 'in'] as const} unit={unit} select={selectUnit} />
      </View>
      <View style={s.row}>
        <Choice items={['Round', 'Square'] as const} value={shape} select={changeShape} />
        {automatic && entry ? <Button label="Reset size" onPress={() => changeEntry()} /> : null}
      </View>
      <View style={s.row}>
        <Field label="Ports" value={count} onChange={changeCount} />
        <Field
          label={(shape === 'Round' ? 'Diameter' : 'Side') + ' (' + unit + ')'}
          value={display}
          onChange={(text) => changeEntry({ text, unit, shape })}
        />
        <Field
          label={'Length (' + unit + ')'}
          value={spec && spec.length > 0 ? (spec.length / scale).toFixed(2) : '—'}
        />
      </View>
      {spec ? (
        <Text style={s.note}>
          Area per port {(spec.area / scale ** 2).toFixed(2)} {unit}²
          {spec.n > 1
            ? ' · Total ' + ((spec.area * spec.n) / scale ** 2).toFixed(2) + ' ' + unit + '²'
            : ''}
        </Text>
      ) : null}
      {shape === 'Square' ? (
        <Text style={s.note}>
          Width and height are equal. Length uses an equal-area round port estimate.
        </Text>
      ) : null}
    </View>
  );
}

function defaults(driver: Driver, type: Design['type']) {
  const ported = type !== 'Sealed' && type !== 'Bandpass 4';
  let volume = ported ? driver.recPortedVb : sealedStartVolume(driver.vas, driver.qts!);
  if (type === 'Bandpass 4') {
    // Keep the original rear chamber starting point independent of sealed presets.
    const denominator = (0.577 / driver.qts!) ** 2 - 1;
    volume = Math.round(100 * (denominator > 0.1 ? driver.vas / denominator : 1.5 * driver.vas)) / 100;
  }
  return {
    driverId: driver.id,
    type,
    alignment: 'Custom' as NonNullable<Design['alignment']>,
    vb: litres(volume || 50),
    fb: String((ported ? driver.recPortedFb : driver.recSealedFb) || 45),
  };
}

function Editor({ existing, close }: { existing?: Design; close: () => void }) {
  const { data, save } = useLibrary();
  const { unit } = data;
  const [boxUnit, setBoxUnit] = useState<LengthUnit>(unit);
  const [portUnit, setPortUnit] = useState<LengthUnit>(unit);
  const [designId] = useState(() => existing?.id ?? String(Date.now()));
  const first = data.drivers.find((d) => d.id === existing?.driverId) ?? data.drivers[0];
  const originalFactor = existing ? volumeFactor(existing.nod, existing.isobaric) : 1;
  const [form, update] = useState(() => ({
    ...defaults(first, existing?.type ?? data.defaultType),
    ...(existing ? { vb: litres(existing.vb, originalFactor), fb: String(existing.fb) } : {}),
    alignment: existing?.alignment ?? 'Custom',
    isobaric: existing?.isobaric ?? false,
    frontVolume: existing?.frontVolume ? litres(existing.frontVolume, originalFactor) : litres(20),
    frontHz: String(existing?.frontHz ?? 85),
    frontPorts: String(existing?.frontPorts ?? 1),
    rearShape: existing?.rearShape ?? 'Round',
    frontShape: existing?.frontShape ?? 'Round',
    regularPort:
      existing?.type === 'Ported' && existing.rearDiameter
        ? portEntry(existing.rearDiameter)
        : undefined,
    rearPort: portEntry(existing?.type.startsWith('Bandpass') ? (existing.rearDiameter ?? 10) : 10),
    frontPort: portEntry(existing?.frontDiameter ?? 10),
    radiatorArea: String(existing?.radiatorArea ?? ''),
    compliance: String(existing?.compliance ?? ''),
    movingMass: String(existing?.movingMass ?? ''),
    name: existing?.name ?? '',
    nod: String(existing?.nod ?? 1),
    np: String(existing?.np ?? 1),
    width: { text: String(existing?.box?.width[unit] ?? (unit === 'cm' ? 45 : 18)), unit },
    height: { text: String(existing?.box?.height[unit] ?? (unit === 'cm' ? 55 : 22)), unit },
  }));
  const [brandFilter, setBrand] = useState('');
  const [sizeFilter, setSize] = useState('');
  const brands = [...new Set(data.drivers.map((d) => d.brand))].sort((a, b) => a.localeCompare(b));
  const brand = brands.includes(brandFilter) ? brandFilter : '';
  const byBrand = data.drivers.filter((d) => !brand || d.brand === brand);
  const sizes = [...new Set(byBrand.map((d) => d.size))].sort((a, b) => a - b);
  const size = sizes.includes(Number(sizeFilter)) ? sizeFilter : '';
  const matching = byBrand.filter((d) => !size || d.size === Number(size));
  const driver = matching.find((d) => d.id === form.driverId);
  const { show } = useToast();
  const set = update;
  const { band, rear, pr, ib, presets } = features(form.type);
  const standard = form.type === 'Ported' || form.type === 'Sealed';
  const count = Number(form.nod);
  const factor =
    Number.isSafeInteger(count) && count > 0 && (!form.isobaric || count % 2 === 0)
      ? volumeFactor(count, form.isobaric)
      : form.vb.factor;
  const custom = form.alignment === 'Custom';
  function field(
    key: Exclude<
      keyof typeof form,
      | 'driverId'
      | 'type'
      | 'name'
      | 'alignment'
      | 'isobaric'
      | 'vb'
      | 'frontVolume'
      | 'regularPort'
      | 'rearPort'
      | 'frontPort'
      | 'rearShape'
      | 'frontShape'
      | 'width'
      | 'height'
    >,
    label: string,
  ) {
    return (
      <Field label={label} value={form[key]} onChange={(value) => set({ ...form, [key]: value })} />
    );
  }
  function dimension(key: 'width' | 'height', label: string) {
    const entry = form[key];
    const converted = Number(entry.text) * (boxUnit === 'cm' ? 2.54 : 1 / 2.54);
    const value =
      entry.unit === boxUnit || !entry.text || !Number.isFinite(converted)
        ? entry.text
        : String(Number(converted.toPrecision(7)));
    return (
      <Field
        label={label + ' (' + boxUnit + ')'}
        value={value}
        onChange={(text) => set({ ...form, [key]: { text, unit: boxUnit } })}
      />
    );
  }
  function draft(): Design {
    if (!driver) throw Error('Select a driver.');
    function length(v: string, source: LengthUnit = unit) {
      const cm = Number(v) * (source === 'cm' ? 1 : 2.54);
      return { cm, in: cm / 2.54 };
    }
    if (standard && (!positive(Number(form.width.text)) || !positive(Number(form.height.text))))
      throw Error('Enter positive dimensions.');
    return calculate(
      {
        id: designId,
        name: form.name.trim(),
        driverId: driver.id,
        type: form.type,
        alignment: form.alignment,
        isobaric: form.isobaric,
        nod: Number(form.nod),
        np: rear ? Number(form.np) : 1,
        vb: ib ? 0 : inLitres(form.vb, factor),
        fb: rear || pr ? Number(form.fb) : 0,
        isDisplayed: pr
          ? false
          : existing?.type === 'Passive radiator'
            ? true
            : (existing?.isDisplayed ?? true),
        ...(standard
          ? {
              box: {
                width: length(form.width.text, form.width.unit),
                height: length(form.height.text, form.height.unit),
                depth: length('0'),
              },
              bracing: existing?.bracing,
            }
          : {}),
        ...(band
          ? {
              frontVolume: inLitres(form.frontVolume, factor),
              frontHz: Number(form.frontHz),
              frontPorts: Number(form.frontPorts),
              frontShape: form.frontShape,
              frontDiameter: portDiameter(form.frontPort),
            }
          : {}),
        ...(rear
          ? {
              rearShape: form.rearShape,
              rearDiameter: band
                ? portDiameter(form.rearPort)
                : form.regularPort
                  ? portDiameter(form.regularPort)
                  : undefined,
            }
          : {}),
        ...(pr
          ? {
              radiatorArea: Number(form.radiatorArea),
              compliance: Number(form.compliance),
              movingMass: Number(form.movingMass),
            }
          : {}),
      },
      driver,
    );
  }
  const { preview, issue } = (() => {
    try {
      return { preview: draft(), issue: '' };
    } catch (e) {
      return { preview: undefined, issue: (e as Error).message };
    }
  })();
  const rearSpec = preview && rear ? designPort(preview) : undefined;
  const frontSpec = preview && band ? designPort(preview, true) : undefined;
  const invalidLength = [rearSpec, frontSpec].some((spec) => spec && spec.length <= 0);
  useValidationToast(issue, 'design-validation', 'error');
  function submit() {
    if (invalidLength) {
      show('Adjust the port dimensions to get a positive length before saving.', 'warning');
      return;
    }
    try {
      const design = draft();
      save(rebuild({ ...data, designs: upsert(data.designs, design) }, (message) => show(message, 'warning')));
      close();
    } catch (e) {
      show((e as Error).message, 'error', { key: 'design-validation' });
    }
  }
  return (
    <Page title={existing ? 'Edit design' : 'New design'} maxWidth="100%">
      <SplitPanels
        largerPanel="side"
        main={
          <>
            <TextInput
              accessibilityLabel="Design name"
              placeholder="Design name"
              placeholderTextColor={s.note.color}
              style={s.field}
              value={form.name}
              onChangeText={(name) => set({ ...form, name })}
            />
            <View style={s.card}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Dropdown
                    label="Brand"
                    options={[
                      { value: '', label: 'All brands' },
                      ...brands.map((value) => ({ value, label: value })),
                    ]}
                    value={brand}
                    select={(next) => {
                      setBrand(next);
                      if (
                        !data.drivers.some((d) => (!next || d.brand === next) && d.size === Number(size))
                      )
                        setSize('');
                    }}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Dropdown
                    label="Size"
                    options={[
                      { value: '', label: 'All sizes' },
                      ...sizes.map((n) => ({ value: String(n), label: n + '″' })),
                    ]}
                    value={size}
                    select={setSize}
                  />
                </View>
              </View>
              <Dropdown
                label="Driver"
                options={matching.map((d) => ({ value: d.id, label: d.brand + ' ' + d.model }))}
                value={form.driverId}
                select={(id) => {
                  const selected = matching.find((d) => d.id === id);
                  if (selected && id !== form.driverId)
                    set({ ...form, ...defaults(selected, form.type), alignment: form.alignment });
                }}
              />
              <Dropdown
                label="Enclosure type"
                options={types.map((type) => ({ value: type, label: type }))}
                value={form.type}
                select={(type) => {
                  if (type !== form.type)
                    set({ ...form, ...defaults(driver ?? first, type), driverId: form.driverId });
                }}
              />
              {presets.length > 1 ? (
                <Choice
                  items={presets}
                  label={(item) => (item === 'Custom' ? 'Recommended' : item)}
                  value={form.alignment}
                  select={(alignment) => {
                    if (driver && form.type === 'Sealed' && alignment === 'Custom') {
                      set({ ...form, alignment, vb: defaults(driver, form.type).vb });
                    } else {
                      set({ ...form, alignment });
                    }
                  }}
                />
              ) : null}
              <Text style={s.label}>DRIVER MOUNTING · Qts {driver?.qts?.toFixed(5)}</Text>
              <Choice
                items={['Standard', 'Isobaric'] as const}
                value={form.isobaric ? 'Isobaric' : 'Standard'}
                select={(mode) =>
                  set({ ...form, isobaric: mode === 'Isobaric', nod: mode === 'Isobaric' ? '2' : '1' })
                }
              />
              <CountInput
                label="Number of drivers"
                value={form.nod}
                step={form.isobaric ? 2 : 1}
                onChange={(nod) => set({ ...form, nod })}
              />
              {form.isobaric ? (
                <Text style={s.note}>
                  Closely coupled pairs. Two drivers share one exposed cone and half the single-driver
                  Vas.
                </Text>
              ) : null}
              {ib ? (
                <Text style={s.note}>
                  Assumes complete front and rear isolation with negligible rear stiffness.
                </Text>
              ) : null}
              {band ? (
                <Text style={s.label}>
                  REAR ·{' '}
                  {rear
                    ? form.type === 'Bandpass 6 series'
                      ? 'VENT TO FRONT'
                      : 'VENT TO AIR'
                    : 'SEALED'}
                </Text>
              ) : null}
              <View style={[s.row, { alignItems: 'flex-end' }]}>
                {!ib && custom ? (
                  <VolumeField
                    factor={factor}
                    label={band ? 'Rear net' : 'Volume'}
                    value={form.vb}
                    onChange={(vb) => set({ ...form, vb })}
                  />
                ) : null}
                {(rear || pr) && custom ? field('fb', band ? 'Rear tuning (Hz)' : 'Tuning (Hz)') : null}
              </View>
              {form.type === 'Sealed' && custom && driver ? (
                <Text style={s.note}>
                  {driver.qts! >= butterworthQtc
                    ? 'Qts is too high for Butterworth B2. The editable starting volume uses 1.5 × effective Vas.'
                    : 'Recommended targets Qtc 0.707. Select it again to reset the volume.'}
                </Text>
              ) : null}
              {standard ? (
                <View style={{ gap: 5 }}>
                  <View style={[s.row, { justifyContent: 'space-between' }]}>
                    <Text style={s.label}>BOX DIMENSIONS</Text>
                    <UnitToggle
                      label="Dimensions"
                      options={['cm', 'in'] as const}
                      unit={boxUnit}
                      select={setBoxUnit}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {dimension('width', 'Width')}
                    {dimension('height', 'Height')}
                    <Field
                      label={'Depth (' + boxUnit + ')'}
                      value={preview?.box?.depth[boxUnit].toFixed(2) ?? '—'}
                    />
                  </View>
                </View>
              ) : null}
              {rear ? (
                <PortSection
                  title={
                    !band ? 'PORT' : form.type === 'Bandpass 6 series' ? 'INTERNAL PORT' : 'REAR PORT'
                  }
                  shape={form.rearShape}
                  changeShape={(rearShape) => set({ ...form, rearShape })}
                  entry={band ? form.rearPort : form.regularPort}
                  changeEntry={(entry) =>
                    set(band ? { ...form, rearPort: entry! } : { ...form, regularPort: entry })
                  }
                  count={form.np}
                  changeCount={(np) => set({ ...form, np })}
                  unit={portUnit}
                  selectUnit={setPortUnit}
                  spec={rearSpec}
                  automatic={!band}
                />
              ) : null}
              {form.type === 'Bandpass 6 series' ? (
                <Text style={s.note}>Internal vent tuning uses the rear volume alone.</Text>
              ) : null}
              {band ? (
                <>
                  <Text style={s.label}>FRONT · VENT TO AIR</Text>
                  <View style={[s.row, { alignItems: 'flex-end' }]}>
                    <VolumeField
                      factor={factor}
                      label="Front net"
                      value={form.frontVolume}
                      onChange={(frontVolume) => set({ ...form, frontVolume })}
                    />
                    {field('frontHz', 'Front tuning (Hz)')}
                  </View>
                  <PortSection
                    title="FRONT PORT"
                    shape={form.frontShape}
                    changeShape={(frontShape) => set({ ...form, frontShape })}
                    entry={form.frontPort}
                    changeEntry={(entry) => set({ ...form, frontPort: entry! })}
                    count={form.frontPorts}
                    changeCount={(frontPorts) => set({ ...form, frontPorts })}
                    unit={portUnit}
                    selectUnit={setPortUnit}
                    spec={frontSpec}
                    automatic={false}
                  />
                  <Text style={s.note}>
                    Starting values only. Use net volumes after subtracting driver, duct and brace
                    displacement.
                  </Text>
                </>
              ) : null}
              {rear || band ? (
                <Text style={s.note}>Length assumes one flanged end and one free end.</Text>
              ) : null}
              {pr ? (
                <>
                  <Text style={s.label}>ONE PASSIVE RADIATOR</Text>
                  <View style={s.row}>
                    {field('radiatorArea', 'Area (cm²)')}
                    {field('compliance', 'Cms (mm/N)')}
                    {field('movingMass', 'Moving mass (g)')}
                  </View>
                </>
              ) : null}
            </View>
          </>
        }
        side={
          <View style={s.card}>
            {preview && driver ? (
              <Details d={preview} driver={driver} unit={standard ? boxUnit : unit} />
            ) : null}
            {preview && driver ? (
              <View style={{ gap: 4 }}>
                <Text style={s.heading}>Max SPL preview</Text>
                {pr ? (
                  <Text style={s.note}>Passive radiator designs support mass sizing only.</Text>
                ) : (
                  <>
                    <Text style={s.note}>
                      Estimated dB SPL at 1 m · Limited by rated power and Xmax at each frequency (Hz).
                    </Text>
                    <ResponseChart
                      curves={[{ id: 'preview', color: accent, points: maxSplSweep(preview, driver) }]}
                    />
                  </>
                )}
              </View>
            ) : null}
            <Button primary label="Save design" onPress={submit} />
            <Button label="Cancel" onPress={close} />
          </View>
        }
      />
    </Page>
  );
}
export default function Designs() {
  const { data, save } = useLibrary();
  const { editId: editing } = useLocalSearchParams<{ editId?: string }>();
  const navigation = useNavigation<BottomTabNavigationProp<{ design: { editId?: string } }>>();
  function edit(editId?: string) {
    navigation.setParams({ editId });
  }
  useEffect(() => {
    return navigation.addListener('tabPress', (event) => {
      if (editing === undefined) return;
      // Prevent the default tab action from restoring the previous editor parameters.
      event.preventDefault();
      navigation.navigate('design', {});
    });
  }, [editing, navigation]);
  const { unit } = data;
  if (!data.drivers.length)
    return (
      <Page title="Designs" maxWidth="100%">
        <Text style={s.note}>Add a driver in Drivers first.</Text>
      </Page>
    );
  const existing = data.designs.find((d) => d.id === editing);
  if (editing === 'new' || existing)
    return <Editor key={editing + unit} existing={existing} close={() => edit(undefined)} />;
  return (
    <Page title="Designs" maxWidth="100%">
      <Button primary label="+ New design" onPress={() => edit('new')} />
      {!data.designs.length ? (
        <Text style={s.note}>
          Choose a driver to calculate your first enclosure. Compare saved curves in Simulate.
        </Text>
      ) : null}
      <CardGrid>
        {data.designs.map((d) => {
          const driver = data.drivers.find((item) => item.id === d.driverId);

          return (
            <Fragment key={d.id}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                  <Text style={s.label}>
                    {d.type.toUpperCase()}
                    {d.isobaric ? ' · ISOBARIC' : ''}
                  </Text>
                  <Text style={s.heading}>{d.name}</Text>
                </View>
                <EnclosureIcon type={d.type} isobaric={d.isobaric} />
              </View>
              <SplitPanels
                splitAt={640}
                largerPanel="side"
                main={
                  <Text style={s.note}>
                    {d.nod} × {driver?.brand} {driver?.model}
                  </Text>
                }
                side={driver ? <Details d={d} driver={driver} unit={unit} /> : null}
              />
              <View style={[s.row, { marginTop: 'auto' }]}>
                <Button label="Edit" onPress={() => edit(d.id)} />
                <Confirm
                  label="Delete"
                  action={() =>
                    save({ ...data, designs: data.designs.filter((item) => item.id !== d.id) })
                  }
                />
              </View>
            </Fragment>
          );
        })}
      </CardGrid>
    </Page>
  );
}
function Details({ d, driver, unit }: { d: Design; driver: Driver; unit: 'cm' | 'in' }) {
  const { ib, pr, band, rear } = features(d.type);
  const vas = effectiveVas(d, driver);
  const scale = unit === 'cm' ? 1 : 2.54;
  function vent(label: string, front = false) {
    const { shape, size, area, length, hz, n } = designPort(d, front);
    const dimension = (size / scale).toFixed(2);
    return (
      <Text style={s.note}>
        {label} · {hz.toFixed(2)} Hz · {n} × {shape} ·{' '}
        {shape === 'Round' ? 'Ø ' + dimension : dimension + ' × ' + dimension} {unit}
        {'\n'}
        {length > 0
          ? 'Length ' +
            (length / scale).toFixed(2) +
            ' ' +
            unit +
            ' · Area ' +
            (area / scale ** 2).toFixed(2) +
            ' ' +
            unit +
            '² each'
          : 'Length —'}
      </Text>
    );
  }
  const factor = ib ? 1 : Math.sqrt(1 + vas / d.vb);
  const q = driver.qts! * factor;
  const fc = driver.fs * factor;
  const k = 1 / q ** 2 - 2;
  const mass = pr ? radiator(d) : null;
  const warningKey = 'design-warning:' + d.id;
  const invalidPort = (rear && designPort(d).length <= 0) || (band && designPort(d, true).length <= 0);
  const warning = invalidPort
    ? 'Increase the opening size or reduce tuning to get a positive port length.'
    : mass && mass.added < 0
      ? 'Radiator too heavy by ' + (-mass.added).toFixed(2) + ' g. Change radiator or tuning.'
      : '';
  useValidationToast(warning, warningKey, 'warning');
  return (
    <View style={s.details}>
      <Text style={s.label}>
        {d.alignment && d.alignment !== 'Custom' ? d.alignment + ' · ' : ''}Effective Vas{' '}
        {vas.toFixed(2)} L
      </Text>
      {!ib ? (
        <Text style={s.note}>
          {band ? 'Rear ' : 'Total net '}
          {d.vb.toFixed(2)} L
          {band
            ? ' · Front ' +
              d.frontVolume!.toFixed(2) +
              ' L · Total net ' +
              (d.vb + d.frontVolume!).toFixed(2) +
              ' L'
            : ''}
        </Text>
      ) : null}
      {d.seriesOhms ? (
        <Text style={s.note}>
          B4 assumes {d.seriesOhms.toFixed(3)} Ω in series per driver for Qts 0.38268. Relative
          response excludes sensitivity loss.
        </Text>
      ) : null}
      {d.box ? (
        <Text style={s.note}>
          W × H × D{' '}
          {[d.box.width, d.box.height, d.box.depth].map((v) => v[unit].toFixed(2)).join(' × ')}{' '}
          {unit}
        </Text>
      ) : null}
      {ib || d.type === 'Sealed' ? (
        <Text style={s.note}>
          Fc {fc.toFixed(1)} Hz · Qtc {q.toFixed(3)} · F3{' '}
          {(fc * Math.sqrt((k + Math.sqrt(k * k + 4)) / 2)).toFixed(1)} Hz
        </Text>
      ) : null}
      {rear ? vent(!band ? 'Port' : d.type === 'Bandpass 6 series' ? 'Internal' : 'Rear') : null}
      {band ? vent('Front', true) : null}
      {mass ? (
        <>
          <Text style={s.note}>
            {d.fb} Hz · Target mass {mass.total.toFixed(2)} g · Sizing only
          </Text>
          {mass.added >= 0 ? <Text style={s.note}>Add {mass.added.toFixed(2)} g</Text> : null}
        </>
      ) : null}
    </View>
  );
}
