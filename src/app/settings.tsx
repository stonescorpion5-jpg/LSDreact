import { types } from '../acoustics';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { initialLibrary, restore, type Library } from '../model';
import { useToast } from '../toast';
import { useLibrary } from '../store';
import { Button, Choice, Confirm, Page, SplitPanels, s } from '../ui';

export default function Settings() {
  const { data, save } = useLibrary();
  const { show } = useToast();
  const [message, report] = useState('');
  const [pending, preview] = useState<{ raw: string; result: Library }>();
  const [resetting, setResetting] = useState(false);
  async function load() {
    report('');
    try {
      const result = await getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const raw = asset.file ? await asset.file.text() : await new File(asset.uri).text();
      preview({ raw, result: restore(raw, data, (message) => show(message, 'warning')) });
    } catch (e) {
      show('Import failed. ' + (e as Error).message);
    }
  }
  async function backup() {
    report('');
    try {
      const json = JSON.stringify(
        { ...data, version: '2.0', exportDate: new Date().toISOString() },
        null,
        2,
      );
      const name = 'lsd-backup-' + Date.now() + '.json';
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      } else {
        if (!(await isAvailableAsync())) throw Error('Sharing is unavailable.');
        const file = new File(Paths.cache, name);
        file.create();
        file.write(json);
        await shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
      }
    } catch (e) {
      show('Export failed. ' + (e as Error).message);
    }
  }
  async function reset() {
    setResetting(true);
    try {
      save(await initialLibrary((message) => show(message, 'warning')));
      preview(undefined);
      report('');
    } catch (e) {
      show('Reset failed. ' + (e as Error).message);
    } finally {
      setResetting(false);
    }
  }
  return (
    <Page title="Settings" maxWidth="100%">
      <SplitPanels
        main={
          <View style={s.card}>
            <Text style={s.heading}>Box Defaults</Text>
            <Choice
              items={['cm', 'in'] as const}
              value={data.unit}
              select={(unit) => save({ ...data, unit })}
            />
            <Text style={s.heading}>Default enclosure</Text>
            <Choice
              items={types}
              value={data.defaultType}
              select={(defaultType) => save({ ...data, defaultType })}
            />
          </View>
        }
        side={
          <View style={s.card}>
            <Text style={s.heading}>Local library</Text>
            <Text style={s.note}>
              {data.drivers.length} drivers · {data.designs.length} designs
            </Text>
            <Button primary label="Export JSON backup" onPress={backup} />
            <Button label="Import JSON" onPress={load} />
            {pending ? (
              <View style={s.card}>
                <Text style={s.note}>
                  Merge into this library and replace matching IDs? The preview contains{' '}
                  {pending.result.drivers.length} drivers and {pending.result.designs.length} designs.
                </Text>
                <Button
                  label="Merge"
                  primary
                  onPress={() => {
                    try {
                      save(restore(pending.raw, data, (message) => show(message, 'warning')));
                      report('Import complete.');
                    } catch (e) {
                      show((e as Error).message);
                    }
                    preview(undefined);
                  }}
                />
                <Button label="Cancel" onPress={() => preview(undefined)} />
              </View>
            ) : null}
            {message ? <Text style={s.note}>{message}</Text> : null}
          </View>
        }
      />
      <View style={s.card}>
        <Text style={s.note}>
          Reset removes custom drivers, designs and preferences on this device.
        </Text>
        {resetting ? (
          <Text style={s.note}>Restoring initial library…</Text>
        ) : (
          <Confirm label="Reset library" action={reset} />
        )}
      </View>
    </Page>
  );
}
