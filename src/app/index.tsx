import { Fragment, useState } from 'react';
import { butterworthQtc } from '../lib/calculations';
import { Text, View } from 'react-native';
import { driverFields, rebuild, upsert, type Driver } from '../model';
import { useLibrary } from '../store';
import { Button, CardGrid, Confirm, Field, Page, SplitPanels, s } from '../ui';

function Editor({ driver, close }: { driver: Partial<Driver>; close: () => void }) {
  const { data, save } = useLibrary();
  const [brand, setBrand] = useState(driver.brand ?? '');
  const [model, setModel] = useState(driver.model ?? '');
  const fields = Object.keys(driverFields) as (keyof typeof driverFields)[];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((k) => [k, String(driver[k] ?? '')])),
  );
  const [error, setError] = useState('');
  function submit() {
    try {
      const params = Object.fromEntries(fields.map((k) => [k, Number(values[k])]));
      const item = {
        id: driver.id ?? String(Date.now()),
        brand: brand.trim(),
        model: model.trim(),
        ...params,
      } as Driver;
      save(rebuild({ ...data, drivers: upsert(data.drivers, item) }));
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Page title={driver.id ? 'Edit driver' : 'New driver'} maxWidth="100%">
      <View style={s.card}>
        <Field text label="Brand" value={brand} onChange={setBrand} />
        <Field text label="Model" value={model} onChange={setModel} />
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
        {error ? <Text style={s.error}>{error}</Text> : null}
        <Button primary label="Save driver" onPress={submit} />
        <Button label="Cancel" onPress={close} />
      </View>
    </Page>
  );
}
export default function Drivers() {
  const { data, save } = useLibrary();
  const [editing, edit] = useState<Partial<Driver>>();
  if (editing) return <Editor driver={editing} close={() => edit(undefined)} />;
  return (
    <Page title="Drivers" maxWidth="100%">
      <Button primary label="+ New driver" onPress={() => edit({})} />
      <CardGrid>
        {data.drivers.map((d) => (
          <Fragment key={d.id}>
            <SplitPanels
              splitAt={640}
              largerPanel="side"
              main={
                <>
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
              {data.designs.some((item) => item.driverId === d.id) ? (
                <Text style={s.note}>In use by a design</Text>
              ) : (
                <Confirm
                  label="Delete"
                  action={() =>
                    save({ ...data, drivers: data.drivers.filter((item) => item.id !== d.id) })
                  }
                />
              )}
            </View>
          </Fragment>
        ))}
      </CardGrid>
    </Page>
  );
}
