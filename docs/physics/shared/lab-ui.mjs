export function connectNumberRange(container, config, onChange) {
  const { id, label, unit, min, max, step, description } = config;
  container.innerHTML = `
    <label for="${id}">${label} <span>[${unit}]</span></label>
    <input id="${id}-number" type="number" min="${min}" max="${max}" step="any">
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}">
    ${description ? `<small id="${id}-help">${description}</small>` : ''}`;
  const range = container.querySelector('[type=range]');
  const number = container.querySelector('[type=number]');
  number.setAttribute('aria-label', `${label}（${unit}）の数値入力`);
  if (description) range.setAttribute('aria-describedby', `${id}-help`);
  let value;

  function set(next) {
    value = Number(next.toPrecision(12));
    range.value = value;
    range.setAttribute('aria-valuetext', `${value} ${unit}`);
    number.value = value;
  }

  range.addEventListener('input', () => {
    set(range.valueAsNumber);
    onChange(value);
  });
  number.addEventListener('change', () => {
    const next = number.valueAsNumber;
    if (!Number.isFinite(next)) {
      set(value);
      return;
    }
    const previous = value;
    const clamped = Math.max(min, Math.min(max, next));
    set(min + Math.round((clamped - min) / step) * step);
    if (value !== previous) onChange(value);
  });

  return { set };
}

export class Playback {
  time = 0;
  speed = 1;
  playing = false;
  #frame = null;
  #previous = null;

  constructor(draw) {
    this.draw = draw;
  }

  #tick = (now) => {
    this.#frame = null;
    if (!this.playing) return;
    const elapsed = this.#previous === null ? 0 : (now - this.#previous) / 1000;
    this.#previous = now;
    this.time = Math.min(this.duration, this.time + elapsed * this.speed);
    if (this.time >= this.duration) this.pause(false);
    this.draw();
    if (this.playing) this.#frame = requestAnimationFrame(this.#tick);
  };

  play() {
    if (this.playing || this.time >= this.duration) return;
    this.playing = true;
    this.#previous = null;
    this.#frame = requestAnimationFrame(this.#tick);
    this.draw();
  }

  pause(draw = true) {
    this.playing = false;
    if (this.#frame !== null) cancelAnimationFrame(this.#frame);
    this.#frame = null;
    this.#previous = null;
    if (draw) this.draw();
  }

  seek(time) {
    this.time = Math.max(0, Math.min(this.duration, time));
    if (this.time >= this.duration) this.pause(false);
    this.#previous = null;
    this.draw();
  }
}
