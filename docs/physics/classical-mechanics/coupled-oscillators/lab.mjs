import { createOscillator, defaultDuration, defaults, MAX_TIME, presetSettings } from './model.mjs';
import { connectNumberRange, Playback } from '../../shared/lab-ui.mjs';
import { createPlot } from '../../shared/plot.mjs';

const byId = id => document.getElementById(id);
const number = (value, digits = 3) => Number(value.toFixed(digits)).toFixed(digits);
const signed = (value, digits = 3) => `${value < 0 && Math.abs(value) >= 0.5 * 10 ** -digits ? '−' : '+'}${number(Math.abs(value), digits)}`;
const formatTime = value => value < 1000 ? `${number(value, 2)} s` : `${Number(value.toPrecision(4))} s`;

const phasePlots = [
  ['mass-1', 'x₁', 'p₁', 'x1', 'p1', 'displacement', 'momentum'],
  ['mass-2', 'x₂', 'p₂', 'x2', 'p2', 'displacement', 'momentum'],
  ['mode-plus', 'q₊', 'P₊', 'qp', 'Pp', 'qPlus', 'pPlus'],
  ['mode-minus', 'q₋', 'P₋', 'qm', 'Pm', 'qMinus', 'pMinus'],
].map(([id, xLabel, yLabel, x, y, boundX, boundY], color) => ({
  plot: createPlot(byId(id), { xLabel: `${xLabel} [m]`, yLabel: `${yLabel} [kg·m/s]`, traces: [color] }),
  readout: byId(`${id}-read`),
  x, y, boundX, boundY,
}));

const compactWave = window.matchMedia('(max-width: 530px)');
function makeWavePlot() {
  return createPlot(byId('wave-plot'), {
    xLabel: 't [s]', yLabel: '変位 [m]', wide: true, compact: compactWave.matches, traces: [0, 1],
  });
}
let waves = makeWavePlot();
const waveDetails = byId('wave-details');
const waveWindow = byId('wave-window');
const seek = byId('seek');
const durationInput = byId('duration');
const modeButtons = [...document.querySelectorAll('[data-preset]')];
const playback = new Playback(draw);
const energyValues = [...document.querySelectorAll('[data-energy]')];
const energySegments = [...document.querySelectorAll('[data-segment]')];
const lengthText = byId('extension');
const clockText = byId('clock');
const statusText = byId('play-status');
const play = byId('play');
const pause = byId('pause');
const back = byId('back-step');
const next = byId('next-step');
const mass1 = byId('spring-mass-1');
const mass2 = byId('spring-mass-2');
const springs = ['spring-left', 'spring-mid', 'spring-right'].map(byId);
const displacement1 = byId('displacement-1');
const displacement2 = byId('displacement-2');
const scaleText = byId('drawing-scale');
let settings = { ...defaults };
let selected = '';
let model;
let springScale;
let waveCache;

const controls = [
  ['m', '共通質量 m', 'kg', 0.1, 5, 0.1, '大きいほど両モードが遅くなる。'],
  ['k', '外側ばね k', 'N/m', 1, 100, 0.5, '大きいほど両モードが速くなる。'],
  ['kc', '結合ばね k꜀', 'N/m', 0, 100, 0.025, '逆位相モードの角振動数を変える。'],
  ['x10', '初期変位 x₁₀', 'm', -0.5, 0.5, 0.01],
  ['x20', '初期変位 x₂₀', 'm', -0.5, 0.5, 0.01],
  ['v10', '初速度 v₁₀', 'm/s', -2, 2, 0.01],
  ['v20', '初速度 v₂₀', 'm/s', -2, 2, 0.01],
].map(([id, label, unit, min, max, step, description]) => [
  id,
  connectNumberRange(byId(`field-${id}`), { id, label, unit, min, max, step, description }, value => {
    settings = { ...settings, [id]: value };
    configure('', false);
  }),
]);

function configure(preset, autoPlay) {
  playback.pause(false);
  selected = preset;
  model = createOscillator(settings);
  playback.duration = defaultDuration(model, preset);
  playback.time = 0;
  durationInput.min = defaultDuration(model, '');
  durationInput.value = playback.duration;
  seek.max = playback.duration;
  springScale = 53 / Math.max(0.14, model.bounds.displacement);
  scaleText.textContent = `図上の倍率は両質点で共通（変位 1 m あたり図座標 ${number(springScale, 1)}）。`;
  controls.forEach(([id, control]) => control.set(settings[id]));
  modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.preset === selected)));
  byId('preset-name').textContent = ({ plus: '同位相', minus: '逆位相', beat: 'うなり', example: '例題' })[selected] ?? 'カスタム';
  byId('uncoupled').hidden = settings.kc !== 0;
  byId('beat-period').textContent = model.beatPeriod === null
    ? 'なし（角振動数が等しい）'
    : `${formatTime(model.beatPeriod)}${model.beatPeriod > MAX_TIME ? '（表示上限を超過）' : ''}`;
  byId('initial-momentum').textContent = `p₁(0) = ${signed(settings.m * settings.v10)}、p₂(0) = ${signed(settings.m * settings.v20)} kg·m/s`;
  for (const [id, mode] of [['plus', model.plus], ['minus', model.minus]]) {
    for (const field of ['lambda', 'omega', 'period', 'A', 'B']) byId(`${id}-${field}`).textContent = number(mode[field]);
    byId(`preset-${id}-frequency`).textContent = `${number(mode.omega)} rad/s`;
  }
  for (const { plot, boundX, boundY } of phasePlots) {
    const x = Math.max(0.01, model.bounds[boundX] * 1.12);
    plot.range(-x, x, Math.max(0.01, model.bounds[boundY] * 1.12));
  }
  waveCache = null;
  if (autoPlay) playback.play();
  else draw();
}

function springPath(left, right) {
  const y = 102;
  const lead = Math.min(14, (right - left) / 5);
  const a = left + lead;
  const b = right - lead;
  const coils = Array.from({ length: 20 }, (_, i) =>
    `L${a + (b - a) * (i + 0.5) / 20},${y + (i % 2 ? 10 : -10)}`).join(' ');
  return `M${left},${y} H${a} ${coils} L${b},${y} H${right}`;
}

function drawSpring({ x1, x2, extension }) {
  const a = 246 + x1 * springScale;
  const b = 474 + x2 * springScale;
  mass1.setAttribute('transform', `translate(${a},0)`);
  mass2.setAttribute('transform', `translate(${b},0)`);
  springs[0].setAttribute('d', springPath(44, a - 25));
  springs[1].setAttribute('d', springPath(a + 25, b - 25));
  springs[1].classList.toggle('disconnected', settings.kc === 0);
  springs[2].setAttribute('d', springPath(b + 25, 676));
  displacement1.textContent = `${signed(x1)} m`;
  displacement2.textContent = `${signed(x2)} m`;
  lengthText.textContent = `${signed(extension)} m`;
}

function drawPhase(state, time) {
  const start = Math.max(0, time - Math.min(2 * model.plus.period, 10 * model.minus.period));
  const trail = time === 0 ? [] : Array.from({ length: 145 }, (_, i) =>
    model.stateAt(start + (time - start) * i / 144));
  for (const { plot, readout, x, y } of phasePlots) {
    plot.series(0, trail.map(s => [s[x], s[y]]));
    plot.point(0, [state[x], state[y]]);
    readout.textContent = `${signed(state[x])} m · ${signed(state[y])} kg·m/s`;
  }
}

function drawWaves(time) {
  if (!waveDetails.open) return;
  const duration = playback.duration;
  const fast = model.minus.period;
  const zoom = waveWindow.value === 'close';
  const windowSize = zoom ? Math.min(duration, 9 * fast) : duration;
  const overview = !zoom && windowSize / fast > 60;
  // Move the short window in half-window steps so playback does not rebuild it every frame.
  const step = windowSize / 2;
  const start = zoom ? Math.min(duration - windowSize, Math.max(0, (Math.floor(time / step) - 1) * step)) : 0;
  const end = start + windowSize;
  const key = `${start}:${end}:${overview}`;
  if (key !== waveCache) {
    waveCache = key;
    const bound = Math.max(0.01, model.bounds.displacement * 1.12);
    waves.range(start, end, bound);
    const notes = byId('wave-note');
    const legend = byId('wave-legend');
    if (overview) {
      const amplitude = model.bounds.displacement;
      waves.series(0, [[start, amplitude], [end, amplitude]]);
      waves.series(1, [[start, -amplitude], [end, -amplitude]]);
      notes.textContent = '長い表示区間では変位の上下限を表示します。「時刻付近」で高速振動を拡大できます。';
      legend.hidden = true;
    } else {
      const count = Math.max(2, Math.min(1201, Math.ceil(windowSize / fast * 20) + 1));
      const states = Array.from({ length: count }, (_, i) => {
        const t = start + windowSize * i / (count - 1);
        return [t, model.stateAt(t)];
      });
      waves.series(0, states.map(([t, s]) => [t, s.x1]));
      waves.series(1, states.map(([t, s]) => [t, s.x2]));
      notes.textContent = '縦線は図と相空間が参照している現在時刻です。';
      legend.hidden = false;
    }
  }
  waves.timeCursor(time);
}

function draw() {
  const time = playback.time;
  const state = model.stateAt(time);
  const energy = model.energyAt(state);
  drawSpring(state);
  drawPhase(state, time);
  drawWaves(time);
  for (const item of energyValues) {
    const name = item.dataset.energy;
    const value = energy[name];
    item.textContent = value === null ? '—'
      : ['error', 'relativeError'].includes(name) ? value.toExponential(2)
        : value === 0 ? '0' : Number(value.toPrecision(5)).toString();
  }
  for (const segment of energySegments) {
    segment.style.flexGrow = energy.total > 0 ? energy[segment.dataset.segment] / energy.total : 0;
  }
  clockText.textContent = `${number(time)} s`;
  seek.value = time;
  seek.setAttribute('aria-valuetext', `${number(time)} 秒`);
  const ended = time >= playback.duration;
  play.disabled = playback.playing || ended;
  pause.disabled = !playback.playing;
  back.disabled = playback.playing || time <= 0;
  next.disabled = playback.playing || ended;
  const status = playback.playing ? '再生中' : ended ? '区間の終端' : '一時停止';
  if (statusText.textContent !== status) statusText.textContent = status;
}

modeButtons.forEach(button => button.addEventListener('click', () => {
  const preset = button.dataset.preset;
  settings = presetSettings(preset, settings);
  configure(preset, true);
}));
byId('example-load').addEventListener('click', () => {
  settings = presetSettings('example', settings);
  configure('example', true);
  byId('experiment').focus();
});
byId('reset').addEventListener('click', () => {
  settings = { ...defaults };
  byId('speed').value = playback.speed = 1;
  waveWindow.value = 'all';
  configure('', false);
});
play.addEventListener('click', () => playback.play());
pause.addEventListener('click', () => playback.pause());
byId('rewind').addEventListener('click', () => {
  playback.pause(false);
  playback.seek(0);
});
seek.addEventListener('input', () => playback.seek(seek.valueAsNumber));
back.addEventListener('click', () => playback.seek(playback.time - 0.01));
next.addEventListener('click', () => playback.seek(playback.time + 0.01));
byId('speed').addEventListener('change', event => {
  playback.speed = Number(event.target.value);
  playback.seek(playback.time);
});
durationInput.addEventListener('change', () => {
  const duration = durationInput.valueAsNumber;
  if (Number.isFinite(duration)) {
    playback.duration = Math.min(MAX_TIME, Math.max(Number(durationInput.min), Math.round(duration * 100) / 100));
  }
  durationInput.value = playback.duration;
  seek.max = playback.duration;
  waveCache = null;
  playback.seek(playback.time);
});
compactWave.addEventListener('change', () => {
  waves = makeWavePlot();
  waveCache = null;
  drawWaves(playback.time);
});
waveDetails.addEventListener('toggle', () => drawWaves(playback.time));
waveWindow.addEventListener('change', () => drawWaves(playback.time));
window.addEventListener('pagehide', () => playback.pause());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playback.playing) playback.pause();
});
configure('', false);
