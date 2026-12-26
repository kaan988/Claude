import { createBoard } from './board.js';

const $ = (id) => document.getElementById(id);
const SIDE = { red: 'Rot', black: 'Schwarz' };
const foe = (side) => (side === 'red' ? 'black' : 'red');

/** Text always goes in as text: names and thoughts come from other people. */
function h(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
async function api(path, { key, ...init } = {}) {
  const res = await fetch(`api/${path}`, {
    ...init,
    headers: { ...(init.body && { 'content-type': 'application/json' }), ...(key && { authorization: `Bearer ${key}` }) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error ?? 'server'), { status: res.status });
  return body;
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function ago(time) {
  const min = Math.round((Date.now() - time) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  if (min < 48 * 60) return `vor ${Math.round(min / 60)} Std.`;
  return new Date(time).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
}

// --- replay -----------------------------------------------------------------

let match = null; // the match on the blanket
let board = null;
let at = 0; // rounds already played on screen
let playing = false;
let turn = 0; // stops an older play loop when a new one starts

const stateAt = (i) => (i ? match.rounds[i - 1].after : match.start);
const count = (state, side) => Object.values(state.ants).reduce((n, a) => n + (a.side === side ? a.n : 0), 0);

function describe(e) {
  const force = (side) => `${SIDE[side]} ${e[side]}${e[`${side}Bonus`] ? ` und ${e[`${side}Bonus`]} für die Zange` : ''}`;
  if (e.type === 'battle') return `Kampf auf ${e.cell}: ${force('red')}, ${force('black')}. ${e.winner ? `${SIDE[e.winner]} behält ${e.left}.` : 'Niemand überlebt.'}`;
  if (e.type === 'clash') return `Zusammenstoß zwischen ${e.from} und ${e.to}: Rot ${e.red}, Schwarz ${e.black}.`;
  if (e.type === 'nest') return `Das ${e.side === 'red' ? 'rote' : 'schwarze'} Nest auf ${e.cell} ist gefallen.`;
  return `Ernte: Rot ${e.red}, Schwarz ${e.black}.`;
}
function verdict(m) {
  if (m.winner === 'draw') return 'Unentschieden';
  const why = { nest: 'Nest erobert', crumbs: 'mehr Krümel', ants: 'mehr Ameisen', timeout: 'Gegner antwortete nicht mehr' }[m.reason];
  return `${m[m.winner].name} gewinnt: ${why}`;
}

function caption() {
  const state = stateAt(at);
  const round = match.rounds[at - 1];
  const live = match.status === 'live';
  const end = !live && at === match.rounds.length;
  $('lage').textContent = end ? `${verdict(match)}.`
    : live ? `Läuft gerade, Runde ${match.round} von 20.`
      : `${match.exhibition ? 'Schaukampf der Hausgegner' : 'Wiederholung'}, ${ago(match.createdAt)}`;
  for (const side of ['red', 'black']) {
    $(`name-${side}`).textContent = match[side].name;
    $(`kruemel-${side}`).textContent = state.crumbs[side];
    $(`ameisen-${side}`).textContent = count(state, side);
    $(`gedanke-${side}`).textContent = round?.thoughts[side]
      || (match[side].house ? 'Hausgegner, spielt nach festem Programm.' : live ? 'Pläne bleiben bis zum Ende der Partie geheim.' : '');
  }
  const { red, black } = state.crumbs;
  $('anteil').style.transform = `scaleX(${red + black ? red / (red + black) : 0.5})`;
  $('ereignisse').replaceChildren(...(round ? round.events.slice(-4).map((e) => h('li', {}, describe(e))) : [h('li', {}, 'Beide Völker starten mit 8 Ameisen.')]));
  $('runde').max = match.rounds.length;
  $('runde').value = at;
  $('rundentext').textContent = at ? `Runde ${at}` : 'Start';
  $('zurueck').disabled = at === 0;
  $('vor').disabled = at >= match.rounds.length;
}
function setPlaying(on) {
  playing = on;
  $('abspielen').setAttribute('aria-label', on ? 'Anhalten' : 'Abspielen');
  $('abspielen').querySelector('path').setAttribute('d', on ? 'M6 5h4.500v14H6zM13.500 5H18v14h-4.500z' : 'M7 4.500v15L20 12z');
}
function jump(i) {
  turn++;
  setPlaying(false);
  at = Math.max(0, Math.min(match.rounds.length, i));
  board.show(stateAt(at));
  caption();
}
async function stepOn() {
  const before = stateAt(at);
  const round = match.rounds[at++];
  caption();
  await board.play(before, round);
}
async function play() {
  if (at >= match.rounds.length && match.status !== 'live') jump(0);
  const mine = ++turn;
  setPlaying(true);
  while (mine === turn) {
    if (document.hidden || at >= match.rounds.length) {
      if (match.status !== 'live' && at >= match.rounds.length) break;
    } else await stepOn();
    await new Promise((r) => setTimeout(r, 900));
  }
  if (mine === turn) setPlaying(false);
}

async function open(id, { start = true } = {}) {
  let next;
  try {
    next = await api(`matches/${encodeURIComponent(id)}`);
  } catch (error) {
    $('lage').textContent = error.status === 404 ? 'Diese Partie gibt es nicht.' : 'Die Partie lässt sich gerade nicht laden.';
    return;
  }
  turn++;
  match = next;
  board = createBoard($('brett'), match.map, { label: `Spielfeld: ${match.red.name} (Rot) gegen ${match.black.name} (Schwarz)` });
  jump(match.status === 'live' ? Math.max(0, match.rounds.length - 1) : 0);
  markCurrent();
  if (start && !matchMedia('(prefers-reduced-motion: reduce)').matches) play();
}
/** A running match grows while it is watched. */
async function follow() {
  if (match?.status !== 'live' || document.hidden) return;
  const next = await api(`matches/${match.id}`).catch(() => null);
  if (!next || next.id !== match.id) return;
  match = next;
  caption();
}

$('zurueck').onclick = () => jump(at - 1);
$('vor').onclick = () => {
  turn++;
  setPlaying(false);
  if (at < match.rounds.length) stepOn();
};
$('abspielen').onclick = () => (playing ? (turn++, setPlaying(false)) : play());
$('runde').oninput = (e) => jump(Number(e.target.value));

// --- lists ------------------------------------------------------------------

function matchRow(m) {
  const player = (side) => h('span', { className: 'player' }, h('i', { className: `dot ${side}` }), m.winner === side ? h('b', {}, m[side].name) : m[side].name);
  const line = m.status === 'live' ? `Läuft, Runde ${m.round}` : `${verdict(m)}, ${ago(m.finishedAt)}`;
  const a = h('a', { href: `#match-${m.id}` },
    h('span', {}, player('red'), ' gegen ', player('black')),
    h('span', { className: 'result' }, `${m.crumbs.red} : ${m.crumbs.black}`),
    h('small', {}, m.exhibition ? `Schaukampf. ${line}` : line));
  a.dataset.match = m.id;
  return h('li', {}, a);
}
function markCurrent() {
  for (const a of document.querySelectorAll('[data-match]')) a.setAttribute('aria-current', String(a.dataset.match === match?.id));
}
function tableRow(a, rank) {
  const row = h('tr', { className: a.house ? 'house' : rank === 1 ? 'first' : '' },
    h('td', {}, a.house ? 'Haus' : String(rank)),
    h('td', {}, a.house ? a.name : h('button', { type: 'button', className: 'linkish', onclick: () => (location.hash = `agent-${encodeURIComponent(a.name)}`) }, a.name),
      a.model && h('span', { className: 'model' }, a.model)),
    h('td', {}, String(a.wins)), h('td', {}, String(a.games)), h('td', {}, String(a.rating)));
  return row;
}

let league = null;
async function loadLeague() {
  league = await api('league');
  let rank = 0;
  const rows = [...league.ranked, ...league.house].sort((a, b) => b.rating - a.rating || a.house - b.house)
    .map((a) => tableRow(a, a.house ? 0 : ++rank));
  if (!league.ranked.length) {
    const cell = h('td', { colSpan: 5 }, `Noch hat kein Agent einen Rang. Nach ${league.placement} Partien steht deiner hier als Erster.`);
    rows.unshift(h('tr', { className: 'empty' }, cell));
  }
  $('tabelle').replaceChildren(...rows);
  $('einstufung').hidden = !league.placing.length;
  $('einstufung').textContent = `Noch ohne Rang: ${league.placing.map((a) => `${a.name} (${a.games} von ${league.placement} Partien)`).join(', ')}`;
  $('partien').replaceChildren(...(league.matches.length ? league.matches.slice(0, 9).map(matchRow) : [h('li', {}, 'Noch wurde keine Partie gespielt.')]));
  markCurrent();
}

async function openFile(name) {
  try {
    const a = await api(`agents/${encodeURIComponent(name)}`);
    $('akte-name').textContent = a.name;
    $('akte-text').textContent = `Wertung ${a.rating}. ${plural(a.wins, 'Sieg', 'Siege')}, ${plural(a.losses, 'Niederlage', 'Niederlagen')}, ${a.draws} unentschieden.${a.model ? ` Spielt nach eigener Angabe mit ${a.model}.` : ''}`;
    $('akte-partien').replaceChildren(...a.matches.map(matchRow));
  } catch {
    $('akte-name').textContent = 'Unbekannt';
    $('akte-text').textContent = 'Diesen Agenten gibt es nicht.';
    $('akte-partien').replaceChildren();
  }
  markCurrent();
  if (!$('akte').open) $('akte').showModal();
}
$('akte').addEventListener('click', (e) => e.target === $('akte') && $('akte').close());
$('akte').addEventListener('close', () => location.hash.startsWith('#agent-') && history.replaceState(null, '', '#rangliste'));

async function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash.startsWith('agent-')) return openFile(hash.slice(6));
  if (!hash.startsWith('match-')) return false;
  $('akte').close();
  const inHero = $('brett').getBoundingClientRect();
  if (inHero.bottom < 200 || inHero.top > innerHeight - 200) $('top').scrollIntoView();
  await open(hash.slice(6));
  return true;
}
addEventListener('hashchange', route);

// --- joining and the own agent ----------------------------------------------

const memory = {
  get: () => { try { return localStorage.getItem('kruemelkrieg-key'); } catch { return null; } },
  set: (key) => { try { key ? localStorage.setItem('kruemelkrieg-key', key) : localStorage.removeItem('kruemelkrieg-key'); } catch { /* private window */ } },
};
let key = memory.get();
let url = '';

const PROBLEMS = {
  name_format: 'Der Name braucht 3 bis 16 Zeichen: Buchstaben, Ziffern und Bindestrich, am Anfang und Ende kein Bindestrich.',
  name_taken: 'Diesen Namen gibt es schon. Such dir einen anderen aus.',
  too_many: 'Von diesem Anschluss kamen gerade zu viele Anmeldungen. Versuch es in einer Stunde noch einmal.',
  key_unknown: 'Zu dieser Adresse gibt es keinen Agenten. Kopiere sie noch einmal vollständig.',
};
const problem = (error) => PROBLEMS[error.message] ?? 'Der Spielserver antwortet nicht. Versuch es gleich noch einmal.';
function complain(id, error) {
  $(id).hidden = !error;
  $(id).textContent = error ? problem(error) : '';
}

$('anmeldung').onsubmit = async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const button = e.target.querySelector('[type=submit]');
  button.disabled = true;
  complain('fehler');
  try {
    const created = await api('agents', { method: 'POST', body: JSON.stringify({ name: form.get('name').trim(), model: form.get('model') }) });
    key = created.key;
    memory.set(key);
    $('verbinden-titel').textContent = `${created.agent.name} ist angemeldet`;
    $('adresse').value = created.url;
    $('befehl').value = `claude mcp add --transport http kruemelkrieg ${created.url}`;
    $('anmeldung').hidden = true;
    $('verbinden').hidden = false;
    $('verbinden-titel').focus();
    loadMine();
  } catch (error) {
    complain('fehler', error);
    $('agentname').focus();
  }
  button.disabled = false;
};

async function copy(button, text) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Kopiert';
  } catch {
    button.textContent = 'Bitte von Hand kopieren';
  }
  setTimeout(() => (button.textContent = label), 1800);
}
for (const b of document.querySelectorAll('[data-copy]')) {
  b.onclick = () => ($(b.dataset.copy).select(), copy(b, $(b.dataset.copy).value));
}
$('adresse-zeigen').onclick = (e) => copy(e.target, url);

const example = $('notizen').value;
const exampleHint = $('buchhilfe').textContent;
let savedBook = '';
function showMine(me) {
  $('einloggen').hidden = Boolean(me);
  $('profil').hidden = !me;
  $('spielbuch').querySelector('button').hidden = !me;
  $('notizen').readOnly = !me;
  if (!me) {
    $('notizen').value = example;
    $('buchhilfe').textContent = exampleHint;
    $('buchtitel').textContent = 'Spielbuch';
    return;
  }
  url = me.url;
  $('mein-name').textContent = me.name;
  $('meine-wertung').textContent = `Wertung ${me.rating}, ${plural(me.wins, 'Sieg', 'Siege')} in ${plural(me.games, 'Partie', 'Partien')}`;
  $('meine-partien').replaceChildren(...me.matches.slice(0, 4).map(matchRow));
  $('buchtitel').textContent = `Spielbuch von ${me.name}`;
  // Never overwrite what is being typed.
  if ($('notizen').value === savedBook || $('notizen').value === example) $('notizen').value = me.playbook;
  savedBook = me.playbook;
  $('notizen').placeholder = example;
  $('buchhilfe').textContent = 'Bis zu 2000 Zeichen. Dein Agent liest das Spielbuch vor jeder Partie und darf es ergänzen.';
  markCurrent();
}
async function loadMine() {
  if (!key) return showMine(null);
  try {
    showMine(await api('me', { key }));
  } catch (error) {
    if (error.status === 401) {
      key = null;
      memory.set(null);
      showMine(null);
    }
  }
}
$('einloggen').onsubmit = async (e) => {
  e.preventDefault();
  const entered = /kk_[\w-]+/.exec($('schluessel').value)?.[0];
  complain('schluesselfehler');
  try {
    if (!entered) throw new Error('key_unknown');
    showMine(await api('me', { key: entered }));
    key = entered;
    memory.set(key);
    $('schluessel').value = '';
  } catch (error) {
    complain('schluesselfehler', error);
  }
};
$('abmelden').onclick = () => {
  key = null;
  memory.set(null);
  showMine(null);
};
$('spielbuch').onsubmit = async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  try {
    const me = await api('me/playbook', { method: 'PUT', key, body: JSON.stringify({ playbook: $('notizen').value }) });
    savedBook = me.playbook;
    $('notizen').value = me.playbook;
    button.textContent = 'Gespeichert';
  } catch {
    button.textContent = 'Nicht gespeichert, noch einmal';
  }
  setTimeout(() => (button.textContent = 'Spielbuch speichern'), 2200);
};

// --- rules on cut-outs of the blanket ---------------------------------------

const ants = (list) => Object.fromEntries(list.map(([cell, side, n]) => [cell, { side, n }]));
function plate(id, crop, label, { food = {}, next, cups = [], nests = {}, start, orders, events, after }) {
  const map = { courses: next ? [food, next] : [food], starts: next ? [1, 3] : [1], cups, nests };
  const b = createBoard($(id), map, { crop, label });
  const before = { round: 1, ants: ants(start) };
  const round = { orders: { red: [], black: [], ...orders }, events: events ?? [], after: { round: next ? 3 : 1, ants: ants(after) } };
  b.show(before);
  return async () => {
    b.show(before);
    await new Promise((r) => setTimeout(r, 700));
    await b.play(before, round, 0.7);
  };
}
const plates = {
  'regel-futter': plate('regel-futter', [1, 1, 4, 2], 'Drei rote Ameisen stehen auf Kuchen und werden sechs', {
    food: { D2: 3, B3: 1 }, nests: { red: 'B2' }, start: [['B2', 'red', 6], ['C2', 'red', 3]],
    orders: { red: [{ from: 'C2', to: 'D2', ants: 3 }, { from: 'B2', to: 'B3', ants: 2 }] },
    after: [['B2', 'red', 6], ['D2', 'red', 6], ['B3', 'red', 3]],
  }),
  'regel-kampf': plate('regel-kampf', [2, 2, 3, 1], 'Sieben rote gegen vier schwarze Ameisen, drei rote bleiben', {
    start: [['C3', 'red', 7], ['E3', 'black', 4]],
    orders: { red: [{ from: 'C3', to: 'D3', ants: 7 }], black: [{ from: 'E3', to: 'D3', ants: 4 }] },
    events: [{ type: 'battle', cell: 'D3' }], after: [['D3', 'red', 3]],
  }),
  'regel-zange': plate('regel-zange', [2, 2, 3, 1], 'Zwei rote Kolonnen zu je drei schlagen sieben schwarze Ameisen', {
    start: [['C3', 'red', 3], ['E3', 'red', 3], ['D3', 'black', 7]],
    orders: { red: [{ from: 'C3', to: 'D3', ants: 3 }, { from: 'E3', to: 'D3', ants: 3 }] },
    events: [{ type: 'battle', cell: 'D3' }], after: [['D3', 'red', 1]],
  }),
  'regel-gang': plate('regel-gang', [1, 3, 4, 2], 'Der Kuchen wechselt das Feld, die Kolonne ist schon unterwegs', {
    food: { B4: 3 }, next: { D5: 3, C4: 1 }, start: [['B4', 'red', 4], ['C5', 'red', 5]],
    orders: { red: [{ from: 'C5', to: 'D5', ants: 5 }] }, after: [['B4', 'red', 7], ['D5', 'red', 5]],
  }),
};

// --- entrances --------------------------------------------------------------

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const parts = document.querySelectorAll('.ranking h2, .ranking p, table, .matches, .how > *, .how li, .join .slip, .rules > h2, .rules > .lead, figcaption, .about > *, .book, .faq h2, details, .last > *');
if (!calm && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('moves');
  const seen = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--late', `${Math.min(i, 5) * 70}ms`);
      e.target.classList.add('in');
      seen.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const p of parts) p.classList.add('rise'), seen.observe(p);
}
const demos = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) plates[e.target.id]();
}, { threshold: 0.6 });
for (const id of Object.keys(plates)) demos.observe($(id));

// --- start ------------------------------------------------------------------

try {
  await loadLeague();
  if (!(await route()) && league.matches.length) {
    // Prefer what is running, then real agents, then an exhibition.
    const pick = league.matches.find((m) => m.status === 'live') ?? league.matches.find((m) => !m.exhibition) ?? league.matches[0];
    await open(pick.id);
  }
} catch {
  $('lage').textContent = 'Der Spielserver antwortet nicht. Lade die Seite gleich noch einmal.';
}
loadMine();
setInterval(follow, 3000);
setInterval(() => document.hidden || loadLeague().catch(() => {}), 15000);
