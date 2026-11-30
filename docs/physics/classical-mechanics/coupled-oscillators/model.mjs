const ROOT_2 = Math.SQRT2;
const TAU = 2 * Math.PI;
export const MAX_TIME = 3600;

export const defaults = Object.freeze({
  m: 1, k: 10, kc: 2, x10: 0.1, x20: 0, v10: 0, v20: 0,
});

export function presetSettings(name, settings) {
  const release = { x10: 0.1, x20: 0, v10: 0, v20: 0 };
  switch (name) {
    case 'plus': return { ...settings, ...release, x20: 0.1 };
    case 'minus': return { ...settings, ...release, x20: -0.1 };
    case 'beat': return { ...settings, ...release, kc: 0.05 * settings.k };
    case 'example': return { ...release, m: 1, k: 4, kc: 6 };
    default: return { ...defaults };
  }
}

export function createOscillator({ m, k, kc, x10, x20, v10, v20 }) {
  if (![m, k, kc, x10, x20, v10, v20].every(Number.isFinite) || m <= 0 || k <= 0 || kc < 0) {
    throw new RangeError('Expected finite initial conditions, m > 0, k > 0 and kc ≥ 0.');
  }

  function mode(lambda, A, velocity) {
    const omega = Math.sqrt(lambda);
    const B = velocity / omega;
    return { lambda, omega, period: TAU / omega, A, B, amplitude: Math.hypot(A, B) };
  }

  const plus = mode(k / m, (x10 + x20) / ROOT_2, (v10 + v20) / ROOT_2);
  const minus = mode((k + 2 * kc) / m, (x10 - x20) / ROOT_2, (v10 - v20) / ROOT_2);
  // Rationalize the difference to avoid cancellation at weak coupling.
  const deltaOmega = (2 * kc / m) / (plus.omega + minus.omega);
  const beatPeriod = deltaOmega > 0 && Number.isFinite(TAU / deltaOmega) ? TAU / deltaOmega : null;
  const initialEnergy = m * (v10 ** 2 + v20 ** 2) / 2
    + k * (x10 ** 2 + x20 ** 2) / 2 + kc * (x20 - x10) ** 2 / 2;

  function modeAt({ omega, A, B }, time) {
    const cosine = Math.cos(omega * time);
    const sine = Math.sin(omega * time);
    return [A * cosine + B * sine, m * omega * (-A * sine + B * cosine)];
  }

  function stateAt(time) {
    const [qp, Pp] = modeAt(plus, time);
    const [qm, Pm] = modeAt(minus, time);
    const x1 = (qp + qm) / ROOT_2;
    const x2 = (qp - qm) / ROOT_2;
    const p1 = (Pp + Pm) / ROOT_2;
    const p2 = (Pp - Pm) / ROOT_2;
    return { x1, x2, p1, p2, v1: p1 / m, v2: p2 / m, qp, qm, Pp, Pm, extension: x2 - x1 };
  }

  function energyAt({ x1, x2, p1, p2, qp, qm, Pp, Pm, extension }) {
    const kinetic = (p1 ** 2 + p2 ** 2) / (2 * m);
    const outer = k * (x1 ** 2 + x2 ** 2) / 2;
    const coupling = kc * extension ** 2 / 2;
    const total = kinetic + outer + coupling;
    const plusEnergy = Pp ** 2 / (2 * m) + k * qp ** 2 / 2;
    const minusEnergy = Pm ** 2 / (2 * m) + (k + 2 * kc) * qm ** 2 / 2;
    const error = total - initialEnergy;
    return {
      kinetic, outer, coupling, total, plusEnergy, minusEnergy, error,
      relativeError: initialEnergy > 0 ? Math.abs(error) / initialEnergy : null,
    };
  }

  const pPlus = m * plus.omega * plus.amplitude;
  const pMinus = m * minus.omega * minus.amplitude;
  const displacement = (plus.amplitude + minus.amplitude) / ROOT_2;
  const momentum = (pPlus + pMinus) / ROOT_2;
  return {
    plus, minus, deltaOmega, beatPeriod, initialEnergy, stateAt, energyAt,
    bounds: { displacement, momentum, qPlus: plus.amplitude, qMinus: minus.amplitude, pPlus, pMinus },
  };
}

export function defaultDuration(model, preset) {
  const beat = preset === 'beat' ? model.beatPeriod ?? 0 : 0;
  return Math.min(MAX_TIME, Math.ceil(Math.max(6 * model.plus.period, beat) * 100) / 100);
}
