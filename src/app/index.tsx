import { memo, useCallback, useEffect, useState } from 'react';
import { useNavigation } from 'expo-router';
import type { BottomTabNavigationProp } from 'expo-router/tabs';
import { butterworthQtc } from '../lib/calculations';
import { Image, Text, View } from 'react-native';
import { matchesVolume, VolumeRangeFilter, type VolumeRange } from '../VolumeRange';
import { driverFields, rebuild, upsert, validImageUrl, type Driver } from '../model';
import { useToast } from '../toast';
import { useLibrary } from '../store';
import { Button, CardGrid, Confirm, Dropdown, Field, Page, SplitPanels, line, s } from '../ui';

function ProductImage({ driver, size }: { driver: Partial<Driver>; size: number }) {
  const [failed, setFailed] = useState<string[]>([]);
  const { show } = useToast();
  const uri = driver.imageData && !failed.includes(driver.imageData) ? driver.imageData : driver.imageUrl;
  if (!uri || failed.includes(uri)) return null;
  return (
    <Image
      source={{ uri }}
      accessibilityLabel={`Product image of ${driver.brand ?? ''} ${driver.model ?? ''}`}
      resizeMode="contain"
      style={{ width: size, height: size, alignSelf: 'flex-start' }}
      onError={() => {
        setFailed((previous) => [...previous, uri]);
        const hasFallback = uri === driver.imageData && driver.imageUrl && !failed.includes(driver.imageUrl);
        if (!hasFallback && (uri === driver.imageData || validImageUrl(uri))) {
          const name = [driver.brand, driver.model].filter(Boolean).join(' ');
          show(name ? `Could not load the product image for ${name}.` : 'Could not load the product image.', 'warning');
        }
      }}
    />
  );
}

function Editor({ driver, close }: { driver: Partial<Driver>; close: () => void }) {
  const { data, save } = useLibrary();
  const [brand, setBrand] = useState(driver.brand ?? '');
  const [model, setModel] = useState(driver.model ?? '');
  const [imageUrl, setImageUrl] = useState(driver.imageUrl ?? '');
  const [imageData, setImageData] = useState(driver.imageData);
  const fields = Object.keys(driverFields) as (keyof typeof driverFields)[];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((k) => [k, String(driver[k] ?? '')])),
  );
  const { show } = useToast();
  function submit() {
    try {
      if (imageUrl.trim() && !validImageUrl(imageUrl.trim())) throw Error('Enter a valid HTTP or HTTPS product image URL.');
      const params = Object.fromEntries(fields.map((k) => [k, Number(values[k])]));
      const item = {
        ...driver,
        id: driver.id ?? String(Date.now()),
        imageUrl: imageUrl.trim() || undefined,
        imageData,
        brand: brand.trim(),
        model: model.trim(),
        ...params,
      } as Driver;
      save(rebuild({ ...data, drivers: upsert(data.drivers, item) }, (message) => show(message, 'warning')));
      close();
    } catch (e) {
      show((e as Error).message);
    }
  }
  return (
    <Page title={driver.id ? 'Edit driver' : 'New driver'} maxWidth="100%">
      <View style={s.card}>
        <Field text label="Brand" value={brand} onChange={setBrand} />
        <Field text label="Model" value={model} onChange={setModel} />
        <ProductImage driver={{ ...driver, imageData, imageUrl }} size={220} />
        <Field text label="Product image URL (optional)" value={imageUrl} onChange={(value) => { setImageUrl(value); setImageData(undefined); }} />
        {imageUrl || imageData ? (
          <Button label="Remove product image" onPress={() => { setImageUrl(''); setImageData(undefined); }} />
        ) : null}
        <View style={s.row}>
          {fields.map((k) => (
            <Field
              key={k}
              label={driverFields[k]}
              value={values[k]}
              onChange={(v) => setValues({ ...values, [k]: v })}
            />
          ))}
        </View>
        <Text style={s.note}>
          Re and Le are optional. Use the published cone area (Sd) and one-way peak Xmax for Max
          SPL.
        </Text>
        <Button primary label="Save driver" onPress={submit} />
        <Button label="Cancel" onPress={close} />
      </View>
    </Page>
  );
}
const DriverCard = memo(function DriverCard({
  driver: d,
  inUse,
  edit,
  remove,
}: {
  driver: Driver;
  inUse: boolean;
  edit: (driver: Driver) => void;
  remove: (id: string) => void;
}) {
  return (
    <>
      <SplitPanels
        splitAt={640}
        largerPanel="side"
        main={
          <>
            <ProductImage driver={d} size={100} />
            <Text style={s.heading}>
              {d.brand} {d.model}
            </Text>
            <Text style={s.note}>
              {d.size}″ · {d.rms} W · Fs {d.fs} Hz · Qts {d.qts?.toFixed(2)}
            </Text>
          </>
        }
        side={
          <View style={s.details}>
            <Text style={s.label}>RECOMMENDED ENCLOSURES</Text>
            <Text style={s.note}>
              Ported {d.recPortedVb} L at {d.recPortedFb} Hz{'\n'}Sealed {d.recSealedVb} L
              {d.qts! >= butterworthQtc ? ' (fallback, 1.5 × Vas)' : ' (Qtc 0.707)'}
            </Text>
          </View>
        }
      />
      <View style={[s.row, { marginTop: 'auto' }]}>
        <Button label="Edit" onPress={() => edit(d)} />
        {inUse ? (
          <Text style={s.note}>In use by a design</Text>
        ) : (
          <Confirm
            label="Delete"
            action={() => remove(d.id)}
          />
        )}
      </View>
    </>
  );
});

export default function Drivers() {
  const { data, save } = useLibrary();
  const [editing, edit] = useState<Partial<Driver>>();
  const [brandFilter, setBrandFilter] = useState('');
  const [sizeFilter, setSizeFilter] = useState('');
  const [portedRange, setPortedRange] = useState<VolumeRange>();
  const [sealedRange, setSealedRange] = useState<VolumeRange>();
  const removeDriver = useCallback((id: string) => {
    save({ ...data, drivers: data.drivers.filter((item) => item.id !== id) });
  }, [data, save]);
  const navigation = useNavigation<BottomTabNavigationProp<{ index: undefined }>>();
  useEffect(() => navigation.addListener('tabPress', () => edit(undefined)), [navigation]);
  if (editing) return <Editor driver={editing} close={() => edit(undefined)} />;
  const brands = [...new Set(data.drivers.map((driver) => driver.brand))].sort((a, b) =>
    a.localeCompare(b),
  );
  const brand = brands.includes(brandFilter) ? brandFilter : '';
  const byBrand = data.drivers.filter((driver) => !brand || driver.brand === brand);
  const sizes = [...new Set(byBrand.map((driver) => driver.size))].sort((a, b) => a - b);
  const size = sizes.includes(Number(sizeFilter)) ? sizeFilter : '';
  const volumeMaximum = 200;
  const groups = new Map<string, Driver[]>();
  for (const driver of byBrand) {
    if (size && driver.size !== Number(size)) continue;
    if (!matchesVolume(driver.recPortedVb, portedRange, volumeMaximum)) continue;
    if (!matchesVolume(driver.recSealedVb, sealedRange, volumeMaximum)) continue;
    const group = groups.get(driver.brand);
    if (group) group.push(driver);
    else groups.set(driver.brand, [driver]);
  }
  const brandGroups = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  return (
    <Page title="Drivers" maxWidth="100%">
      <Button primary label="+ New driver" onPress={() => edit({})} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Dropdown
            label="Brand"
            options={[
              { label: 'All brands', value: '' },
              ...brands.map((value) => ({ label: value, value })),
            ]}
            value={brand}
            select={(value) => {
              setBrandFilter(value);
              if (
                size &&
                !data.drivers.some(
                  (driver) => (!value || driver.brand === value) && driver.size === Number(size),
                )
              ) {
                setSizeFilter('');
              }
            }}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Dropdown
            label="Size"
            options={[
              { label: 'All sizes', value: '' },
              ...sizes.map((value) => ({ label: value + '″', value: String(value) })),
            ]}
            value={size}
            select={setSizeFilter}
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        <VolumeRangeFilter label="Ported litres" maximum={volumeMaximum} range={portedRange} onChange={setPortedRange} />
        <VolumeRangeFilter label="Sealed litres" maximum={volumeMaximum} range={sealedRange} onChange={setSealedRange} />
      </View>
      {portedRange !== undefined || sealedRange !== undefined ? (
        <Button label="Clear volume filters" onPress={() => { setPortedRange(undefined); setSealedRange(undefined); }} />
      ) : null}
      {groups.size ? null : <Text style={s.note}>No drivers match the filters.</Text>}
      {brandGroups.map(([name, drivers]) => (
        <View key={name} style={{ gap: 14 }}>
          {groups.size > 1 ? (
            <Text
              accessibilityRole="header"
              style={[s.heading, { borderBottomWidth: 1, borderBottomColor: line, paddingBottom: 8 }]}
            >
              {name}
            </Text>
          ) : null}
          <CardGrid>
            {drivers.map((d) => (
              <DriverCard
                key={d.id}
                driver={d}
                inUse={data.designs.some((item) => item.driverId === d.id)}
                edit={edit}
                remove={removeDriver}
              />
            ))}
          </CardGrid>
        </View>
      ))}
    </Page>
  );
}
