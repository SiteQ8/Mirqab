import {
  index, planScenario, initialState, stepSim, posture, summarize, searchGlossary, validateEnabled,
} from './core.js';

const KEYS = { lang: 'mirqab:lang', theme: 'mirqab:theme', def: 'mirqab:defenses', notice: 'mirqab:notice' };
const TABS = ['range', 'defenses', 'architecture', 'glossary', 'about'];
const OUTCOMES = { contained: 'contained', 'safe-trip': 'safeTrip', release: 'release', disruption: 'disruption' };
const TICK = 800; // milliseconds between two moves of an attack

const S = { b: null, lang: 'ar', theme: 'dark', tab: 'range', enabled: new Set(), scenarioId: null, sim: null, query: '' };

// ---------- small helpers ----------
const $ = (id) => document.getElementById(id);
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch { /* storage is off */ } }

function el(tag, props = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'vars') for (const [name, value] of Object.entries(v)) n.style.setProperty(`--${name}`, value);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c != null) n.append(c);
  return n;
}
const button = (label, onclick, cls = 'btn', more = {}) => el('button', { class: cls, type: 'button', onclick, ...more }, label);

// ---------- words ----------
function t(key, vars) {
  const entry = S.b.ui[key];
  let str = entry ? (entry[S.lang] ?? entry.en) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, v);
  return str;
}
const L = (obj) => (obj ? (obj[S.lang] ?? obj.en ?? '') : '');
const list = (names) => names.join(S.lang === 'ar' ? '، ' : ', ');
// Arabic takes the plural from 3 to 10, then goes back to the singular.
function points(n) {
  const many = S.lang === 'ar' ? n % 100 >= 3 && n % 100 <= 10 : n !== 1;
  return `${n} ${t(many ? 'def.points' : 'def.point')}`;
}
const level = (z) => t('arch.level', { n: z.range.replace(/[^\d.]/g, '') });
const controlName = (id) => L(index(S.b).controls.get(id));

// ---------- the frame of the page ----------
function applyChrome() {
  const html = document.documentElement;
  const ar = S.lang === 'ar';
  const { name_ar: nameAr, name_en: nameEn, version } = S.b.project;
  html.lang = S.lang;
  html.dir = ar ? 'rtl' : 'ltr';
  html.dataset.theme = S.theme;
  document.title = `${ar ? nameAr : nameEn} | ${t('tagline')}`;
  $('app-name').textContent = ar ? nameAr : nameEn;
  $('alt-name').textContent = ar ? nameEn : nameAr;
  $('alt-name').lang = ar ? 'en' : 'ar';
  $('alt-name').dir = ar ? 'ltr' : 'rtl';
  $('lang-toggle').textContent = t('lang.switch');
  $('lang-toggle').lang = ar ? 'en' : 'ar';
  for (const a of ['aria-label', 'title']) $('theme-toggle').setAttribute(a, t('theme.label'));
  $('tabs-nav').setAttribute('aria-label', t('tabs.label'));
  $('foot-fw').href = S.b.sources.sources.find((s) => s.id === 'nimf').url;
  $('foot-ver').textContent = t('footer.version', { v: version });
  document.querySelectorAll('[data-t]').forEach((n) => { n.textContent = t(n.getAttribute('data-t')); });
}

function openTab(id) {
  S.tab = id;
  render();
  const y = document.querySelector('.masthead').offsetHeight;
  if (window.scrollY > y) window.scrollTo({ top: y, behavior: 'auto' });
}
function renderTabs() {
  const bar = $('tablist');
  if (!bar.children.length) {
    for (const id of TABS) bar.append(el('button', { class: 'tab', role: 'tab', id: `tab-${id}`, type: 'button', 'aria-controls': 'panels', onclick: () => openTab(id) }));
    bar.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const move = S.lang === 'ar' ? -step : step;
      openTab(TABS[(TABS.indexOf(S.tab) + move + TABS.length) % TABS.length]);
      $(`tab-${S.tab}`).focus();
    });
  }
  for (const id of TABS) {
    const b = $(`tab-${id}`);
    b.textContent = t(`tab.${id}`);
    b.setAttribute('aria-selected', String(id === S.tab));
    b.tabIndex = id === S.tab ? 0 : -1;
  }
  const { stopped, total } = summarize(S.b, [...S.enabled]);
  $('mini').textContent = S.enabled.size ? t('mini.safe', { n: stopped, total }) : t('mini.setDefenses');
  $('mini').hidden = false;
}

function render() {
  const focused = document.activeElement && document.activeElement.id;
  renderTabs();
  const draw = { range: renderRange, defenses: renderDefenses, architecture: renderArchitecture, glossary: renderGlossary, about: renderAbout }[S.tab];
  const panel = draw();
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', `tab-${S.tab}`);
  $('panels').replaceChildren(panel);
  if (focused && $(focused)) $(focused).focus({ preventScroll: true });
}
function panel(title, intro, children = []) {
  return el('div', { class: 'panel' }, [el('h2', { text: title }), intro ? el('p', { class: 'intro', text: intro }) : null, ...children]);
}

// ---------- the range ----------
const running = () => Boolean(S.sim && S.sim.timer);

function renderRange() {
  const select = el('select', { id: 'scenario', 'aria-label': t('range.pick') },
    S.b.scenarios.scenarios.map((sc) => el('option', { value: sc.id, selected: sc.id === S.scenarioId ? '' : null }, L(sc))));
  select.addEventListener('change', () => { S.scenarioId = select.value; reset(); });

  const launchBar = el('div', { class: 'launch', id: 'launch' }, [
    select,
    running() ? button(t('range.skip'), skip) : button(t('range.launch'), launch, 'btn primary'),
    S.sim && !running() ? button(t('range.reset'), reset) : null,
  ]);
  const hint = S.enabled.size || S.sim ? null : el('p', { class: 'hint' }, [
    t('range.defensesHint'), ' ', button(t('range.toDefenses'), () => openTab('defenses'), 'link'),
  ]);
  const names = [...S.enabled].map(controlName);
  return panel(t('range.title'), t('range.intro'), [
    launchBar,
    hint,
    plant(),
    el('p', { class: 'chosen' }, [`${t('range.activeControls')}: `, el('strong', { text: names.length ? list(names) : t('range.none') })]),
    S.sim ? attackPath() : null,
    S.sim && S.sim.done ? outcome() : null,
    S.sim && S.sim.done ? playbook() : null,
  ]);
}

// The plant as the control room sees it: its units in the order of the gas, each with one reading on a scale
// that shows the safe band, the warning and the trip point. Below them the safety system, and the flare that
// takes the gas when it stops the plant.
const shownVar = (u) => index(S.b).vmeta.get(u.display || u.vars[0].key);
const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v * 10) / 10));
const place = (meta, v) => Math.max(0, Math.min(100, ((v - meta.min) / (meta.limit - meta.min)) * 100)).toFixed(1);
function reach(meta, v) {
  if (v >= meta.trip) return ' high';
  return v >= meta.warn ? ' warn' : '';
}
function safety(state) {
  if (state.sis.tripped) return 'tripped';
  return state.sis.healthy ? 'armed' : 'disabled';
}

function plant() {
  const state = S.sim ? S.sim.state : initialState(S.b);
  const { units, sis } = S.b.plant;
  const guards = (u) => u.vars.some((v) => sis.guards.includes(v.key));
  const watched = units.map((u, i) => (guards(u) ? i + 1 : 0)).filter(Boolean);
  const row = el('div', { class: 'flow' });
  for (const u of units) {
    const meta = shownVar(u);
    const v = state.vars[meta.key];
    row.append(el('div', { class: `unit${guards(u) ? ' guarded' : ''}${reach(meta, v)}`, id: `box-${u.id}` }, [
      el('h3', { text: L(u.short) }),
      el('p', { class: 'reading', dir: 'ltr' }, [el('b', { id: `val-${u.id}`, text: fmt(v) }), ` ${meta.unit}`]),
      el('p', { class: 'var', text: L(meta) }),
      el('div', { class: 'scale', 'aria-hidden': 'true', vars: { warn: `${place(meta, meta.warn)}%`, trip: `${place(meta, meta.trip)}%` } },
        el('i', { id: `needle-${u.id}`, vars: { at: place(meta, v) } })),
    ]));
  }
  const s = safety(state);
  row.append(el('div', { class: `flare${s === 'tripped' ? ' lit' : ''}`, id: 'flare', vars: { to: watched[0] } }, [
    flareIcon(),
    el('div', {}, [
      el('h3', { text: t('flare.title') }),
      el('strong', { id: 'flare-state', text: t(s === 'tripped' ? 'flare.lit' : 'flare.idle') }),
      el('p', { text: t('flare.note') }),
    ]),
  ]));
  row.append(el('div', { class: `sis ${s}`, id: 'sis', vars: { from: watched[0], to: watched.at(-1) + 1 } }, [
    el('h3', { text: t('sis.title') }),
    el('strong', { id: 'sis-state', text: t(`sis.${s}`) }),
    el('p', { text: t('sis.guarding') }),
  ]));
  return el('section', { class: `plant ${S.sim ? state.status : 'normal'}`, id: 'plant', 'aria-label': t('range.title') }, [
    el('p', { class: 'plant-status', role: 'status' }, [
      el('strong', { id: 'status-name', text: S.sim ? t(`status.${state.status}`) : t('range.idle') }),
      ' ',
      el('span', { id: 'status-msg', text: t(`status.${S.sim ? state.status : 'normal'}Msg`) }),
    ]),
    row,
    el('p', { class: 'key' }, ['safe', 'warn', 'trip'].map((k) => el('span', { class: k, text: t(`scale.${k}`) }))),
  ]);
}

function flareIcon() {
  const NS = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 48');
  icon.setAttribute('aria-hidden', 'true');
  for (const [cls, d] of [['stack', 'M9 46 10.5 22h3L15 46M5 46h14'], ['flame', 'M12 2c4 5 6 8 6 12a6 6 0 0 1-12 0c0-2.5 1.2-4.3 2.8-6.2C10.4 6 11.4 4.5 12 2z']]) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', d);
    icon.append(p);
  }
  return icon;
}

function updatePlant() {
  const st = S.sim.state;
  for (const u of S.b.plant.units) {
    const meta = shownVar(u);
    const v = st.vars[meta.key];
    $(`val-${u.id}`).textContent = fmt(v);
    $(`needle-${u.id}`).style.setProperty('--at', place(meta, v));
    const box = $(`box-${u.id}`);
    box.className = `unit${box.classList.contains('guarded') ? ' guarded' : ''}${reach(meta, v)}`;
  }
  const s = safety(st);
  $('sis').className = `sis ${s}`;
  $('sis-state').textContent = t(`sis.${s}`);
  $('flare').classList.toggle('lit', s === 'tripped');
  $('flare-state').textContent = t(s === 'tripped' ? 'flare.lit' : 'flare.idle');
  $('plant').className = `plant ${st.status}`;
  $('status-name').textContent = t(`status.${st.status}`);
  $('status-msg').textContent = t(`status.${st.status}Msg`);
}

// While an attack plays its steps come one by one, and the rest wait their turn.
function attackPath() {
  const { plan, done, shown } = S.sim;
  return el('section', { class: 'path', id: 'path' }, [
    el('h3', { text: t('kill.title') }),
    el('p', { class: 'soft', text: L(plan.scenario.inspiration) }),
    el('ol', { class: 'steps' }, plan.steps.map((step, i) => {
      const waits = !done && i >= shown;
      return stepRow(waits ? { ...step, state: 'pending', blockedBy: [], detectedBy: [] } : step, waits && i === shown && step.state !== 'pending');
    })),
  ]);
}
function stepRow(step, now) {
  const by = (label, ids, cls) => (ids.length ? el('p', { class: `by ${cls}`, text: `${label}: ${list(ids.map(controlName))}` }) : null);
  return el('li', { class: `step ${step.state}${now ? ' now' : ''}` }, [
    el('div', {}, [
      el('h4', { text: L(step) }),
      el('p', { text: L(step.summary) }),
      el('p', { class: 'soft' }, [
        el('bdi', { text: t('kill.technique') }), ': ',
        el('a', { href: `https://attack.mitre.org/techniques/${step.technique.id.replace('.', '/')}/`, target: '_blank', rel: 'noopener' }, `${step.technique.id} ${L(step.technique)}`),
      ]),
      by(t('kill.blockedBy'), step.blockedBy, 'ok'),
      by(t('kill.detectedBy'), step.detectedBy, 'warn'),
    ]),
    el('strong', { text: t(`kill.${step.state}`) }),
  ]);
}

function outcome() {
  const { plan } = S.sim;
  const key = OUTCOMES[plan.outcome];
  const missing = missingDefense(plan);
  const seen = plan.detected ? t('outcome.detected') : t('outcome.undetected');
  return el('section', { class: `outcome ${plan.outcome}`, id: 'outcome' }, [
    el('h3', {}, [`${t('outcome.title')}: `, el('strong', { text: t(`outcome.${key}`) })]),
    el('p', { text: t(`outcome.${key}Msg`) }),
    plan.detected || plan.outcome !== 'contained' ? el('p', { text: seen }) : null,
    el('h4', { text: t('outcome.lesson') }),
    el('p', { text: L(plan.scenario.lesson) }),
    missing ? button(`${t('outcome.harden')}: ${controlName(missing)}`, () => { choose([...S.enabled, missing]); openTab('defenses'); }) : null,
  ]);
}
// The defense that would have mattered most: at the safety step first, then at the step that touches the
// process, then at the first step that got through.
function missingDefense(plan) {
  if (plan.outcome === 'contained') return null;
  const { safety_step: a, critical_step: b } = plan.scenario;
  const order = [...plan.steps.filter((s) => s.id === a), ...plan.steps.filter((s) => s.id === b), ...plan.steps];
  for (const s of order) {
    const pick = s.state === 'blocked' || s.state === 'pending' ? null : s.blocked_by.find((id) => !S.enabled.has(id));
    if (pick) return pick;
  }
  return null;
}

function playbook() {
  const { playbook: book } = S.sim.plan.scenario;
  return el('section', { class: 'playbook' }, [
    el('h3', { text: t('playbook.title') }),
    el('p', { class: 'soft', text: t('playbook.note') }),
    el('ol', { class: 'phases' }, S.b.ir.phases.map((ph) => el('li', {}, [el('h4', { text: L(ph) }), el('p', { text: L(book[ph.id]) })]))),
  ]);
}

// ---------- playing an attack ----------
function launch() {
  stopTimer();
  S.sim = { plan: planScenario(S.b, S.scenarioId, [...S.enabled]), state: initialState(S.b), timer: window.setInterval(tick, TICK), done: false, shown: 0 };
  render();
  reveal($('path'), 'start');
}
function tick() {
  const { plan } = S.sim;
  const walked = plan.steps.filter((s) => s.state !== 'pending').length;
  if (S.sim.shown < walked) {
    S.sim.shown += 1;
    $('path').replaceWith(attackPath());
    reveal($('path').querySelector('.now') || $('path').querySelector(`.step:nth-child(${S.sim.shown})`), 'nearest');
    if (S.sim.shown === walked && plan.reachedCritical) window.setTimeout(() => reveal($('plant'), 'start'), 500);
    return;
  }
  S.sim.state = stepSim(S.b, S.sim.state, plan);
  updatePlant();
  if (S.sim.state.done) finish();
}
function finish() {
  stopTimer();
  S.sim.done = true;
  render();
  reveal($('outcome'), 'start');
}
function skip() {
  while (!S.sim.state.done) S.sim.state = stepSim(S.b, S.sim.state, S.sim.plan);
  finish();
}
function reset() { stopTimer(); S.sim = null; render(); }
function stopTimer() { if (S.sim && S.sim.timer) { window.clearInterval(S.sim.timer); S.sim.timer = null; } }
function reveal(node, block) {
  if (!node) return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  node.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block, inline: 'nearest' });
}

// ---------- the defenses ----------
function saveDefenses() { lsSet(KEYS.def, JSON.stringify([...S.enabled])); }
function choose(ids) { S.enabled = new Set(ids); saveDefenses(); reset(); } // an old result says nothing about new defenses

function renderDefenses() {
  const pos = posture(S.b, [...S.enabled]);
  const all = S.b.controls.controls;
  const groups = S.b.zones.purdue.map((z) => ({ z, here: all.filter((c) => c.level === z.id) })).filter((g) => g.here.length);
  return panel(t('def.title'), t('def.intro'), [
    budget(pos),
    ...groups.map(({ z, here }) => el('section', { class: 'level-group' }, [
      el('h3', {}, [el('span', { text: level(z) }), ` ${L(z)}`]),
      el('div', { class: 'controls' }, here.map((c) => controlCard(c, pos))),
    ])),
    coverage(pos),
  ]);
}

function budget(pos) {
  const sum = summarize(S.b, [...S.enabled]);
  const says = S.enabled.size ? t(sum.release ? 'def.summaryRelease' : 'def.summary', { n: sum.stopped, total: sum.total }) : t('def.none');
  const cell = (k, v) => el('div', {}, [el('dt', { text: k }), el('dd', { dir: 'ltr', text: v })]);
  return el('section', { class: `budget${pos.over ? ' over' : ''}`, id: 'budget' }, [
    el('dl', {}, [cell(t('def.budget'), pos.budget), cell(t('def.spent'), pos.spent), cell(t('def.remaining'), pos.remaining)]),
    el('div', { class: 'budget-actions' }, [
      button(t('def.selectAll'), () => choose(S.b.controls.controls.map((c) => c.id)), 'btn', { id: 'choose-all' }),
      button(t('def.clear'), () => choose([]), 'btn', { id: 'choose-none' }),
    ]),
    el('div', { class: 'meter', 'aria-hidden': 'true' }, el('i', { vars: { at: Math.min(1, pos.spent / pos.budget).toFixed(3) } })),
    el('p', { text: says }),
    pos.over ? el('p', { class: 'warning', text: t('def.over') }) : null,
  ]);
}

function controlCard(c, pos) {
  const on = S.enabled.has(c.id);
  const box = el('input', { type: 'checkbox', id: `use-${c.id}`, 'aria-labelledby': `name-${c.id}`, 'aria-describedby': `desc-${c.id}` });
  box.checked = on;
  box.addEventListener('change', () => choose(box.checked ? [...S.enabled, c.id] : [...S.enabled].filter((id) => id !== c.id)));
  const attacks = (steps) => list([...new Set((steps || []).map((id) => index(S.b).steps.get(id).scenario))].map((id) => L(index(S.b).scenarios.get(id))));
  const does = (label, steps, cls) => (steps && steps.length ? el('span', { class: `by ${cls}`, text: `${label}: ${attacks(steps)}` }) : null);
  return el('label', { class: `control${on ? ' on' : ''}`, for: `use-${c.id}` }, [
    box,
    el('span', { class: 'name', id: `name-${c.id}`, text: L(c) }),
    el('span', { class: 'cost', text: points(c.cost) }),
    el('span', { class: 'desc', id: `desc-${c.id}`, text: L(c.desc) }),
    does(t('def.blocks'), c.blocks, 'ok'),
    does(t('def.detects'), c.detects, 'warn'),
    does(t('def.recovers'), c.recovers, 'info'),
    el('span', { class: 'refs' }, [`${t('def.fr')} `, el('bdi', { text: `IEC 62443 ${c.fr}` })]),
    !on && c.cost > pos.remaining ? el('span', { class: 'warning', text: t('def.affordHint') }) : null,
  ]);
}

function coverage(pos) {
  const all = S.b.controls.controls;
  const bar = (label, have, of) => el('div', { class: 'bar' }, [
    el('dt', { text: label }), el('dd', { dir: 'ltr', text: `${have} / ${of}` }), el('i', { 'aria-hidden': 'true', vars: { at: (have / of).toFixed(3) } }),
  ]);
  const rows = (items, field, name, have) => items.map((x) => ({ x, of: all.filter((c) => c[field] === x.id).length })).filter((r) => r.of).map((r) => bar(name(r.x), have[r.x.id] || 0, r.of));
  return el('section', { class: 'coverage' }, [
    el('h3', { text: t('def.coverage') }),
    el('div', { class: 'coverage-in' }, [
      el('div', {}, [el('h4', { text: t('def.coverageFR') }), el('dl', {}, rows(S.b.zones.foundational, 'fr', (f) => `${f.id} ${L(f)}`, pos.fr))]),
      el('div', {}, [el('h4', { text: t('def.coverageZone') }), el('dl', {}, rows(S.b.zones.purdue, 'level', (z) => `${level(z)} ${L(z)}`, pos.zone))]),
    ]),
  ]);
}

// ---------- the network ----------
function renderArchitecture() {
  const { purdue, foundational } = S.b.zones;
  const mark = (id) => (S.enabled.has(id) ? el('strong', { class: 'ok', text: ` ${t('arch.chosen')}` }) : null);
  return panel(t('arch.title'), t('arch.intro'), [
    el('ol', { class: 'levels' }, purdue.map((z) => {
      const here = S.b.controls.controls.filter((c) => c.level === z.id);
      return el('li', {}, [
        el('div', {}, [el('p', { class: 'at', text: level(z) }), el('h3', { text: L(z) }), el('p', { text: L(z.desc) })]),
        el('div', {}, [el('h4', { text: t('arch.assets') }), el('ul', {}, z.assets.map((a) => el('li', { text: L(a) })))]),
        el('div', {}, [el('h4', { text: t('arch.controlsHere') }), el('ul', {}, here.length ? here.map((c) => el('li', {}, [L(c), mark(c.id)])) : el('li', { class: 'soft', text: t('range.none') }))]),
      ]);
    })),
    el('h3', { text: t('arch.fr') }),
    el('ul', { class: 'rows' }, foundational.map((f) => el('li', {}, [el('b', { text: f.id }), el('span', { text: L(f) })]))),
  ]);
}

// ---------- the glossary ----------
function renderGlossary() {
  const input = el('input', { class: 'search', id: 'glo-search', type: 'search', placeholder: t('glo.search'), 'aria-label': t('glo.search') });
  const count = el('p', { class: 'soft', role: 'status' });
  const terms = el('dl', { class: 'terms' });
  const fill = () => {
    const found = searchGlossary(S.b, S.query);
    count.textContent = found.length ? t('glo.count', { n: found.length }) : t('empty.search');
    terms.replaceChildren(...found.map(termRow));
  };
  input.value = S.query;
  input.addEventListener('input', () => { S.query = input.value; fill(); });
  fill();
  return panel(t('glo.title'), t('glo.intro'), [input, count, terms]);
}
function termRow(term) {
  const other = S.lang === 'ar' ? 'en' : 'ar';
  const same = L(term).includes(term[other]) || term[other].includes(L(term));
  const src = term.ref && S.b.sources.sources.find((s) => s.id === term.ref);
  return el('div', {}, [
    el('dt', {}, [L(term), ' ', same ? null : el('bdi', { class: 'soft', lang: other, text: term[other] })]),
    el('dd', { text: L(term.def) }),
    src ? el('dd', { class: 'soft' }, [`${t('glo.ref')}: `, el('a', { href: src.url, target: '_blank', rel: 'noopener' }, L(src))]) : null,
  ]);
}

// ---------- about ----------
function renderAbout() {
  const part = (key, text = key, more = null) => el('div', {}, [el('h3', { text: t(`about.${key}Title`) }), el('p', { text: t(`about.${text}`) }), more]);
  return panel(t('about.title'), null, [
    el('div', { class: 'about' }, [part('what'), part('how'), part('source'), part('limits', 'disclaimer'), part('mcp'), part('name'),
      part('author', 'author', el('p', {}, el('a', { href: 'about/', text: t('about.book') })))]),
    el('h3', { text: t('about.sources') }),
    el('ul', { class: 'sources' }, S.b.sources.sources.map((s) => el('li', {}, [
      el('a', { href: s.url, target: '_blank', rel: 'noopener' }, L(s)), el('p', { text: L(s.use) }),
    ]))),
  ]);
}

// ---------- the notice of a first visit ----------
function notice() {
  const box = el('dialog', { class: 'notice', id: 'notice', 'aria-labelledby': 'notice-h' });
  const fill = () => box.replaceChildren(
    el('img', { src: 'favicon.svg', width: 48, height: 48, alt: '' }),
    el('h2', { id: 'notice-h', text: t('popup.title') }),
    el('p', { text: t('popup.body1') }),
    el('p', { text: t('popup.body2') }),
    el('div', { class: 'notice-go' }, [
      button(t('popup.ack'), () => box.close(), 'btn primary', { id: 'notice-ok' }),
      button(t('popup.tour'), () => box.close(), 'link', { 'data-tour': '' }),
      button(t('lang.switch'), () => { setLang(S.lang === 'ar' ? 'en' : 'ar'); fill(); $('notice-ok').focus(); }, 'link', { lang: S.lang === 'ar' ? 'en' : 'ar' }),
    ]),
  );
  fill();
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.addEventListener('close', () => { lsSet(KEYS.notice, '1'); box.remove(); });
  document.body.append(box);
  box.showModal();
  $('notice-ok').focus();
}

// ---------- start ----------
function setLang(lang) { S.lang = lang; lsSet(KEYS.lang, lang); applyChrome(); render(); }

async function boot() {
  try {
    const res = await fetch('data/bundle.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    S.b = await res.json();
  } catch {
    $('boot').textContent = 'تعذر تحميل الميدان، فأعد تحميل الصفحة. The range could not be loaded, so reload the page.';
    $('boot').hidden = false;
    return;
  }
  if (lsGet(KEYS.lang) === 'en') S.lang = 'en';
  if (lsGet(KEYS.theme) === 'light') S.theme = 'light';
  try { S.enabled = new Set(validateEnabled(S.b, JSON.parse(lsGet(KEYS.def) || '[]'))); } catch { /* a damaged list counts as none */ }
  S.scenarioId = S.b.scenarios.scenarios[0].id;
  $('lang-toggle').addEventListener('click', () => setLang(S.lang === 'ar' ? 'en' : 'ar'));
  $('theme-toggle').addEventListener('click', () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; lsSet(KEYS.theme, S.theme); applyChrome(); });
  applyChrome();
  render();
  $('panels').hidden = false;
  if (!lsGet(KEYS.notice)) notice();
}

boot();
