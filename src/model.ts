import { enrichDriver } from './lib/calculations';
import { calculate, types, type Design } from './acoustics';
import type { Driver } from './lib/types';
export type { Design, Driver };

export type Library = {
  drivers: Driver[];
  designs: Design[];
  unit: 'cm' | 'in';
  defaultType: Design['type'];
};

export function emptyLibrary(): Library {
  return { drivers: [], designs: [], unit: 'cm', defaultType: 'Ported' };
}

export async function initialLibrary(warn?: (message: string) => void): Promise<Library> {
  const { default: backup } = await import('../local-data/initial-library.json');
  return restore(JSON.stringify(backup), emptyLibrary(), warn);
}

export function upsert<T extends { id: string }>(items: T[], item: T) {
  return [item, ...items.filter((other) => other.id !== item.id)];
}

export const driverFields = {
  size: 'Size (in)',
  fs: 'Fs (Hz)',
  qms: 'Qms',
  qes: 'Qes',
  vas: 'Vas (L)',
  xmax: 'Xmax (mm)',
  sd: 'Sd (cm²)',
  rms: 'RMS (W)',
  re: 'Re (Ω)',
  le: 'Le (mH)',
};
export function positive(n: unknown): boolean {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}
export function validDriver(d: Driver) {
  return (
    typeof d.brand === 'string' &&
    d.brand.trim() &&
    typeof d.model === 'string' &&
    d.model.trim() &&
    Object.keys(driverFields).every((key) => {
      const value = d[key as keyof Driver];
      return positive(value) || ((key === 're' || key === 'le') && (value == null || value === 0));
    })
  );
}

export function validImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 4096) return false;
  try {
    const parsed = new URL(value);
    return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function validImageData(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 180000 &&
    /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function restoreDriverTransfer(raw: string, current: Library, warn?: (message: string) => void): Library {
  const input = JSON.parse(raw);
  if (!input || !Array.isArray(input.drivers) || !input.drivers.length)
    throw Error('No drivers received.');
  // The extension bridge accepts drivers only; it cannot modify preferences or designs directly.
  return restore(JSON.stringify({ drivers: input.drivers }), current, warn);
}

export function rebuild(data: Library, warn?: (message: string) => void): Library {
  const drivers = data.drivers.map((d) => {
    if (!validDriver(d)) throw Error('Check driver names and parameters.');
    if (d.imageData !== undefined && !validImageData(d.imageData)) throw Error('Invalid product image data.');
    if (d.imageUrl !== undefined && !validImageUrl(d.imageUrl)) throw Error('Invalid product image URL.');
    return enrichDriver(d, warn);
  });
  const designs = data.designs.map((d) => {
    const driver = drivers.find((item) => item.id === d.driverId);
    if (!driver) throw Error('Import the matching drivers before these designs.');
    if (typeof d.name !== 'string' || !d.name.trim()) throw Error('Enter a design name.');
    return calculate(d, driver);
  });
  return { ...data, drivers, designs };
}

// Accept the web app's full and partial exports. Never mutate the active library during preview.
export function restore(raw: string, current: Library, warn?: (message: string) => void): Library {
  const input = JSON.parse(raw);
  if (!input || (!Array.isArray(input.drivers) && !Array.isArray(input.designs)))
    throw Error('Select a Loudspeaker Designer JSON backup.');
  function merge<T extends { id: string }>(incoming: T[] | undefined, existing: T[]) {
    if (incoming === undefined) return existing;
    if (
      !Array.isArray(incoming) ||
      incoming.some((item) => !item || typeof item.id !== 'string' || !item.id) ||
      new Set(incoming.map((item) => item.id)).size !== incoming.length
    )
      throw Error('Missing or duplicate IDs in backup.');
    return [
      ...incoming,
      ...existing.filter((item) => !incoming.some((other) => item.id === other.id)),
    ];
  }
  return rebuild({
    drivers: merge<Driver>(input.drivers, current.drivers),
    designs: merge<Design>(input.designs, current.designs),
    unit: input.unit === 'in' || input.unit === 'cm' ? input.unit : current.unit,
    defaultType: types.includes(input.defaultType) ? input.defaultType : current.defaultType,
  }, warn);
}
