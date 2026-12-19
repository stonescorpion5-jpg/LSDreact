import type { Design as Legacy, Driver } from './lib/types';
import { butterworthQtc, enrichDesign } from './lib/calculations';

export const types = [
  'Ported',
  'Sealed',
  'Bandpass 4',
  'Bandpass 6 parallel',
  'Bandpass 6 series',
  'Infinite baffle',
  'Passive radiator',
] as const;
export type Kind = (typeof types)[number];
export const sealed = ['Custom', 'Butterworth B2', 'Bessel', 'Critical'] as const;
export const reflex = ['Custom', 'Butterworth B4', 'QB3'] as const;
type Alignment = (typeof sealed)[number] | (typeof reflex)[number];
export type PortShape = 'Round' | 'Square';
export type Design = Pick<
  Legacy,
  'id' | 'driverId' | 'name' | 'vb' | 'fb' | 'nod' | 'np' | 'isDisplayed'
> & {
  type: Kind;
  alignment?: Alignment;
  isobaric?: boolean;
  seriesOhms?: number;
  lv?: Legacy['lv'];
  dmin?: Legacy['dmin'];
  port?: Legacy['port'];
  splData?: Legacy['splData'];
  box?: Legacy['box'];
  bracing?: Legacy['bracing'];
  // Diameters in cm are equal-area circular equivalents for square vents.
  rearShape?: PortShape;
  frontShape?: PortShape;
  rearDiameter?: number;
  frontVolume?: number;
  frontHz?: number;
  frontDiameter?: number;
  frontPorts?: number;
  radiatorArea?: number;
  compliance?: number;
  movingMass?: number;
};
export function features(type: Kind) {
  const band = type.startsWith('Bandpass');
  const rear = type === 'Ported' || type.startsWith('Bandpass 6');
  return {
    band,
    rear,
    pr: type === 'Passive radiator',
    ib: type === 'Infinite baffle',
    presets: type === 'Sealed' ? sealed : type === 'Ported' ? reflex : (['Custom'] as const),
  };
}
const targets = { 'Butterworth B2': butterworthQtc, Bessel: 1 / Math.sqrt(3), Critical: 0.5 };
const b4 = Math.sin(Math.PI / 8);
function requirePositive(label: string, ...values: unknown[]) {
  if (values.some((n) => typeof n !== 'number' || !Number.isFinite(n) || n <= 0))
    throw Error('Enter positive values for ' + label + '.');
}
function count(n: unknown) {
  if (!Number.isSafeInteger(n) || Number(n) < 1)
    throw Error('Driver and port counts must be positive integers.');
}
// A coupled pair needs half the volume of a single standard driver.
export function volumeFactor(nod: number, isobaric = false) {
  return nod / (isobaric ? 4 : 1);
}
export function effectiveVas(d: Design, driver: Driver) {
  return driver.vas * volumeFactor(d.nod, d.isobaric);
}

export function calculate(input: Design, driver: Driver): Design {
  if (!types.includes(input.type)) throw Error('Unknown enclosure type.');
  const d = { ...input };
  const { band, rear, pr, ib, presets } = features(d.type);
  const preset = d.alignment ?? 'Custom';
  if (!(presets as readonly string[]).includes(preset)) throw Error('Incompatible alignment.');
  count(d.nod);
  if (d.isobaric !== undefined && typeof d.isobaric !== 'boolean') throw Error('Invalid coupling.');
  if (d.isobaric && d.nod % 2) throw Error('Isobaric mounting requires an even number of drivers.');
  const vas = effectiveVas(d, driver),
    q = driver.qts!,
    fs = driver.fs;
  requirePositive('Vas, Qts and Fs', vas, q, fs);
  delete d.seriesOhms;
  if (preset === 'Butterworth B4') {
    if (q > b4 + 0.000005)
      throw Error('B4 needs Qts ≤ 0.38268. Choose a lower-Qts driver or select Recommended.');
    if (q < b4 - 0.000005) {
      requirePositive('Re for B4 series resistance', driver.re);
      const targetQes = 1 / (1 / b4 - 1 / driver.qms);
      d.seriesOhms = driver.re! * (targetQes / driver.qes - 1);
      requirePositive('matching Qms, Qes and Re for B4', d.seriesOhms);
    }
    d.vb = vas / Math.SQRT2;
    d.fb = fs;
  } else if (preset === 'QB3') {
    if (q >= b4)
      throw Error('QB3 needs Qts below 0.38268. Choose a lower-Qts driver or select Recommended.');
    const h2 = 1 / (8 * q * q * (1 - q * q));
    d.vb = vas / (1 / (2 * q * q) - 1 - h2);
    d.fb = fs * Math.sqrt(h2);
  } else if (preset !== 'Custom') {
    const target = targets[preset];
    if (q >= target) throw Error('This alignment requires Qts below ' + target.toFixed(4) + '.');
    d.vb = vas / ((target / q) ** 2 - 1);
  }
  if (!ib) requirePositive('net volume', d.vb);
  if (rear || pr) requirePositive('tuning', d.fb);
  for (const shape of [d.rearShape, d.frontShape]) {
    if (shape !== undefined && shape !== 'Round' && shape !== 'Square')
      throw Error('Invalid port shape.');
  }
  if (rear) {
    count(d.np);
    if (band || d.rearDiameter !== undefined) requirePositive('rear diameter', d.rearDiameter);
  }
  if (band) {
    requirePositive('front volume, tuning and diameter', d.frontVolume, d.frontHz, d.frontDiameter);
    count(d.frontPorts);
    designPort(d, true);
    if (rear) designPort(d);
    if (d.type === 'Bandpass 6 parallel' && d.frontHz === d.fb)
      throw Error('Equal parallel tunings cancel. Choose different frequencies.');
  }
  if (pr)
    requirePositive(
      'radiator area, compliance and moving mass',
      d.radiatorArea,
      d.compliance,
      d.movingMass,
    );
  if (d.type === 'Ported' || d.type === 'Sealed') {
    for (const dimension of [d.box?.width, d.box?.height, d.bracing]) {
      if (dimension && ![dimension.cm, dimension.in].every((n) => Number.isFinite(n) && n >= 0))
        throw Error('Invalid dimensions.');
    }
    const legacy = enrichDesign(
      {
        ...d,
        dmin: d.rearShape ? undefined : d.dmin,
        type: d.type,
        nod: d.isobaric ? d.nod / 2 : d.nod,
      },
      driver,
    );
    if (d.type === 'Ported') {
      const diameter = d.rearDiameter ?? legacy.dmin.actual.cm;
      requirePositive('port diameter', diameter);
      const spec = portGeometry(d.vb, d.fb, diameter, d.np, d.rearShape);
      const measure = (cm: number) => ({ cm, in: cm / 2.54 });
      const area = spec.area;
      // Replace the old diameter-based allowance with actual duct displacement.
      const oldAllowance = legacy.lv.cm * d.np * legacy.dmin.outer.cm;
      const displacement = Math.max(0, spec.length) * area * d.np;
      legacy.box.depth = measure(
        legacy.box.depth.cm +
          (displacement - oldAllowance) / (legacy.box.width.cm * legacy.box.height.cm),
      );
      legacy.lv = measure(spec.length);
      legacy.dmin.actual = legacy.dmin.outer = measure(diameter);
      legacy.port = {
        area: { cm: area, in: area / 2.54 ** 2 },
        width: measure(spec.size),
        height: measure(spec.size),
      };
    }
    if (!d.isobaric && !d.seriesOhms) {
      if (
        !legacy.splData.dataset.length ||
        legacy.splData.dataset.some((p) => !Number.isFinite(p.y))
      )
        throw Error('Invalid SPL response.');
      return { ...d, ...legacy };
    }
    delete d.splData;
    return { ...d, box: legacy.box, lv: legacy.lv, dmin: legacy.dmin, port: legacy.port };
  }
  if (!pr && sweep(d, driver).some((p) => !Number.isFinite(p.y)))
    throw Error('Invalid response. Check parameters.');
  return d;
}

// The chamber admittances are purely imaginary. Store their imaginary parts
// and multiply through by the network determinant to avoid poles at Fb.
function response(d: Design, driver: Driver, hz: number) {
  const w = hz / driver.fs,
    resistance = 1 / (d.seriesOhms ? b4 : driver.qts!),
    reactance = w - 1 / w;
  const vas = effectiveVas(d, driver);
  const { band, rear, ib, pr } = features(d.type);
  if (pr) throw Error('Passive radiator sizing only.');
  if (ib) return { gain: w / Math.hypot(resistance, reactance), flowRatio: 1 };
  const cr = (w * d.vb) / vas;
  const vr = rear ? -cr * (d.fb / hz) ** 2 : 0;
  if (!band)
    return {
      gain: (w * cr) / Math.hypot(1 - reactance * (cr + vr), resistance * (cr + vr)),
      flowRatio: cr / Math.abs(cr + vr),
    };
  const cf = (w * d.frontVolume!) / vas;
  const vf = -cf * (d.frontHz! / hz) ** 2;
  const link = d.type === 'Bandpass 6 series' ? vr : 0;
  const external = vr - link;
  const a = cf + vf,
    b = cr + external;
  const det = -(a * b + link * (a + b));
  // Net exterior flow per unit cone flow, including cancellation between vents.
  const output = Math.abs(vf * b - external * a);
  return {
    gain: (w * output) / Math.hypot(resistance * det, reactance * det + a + b),
    flowRatio: output / Math.abs(det),
  };
}
export function gain(d: Design, driver: Driver, hz: number) {
  return response(d, driver, hz).gain;
}
function sample(d: Design, level: (hz: number) => number) {
  if (d.type === 'Passive radiator') return [];
  return Array.from({ length: 401 }, (_, i) => {
    const x = 10 * 50 ** (i / 400);
    return { x, y: level(x) };
  });
}
export function sweep(d: Design, driver: Driver) {
  return sample(d, (hz) => 20 * Math.log10(gain(d, driver, hz)));
}
// Half-space sensitivity with 1 W total shared across the array and series resistors.
// Use the same efficiency reference as app/lib/calculations.ts.
function sensitivity(d: Design, driver: Driver) {
  const qes = driver.qes * (d.seriesOhms ? 1 + d.seriesOhms / driver.re! : 1);
  const efficiency = (9.64e-10 * driver.fs ** 3 * effectiveVas(d, driver)) / qes;
  return 112 + 10 * Math.log10(efficiency);
}
export function splSweep(d: Design, driver: Driver) {
  const reference = sensitivity(d, driver);
  return sweep(d, driver).map(({ x, y }) => ({ x, y: y + reference }));
}

// Per-frequency sine envelope, not broadband playback level. The rated
// watts are per voice coil assembly, excluding the B4 series resistor.
export function maxSplSweep(d: Design, driver: Driver) {
  const totalPower = driver.rms * d.nod * (d.seriesOhms ? 1 + d.seriesOhms / driver.re! : 1);
  const rated = sensitivity(d, driver) + 10 * Math.log10(totalPower);
  const pistons = d.nod / (d.isobaric ? 2 : 1);
  const peakVolume = pistons * driver.sd * 1e-4 * driver.xmax * 1e-3;
  return sample(d, (hz) => {
    const { gain, flowRatio } = response(d, driver, hz);
    const powerLimit = rated + 20 * Math.log10(gain);
    // Half-space at 1 m: p_rms = rho * omega² * Vpeak / (2π sqrt(2)).
    // At a lossless vent resonance cone flow vanishes, so power alone limits output.
    const pressure = (1.2 * 2 * Math.PI * hz ** 2 * peakVolume * flowRatio) / Math.SQRT2;
    const excursionLimit = 20 * Math.log10(pressure / 20e-6);
    return Math.min(powerLimit, excursionLimit);
  });
}

export function radiator(d: Design) {
  const spring =
    1000 / d.compliance! + (1.2 * 343 ** 2 * (d.radiatorArea! / 10000) ** 2) / (d.vb / 1000);
  const total = (1000 * spring) / (2 * Math.PI * d.fb) ** 2;
  return { total, added: total - d.movingMass! };
}
// Square ports use an equal-area circle for the end correction.
export function portScale(shape: PortShape = 'Round') {
  return shape === 'Square' ? Math.sqrt(Math.PI) / 2 : 1;
}
export function portGeometry(
  volume: number,
  hz: number,
  diameter: number,
  n: number,
  shape: PortShape = 'Round',
) {
  const area = Math.PI * (diameter / 2) ** 2;
  const size = diameter * portScale(shape);
  const length = portLength(volume, hz, diameter, n);
  requirePositive('port area and size', area, size);
  if (!Number.isFinite(length)) throw Error('Invalid port length.');
  return { shape, area, size, length, n, hz };
}
export function designPort(d: Design, front = false) {
  if (front)
    return portGeometry(d.frontVolume!, d.frontHz!, d.frontDiameter!, d.frontPorts!, d.frontShape);
  return portGeometry(d.vb, d.fb, d.rearDiameter ?? d.dmin!.actual.cm, d.np, d.rearShape);
}
// Diameter in cm, volume in litres. One free end and one flanged end.
export function portLength(volume: number, hz: number, diameter: number, n: number) {
  const r = diameter / 200;
  return (
    100 * ((n * Math.PI * r * r * (343 / (2 * Math.PI * hz)) ** 2) / (volume / 1000) - 1.46 * r)
  );
}
export function limits(curve: { x: number; y: number }[], band: boolean) {
  const threshold = (band ? Math.max(...curve.map((p) => p.y)) : 0) - 3;
  const ranges: string[] = [];
  let start = curve[0].y >= threshold ? '≤10' : '';
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1],
      b = curve[i];
    if (a.y >= threshold === b.y >= threshold) continue;
    const cross = (a.x * (b.x / a.x) ** ((threshold - a.y) / (b.y - a.y))).toFixed(1);
    if (b.y >= threshold) start = cross;
    else {
      ranges.push(start + '–' + cross);
      start = '';
    }
  }
  if (start) ranges.push(start + '–≥500');
  return ranges.length ? ranges.join(', ') + ' Hz' : 'Outside sweep';
}
