// Draws the blanket as one SVG and plays rounds on it. Knows the rules' data
// format, but none of the rules: every position comes from the server.
const NS = 'http://www.w3.org/2000/svg';
const COLS = 'ABCDEFG';
const EDGE = 46; // room for the column and row names
const CELL = 100;

export const spot = (cell) => [COLS.indexOf(cell[0]) * CELL + CELL / 2, (Number(cell[1]) - 1) * CELL + CELL / 2];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function el(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

// One ant from above, looking north, about 30 units long.
const ANT = `<g id="ant"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
<path d="M-2-3-9-8-11-14M-2-1-11 0-14 4M-2 2-8 8-10 15M2-3 9-8 11-14M2-1 11 0 14 4M2 2 8 8 10 15M-2-13-5-18-9-19M2-13 5-18 9-19"/></g>
<g fill="currentColor"><ellipse cy="10" rx="6.5" ry="8.5"/><ellipse cy="-1" rx="3.8" ry="5"/><ellipse cy="-10" rx="5" ry="4.6"/></g></g>`;

const FOOD = {
  1: `<g id="food1"><g fill="#c98a45"><path d="M-20-6-8-19 10-17 19-4 13 12-5 17-18 9Z"/><path d="M24 12l8-4 5 7-7 6zM-31 13l7-3 4 8-8 3zM15-27l7-1 2 7-7 2z"/></g>
    <g fill="#5b3318"><circle cx="-6" cy="-7" r="4"/><circle cx="7" cy="-4" r="4"/><circle cx="0" cy="8" r="3.6"/></g></g>`,
  2: `<g id="food2"><g transform="translate(-11 3) rotate(-14)"><path d="M0 24C-18 12-22-4-15-12-8-18 8-18 15-12 22-4 18 12 0 24Z" fill="#ef5b7a"/><path d="M-15-13-6-15 0-24 6-15 15-13 6-7 0-11-6-7Z" fill="#2f8a43"/>
    <g fill="#ffe9a8"><circle cx="-7" cy="0" r="1.8"/><circle cx="7" cy="0" r="1.8"/><circle cx="0" cy="8" r="1.8"/></g></g>
    <g transform="translate(16 -3) rotate(18) scale(.82)"><path d="M0 24C-18 12-22-4-15-12-8-18 8-18 15-12 22-4 18 12 0 24Z" fill="#e0426a"/><path d="M-15-13-6-15 0-24 6-15 15-13 6-7 0-11-6-7Z" fill="#2f8a43"/>
    <g fill="#ffe9a8"><circle cx="-7" cy="0" r="1.8"/><circle cx="7" cy="0" r="1.8"/><circle cx="0" cy="8" r="1.8"/></g></g></g>`,
  3: `<g id="food3"><circle r="41" fill="#fff"/><circle r="36" fill="#e3edf6"/><path d="M-27 13 20-23 29 5Z" fill="#ffd9e2"/><path d="M-27 13 29 5V18L-26 26Z" fill="#f4b04e"/>
    <path d="M-27 17 29 9.500V13L-26.500 21Z" fill="#fff3d6"/><circle cx="14" cy="-6" r="7.500" fill="#d8233f"/><path d="M15-13C16-19 20-22 24-22" fill="none" stroke="#2f6b35" stroke-width="2.400" stroke-linecap="round"/></g>`,
};
const CUP = `<g id="cup"><circle r="43" fill="#fff"/><circle r="37" fill="#d5e4f2"/><path d="M24-9h15a9 9 0 0 1 0 18H24Z" fill="#fff"/><circle r="28" fill="#fff"/><circle r="22" fill="#7a4522"/><path d="M-13-6A14 14 0 0 1 2-15" fill="none" stroke="#b57a4a" stroke-width="4" stroke-linecap="round"/></g>`;
const NEST = `<g id="nest"><path d="M-44 6C-46-18-26-41 2-42 30-42 46-20 43 5 41 29 23 43-2 42-26 42-42 29-44 6Z" fill="#8a5a33"/><path d="M-31 3C-32-14-17-29 2-30 20-30 31-14 30 3 28 20 15 29-2 29-19 29-30 19-31 3Z" fill="#a87345"/><ellipse cy="1" rx="13" ry="11" fill="#2c1a0e"/></g>`;

// Places inside a cell, away from its middle where food and nests are.
const PLACES = [[-36, -10, 30], [35, 12, -40], [-34, 19, 75], [-21, -33, 60], [36, -13, -20], [5, -34, -75], [-36, 36, 100], [37, 34, -80], [-39, -32, 45], [18, -18, 10]];

const heads = (n) => (n <= 4 ? n : Math.min(PLACES.length, 4 + Math.ceil((n - 4) / 5)));

function crowd(side, n) {
  const g = el('g', { class: `colony ${side}` });
  for (const [x, y, turn] of PLACES.slice(0, heads(n))) {
    g.append(el('use', { href: '#ant', transform: `translate(${x} ${y}) rotate(${turn}) scale(.8)` }));
  }
  return g;
}
function badge(side, n) {
  const text = String(n);
  const w = 26 + text.length * 19;
  const label = el('text', { y: 11, 'text-anchor': 'middle' });
  label.textContent = text;
  return el('g', { class: `badge ${side}`, transform: 'translate(0 28)' }, el('rect', { x: -w / 2, y: -17, width: w, height: 36, rx: 18 }), label);
}
function stack(side, n, cell) {
  const [x, y] = spot(cell);
  return el('g', { transform: `translate(${x} ${y})` }, crowd(side, n), badge(side, n));
}

/**
 * @param host  element that receives the SVG
 * @param map   { courses, starts, cups, nests }
 * @param crop  optional [column, row, columns, rows] for a part of the blanket
 */
export function createBoard(host, map, { crop, label = 'Spielfeld' } = {}) {
  const full = !crop;
  const [cx, cy, cw, ch] = crop ?? [0, 0, 7, 7];
  const box = full ? [-EDGE, -EDGE, 7 * CELL + EDGE + 16, 7 * CELL + EDGE + 16] : [cx * CELL, cy * CELL, cw * CELL, ch * CELL];
  const svg = el('svg', { viewBox: box.join(' '), role: 'img', 'aria-label': label, class: 'board' });
  const defs = el('defs');
  defs.innerHTML = ANT + Object.values(FOOD).join('') + CUP + NEST;
  svg.append(defs);

  const cloth = el('g');
  if (full) cloth.append(el('rect', { x: box[0], y: box[1], width: box[2], height: box[3], fill: '#fff' }));
  for (let y = cy; y < cy + ch; y++) {
    for (let x = cx; x < cx + cw; x++) {
      const threads = (x % 2 === 0) + (y % 2 === 0);
      cloth.append(el('rect', { x: x * CELL, y: y * CELL, width: CELL + 0.5, height: CELL + 0.5, fill: ['#f7fbff', '#c3dcf4', '#8fbde9'][threads] }));
    }
  }
  if (full) {
    for (let i = 0; i < 7; i++) {
      for (const [text, x, y] of [[COLS[i], i * CELL + 50, -14], [String(i + 1), -23, i * CELL + 61]]) {
        const t = el('text', { x, y, class: 'coord', 'text-anchor': 'middle' });
        t.textContent = text;
        cloth.append(t);
      }
    }
  }
  const things = el('g');
  const table = el('g');
  const prices = el('g');
  const put = (id, cell, worth, layer = things) => {
    const [x, y] = spot(cell);
    layer.append(el('use', { href: `#${id}`, transform: `translate(${x} ${y})` }));
    if (!worth) return;
    const t = el('text', { x: x + 46, y: y - 24, class: layer === table ? 'worth' : 'worth soon', 'text-anchor': 'end' });
    t.textContent = `+${worth}`;
    prices.append(t);
  };
  for (const cell of map.cups) put('cup', cell);
  for (const cell of Object.values(map.nests)) put('nest', cell);

  /** The course of this round; two rounds ahead the next one shows through. */
  let served = '';
  function serve(round) {
    const now = map.starts.filter((first) => round >= first).length - 1;
    const soon = map.starts[now + 1] - round <= 2;
    if (served === `${now}${soon}`) return;
    served = `${now}${soon}`;
    const next = el('g', { class: 'soon' });
    table.replaceChildren(next);
    prices.replaceChildren();
    if (soon) for (const [cell, worth] of Object.entries(map.courses[now + 1])) put(`food${worth}`, cell, worth, next);
    for (const [cell, worth] of Object.entries(map.courses[now])) put(`food${worth}`, cell, worth, table);
  }

  const land = el('g');
  const ants = el('g');
  const air = el('g');
  svg.append(cloth, land, things, table, ants, prices, air);
  host.replaceChildren(svg);
  let run = 0; // a newer call stops an older animation

  function paint(state) {
    serve(state.round);
    land.replaceChildren(...Object.entries(state.ants).map(([cell, a]) => {
      const [x, y] = spot(cell);
      return el('rect', { x: x - 50, y: y - 50, width: 100, height: 100, class: `land ${a.side}` });
    }));
    ants.replaceChildren(...Object.entries(state.ants).map(([cell, a]) => stack(a.side, a.n, cell)));
  }
  function show(state) {
    run++;
    air.replaceChildren();
    paint(state);
  }

  /** Walks the ants of one round and ends on `round.after`. */
  async function play(before, round, speed = 1) {
    const mine = ++run;
    const live = () => mine === run;
    air.replaceChildren();
    if (still()) return paint(round.after);
    const left = structuredClone(before.ants);
    const walks = [];
    for (const side of ['red', 'black']) {
      for (const o of round.orders[side]) {
        left[o.from].n -= o.ants;
        if (!left[o.from].n) delete left[o.from];
        const [x1, y1] = spot(o.from);
        const [x2, y2] = spot(o.to);
        const turn = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 90;
        const line = el('g', { class: `colony ${side}` });
        const count = Math.min(7, heads(o.ants) + 1);
        for (let i = 0; i < count; i++) {
          line.append(el('use', { href: '#ant', transform: `translate(${(i % 2 ? 9 : -9)} ${i * 17 - 20}) rotate(${i % 2 ? 8 : -8})` }));
        }
        const g = el('g', {}, el('g', { transform: `rotate(${turn})` }, line), badge(side, o.ants));
        walks.push([g, x1, y1, x2, y2]);
      }
    }
    paint({ round: before.round, ants: left });
    air.append(...walks.map(([g]) => g));
    const time = 760 / speed;
    await Promise.all(walks.map(([g, x1, y1, x2, y2]) =>
      g.animate([{ transform: `translate(${x1}px, ${y1}px)` }, { transform: `translate(${x2}px, ${y2}px)` }],
        { duration: time, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'both' }).finished.catch(() => {})));
    if (!live()) return;
    const fights = round.events.filter((e) => e.type === 'battle' || e.type === 'clash');
    if (fights.length) {
      const puffs = fights.map((e) => {
        const [x, y] = e.cell ? spot(e.cell) : spot(e.from).map((v, i) => (v + spot(e.to)[i]) / 2);
        const puff = el('path', { d: 'M0-46 11-22 36-33 26-9 47 2 24 14 31 38 8 27-4 48-14 26-38 34-28 10-48-3-25-12-33-36-9-24Z', class: 'puff' });
        return el('g', { transform: `translate(${x} ${y})` }, puff);
      });
      air.append(...puffs);
      for (const p of puffs) {
        p.firstChild.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.05)', opacity: 1, offset: 0.35 }, { transform: 'scale(.95)', opacity: 1 }],
          { duration: 420 / speed, easing: 'ease-out', fill: 'both' });
      }
      await pause(460 / speed);
      if (!live()) return;
    }
    air.replaceChildren();
    paint(round.after);
  }
  return { svg, show, play };
}
