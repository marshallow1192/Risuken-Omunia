const SVG = 'http://www.w3.org/2000/svg';
const colors = ['var(--blue)', 'var(--orange)', 'var(--green)', 'var(--purple)'];

function element(tag, attributes, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function tick(value) {
  return Number(value.toPrecision(3)).toString();
}

export function createPlot(svg, { xLabel, yLabel, wide = false, compact = false, traces = [0], dots = !wide }) {
  const width = wide ? (compact ? 350 : 700) : 290;
  const height = wide ? 205 : 178;
  const left = wide ? 52 : 47;
  const right = width - 18;
  const top = 18;
  const bottom = height - 42;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const grid = element('g', {});
  const lines = traces.map(color => element('path', {
    class: 'plot-trace', stroke: colors[color], 'stroke-dasharray': wide && color === traces[1] ? '5 3' : 'none',
  }));
  const cursor = wide ? element('line', { class: 'plot-cursor', y1: top, y2: bottom }) : null;
  const markers = dots ? traces.map(color => element('circle', { r: 4.7, fill: colors[color], class: 'plot-point' })) : [];
  svg.replaceChildren(grid, ...lines, ...(cursor ? [cursor] : []), ...markers);
  let scaleX;
  let scaleY;

  function range(minX, maxX, maxY) {
    scaleX = x => left + (x - minX) * (right - left) / (maxX - minX);
    scaleY = y => bottom - (y + maxY) * (bottom - top) / (2 * maxY);
    grid.replaceChildren();
    for (let i = 0; i <= 4; i++) {
      const vx = minX + i * (maxX - minX) / 4;
      const vy = maxY * (i - 2) / 2;
      const x = scaleX(vx);
      const y = scaleY(vy);
      grid.append(
        element('line', { x1: x, x2: x, y1: top, y2: bottom, class: !wide && i === 2 ? 'plot-axis' : 'plot-grid' }),
        element('line', { x1: left, x2: right, y1: y, y2: y, class: i === 2 ? 'plot-axis' : 'plot-grid' }),
        element('text', { x, y: bottom + 15, 'text-anchor': 'middle' }, tick(vx)),
        element('text', { x: left - 6, y: y + 4, 'text-anchor': 'end' }, tick(vy)),
      );
    }
    grid.append(
      element('text', { x: (left + right) / 2, y: height - 8, 'text-anchor': 'middle' }, xLabel),
      element('text', { x: 6, y: 11, class: 'plot-label' }, yLabel),
    );
  }

  function series(index, data) {
    lines[index].setAttribute('d', data.map(([x, y], i) =>
      `${i === 0 ? 'M' : 'L'}${scaleX(x).toFixed(2)},${scaleY(y).toFixed(2)}`).join(' '));
  }

  function point(index, [x, y]) {
    markers[index].setAttribute('cx', scaleX(x));
    markers[index].setAttribute('cy', scaleY(y));
  }

  function timeCursor(time) {
    const x = scaleX(time);
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
  }

  return { range, series, point, timeCursor };
}
