/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculate,
  designPort,
  portScale,
  effectiveVas,
  volumeFactor,
  gain,
  maxSplSweep,
  radiator,
  splSweep,
  sweep,
  type Design,
} from '../src/acoustics';
import { emptyLibrary, initialLibrary, rebuild, restore } from '../src/model';
import { enrichDriver } from '../src/lib/calculations';
import { referenceDrivers } from './fixtures/referenceDrivers';

function referenceLibrary() {
  return {
    ...emptyLibrary(),
    drivers: referenceDrivers.map((driver, i) => enrichDriver({ ...driver, id: 'seed-' + i })),
  };
}

test('initial library loads the complete supplied backup', async () => {
  const library = await initialLibrary();
  assert.equal(library.drivers.length, 463);
  assert.equal(library.drivers.filter((driver) => driver.imageData).length, 459);
  assert.equal(new Set(library.drivers.map((driver) => driver.id)).size, 463);
  assert.equal(library.designs.length, 0);
  assert.equal(library.unit, 'cm');
  assert.equal(library.defaultType, 'Ported');
});

const driver = { ...referenceLibrary().drivers[0], fs: 30, qts: 0.4, vas: 60 };
const box: Design = {
  id: 'box',
  name: 'Reference',
  driverId: driver.id,
  type: 'Sealed',
  vb: 30,
  fb: 30,
  nod: 1,
  np: 1,
  frontVolume: 60,
  frontHz: 90,
  frontPorts: 1,
  rearDiameter: 10,
  frontDiameter: 10,
};
function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);
}

test('sealed recommendation starts at B2, with a fallback only for unreachable targets', () => {
  for (const qts of [0.4, 0.69]) {
    const d = enrichDriver({ ...driver, qts });
    const b2 = calculate({ ...box, alignment: 'Butterworth B2' }, d);
    assert.equal(d.recSealedVb, Math.round(b2.vb * 100) / 100);
  }
  for (const qts of [Math.SQRT1_2, 0.8]) {
    assert.equal(enrichDriver({ ...driver, qts }).recSealedVb, 90);
  }
  const saved = rebuild({ ...referenceLibrary(), drivers: [driver], designs: [box] });
  assert.equal(saved.designs[0].vb, box.vb);
});

test('complex network reference magnitudes, including both port resonances', () => {
  // Python loudspeaker-engineering response.py, Fs 30 Hz, Qts .4, Vas 60 L.
  const refs = [
    ['Infinite baffle', [0.1225127784, 0.4, 0.6859943406, 0.8207293547, 0.9625291317]],
    ['Sealed', [0.0531400191, 0.3123475238, 0.7844645406, 0.9370425713, 0.9961420706]],
    ['Ported', [0.0276973344, 0.5, 1.0643041684, 1.0713685877, 1.0156868906]],
    ['Bandpass 4', [0.0544102309, 0.36, 1.3548778731, 9, 0.2044899898]],
    ['Bandpass 6 parallel', [0.0252358016, 0.5, 1.664444466, 9, 0.1853375393]],
    ['Bandpass 6 series', [0.0285129236, 0.5979274549, 1.6146176617, 5.9866700681, 0.2111303578]],
  ] as const;
  for (const [type, values] of refs) {
    const d = calculate({ ...box, type }, driver);
    [12, 30, 60, 90, 220].forEach((f, i) => close(gain(d, driver, f), values[i]));
  }
});

test('alignment targets, coupling, incompatible drivers and parallel cancellation', () => {
  for (const [alignment, target] of [
    ['Butterworth B2', Math.SQRT1_2],
    ['Bessel', 1 / Math.sqrt(3)],
    ['Critical', 0.5],
  ] as const) {
    const d = calculate({ ...box, alignment, isobaric: true, nod: 2 }, driver);
    close(effectiveVas(d, driver), 30);
    close(0.4 * Math.sqrt(1 + 30 / d.vb), target);
  }
  const low = referenceLibrary().drivers[2];
  const b4 = calculate({ ...box, type: 'Ported', alignment: 'Butterworth B4' }, low);
  assert.ok(b4.seriesOhms! > 0);
  close(gain(b4, low, low.fs), Math.SQRT1_2);
  const qb3 = calculate({ ...box, type: 'Ported', alignment: 'QB3' }, low);
  assert.ok(qb3.fb > low.fs);
  assert.throws(() => calculate({ ...box, type: 'Ported', alignment: 'QB3' }, driver));
  assert.throws(() => calculate({ ...box, type: 'Bandpass 6 parallel', fb: 90 }, driver));
  assert.throws(() => calculate({ ...box, isobaric: true }, driver));
});

test('passive mass, sizing-only output and backup migration', () => {
  const pr = calculate(
    { ...box, type: 'Passive radiator', radiatorArea: 500, compliance: 1, movingMass: 100 },
    driver,
  );
  close(
    radiator(pr).added,
    ((1000 + (1.2 * 343 ** 2 * 0.05 ** 2) / 0.03) * 1000) / (60 * Math.PI) ** 2 - 100,
  );
  assert.deepEqual(sweep(pr, driver), []);
  const library = referenceLibrary();
  const designs = [box, { ...box, type: 'Bandpass 6 series', id: 'series' }, { ...pr, id: 'pr' }];
  const saved = restore(JSON.stringify({ designs }), library);
  const again = restore(JSON.stringify(saved), library);
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(saved)));
});
test('Simulate SPL mode shares one watt across drivers', () => {
  const unit = referenceLibrary().drivers[0];
  const level = (d: Design) => splSweep(d, unit)[200].y;
  close(level(box), unit.spl! + sweep(box, unit)[200].y);
  close(level({ ...box, nod: 2, vb: 60 }) - level(box), 10 * Math.log10(2));
  close(level({ ...box, isobaric: true, nod: 2, vb: 15 }) - level(box), -10 * Math.log10(2));
  assert.notEqual(level({ ...box, vb: 60 }), level(box));
  assert.deepEqual(splSweep({ ...box, type: 'Passive radiator' }, unit), []);
});
test('Max SPL respects rated power and the one-way displacement limit', () => {
  const unit = referenceLibrary().drivers[0];
  assert.equal(unit.sd, 881.2);
  const limited = { ...unit, xmax: 0.1, sd: 500 };
  // 500 cm² x 0.1 mm gives 5 cm³ peak displacement at 10 Hz.
  const db =
    20 * Math.log10((1.2 * (2 * Math.PI * 10) ** 2 * 5e-6) / (2 * Math.PI * Math.SQRT2 * 20e-6));
  close(maxSplSweep(box, limited)[0].y, db);
  close(maxSplSweep({ ...box, isobaric: true, nod: 2 }, limited)[0].y, db);
  close(maxSplSweep({ ...box, nod: 2 }, limited)[0].y, db + 20 * Math.log10(2));
  const tuned = { ...box, type: 'Ported' as const, fb: 10 };
  close(
    maxSplSweep(tuned, limited)[0].y,
    splSweep(tuned, limited)[0].y + 10 * Math.log10(limited.rms),
  );
  const high = maxSplSweep(box, unit)[400].y;
  close(high, splSweep(box, unit)[400].y + 10 * Math.log10(unit.rms));
  assert.deepEqual(maxSplSweep({ ...box, type: 'Passive radiator' }, unit), []);
});

test('Max SPL includes exterior vent flow and internal coupling', () => {
  const small = { ...driver, xmax: 0.01 };
  const cone = maxSplSweep(box, small)[0].y;
  for (const [type, ratio] of [
    ['Infinite baffle', 1],
    ['Ported', 1 / 8],
    ['Bandpass 4', 81 / 80],
    ['Bandpass 6 parallel', Math.abs(81 / 80 - 9 / 8)],
    ['Bandpass 6 series', Math.abs(81 / 80 / (1 - 9 + 9 / 160))],
  ] as const) {
    const points = maxSplSweep({ ...box, type }, small);
    assert.ok(points.every((p) => Number.isFinite(p.y)));
    close(points[0].y, cone + 20 * Math.log10(ratio));
  }
});
test('driver volume scaling preserves alignment for standard and coupled pairs', () => {
  const unit = referenceLibrary().drivers[0];
  const single = calculate({ ...box, alignment: 'Butterworth B2' }, unit);
  for (const [nod, isobaric, multiplier] of [
    [2, false, 2],
    [3, false, 3],
    [2, true, 0.5],
    [4, true, 1],
  ] as const) {
    close(volumeFactor(nod, isobaric), multiplier);
    const auto = calculate({ ...single, nod, isobaric }, unit);
    close(auto.vb, single.vb * multiplier);
    const manual = calculate({ ...box, nod, isobaric, vb: box.vb * multiplier }, unit);
    close(gain(manual, unit, 60), gain(box, unit, 60));
  }
});
test('square ports preserve equal opening area, length and net box volume', () => {
  const round = calculate({ ...box, type: 'Ported', rearShape: 'Round', rearDiameter: 10 }, driver);
  const square = calculate({ ...round, rearShape: 'Square' }, driver);
  const spec = designPort(square);
  close(spec.size ** 2, Math.PI * 25);
  close(spec.length, designPort(round).length);
  close(square.box!.depth.cm, round.box!.depth.cm);
  const big = calculate({ ...square, rearDiameter: 12 / portScale('Square') }, driver);
  close(big.port!.area.cm, 144);
  close(big.port!.height.cm, 12);
  close(big.lv!.in, big.lv!.cm / 2.54);
  assert.ok(big.box!.depth.cm > square.box!.depth.cm);
  assert.throws(() => calculate({ ...square, rearDiameter: 0 }, driver));
});
test('separate square and round bandpass settings survive JSON restore', () => {
  const library = referenceLibrary();
  const design = calculate(
    {
      ...box,
      type: 'Bandpass 6 series',
      rearShape: 'Round',
      frontShape: 'Square',
      frontDiameter: 8 / portScale('Square'),
    },
    library.drivers[0],
  );
  const saved = restore(JSON.stringify({ designs: [design] }), library).designs[0];
  close(designPort(saved, true).area, 64);
  close(designPort(saved).size, 10);
  assert.equal(designPort(saved, true).shape, 'Square');
  assert.equal(designPort(saved).shape, 'Round');
});
