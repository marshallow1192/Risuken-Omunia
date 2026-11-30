import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createOscillator, defaultDuration, defaults, MAX_TIME, presetSettings,
} from '../docs/physics/classical-mechanics/coupled-oscillators/model.mjs';

const exampleSettings = presetSettings('example', defaults);
const times = [0, 0.01, Math.PI / 4, 5, 17.13, 31.73, MAX_TIME];

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${actual} to equal ${expected} (±${tolerance})`);
}

test('P-01: example eigenvalues and angular frequencies', () => {
  const { plus, minus } = createOscillator(exampleSettings);
  assert.deepEqual([plus.lambda, minus.lambda, plus.omega, minus.omega], [4, 16, 2, 4]);
});

test('P-02: t=0 reproduces initial positions and velocities', () => {
  const settings = { ...exampleSettings, x20: -0.13, v10: 0.67, v20: -0.48 };
  for (const input of [exampleSettings, settings]) {
    const { x1, x2, v1, v2 } = createOscillator(input).stateAt(0);
    for (const [actual, expected] of [[x1, input.x10], [x2, input.x20], [v1, input.v10], [v2, input.v20]]) close(actual, expected);
  }
});

test('P-03: worked example at π/4', () => {
  const { x1, x2, p1, p2 } = createOscillator(exampleSettings).stateAt(Math.PI / 4);
  close(x1, -0.05);
  close(x2, 0.05);
  close(p1, -0.1);
  close(p2, -0.1);
});

test('P-04: symmetric mode keeps the coupling spring at its equilibrium length', () => {
  const model = createOscillator(presetSettings('plus', defaults));
  for (const time of times) {
    const { x1, x2, p1, p2, qm, Pm, extension } = model.stateAt(time);
    assert.ok(x1 === x2 && p1 === p2 && qm === 0 && Pm === 0 && extension === 0);
  }
});

test('P-05: antisymmetric mode keeps the symmetric mode unexcited', () => {
  const model = createOscillator(presetSettings('minus', defaults));
  for (const time of times) {
    const { x1, x2, p1, p2, qp, Pp } = model.stateAt(time);
    assert.ok(x1 === -x2 && p1 === -p2 && qp === 0 && Pp === 0);
  }
});

test('P-06: no coupling means identical frequencies and independent motion', () => {
  const model = createOscillator({ ...defaults, kc: 0 });
  assert.equal(model.plus.omega, model.minus.omega);
  assert.equal(model.beatPeriod, null);
  for (const time of times) {
    const { x1, x2, p2 } = model.stateAt(time);
    close(x1, 0.1 * Math.cos(model.plus.omega * time));
    close(x2, 0);
    close(p2, 0);
  }
});

test('P-07: weak coupling and a duration including a full preset beat', () => {
  const model = createOscillator({ ...defaults, k: 100, kc: 2 });
  close(model.beatPeriod / 2, 15.86, 0.005);
  close(model.beatPeriod, 31.73, 0.005);
  close(model.stateAt(model.beatPeriod / 2).x1, 0);
  const settings = presetSettings('beat', { ...defaults, m: 5, k: 1 });
  assert.deepEqual([settings.m, settings.k, settings.kc], [5, 1, 0.05]);
  const preset = createOscillator(settings);
  assert.ok(defaultDuration(preset, 'beat') >= preset.beatPeriod);
  const tiny = createOscillator({ ...defaults, kc: 1e-10 });
  assert.ok(tiny.beatPeriod > MAX_TIME);
  assert.equal(defaultDuration(tiny, 'beat'), MAX_TIME);
});

test('P-08: total energy and each mode energy are conserved', () => {
  for (const settings of [
    exampleSettings,
    { ...defaults, m: 3, k: 5, kc: 0.075, x10: -0.3, x20: 0.24, v10: 1, v20: 2 },
    { ...defaults, m: 0.1, k: 100, kc: 100, x10: 0.5, x20: -0.5, v10: -2, v20: 2 },
  ]) {
    const model = createOscillator(settings);
    const initial = model.energyAt(model.stateAt(0));
    for (const time of times) {
      const energy = model.energyAt(model.stateAt(time));
      for (const key of ['total', 'plusEnergy', 'minusEnergy']) {
        close(energy[key], initial[key], Math.max(1e-12, initial[key] * 1e-9));
      }
      close(energy.plusEnergy + energy.minusEnergy, energy.total, initial.total * 1e-9);
      assert.ok(energy.relativeError <= 1e-9);
    }
  }
  const example = createOscillator(exampleSettings);
  const { total, plusEnergy, minusEnergy } = example.energyAt(example.stateAt(0));
  close(total, 0.05);
  close(plusEnergy, 0.01);
  close(minusEnergy, 0.04);
});

test('P-09: equilibrium has zero state and undefined relative energy error', () => {
  const model = createOscillator({ ...defaults, x10: 0 });
  for (const time of times) {
    const state = model.stateAt(time);
    assert.ok(Object.values(state).every(value => value === 0));
    const { total, relativeError } = model.energyAt(state);
    assert.equal(total, 0);
    assert.equal(relativeError, null);
  }
});

test('P-10: UI boundaries have finite solutions within the drawing bounds', () => {
  for (const m of [0.1, 5]) for (const k of [1, 100]) for (const kc of [0, 0.025, 100]) {
    const model = createOscillator({ m, k, kc, x10: 0.5, x20: -0.5, v10: 2, v20: -2 });
    assert.ok([model.plus.omega, model.minus.omega].every(Number.isFinite));
    assert.ok(defaultDuration(model, '') >= 6 * model.plus.period);
    for (const time of times) {
      const state = model.stateAt(time);
      const energy = model.energyAt(state);
      assert.ok([...Object.values(state), ...Object.values(energy)].every(Number.isFinite));
      assert.ok(Math.max(Math.abs(state.x1), Math.abs(state.x2)) <= model.bounds.displacement + 1e-12);
      assert.ok(Math.max(Math.abs(state.p1), Math.abs(state.p2)) <= model.bounds.momentum + 1e-12);
    }
  }
  assert.throws(() => createOscillator({ ...defaults, m: 0 }), RangeError);
  assert.throws(() => createOscillator({ ...defaults, v10: Infinity }), RangeError);
});

test('the analytic trajectory obeys both equations of motion', () => {
  const settings = { m: 2, k: 6, kc: 4, x10: -0.3, x20: 0.25, v10: 0.35, v20: -0.12 };
  const model = createOscillator(settings);
  const { m, k, kc } = settings;
  const h = 1e-5;
  for (const time of [0.2, 1, 4, 10]) {
    const before = model.stateAt(time - h);
    const after = model.stateAt(time + h);
    const { x1, x2, extension } = model.stateAt(time);
    close(m * (after.v1 - before.v1) / (2 * h), -k * x1 + kc * extension, 1e-8);
    close(m * (after.v2 - before.v2) / (2 * h), -k * x2 - kc * extension, 1e-8);
  }
});
