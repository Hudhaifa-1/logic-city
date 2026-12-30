// The page: time, camera, clicks, games, the tour and the lightning.
(function () {
  const TC = globalThis.TC, { T, plan, words, programs, areas, num } = TC, $ = (id) => document.getElementById(id), { X, Z } = plan;
  const city = TC.buildComputer(), P = city.probe, N = city.gates.length, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const small = () => innerWidth <= 700, walking = () => mode === 'city' || mode === 'mission' || mode === 'visit', touch = matchMedia('(hover: none)').matches;
  const PARTS = city.gates.filter((g) => g.t !== T.LINE).length, CELLS = 512 * 16 + 2048 + 3072, HOUSES = PARTS + 512 + 2048 + 1024;
  const store = { get: (k) => { try { return localStorage.getItem('logic-city-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('logic-city-' + k, v); } catch { /* private window */ } } };

  let W = words.en, lang = 'en', view, sound = new TC.Sound(), mode = 'start';
  try { view = new TC.Renderer($('gl'), city); } catch (e) { console.error(e); lang = store.get('lang') || (navigator.language.startsWith('ar') ? 'ar' : 'en'); W = words[lang]; document.documentElement.lang = lang; document.documentElement.dir = W.dir; $('start').hidden = true; $('fail').hidden = false; $('fail').textContent = e.message === 'webgl2' ? W.noWebgl : W.noGraphics; return; }

  // ---------------------------------------------------------------- icons
  const ICON = { home: 'M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5h4v5', sound: 'M4 9.5v5h3.5L12 18.5v-13L7.500 9.500zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5', pause: 'M8.500 5.500v13M15.500 5.500v13', go: 'M8 5.500v13l10.500-6.500z', one: 'M3 12h4.500l2.500-6 4 12 2.500-6H21', bolt: 'M13 3 5.500 13.500H11L10 21l8-11h-5.500z', thought: 'M3 17h4.500a3 3 0 0 0 3-3v-4a3 3 0 0 1 3-3H20M16.500 3.500 20 7l-3.500 3.500M3 17m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0', learn: 'M9.500 18h5M10.500 21h3M12 3a6.200 6.200 0 0 0-3.800 11.100c.8.700 1.300 1.400 1.300 2.400h5c0-1 .5-1.700 1.300-2.400A6.200 6.200 0 0 0 12 3z', x: 'M6 6l12 12M18 6 6 18', up: 'M12 19V5M5.500 11.500 12 5l6.500 6.500', down: 'M12 5v14M5.500 12.500 12 19l6.500-6.500', left: 'M19 12H5M11.500 5.500 5 12l6.500 6.500', right: 'M5 12h14M12.500 5.500 19 12l-6.500 6.500' };
  const icon = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
  const setIcon = (el, k) => { el.dataset.icon = k; el.innerHTML = icon(k); };
  document.querySelectorAll('[data-icon]').forEach((e) => setIcon(e, e.dataset.icon));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tip = (e, s) => { e.title = s; e.setAttribute('aria-label', s); };

  // ---------------------------------------------------------------- the running city
  const now = { out: new Uint8Array(N), rom: new Uint8Array(512), ram: new Uint8Array(256), pix: new Uint8Array(1024), pc: 0, cycles: 0, waiting: false, moment: 0, mistake: -1, busy: false, speed: 0 };
  const level = new Float32Array(N + 1), before = new Float32Array(N + 1), wave = new Float32Array(N + 1).fill(1), heat = new Float32Array(N + 1), heatRom = new Float32Array(512), heatRam = new Float32Array(256);
  let program = 'snake', source = '', code = { words: [], lines: [], labels: {} }, base = 'own';
  let rate = 60000, paused = false, wish = 0, waveTime = 0.12, clock = 0, beatAt = -9, beatCount = 0, measured = 0, measureT = 0, measureB = 0, momentDebt = 0, sinceBeat = 9, spare = null, reloads = 0;
  const damage = []; const deadGate = new Uint8Array(N), deadLamp = new Uint8Array(1024);

  const send = TC.startWorker(city, (s) => {
    now.busy = false; const u = new Uint8Array(s.buf); spare = s.buf;
    if (s.tag !== reloads) return; // an answer from before the program was changed
    now.pc = s.pc; now.cycles = s.cycles; now.moment = s.moment; now.waiting = s.waiting; now.mistake = s.mistake; now.twin = s.twin; measureB += s.beats;
    const slow = !s.fast; let changed = 0;
    for (let g = 0; g < N; g++) {
      const v = u[g];
      if (now.slow) { if (v !== now.out[g]) { before[g] = now.out[g]; level[g] = v; wave[g] = 0; changed++; } else if (wave[g] >= 1) { level[g] = v; before[g] = v; } heat[g] *= 0.8; }
      else { level[g] += (v - level[g]) * 0.22; before[g] = level[g]; wave[g] = 1; heat[g] += (u[N + g] / 255 - heat[g]) * 0.12; }
      now.out[g] = v;
    }
    let p = 2 * N; const kr = now.slow ? 0.5 : 0.18;
    for (let i = 0; i < 512; i++) heatRom[i] += (u[p + i] - heatRom[i]) * kr; p += 512; now.ram.set(u.subarray(p, p + 256)); p += 256;
    for (let i = 0; i < 256; i++) heatRam[i] += (u[p + i] - heatRam[i]) * kr; p += 256; now.pix.set(u.subarray(p, p + 1024));
    if (slow && now.slow) { if (s.beats) { sound.beat(); beatAt = clock; } else if (changed) sound.moment(changed); }
    sound.horn(s.horn); if (s.stopped !== undefined && job) jobStopped(u);
  });

  function load(id, opt = {}, seed = 1 + ((Math.random() * 65534) | 0)) {
    program = id; reloads++;
    const made = programs[id].make({ ...options[id], ...opt }); source = made.source;
    const a = TC.assemble(source); if (a.errors.length) return a.errors;
    code = a; let data = made.data; if (id === 'own' && base !== 'own') data = programs[base].make(options[base] || {}).data;
    view.romData.fill(0); a.words.forEach((w, i) => { view.romData[i * 4] = w & 255; view.romData[i * 4 + 1] = w >> 8; });
    send({ t: 'load', words: a.words, data, seed });
    now.waiting = false; sinceBeat = 9; heatRom.fill(0); heatRam.fill(0); measured = 0; measureT = 0; measureB = 0;
    return null;
  }
  const options = { snake: {}, bricks: {}, fractal: {}, life: {}, words: {}, sum: { a: 27, b: 15, sign: 0 }, own: {} };

  function ask(m) { if (now.busy) return false; now.busy = true; const t = spare ? [spare] : []; send({ t: 'step', tag: reloads, buf: spare, ...m }, t); spare = null; return true; }
  function runTime(dt) {
    sinceBeat += dt;
    if (tour) { tourTime(dt); return; } if (job) { jobTime(dt); return; }
    const slow = paused || rate <= 30; if (slow !== now.slow) { now.slow = slow; if (slow) { momentDebt = 0; sinceBeat = 9; } }
    if (!slow) { if (!now.busy) ask({ beats: Math.max(1, Math.round(rate * clamp(dt, 0.004, 0.034))), budget: 15 }); return; }
    const per = paused ? 13 : Math.max(rate * 42, 4); waveTime = clamp(1.2 / per, 0.07, 0.6);
    momentDebt = Math.min(momentDebt + dt * per, 24);
    if (now.busy) return;
    if (!now.waiting && (paused ? wish > 0 : sinceBeat >= 1 / rate)) { if (paused) wish--; sinceBeat = 0; const k = Math.max(1, Math.floor(momentDebt)); momentDebt = 0; beatCount++; ask({ beat: true, moments: k }); now.waiting = true; }
    else if (now.waiting && momentDebt >= 1) { const k = Math.floor(momentDebt); momentDebt -= k; ask({ moments: k }); }
    else if (!now.waiting && now.fresh) { now.fresh = false; ask({ moments: 0 }); }
  }

  // ---------------------------------------------------------------- the camera
  const cam = { x: 0, y: 8, z: -2, dist: 230, yaw: 0.5, pitch: 0.42, fov: 0.62, shiftX: 0, shiftY: 0 }, goal = { ...cam }; let pull = 2.2, idle = 0;
  const wide = () => (innerWidth / innerHeight > 1.1 ? { x: 0, y: 8, z: 0, dist: 212, yaw: 0, pitch: 0.52 } : { x: 0, y: 14, z: -8, dist: clamp(150 / Math.max(0.42, innerWidth / innerHeight), 200, 300), yaw: 0, pitch: 0.6 });
  const first = () => { const s = W.dir === 'rtl' ? 1 : -1; return innerWidth > innerHeight ? { x: s * 7, y: 14, z: -24, dist: 104, yaw: s * 0.35, pitch: 0.155 } : { x: 0, y: 6, z: -30, dist: 188, yaw: -0.2, pitch: 0.2 }; };
  const front = () => { const a = innerWidth / innerHeight; return { x: 0, y: a < 0.8 ? 17 : 23.5, z: plan.screen.z, dist: Math.max(84, 47 / (0.64 * a)), yaw: 0, pitch: a < 0.8 ? 0.16 : 0.13 }; };
  function fly(to, k = 2.4) { const turn = Math.round((goal.yaw - (to.yaw ?? goal.yaw)) / (2 * Math.PI)) * 2 * Math.PI; Object.assign(goal, to); if (to.yaw !== undefined) goal.yaw += turn; pull = k; }
  function moveCamera(dt) {
    const k = 1 - Math.exp(-dt * pull); for (const q of ['x', 'y', 'z', 'yaw', 'pitch', 'shiftX', 'shiftY']) cam[q] += (goal[q] - cam[q]) * k;
    cam.dist = Math.exp(mix(Math.log(cam.dist), Math.log(goal.dist), k));
    const panel = !$('card').hidden || !$('code').hidden, side = W.dir === 'rtl' ? 1 : -1;
    const flat = innerHeight <= 560 && innerWidth > 700; goal.shiftX = panel && !small() && walking() ? side * 0.17 : flat && (mode === 'tour' || mode === 'mission' || mode === 'visit') ? -side * 0.4 : 0; goal.shiftY = mode === 'city' ? (panel && small() ? 0.42 : small() ? 0.12 : 0.13) : mode === 'mission' || mode === 'visit' ? (flat ? 0 : panel && small() ? 0.52 : 0.2) : mode === 'tour' ? (flat ? 0 : 0.2) : mode === 'start' && innerWidth < innerHeight ? 0.24 : mode === 'play' && small() ? 0.2 : 0;
    idle += dt;
    if (mode === 'start') { goal.yaw = first().yaw + Math.sin(clock * 0.11) * 0.09; } else if (mode === 'city' && idle > 40 && !panel && !document.hidden) goal.yaw += dt * 0.018;
  }
  const far = () => (innerWidth < innerHeight ? 460 : 330);
  const keepInside = () => { goal.x = clamp(goal.x, plan.west, plan.east); goal.z = clamp(goal.z, plan.north, plan.south); goal.dist = clamp(goal.dist, 5, far()); goal.pitch = clamp(goal.pitch, 0.1, 1.48); if (goal.dist < 60) goal.y += (2 - goal.y) * 0.25; };
  function zoom(f, px, py) { const g = view.ground(px, py), d = clamp(goal.dist * f, 5, far()) / goal.dist; if (g && Math.abs(g[0]) < 260 && Math.abs(g[1]) < 260) { goal.x = g[0] + (goal.x - g[0]) * d; goal.z = g[1] + (goal.z - g[1]) * d; } goal.y = clamp(goal.y * d, goal.dist < 60 ? 1 : 2, 30); goal.dist *= d; pull = 11; keepInside(); }

  const canvas = $('gl'), hands = new Map(); let moved = 0, pinch = null, holdButton = 0;
  const at = (e) => [e.clientX / innerWidth, e.clientY / innerHeight];
  canvas.addEventListener('pointerdown', (e) => { idle = 0; sound.start(); if (mode === 'flight') { endFlight(); return; } canvas.setPointerCapture(e.pointerId); hands.set(e.pointerId, [e.clientX, e.clientY]); moved = hands.size > 1 ? 99 : 0; holdButton = e.button || (e.shiftKey ? 2 : 0); pinch = null; canvas.classList.add('held'); });
  canvas.addEventListener('pointermove', (e) => {
    idle = 0; if (!hands.has(e.pointerId)) { hover = [e.clientX, e.clientY]; return; }
    const o = hands.get(e.pointerId), dx = e.clientX - o[0], dy = e.clientY - o[1]; hands.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 6 || (!walking() && mode !== 'tour' && mode !== 'play')) return;
    if (hands.size > 1) {
      const [a, b] = [...hands.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (pinch) { zoom(pinch.d / d, mx / innerWidth, my / innerHeight); let q = ang - pinch.ang; if (q > Math.PI) q -= 2 * Math.PI; if (q < -Math.PI) q += 2 * Math.PI; goal.yaw += q; goal.pitch += (my - pinch.my) * 0.004; keepInside(); } pinch = { d, ang, my };
    } else if (holdButton) { goal.yaw -= dx * 0.005; goal.pitch += dy * 0.004; pull = 14; keepInside(); }
    else { const k = (2 * Math.tan(cam.fov / 2) * cam.dist) / innerHeight, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), fy = dy / Math.max(0.35, Math.sin(cam.pitch)); goal.x -= (dx * c + fy * s) * k; goal.z -= (-dx * s + fy * c) * k; pull = 16; keepInside(); }
  });
  const lift = (e) => { const was = hands.has(e.pointerId); hands.delete(e.pointerId); pinch = null; canvas.classList.remove('held'); if (was && moved < 6 && e.type === 'pointerup' && !holdButton && walking()) click(...at(e)); };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); idle = 0; if (!walking() && mode !== 'tour') return; zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * 0.0016), ...at(e)); }, { passive: false });
  let hover = null;

  // ---------------------------------------------------------------- choosing a building
  let chosen = null;
  function click(px, py) {
    if (job && job.phase !== 'search') return; if (job && job.m.live) { const l = view.find(px, py, 0.2); if (l && l.kind === 'lamp') accuse(l); return; }
    const hit = view.find(px, py, touch ? 0.6 : 0.15); if (hit) { choose(hit.kind === 'lamp' && cam.dist > 60 ? { kind: 'area', id: 'screen' } : hit); return; }
    const g = view.ground(px, py), a = g && areas.find((q) => { const [x, z, w, h] = q.rect; return g[0] > X(x - 0.5) && g[0] < X(x + w - 0.5) && g[1] > Z(z - 0.5) && g[1] < Z(z + h - 0.5); });
    if (a && goal.dist > 40) choose({ kind: 'area', id: a.id }); else choose(null);
  }
  const PAINTER = { id: 'painter', rect: [27, 8, 18, 7] }; // it stands under the big screen and has no sign of its own
  const areaOf = (id) => (id === 'painter' ? PAINTER : areas.find((a) => a.id === id)), areaFocus = (id) => { const [x, z, w, h] = areaOf(id).rect; return { x: X(x + w / 2 - 0.5), z: Z(z + h / 2 - 0.5), w: (w * plan.P) / 2, d: (h * plan.P) / 2 }; };
  function areaView(id) {
    if (id === 'screen') return front(); if (id === 'heart') return { x: X(35.5), y: 8, z: Z(20), dist: small() ? 74 : 54, pitch: 0.42 };
    const f = areaFocus(id), asp = innerWidth / innerHeight; return { x: f.x, y: 1.5, z: f.z, dist: clamp(Math.max((f.w * 2.5) / Math.min(asp, 1.35), f.d * 3.1) / (2 * Math.tan(0.31)), 24, 150), pitch: 0.74 };
  }
  function choose(hit) {
    chosen = hit; $('code').hidden = true;
    if (hit && hit.kind === 'area') fly(areaView(hit.id), 3); else if (hit && hit.kind !== 'lamp' && hit.kind !== 'heart') { const p = view.place(hit); if (goal.dist > 34) fly({ x: p[0], y: 1.5, z: p[2], dist: small() ? 26 : 22, pitch: 0.7 }, 3); else fly({ x: p[0], z: p[2] }, 4); }
    view.setPick(hit); drawCard();
  }
  const KIND = { [T.AND]: 'and', [T.OR]: 'or', [T.XOR]: 'xor', [T.NOT]: 'not', [T.MUX]: 'mux', [T.KEEP]: 'keep', [T.KEY]: 'key', [T.HORN]: 'horn' };
  const color = (id) => TC.COLORS[id] || '#ffb65c';
  const pathOf = (k, s, ox, oy) => TC.shapes.plans[k].map((p) => 'M' + p.map(([x, z]) => `${(ox + x * s).toFixed(1)} ${(oy + z * s).toFixed(1)}`).join('L') + 'z').join('');
  const role = (name) => { const n = name.match(/\d+/g) || [], r = W.roles[name.replace(/\d+/g, '').trim()]; let i = 0; return r ? r.replace(/\$/g, () => n[i++]) : ''; };
  const windows = (v, bits, cols = bits) => `<div class="windows" style="grid-template-columns:repeat(${cols},auto)">${Array.from({ length: bits }, (_, k) => `<span class="${(v >> (bits - 1 - k)) & 1 ? 'on' : ''}"></span>`).join('')}</div>`;
  const order = (w) => { const q = TC.explain(w); return W.orders[q.kind](q); };
  const isDead = (h) => damage.some((d) => d.kind === h.kind && d.id === h.id && d.bit === h.bit);
  function drawCard() {
    const c = $('card'), h = chosen; c.hidden = !h; const still = (job && job.phase === 'search' && job.focus) || mode === 'visit' ? 0.8 : 0; if (!h) { view.focus.on = still; return; }
    let html = '', areaId = null; const x = `<button class="x" title="${W.ui.close}" aria-label="${W.ui.close}">${icon('x')}</button>`;
    if (h.kind === 'area' || h.kind === 'heart') {
      const id = h.kind === 'heart' ? 'heart' : h.id, [name, text, eng] = W.areas[id]; areaId = id; const group = { library: 512, memory: 2048, screen: 1024 }[id], n = group || (id === 'heart' ? 0 : city.gates.filter((g) => g.t !== T.LINE && city.districts[g.d].id === id).length);
      html = `<h2>${name}</h2><p>${text}</p><p class="eng">${W.engineers(eng)}${n ? '<br>' + W.partsHere(n) : ''}</p>${job ? '' : id === 'screen' && programs[program].score && !job ? `<button class="text main" data-do="play">${W.ui.play}</button>` : ''}${id === 'library' || id === 'counter' ? `<button class="text" data-do="code">${W.ui.code}</button>` : ''}`;
    } else {
      const g = h.kind === 'gate' ? city.gates[h.id] : null, k = g ? KIND[g.t] : h.kind, [name, text, eng] = W.kinds[k]; areaId = g ? city.districts[g.d].id : { tower: 'library', house: 'memory', lamp: 'screen' }[k];
      html = `<div class="where">${W.areas[areaId][0]}</div><h2>${name}</h2>`; const what = g && role(g.name); if (what) html += `<p class="role">${what}</p>`;
      html += `<p>${text}</p>`;
      if (g) {
        const n = Math.max(1, g.in.length), oy = 62, s = 34, ox = 172, ys = g.in.map((_, i) => oy + (i - (n - 1) / 2) * Math.min(24, 88 / n));
        html += `<svg class="plan" viewBox="0 0 312 124" direction="ltr">${ys.map((y, i) => `<path data-in="${g.in[i]}" d="M44 ${y}H${ox - s * 0.6}" fill="none" stroke="#3a4868" stroke-width="3"/><text data-in="${g.in[i]}" x="38" y="${y + 4.5}" text-anchor="end"></text>`).join('')}<path data-out d="M${ox + s * 0.6} ${oy}H262" fill="none" stroke="#3a4868" stroke-width="3"/><path data-body d="${pathOf(k, s, ox, oy)}" fill="#1c2742" stroke="${color(areaId)}" stroke-width="2.500" stroke-linejoin="round" fill-rule="evenodd"/><text data-out x="268" y="${oy + 4.5}"></text></svg>`;
      }
      if (k === 'tower') { const w = code.words[h.id] || 0; const dark = job && job.phase === 'search' && job.m.hit.kind === 'tower' && job.m.hit.id === h.id; html += `<p class="role">${W.line(h.id)}: ${h.id < code.words.length ? order(w) : W.orders.nothing()}</p>${windows(dark ? 0 : w, 16, 8)}${dark ? `<p>${W.mission.empty}</p>` : ''}${job ? '' : `<button class="text" data-do="code">${W.ui.code}</button>`}`; }
      if (k === 'house') html += `<p class="role">${W.bit(h.id, h.bit)}</p><div data-live="house"></div>`;
      if (k === 'lamp') html += `<p class="role" data-live="lamp"></p><div class="swatch"></div>`;
      html += `<p class="eng">${W.engineers(eng)}</p>`; if (job) { if (job.phase === 'search' && k !== 'key') html += `<button class="text main" data-do="accuse">${W.ui.accuse}</button><p class="verdict" hidden></p>`; } else html += `<button class="text" data-do="${isDead(h) ? 'mend' : 'break'}">${isDead(h) ? W.ui.mend : W.ui.break}</button>`;
    }
    c.style.setProperty('--c', color(areaId)); c.innerHTML = x + html; card.last = ''; card();
    if (h.kind === 'area' || h.kind === 'heart') { Object.assign(view.focus, areaFocus(areaId)); view.focus.on = 0.62; if (job) job.focus = areaId; } else view.focus.on = still;
  }
  function card() { // the parts of the card that change while the city runs
    const c = $('card'), h = chosen; if (!h || c.hidden) return; const on = (g) => (now.slow ? now.out[g] : level[g] > 0.5 ? 1 : 0);
    if (h.kind === 'gate') {
      const red = job && job.phase === 'search' && job.red ? job.wrong : null, g = city.gates[h.id], key = g.in.map(on).join('') + on(h.id) + isDead(h) + !!red; if (key === card.last) return; card.last = key; const yes = (v) => (v ? W.yes : W.no);
      c.querySelectorAll('[data-in]').forEach((e) => { const v = on(+e.dataset.in); e.classList.toggle('on', !!v); e.classList.toggle('red', !!red && !!red[+e.dataset.in]); if (e.tagName === 'text') e.textContent = yes(v); });
      const v = on(h.id); c.querySelectorAll('[data-out]').forEach((e) => { e.classList.toggle('on', !!v); e.classList.toggle('red', !!red && !!red[h.id]); if (e.tagName === 'text') e.textContent = yes(v); }); const b = c.querySelector('[data-body]'); if (b) b.style.fill = v ? `color-mix(in srgb, ${b.getAttribute('stroke')} 45%, #1c2742)` : '';
    } else if (h.kind === 'house') { const v = now.ram[h.id], key = 'h' + v; if (key === card.last) return; card.last = key; c.querySelector('[data-live]').innerHTML = windows(v, 8, 8) + `<p style="margin-top:8px">${W.number(v)}</p>`; }
    else if (h.kind === 'lamp') { const v = now.pix[h.id], key = 'l' + v; if (key === card.last) return; card.last = key; c.querySelector('[data-live]').textContent = W.lampAt(h.id & 31, h.id >> 5, W.colors[v]); c.querySelector('.swatch').style.background = v ? `rgb(${TC.INK[v].map((q) => Math.round(255 * q ** 0.45)).join()})` : '#0a1020'; }
  }
  $('card').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('x')) choose(null); else if (b.dataset.do === 'accuse') accuse(chosen); else if (b.dataset.do === 'code') openCode(); else if (b.dataset.do === 'play') play(); else if (b.dataset.do === 'break') { hurt(chosen, true); drawCard(); } else if (b.dataset.do === 'mend') repair(); });

  // ---------------------------------------------------------------- lightning
  function hurt(hit, bolt) {
    if (isDead(hit)) return; damage.push({ ...hit, seed: Math.random() }); send({ t: 'break', ...hit });
    if (hit.kind === 'gate') deadGate[hit.id] = 1; if (hit.kind === 'tower') view.romData[hit.id * 4 + 3] = 255; if (hit.kind === 'house') view.ramData[hit.id * 4 + 2] |= 1 << hit.bit; if (hit.kind === 'lamp') deadLamp[hit.id] = 1;
    now.mistake = -1; now.fresh = true; if (bolt) { view.strike(...view.place(hit)); sound.thunder(); } news();
  }
  function storm() {
    const busy = []; for (let g = 0; g < N; g++) if (city.gates[g].t !== T.LINE && city.gates[g].t !== T.KEY && !deadGate[g] && (heat[g] > 0.02 || level[g] > 0.3)) busy.push(g);
    const used = []; for (let i = 0; i < code.words.length; i++) if (heatRom[i] > 6) used.push(i);
    const r = Math.random(); let hit; if (r < 0.12 && used.length) hit = { kind: 'tower', id: used[(Math.random() * used.length) | 0] }; else hit = { kind: 'gate', id: busy.length ? busy[(Math.random() * busy.length) | 0] : city.arrays[0].rows[3] };
    if (chosen) choose(null); if (goal.dist < 90) { const p = view.place(hit); fly({ x: p[0], z: p[2], dist: 60, y: 4 }, 2.6); } hurt(hit, true);
  }
  function repair() {
    damage.length = 0; deadGate.fill(0); deadLamp.fill(0); for (let i = 0; i < 512; i++) view.romData[i * 4 + 3] = 0; for (let i = 0; i < 256; i++) view.ramData[i * 4 + 2] = 0;
    send({ t: 'repair' }); load(program); news(W.repaired); if (chosen) drawCard();
  }
  let newsT = 0, newsKey = '';
  function news(text) { if (text) { newsT = 4; newsKey = text; $('news').hidden = false; $('news').classList.remove('wrong'); $('news').querySelector('p').textContent = text; $('b-repair').hidden = true; } else newsKey = ''; }
  const nameOf = (h) => W.areas[h.kind === 'gate' ? city.districts[city.gates[h.id].d].id : { tower: 'library', house: 'memory', lamp: 'screen' }[h.kind]][0];
  let hurtAt = 0;
  function drawNews(dt) {
    if (newsT > 0) { newsT -= dt; if (newsT <= 0) $('news').hidden = true; return; }
    if (!damage.length) { $('news').hidden = true; newsKey = ''; hurtAt = 0; return; } if (!hurtAt) hurtAt = clock;
    const key = damage.length + ':' + now.mistake + ':' + (clock - hurtAt > 5) + lang; if (key === newsKey) return; newsKey = key;
    const first = damage.length === 1 ? W.hit(nameOf(damage[0])) : W.hitMany(damage.length), then = now.mistake >= 0 ? W.wrong(now.mistake) : clock - hurtAt > 5 ? W.fine : W.watching;
    $('news').style.setProperty('--dock', $('dock').offsetHeight + 16 + 'px'); $('news').hidden = false; $('news').classList.toggle('wrong', now.mistake >= 0); $('news').querySelector('p').innerHTML = `<b>${esc(first)}</b> ${esc(then)}`; $('b-repair').hidden = false;
  }

  // ---------------------------------------------------------------- the program on paper
  function openCode() { choose(null); $('code').hidden = false; drawCode(); }
  function drawCode() {
    const own = program === 'own', at = new Map(code.lines.map((l, i) => [l, i])); $('own').hidden = !own; $('lines').hidden = own; $('b-change').hidden = own; $('b-run').hidden = !own; $('bad').hidden = true;
    if (own) { $('own').value = source; return; }
    $('lines').innerHTML = source.replace(/\n$/, '').split('\n').map((l, i) => { const k = l.indexOf(';'), a = k < 0 ? l : l.slice(0, k), b = k < 0 ? '' : l.slice(k); const n = at.get(i); return n !== undefined ? `<li data-n="${n}">${esc(a)}<small>${order(code.words[n])}</small></li>` : a.trim() ? `<li>${esc(a)}</li>` : lang === 'en' ? `<li><em>${esc(b)}</em></li>` : '<li hidden></li>'; }).join(''); marked = -1;
  }
  let marked = -1;
  function markLine() {
    if ($('code').hidden || program === 'own') return; const li = $('lines').children;
    if (now.slow) { const l = code.lines[now.pc]; if (l === marked) return; if (li[marked]) li[marked].className = ''; marked = l; if (li[l]) { li[l].className = 'at'; const b = $('lines'), y = li[l].offsetTop - b.offsetTop; if (y < b.scrollTop + 30 || y > b.scrollTop + b.clientHeight - 50) b.scrollTop = y - b.clientHeight / 2; } }
    else if (marked >= 0) { if (li[marked]) li[marked].className = ''; marked = -1; }
  }
  $('code').querySelector('.x').onclick = () => { $('code').hidden = true; };
  $('b-change').onclick = () => { base = program; options.own = { source: lang === 'en' ? source : source.replace(/[ \t]*;.*$/gm, '').replace(/^\s*\n/gm, '') }; pick('own'); openCode(); $('own').focus(); };
  $('b-run').onclick = () => {
    const text = $('own').value, a = TC.assemble(text), b = $('bad');
    if (a.errors.length) { const e = a.errors[0]; b.hidden = false; b.textContent = W.badLine(e.line + 1, W.errors[e.kind](e.what)); const s = text.split('\n').slice(0, e.line).join('\n').length + (e.line ? 1 : 0); $('own').focus(); $('own').setSelectionRange(s, s + text.split('\n')[e.line].length); return; }
    b.hidden = true; options.own = { source: text }; store.set('own', text); load('own');
  };

  // ---------------------------------------------------------------- the panel at the bottom
  function drawDock() {
    $('programs').innerHTML = Object.keys(programs).map((k) => `<button data-p="${k}" aria-pressed="${k === program}">${W.programs[k][0]}</button>`).join('');
    $('line').textContent = W.programs[program][1]; const acts = $('acts'), form = $('ask'), u = W.ui, b = (id, text, main) => `<button class="text ${main ? 'main' : ''}" data-a="${id}">${text}</button>`; form.hidden = true; form.innerHTML = '';
    let html = '';
    if (program === 'snake' || program === 'bricks') html = b('play', u.play); if (program === 'life') html = b('press', u.shuffle); if (program === 'fractal') html = b('press', u.nextPic);
    if (program === 'own') html = b('edit', u.code); else html += b('code', u.code);
    if (program === 'words') { form.hidden = false; form.innerHTML = `<input type="text" name="w" maxlength="24" value="${esc(options.words.text || '')}" placeholder="${u.yourWords}" aria-label="${u.yourWords}"><button class="text">${u.run}</button>`; }
    if (program === 'sum') { const o = options.sum; form.hidden = false; form.innerHTML = `<input type="number" name="a" min="0" max="99" value="${o.a}" aria-label="${u.sumA}" dir="ltr"><select name="s" aria-label="${u.sign}">${['+', '−', '×'].map((c, i) => `<option value="${i}" ${i === o.sign ? 'selected' : ''}>${c}</option>`).join('')}</select><input type="number" name="b" min="0" max="99" value="${o.b}" aria-label="${u.sumB}" dir="ltr"><button class="text">${u.work}</button>`; form.style.direction = 'ltr'; } else form.style.direction = '';
    if (online && ['words', 'sum', 'own'].includes(program)) html += b('share', u.share);
    acts.innerHTML = html;
  }
  const starter = () => { let i = 0; return programs.own.make({}).source.replace(/;.*/g, () => '; ' + W.starter[i++]); };
  function pick(id, quiet) { if (id === 'own' && (!options.own.source || options.own.first)) { const s = store.get('own'); options.own = s && !TC.assemble(s).errors.length ? { source: s } : { source: starter(), first: true }; } if (id === 'words') { if (!options.words.text) options.words.text = W.ui.hello || ''; options.words.picture = picture(options.words.text || W.title); options.words.rtl = isArabic(options.words.text || W.title); } load(id); drawDock(); if (!$('code').hidden) drawCode(); if (chosen && chosen.kind === 'tower') drawCard(); if (!quiet) store.set('program', id); }
  $('programs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { base = 'own'; if (location.hash) history.replaceState(null, '', location.pathname + location.search); pick(b.dataset.p); $('programs').querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); if (paused || rate < 2000) setRate(60000); if (paused) setPause(false); } });
  $('acts').addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (a === 'play') play(); if (a === 'code' || a === 'edit') { if ($('code').hidden) openCode(); else $('code').hidden = true; } if (a === 'share') share(); if (a === 'press') { keyDown(4, true); setTimeout(() => keyDown(4, false), 220); } });
  $('ask').addEventListener('submit', (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    if (program === 'words') { const t = String(f.get('w')).trim() || W.title; Object.assign(options.words, { text: t }); options.words.picture = picture(t); options.words.rtl = isArabic(t); load('words'); }
    if (program === 'sum') { const v = (k) => clamp(Math.round(+f.get(k)) || 0, 0, 99); options.sum = { a: v('a'), b: v('b'), sign: +f.get('s') }; e.target.elements.a.value = options.sum.a; e.target.elements.b.value = options.sum.b; load('sum'); }
    if (goal.dist < 120) fly(wide()); else if (rate < 2000) setRate(60000); setPause(false);
  });
  // ---------------------------------------------------------------- a link that opens the same words, sum or program on another computer
  const online = location.protocol !== 'file:', SIGNS = ['plus', 'minus', 'times'];
  const pack64 = (t) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unpack64 = (t) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
  function shareLink() { const o = options.sum; return location.href.split('#')[0] + '#' + (program === 'words' ? 'words=' + encodeURIComponent(options.words.text) : program === 'sum' ? `sum=${o.a}-${SIGNS[o.sign]}-${o.b}` : 'own=' + pack64(source)); }
  async function share() { const link = shareLink(); try { await navigator.clipboard.writeText(link); news(W.ui.copied); } catch { news(W.ui.noCopy + ' ' + link); newsT = 20; } }
  // a link can come from anybody: only short words, small numbers and programs without mistakes are taken
  function openShared() {
    const [, what, value] = location.hash.match(/^#(words|sum|own)=(.{1,9000})$/) || []; if (!what) return false;
    try {
      if (what === 'words') { const t = decodeURIComponent(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 24); if (!t) return false; options.words = { text: t }; document.fonts?.load('600 15px "IBM Plex Sans Arabic"', t).then(() => { if (program === 'words' && options.words.text === t) pick('words', true); }); }
      if (what === 'sum') { const [, a, s, b] = value.match(/^(\d{1,2})-(plus|minus|times)-(\d{1,2})$/); options.sum = { a: +a, b: +b, sign: SIGNS.indexOf(s) }; }
      if (what === 'own') { const t = unpack64(value); if (t.length > 6000 || TC.assemble(t).errors.length) return false; options.own = { source: t }; }
    } catch { return false; } base = 'own'; pick(what, true); return true;
  }
  const isArabic = (t) => /[\u0600-\u06ff]/.test(t);
  // turns words into 128 columns of 16 lights. This is the only thing the browser draws for the city
  function picture(text) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 16; const g = c.getContext('2d', { willReadFrequently: true }), rtl = isArabic(text); let size = rtl ? 15 : 15;
    const font = () => { g.font = `600 ${size}px ${rtl ? '"IBM Plex Sans Arabic"' : 'Bahnschrift, "Segoe UI"'}, sans-serif`; }; font(); while (g.measureText(text).width > 112 && size > 8) { size--; font(); }
    g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.direction = rtl ? 'rtl' : 'ltr'; const m = g.measureText(text), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, y = Math.round((16 - h) / 2 + m.actualBoundingBoxAscent), w = Math.min(112, m.width); g.textAlign = 'left'; g.fillText(text, Math.round(rtl ? 128 - w - 14 : 14), y, 112);
    const p = g.getImageData(0, 0, 128, 16).data, d = new Uint8Array(256); for (let x = 0; x < 128; x++) for (let q = 0; q < 16; q++) if (p[(q * 128 + x) * 4 + 3] > 105) d[x * 2 + (q >> 3)] |= 1 << (q & 7); return d;
  }

  // the slider: slow on one side, full speed on the other, and every step feels the same
  const LOW = 0.12, HIGH = 60000, toRate = (v) => LOW * (HIGH / LOW) ** (v / 1000), fromRate = (r) => (1000 * Math.log(r / LOW)) / Math.log(HIGH / LOW);
  function setRate(r) { rate = clamp(r, LOW, HIGH); const v = fromRate(rate); $('rate').value = v; $('rate').style.setProperty('--p', v / 10 + '%'); }
  $('rate').addEventListener('input', (e) => { rate = +e.target.value > 994 ? HIGH : toRate(+e.target.value); e.target.style.setProperty('--p', e.target.value / 10 + '%'); setPause(false); sound.start(); });
  function setPause(v) { paused = v; if (!v) wish = 0; const b = $('b-pause'); setIcon(b, v ? 'go' : 'pause'); tip(b, v ? W.ui.go : W.ui.pause); sound.horn(0); }
  $('b-pause').onclick = () => setPause(!paused); $('b-one').onclick = () => { sound.start(); if (!paused) setPause(true); wish = Math.min(3, wish + 1); };
  $('b-storm').onclick = () => { sound.start(); storm(); }; $('b-repair').onclick = repair; $('b-home').onclick = () => { choose(null); $('code').hidden = true; fly(wide()); };
  $('b-sound').onclick = () => { sound.start(); sound.mute(sound.on); drawSound(); store.set('sound', sound.on ? 'on' : 'off'); };
  const drawSound = () => { setIcon($('b-sound'), sound.on ? 'sound' : 'mute'); tip($('b-sound'), sound.on ? W.ui.soundOn : W.ui.soundOff); $('b-sound').setAttribute('aria-pressed', sound.on); };

  // ---------------------------------------------------------------- playing
  const KEYS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, Enter: 4 }; const held = new Set();
  function keyDown(i, v) { if (v) held.add(i); else held.delete(i); send({ t: 'key', i, v }); if (now.slow) now.fresh = true; }
  function setMode(m) { mode = m; document.body.className = m; $('job').hidden = m !== 'mission'; $('visit').hidden = m !== 'visit'; $('game').hidden = m !== 'play'; $('tour').hidden = m !== 'tour'; $('caption').hidden = m !== 'flight'; idle = 0; }
  function play() { choose(null); $('code').hidden = true; setPause(false); setRate(60000); setMode('play'); $('pad').className = programs[program].keys === 'sides' ? 'sides' : ''; fly(front(), 2.6); sound.start(); }
  $('g-back').onclick = () => { for (const k of [...held]) keyDown(k, false); setMode('city'); fly(wide()); };
  $('pad').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); b.classList.add('down'); keyDown(+b.dataset.k, true); const up = () => { b.classList.remove('down'); keyDown(+b.dataset.k, false); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); });
  addEventListener('blur', () => { for (const k of [...held]) keyDown(k, false); });

  // ---------------------------------------------------------------- one thought, very slowly
  let tour = null; const TOUR = [
    // area, how many moments the light may run in this step, seconds for each moment
    { area: null }, { area: 'heart', beat: true, until: 0 }, { area: 'counter', until: 1, view: 'counter' }, { area: 'library', until: 2, tower: true }, { area: 'translator', until: 5 }, { area: 'pockets', until: 9 }, { area: 'calculator', until: 14 }, { area: 'sorting', until: 40 }, { area: 'heart', beat: true, until: 0 }, { area: 'screen', run: true },
  ];
  function startTour() {
    choose(null); $('code').hidden = true; sound.start(); const back = { program, rate }; options.sum = { a: 7, b: 5, sign: 0 }; if (damage.length) repair(); load('sum'); setPause(false); $('news').hidden = true;
    tour = { step: -1, back, ready: false, k: 0, wait: 0 }; now.slow = false; setMode('tour'); fly(wide(), 2);
    // run up to the line before the sum itself
    const to = code.labels.plus; tour.line = to; showStep(0);
  }
  function tourTime(dt) {
    const t = tour, s = TOUR[t.step]; t.wait -= dt;
    if (!t.ready) { if (now.busy) return; if (t.near) { t.ready = true; now.slow = true; return; } if (code.lines.length && now.pc === 15 && now.cycles > 190) { t.near = true; now.slow = true; ask({ moments: 0 }); return; } ask({ beats: now.cycles < 180 ? 150 : 1, until: 15 }); return; }
    if (s.run) { now.slow = false; if (!now.busy) ask({ beats: Math.round(5200 * dt) + 1, budget: 13 }); return; }
    now.slow = true; waveTime = 0.42; if (now.busy || t.wait > 0) return;
    if (s.beat && !t.beaten) { t.beaten = true; t.wait = 0.5; now.waiting = true; ask({ beat: true, moments: 1 }); return; }
    if (now.waiting && now.moment < s.until) { t.wait = t.step >= 5 ? 0.42 : 0.55; ask({ moments: 1 }); }
  }
  function showStep(k) {
    if (!tour) return; if (k >= TOUR.length) { endTour(); return; }
    const s = TOUR[k], last = k === TOUR.length - 1; tour.step = k; tour.beaten = false; tour.wait = k ? 1.1 : 0; const w = code.words[tour.line], text = W.tour({ line: num(tour.line), order: order(w) })[k];
    $('tour').querySelector('h2').textContent = text[0]; $('tour').querySelector('p').textContent = text[1]; $('dots').innerHTML = TOUR.map((_, i) => `<span class="${i <= k ? 'on' : ''}"></span>`).join('');
    const row = (n, v) => `<div class="row1"><span>${n}</span>${windows(v, 8)}</div>`; $('bits').innerHTML = s.area === 'library' ? windows(w, 16) : s.area === 'pockets' ? row(7, 7) + row(5, 5) : s.area === 'calculator' ? row(12, 12) : ''; $('bits').style.setProperty('--c', color(s.area || 'library'));
    $('t-next').textContent = last ? W.ui.gotIt : W.ui.next; $('t-leave').hidden = last;
    if (s.area) { view.setPick(s.tower ? { kind: 'tower', id: tour.line } : null); if (s.tower) { const p = plan.tower(tour.line); fly({ x: p[0], y: 2, z: p[2] ?? p[1], dist: small() ? 46 : 34, yaw: 0.25, pitch: 0.62 }, 2.2); } else fly({ yaw: 0, ...areaView(s.area) }, 2.2); if (s.run) fly({ yaw: 0, ...front(), dist: front().dist * 1.25, pitch: 0.2 }, 2); Object.assign(view.focus, areaFocus(s.area)); view.focus.on = s.run ? 0 : 0.9; } else view.focus.on = 0;
    $('t-next').focus({ preventScroll: true });
  }
  function endTour() { const b = tour.back; tour = null; view.setPick(null); view.focus.on = 0; setMode('city'); fly({ yaw: 0, ...wide() }); options.sum = { a: 27, b: 15, sign: 0 }; now.slow = false; pick(b.program === 'sum' ? 'sum' : b.program); setRate(60000); }
  $('t-next').onclick = () => showStep(tour.step + 1); $('t-leave').onclick = endTour;

  // ---------------------------------------------------------------- the repair missions
  // job.phase: 'before' (a healthy city), 'after' (one building is broken), 'search' (time stands still), 'fixed', 'done'
  let job = null, pins = []; const pinBox = document.createElement('div'); pinBox.id = 'pins'; $('signs').after(pinBox);
  function setPins(list, act) { pins = list; pinBox.innerHTML = ''; list.forEach((q, i) => { const b = document.createElement('button'); b.textContent = num(i + 1); b.onclick = () => act(q); pinBox.append(b); }); }
  function drawPins() { pins.forEach((h, i) => { const b = pinBox.children[i], q = view.project(...view.place(h)); b.hidden = q[2] <= 0; b.at = [q[0] * innerWidth - 15, q[1] * innerHeight - 44]; b.style.transform = `translate(${b.at[0].toFixed(1)}px, ${b.at[1].toFixed(1)}px)`; b.classList.toggle('at', !!chosen && chosen.kind === h.kind && chosen.id === h.id && chosen.bit === h.bit); }); }
  const done = (() => { try { return JSON.parse(store.get('missions')) || {}; } catch { return {}; } })();
  const unpack = (s) => { const q = new Uint8Array(1024); for (let i = 0, k = 0; i < s.length; i += 2) for (let n = parseInt(s[i + 1], 36); n--;) q[k++] = +s[i]; return q; };
  function shot(text, size = 32) { // a small picture of the big screen
    const c = document.createElement('canvas'), g = c.getContext('2d'), q = unpack(text), d = g.createImageData(32, 32); c.width = c.height = size; for (let i = 0; i < 1024; i++) { const k = TC.INK[q[i]]; for (let j = 0; j < 3; j++) d.data[i * 4 + j] = q[i] ? 255 * k[j] ** 0.45 : [9, 14, 28][j]; d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); return c;
  }
  const hitArea = (h) => (h.kind === 'gate' ? city.districts[city.gates[h.id].d].id : { tower: 'library', house: 'memory', lamp: 'screen' }[h.kind]);
  function startJob(i) { // 0 to 8 are the missions, everything after them is a surprise
    let m, good, bad; const back = job ? job.back : { program, options: { ...options }, base }; sound.start(); setPins([]); choose(null); $('code').hidden = true; if (damage.length) repair(); newsT = 0; $('news').hidden = true;
    if (i < TC.missions.length) { m = TC.missions[i]; good = TC.pictures.good[m.id]; bad = TC.pictures.bad[m.id]; }
    else { const k = (Math.random() * TC.surprises.length) | 0, s = TC.surpriseHits[k], [id, stop, q] = s.list[(Math.random() * s.list.length) | 0]; m = { id: 'surprise', ...TC.surprises[k], hit: { kind: 'gate', id }, stop, red: true }; good = s.good; bad = q; }
    job = { i, m, good, bad, back, phase: 'before', lights: 3, red: false, wrong: null, need: false, t: 0, told: '' };
    base = 'own'; options[m.program] = { ...m.options }; send({ t: 'repair' }); load(m.program, {}, TC.SEED); setMode('mission'); fly({ yaw: 0, ...front(), dist: front().dist * 1.12 }, 2.4); drawShots(); drawJob();
  }
  function jobTime(dt) {
    const j = job; j.t += dt;
    if (j.phase === 'search' && !j.m.live) { now.slow = true; if (j.need && !now.busy) { j.need = false; waveTime = 0.5; ask({ t: 'mission', words: code.words, data: j.data, seed: TC.SEED, hit: j.m.hit, stop: j.m.stop }); } return; }
    if (j.phase === 'fixed') { now.slow = true; waveTime = 0.2; if (!now.busy && j.t > 0.09) { if (now.waiting) { j.t = 0; ask({ moments: 1 }); } else if (j.t > 1.7) showFixed(); } return; }
    now.slow = false; if (!now.busy) ask({ beats: Math.max(1, Math.round(j.m.rate * dt)), budget: 14 });
  }
  function jobStopped(u) { // the city stands still. Compare every light with the healthy copy
    const j = job, good = u.subarray(2 * N + 2048, 3 * N + 2048); j.wrong = new Uint8Array(N); for (let g = 0; g < N; g++) if (now.out[g] !== good[g]) j.wrong[g] = 1; heat.fill(0); now.waiting = false;
    const h = j.m.hit; if (h.kind === 'tower') { view.romData[h.id * 4] = 0; view.romData[h.id * 4 + 1] = 0; }
    showRed(); drawJob();
  }
  function showRed() { // a tower or a small house can be the beginning of a mistake, too
    const h = job.m.hit, on = job.red && job.phase === 'search'; if (h.kind === 'tower') view.romData[h.id * 4 + 3] = on ? 128 : 0; if (h.kind === 'house') view.ramData[h.id * 4 + 3] = on ? 1 << h.bit : 0; card.last = '';
  }
  // which places are marked: the broken one, and healthy ones that make the player think
  function choosePins(n) {
    const j = job, h = j.m.hit, list = [h], p = view.place(h), dist = (q) => { const s = view.place(q); return Math.hypot(s[0] - p[0], s[2] - p[2]); };
    if (h.kind === 'gate') {
      const a = city.gates[h.id].d, near = city.gates.map((g, id) => ({ kind: 'gate', id })).filter((q) => q.id !== h.id && city.gates[q.id].t !== T.LINE && city.gates[q.id].d === a && (!j.m.same || city.gates[q.id].t === city.gates[h.id].t)).sort((x, y) => dist(x) - dist(y));
      const misled = near.find((q) => j.wrong && j.wrong[q.id]); if (misled && n > 2) list.push(misled); const kinds = new Set(list.map((q) => city.gates[q.id].t));
      for (const q of near) { if (list.length >= n) break; const t = city.gates[q.id].t; if (list.includes(q) || dist(q) < 5 || (!j.m.same && kinds.has(t) && kinds.size < 4)) continue; kinds.add(t); list.push(q); } for (const q of near) { if (list.length >= n) break; if (!list.includes(q)) list.push(q); }
    } else if (h.kind === 'tower') list.push({ ...h, id: h.id - 2 }, { ...h, id: h.id + 3 }); else if (h.kind === 'house') list.push({ ...h, bit: h.bit + 2 }, { ...h, bit: h.bit + 5 }); else list.push({ ...h, id: h.id - 165 }, { ...h, id: h.id + 104 });
    setPins(list.sort((x, y) => view.place(x)[0] - view.place(y)[0]), (q) => (j.m.live ? accuse(q) : choose(q)));
  }

  function search() {
    const j = job, m = j.m; j.phase = 'search'; j.t = 0;
    if (!m.live) { now.slow = true; j.need = true; j.data = programs[m.program].make(m.options).data; j.red = !!m.red; const w = wide(); if (m.area) { fly({ yaw: 0, ...areaView(m.area) }, 2.2); point(m.area); } else fly({ yaw: 0, ...w }, 2.2); if (m.pins) choosePins(m.pins); } else fly({ yaw: 0, ...front() }, 2.2);
    drawJob();
  }
  const point = (area) => { Object.assign(view.focus, areaFocus(area)); view.focus.on = 0.8; if (job) job.focus = area; };
  function hint() { // where, then what, then who
    const j = job, m = j.m; if (j.phase !== 'search' || (!m.live && !j.wrong)) return; const area = hitArea(m.hit); choose(null); j.lights = Math.max(1, j.lights - 1);
    if (!m.live && j.focus !== area) { point(area); fly({ yaw: 0, ...areaView(area) }, 2.6); j.told = W.mission.whereIn(W.areas[area][0]); } else if (!m.live && !j.red) { j.red = true; showRed(); j.told = W.mission.red; } else { choosePins(3); if (m.hit.kind !== 'lamp') { const p = view.place(m.hit); fly({ x: p[0], z: p[2], dist: Math.min(goal.dist, 44) }, 2.6); } j.told = W.mission.pins; }
    drawJob();
  }
  const noHint = () => pins.length > 0 && (job.m.live || job.red);
  function accuse(h) {
    const j = job, b = j.m.hit; if (j.phase !== 'search') return; const yes = h.kind === b.kind && h.id === b.id && h.bit === b.bit;
    if (!yes) { sound.wrong(); j.lights = Math.max(1, j.lights - 1); const t = h.kind === 'gate' && j.wrong && j.wrong[h.id] ? W.mission.came : W.mission.fine, v = $('card').querySelector('.verdict'); if (v) { v.textContent = t; v.hidden = false; } else { j.told = t; } drawJob(); return; }
    sound.right(); choose(null); j.phase = 'fixed'; j.t = 0; showRed(); view.focus.on = 0; setPins([]); if (b.kind === 'tower') { view.romData[b.id * 4] = code.words[b.id] & 255; view.romData[b.id * 4 + 1] = code.words[b.id] >> 8; }
    const key = j.m.id; if (key === 'surprise') done.surprise = (done.surprise || 0) + 1; else done[key] = Math.max(done[key] || 0, j.lights); store.set('missions', JSON.stringify(done));
    if (j.m.live) { showFixed(); return; } const p = view.place(b); fly({ x: p[0], y: 1.5, z: p[2], dist: Math.min(goal.dist, 40) }, 3); send({ t: 'mend' }); now.waiting = true; drawJob();
  }
  function showFixed() { const j = job; j.phase = 'done'; j.t = 0; send({ t: 'repair' }); load(j.m.program, {}, TC.SEED); fly({ yaw: 0, ...front(), dist: front().dist * 1.12 }, 2); drawJob(); }
  function drawJob() {
    const j = job, q = W.missions[j.m.id], u = W.ui, p = j.phase, el = $('job'); el.dataset.phase = p; const n = TC.missions.length;
    $('job-head').firstChild.textContent = j.m.id === 'surprise' ? W.mission.surprises(done.surprise || 0) : W.mission.number(num(j.i + 1)); $('job-lights').innerHTML = lights(j.lights); tip($('job-lights'), u.lights(num(j.lights)));
    el.querySelector('h2').textContent = p === 'fixed' || p === 'done' ? W.mission.repaired : q[0];
    el.querySelector('p').textContent = p === 'before' ? q[1] : p === 'after' ? q[2] : p === 'search' ? j.told || q[3] || q[2] : p === 'fixed' ? W.mission.yes : q[4];
    const next = $('j-next'); next.hidden = p === 'search' || p === 'fixed'; next.textContent = p === 'before' ? u.next : p === 'after' ? (j.m.live ? u.hint : u.search) : j.i + 1 < n ? u.nextMission : u.surprise; if (p === 'after' && j.m.live) next.hidden = true;
    $('j-hint').hidden = p !== 'search' || noHint(); if (!next.hidden && !learn.open) next.focus({ preventScroll: true });
    const s = $('shots').children; if (s.length) { s[1].hidden = p === 'before'; s[0].querySelector('figcaption').textContent = W.mission.healthy; s[1].querySelector('figcaption').textContent = W.mission.broken; }
    if (chosen) { const v = $('card').querySelector('.verdict'), keep = v && !v.hidden ? v.textContent : ''; if (!v || !keep) drawCard(); }
  }
  const lights = (n) => [1, 2, 3].map((k) => `<b class="${k <= n ? 'on' : ''}"></b>`).join('');
  function drawShots() { const box = $('shots'); box.innerHTML = ''; for (const t of [job.good, job.bad]) { const f = document.createElement('figure'); f.append(shot(t), document.createElement('figcaption')); box.append(f); } }
  function nextJob() {
    const j = job; if (j.phase === 'before') { j.phase = 'after'; j.t = 0; view.flash = 1; sound.thunder(); send({ t: 'repair' }); load(j.m.program, {}, TC.SEED); send({ t: 'break', ...j.m.hit }); if (j.m.live) search(); else drawJob(); }
    else if (j.phase === 'after') search(); else if (j.phase === 'done') startJob(Math.min(j.i + 1, TC.missions.length));
  }
  function leaveJob(list) { // back to the city, or to the list of missions
    const b = job.back, h = job.m.hit; job.red = false; showRed(); if (h.kind === 'tower') { view.romData[h.id * 4 + 3] = 0; } job = null; setPins([]); choose(null); view.focus.on = 0; send({ t: 'repair' }); Object.assign(options, b.options); base = b.base; now.slow = false; pick(b.program); setRate(60000); setPause(false); setMode('city'); fly({ ...wide(), yaw: 0 }); if (list) openLearn();
  }
  $('j-next').onclick = nextJob; $('j-hint').onclick = hint; $('j-leave').onclick = () => leaveJob(true); $('j-out').onclick = () => leaveJob();

  // ---------------------------------------------------------------- learn: one thought, the missions
  const learn = $('learn');
  function openLearn() {
    const u = W.ui, M = W.mission, all = TC.missions, n = all.filter((m) => done[m.id]).length, next = all.findIndex((m) => !done[m.id]);
    $('learn-body').innerHTML = `<h2>${u.learnTitle}</h2><section class="way"><div><h3>${u.thought}</h3><p>${u.tourText}</p></div><button class="text main" data-go="tour">${u.begin}</button></section>`
      + `<section><div class="way"><div><h3>${u.missions}</h3><p>${u.missionsText}</p></div><span class="count">${M.count(num(n))}</span></div><ol id="list">${all.map((m, i) => `<li><button data-job="${i}" class="${i === next ? 'next' : ''}"><i></i><span><small>${M.number(num(i + 1))}</small><b>${W.missions[m.id][0]}</b><em class="lights" aria-label="${u.lights(num(done[m.id] || 0))}">${lights(done[m.id] || 0)}</em></span></button></li>`).join('')}<li><button data-job="${all.length}" class="${next < 0 ? 'next' : ''}"><i class="dice">?</i><span><b>${u.surprise}</b><small>${done.surprise ? M.surprises(num(done.surprise)) : u.surpriseText}</small></span></button></li></ol></section>`
      + `<section><h3>${u.workshop}</h3><p>${u.workshopText}</p><div id="tasks">${TC.tasks.map((t, i) => `<button class="text" data-shop="${i}">${built[t.id] ? '<svg class="i ok" viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>' : ''}${W.shop.tasks[t.id][0]}</button>`).join('')}</div></section>`;
    $('learn-body').querySelectorAll('[data-shop]').forEach((b) => { b.onclick = () => { learn.close(); shop.open(+b.dataset.shop); }; });
    $('learn-body').querySelectorAll('[data-job]').forEach((b) => { const m = all[+b.dataset.job]; if (m) b.querySelector('i').append(shot(TC.pictures.bad[m.id])); b.onclick = () => { learn.close(); startJob(+b.dataset.job); }; }); $('learn-body').querySelector('[data-go]').onclick = () => { learn.close(); startTour(); };
    if (!learn.open) { learn.showModal(); learn.scrollTop = 0; }
  }
  learn.addEventListener('click', (e) => { if (e.target === learn) learn.close(); }); learn.querySelector('.x').onclick = () => learn.close(); $('b-learn').onclick = openLearn;

  // ---------------------------------------------------------------- the workshop, and a visit to the same parts in the city
  const built = (() => { try { return JSON.parse(store.get('built')) || {}; } catch { return {}; } })(); let seeing = null;
  const shop = TC.startWorkshop({ dialog: $('shop'), words: () => W, sound, store, done: built, onDone: () => store.set('built', JSON.stringify(built)), onSee: (t) => visit(t) });
  function visit(task) { // the third column of the Calculator adds one light of a number, like the machine on the board
    const id = (n) => city.gates.findIndex((g) => g.name === n), sum = id('sum 3'), carry = id('carry 3'), [first] = city.gates[sum].in, [a, b] = city.gates[carry].in, g = { both: [a], stairs: [first], half: [a, first], full: [a, first, b, carry, sum], choose: [id('result 3')] }[task.id];
    seeing = { task, one: task.id === 'both' ? 'and' : 'xor' }; const hits = g.map((q) => ({ kind: 'gate', id: q })), at = hits.map((h) => view.place(h)), mid = (k) => (Math.min(...at.map((p) => p[k])) + Math.max(...at.map((p) => p[k]))) / 2;
    if (damage.length) repair(); $('code').hidden = true; choose(null); setMode('visit'); setPins(hits, choose); fly({ yaw: 0, x: mid(0), y: 1.5, z: mid(2), dist: small() ? 46 : 34, pitch: 0.66 }, 2.2); point('calculator'); drawVisit();
  }
  function drawVisit() { const v = W.shop.visit, t = seeing.task.id; $('visit').querySelector('h2').textContent = W.shop.tasks[t][0]; $('visit').querySelector('p').textContent = v[t] || v.one(W.kinds[seeing.one][0]); $('v-back').textContent = W.shop.back; }
  function endVisit() { choose(null); setPins([]); view.focus.on = 0; setMode('city'); fly({ ...wide(), yaw: 0 }); }
  $('v-city').onclick = endVisit; $('v-back').onclick = () => { endVisit(); shop.open(TC.tasks.indexOf(seeing.task)); };

  // ---------------------------------------------------------------- the first flight: from one light to the whole city
  let flight = null;
  function startFlight() {
    setMode('flight'); const g = view.place({ kind: 'gate', id: city.gates.findIndex((q) => q.name === 'count 0') }); setRate(1.6); now.slow = true; const text = W.flight({ parts: HOUSES });
    flight = { t: 0, k: -1, steps: [[0, text[0], { x: g[0] + 0.4, y: 2.4, z: g[2], dist: 8, yaw: 0.5, pitch: 0.42 }, 1.6, 9], [4.2, text[1], { x: g[0] + 9, y: 1, z: g[2] + 2, dist: 30, yaw: 0.3, pitch: 0.62 }, 1.6, 1.1], [9, text[2], { x: X(22), y: 2, z: Z(28), dist: 120, yaw: 0.12, pitch: 0.6 }, 60000, 0.9], [13.4, text[3], { ...wide(), yaw: 0 }, 60000, 0.9], [19.5]] };
    Object.assign(cam, flight.steps[0][2]); fly(flight.steps[0][2], 9);
  }
  function runFlight(dt) { if (!flight) return; flight.t += dt; const n = flight.steps[flight.k + 1]; if (n && flight.t >= n[0]) { flight.k++; if (!n[1]) { endFlight(); return; } const p = $('caption').querySelector('p'); p.style.opacity = 0; setTimeout(() => { p.textContent = n[1]; p.style.opacity = 1; }, flight.k ? 350 : 0); fly(n[2], n[4]); setRate(n[3]); } }
  function endFlight() { flight = null; setRate(60000); setMode('city'); fly({ ...wide(), yaw: 0 }, 1.8); store.set('seen', '1'); }
  $('c-skip').onclick = endFlight;

  // ---------------------------------------------------------------- the guide
  const guide = $('guide');
  function openGuide() {
    const G = W.guide, q = { gates: PARTS, cells: CELLS, parts: HOUSES }, f = (t) => (typeof t === 'function' ? t(q) : t), shape = (k) => `<svg viewBox="0 0 58 52" aria-hidden="true"><path d="${pathOf(k, 19, k === 'not' ? 26 : 28, 26)}" fill="#2a2115" stroke="#ffb65c" stroke-width="2" stroke-linejoin="round" fill-rule="evenodd"/></svg>`;
    $('guide-body').innerHTML = `<div><h2>${W.title}</h2><p class="big" style="margin-top:12px">${f(G.text[0][1])}</p></div>` + G.text.slice(1).map(([h, t]) => `<div><h3>${h}</h3><p>${f(t)}</p></div>`).join('')
      + `<div><h3>${G.see}</h3><p>${G.shape}</p><ul class="houses">${G.list.map((k) => `<li>${shape(k)}<div><b>${W.kinds[k][0]}</b><span>${W.kinds[k][1]}</span></div></li>`).join('')}</ul></div>`
      + `<div><h3>${G.try}</h3><ul class="plain">${G.tries.map((t) => `<li>${t}</li>`).join('')}</ul></div><div><h3>${G.move}</h3><ul class="plain">${(touch ? G.touch : G.mouse).map((t) => `<li>${t}</li>`).join('')}</ul></div><button class="text main" style="justify-self:start">${W.ui.gotIt}</button>`;
    guide.showModal(); guide.scrollTop = 0; $('guide-body').querySelector('button').onclick = () => guide.close();
  }
  guide.addEventListener('click', (e) => { if (e.target === guide) guide.close(); }); $('b-about').onclick = openGuide; guide.querySelector('.x').onclick = () => guide.close();

  // ---------------------------------------------------------------- names over the city
  const signs = areas.filter((a) => a.pole).map((a) => { const b = document.createElement('button'); b.onclick = () => choose({ kind: 'area', id: a.id }); b.style.setProperty('--c', color(a.id)); $('signs').append(b); return { a, b, w: 0, on: false }; }).sort((p, q) => p.a.rank - q.a.rank);
  function drawSigns() {
    document.body.classList.toggle('asking', !!job && job.phase === 'search' && !!chosen); if (job || mode === 'visit') $('card').style.setProperty('--job', $(job ? 'job' : 'visit').offsetHeight + 'px'); if (!walking()) return; drawPins(); const used = [...pinBox.children].filter((b) => !b.hidden).map((b) => [b.at[0] - 4, b.at[1] - 4, b.at[0] + 34, b.at[1] + 40]), far = mode !== 'visit' && (!job || job.phase === 'search') && cam.dist > 46 && !(chosen && chosen.kind === 'area'), W0 = innerWidth, H0 = innerHeight;
    // names never cover the big screen, the panels or each other
    const a = view.project(-22, 46, plan.screen.z), b = view.project(22, 4, plan.screen.z); used.push([a[0] * W0, a[1] * H0, b[0] * W0, b[1] * H0]);
    for (const id of [job ? 'job' : mode === 'visit' ? 'visit' : 'dock', 'card', 'code', 'news']) { const e = $(id); if (!e.hidden) { const r = e.getBoundingClientRect(); used.push([r.left, r.top, r.right, r.bottom]); } } used.push([0, 0, W0, 62]);
    for (const s of signs) {
      const p = s.a.pole, q = view.project(X(p[0]), p[2], Z(p[1])), x = q[0] * W0, y = q[1] * H0 - 26, h = 26, r = [x - s.w / 2 - 5, y - h, x + s.w / 2 + 5, y + 12];
      const ok = far && q[2] > 0 && r[0] > 0 && r[2] < W0 && y > 70 && s.a.id !== 'screen' && !used.some((u) => u[0] < r[2] && u[2] > r[0] && u[1] < r[3] && u[3] > r[1]);
      if (ok) used.push(r); if (ok !== s.on) { s.on = ok; s.b.classList.toggle('on', ok); } if (ok || s.b.classList.contains('on')) s.b.style.transform = `translate(${(x - s.w / 2).toFixed(1)}px, ${(y - h).toFixed(1)}px)`;
    }
  }

  // ---------------------------------------------------------------- language
  function speak(l) {
    lang = l; W = words[l]; const r = document.documentElement; r.lang = l; r.dir = W.dir; document.title = `${W.title} – ${W.tag}`; store.set('lang', l);
    document.querySelectorAll('[data-u]').forEach((e) => { e.textContent = W.ui[e.dataset.u]; }); document.querySelectorAll('[data-tip]').forEach((e) => tip(e, W.ui[e.dataset.tip])); document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = W[e.dataset.t]; });
    const o = l === 'en' ? 'ar' : 'en', b = $('b-lang'); b.textContent = words[o].name; b.lang = o; tip(b, words[o].name);
    document.querySelectorAll('#hello h1 span').forEach((e) => e.classList.toggle('mine', e.lang === l));
    for (const s of signs) { s.b.innerHTML = `<span></span>`; s.b.firstChild.textContent = W.areas[s.a.id][0]; s.w = s.b.offsetWidth; }
    drawDock(); drawSound(); setPause(paused); if (chosen) drawCard(); if (!$('code').hidden) drawCode(); newsKey = ''; if (tour) showStep(tour.step); if (job) drawJob(); if (mode === 'visit') drawVisit(); shop.redraw(); if (learn.open) openLearn(); if (program === 'own' && options.own.first) pick('own', true); if (guide.open) openGuide();
  }
  $('b-lang').onclick = () => { speak(lang === 'en' ? 'ar' : 'en'); };
  if (document.fonts) document.fonts.ready.then(() => { for (const s of signs) s.w = s.b.offsetWidth; });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || guide.open || learn.open || $('shop').open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !(e.target.id === 'rate' && e.key === ' ')) return; idle = 0;
    if (mode === 'flight') { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); endFlight(); } return; } if (mode === 'start') return;
    if (mode === 'tour') { if (e.key === 'Escape') endTour(); else if (e.key === (W.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight')) showStep(tour.step + 1); return; }
    if (mode === 'mission') { if (e.key === 'Escape') { if (chosen) choose(null); else leaveJob(); } return; }
    if (mode === 'visit') { if (e.key === 'Escape') { if (chosen) choose(null); else endVisit(); } return; }
    const k = KEYS[e.key]; if (k !== undefined && programs[program].keys && !(k === 4 && e.target.tagName === 'BUTTON')) { e.preventDefault(); if (!e.repeat) { sound.start(); keyDown(k, true); if (mode === 'city' && k < 4 && (program === 'snake' || program === 'bricks')) play(); } return; }
    if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPause(!paused); }
    if (e.key === 'Escape') { if (mode === 'play') $('g-back').click(); else if (!$('code').hidden) $('code').hidden = true; else if (chosen) choose(null); else fly({ ...wide(), yaw: 0 }); }
    if (e.key === 'm' || e.key === 'M' || e.code === 'KeyM') $('b-sound').click();
  });
  addEventListener('keyup', (e) => { const k = KEYS[e.key]; if (k !== undefined && held.has(k)) keyDown(k, false); });

  // ---------------------------------------------------------------- every picture
  const names = view.gl.getExtension('WEBGL_debug_renderer_info'), chip = names ? view.gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : ''; view.samples = /NVIDIA|GeForce|RTX|GTX|Radeon (RX|Pro)|Apple M/i.test(chip) ? 4 : 2; if (small()) view.samples = 2;
  // when the computer is slow, the picture gets a little coarser, step by step
  const ladder = [[view.samples, 1], [2, 0.85], [1, 0.8], [1, 0.65], [1, 0.5]]; let rung = 0, slowT = 0, frameT = 16;
  function quality(dt) { if (document.hidden || dt > 0.2 || clock < 2.5) return; frameT += (dt * 1000 - frameT) * 0.05; if (frameT > 21) slowT += dt; else slowT = Math.max(0, slowT - dt); if (slowT > 1.6 && rung < ladder.length - 1) { rung++; slowT = -1.5; frameT = 16; [view.samples, view.scale] = ladder[rung]; } }

  // after a long sleep the graphics chip can forget everything. Then the city is drawn anew
  let lost = 0; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = setTimeout(() => { $('fail').hidden = false; $('fail').textContent = W.noGraphics; }, 6000); });
  canvas.addEventListener('webglcontextrestored', () => {
    const old = view; try { view = new TC.Renderer(canvas, city); } catch (e) { console.error(e); return; } clearTimeout(lost); lost = 0; $('fail').hidden = true;
    view.romData.set(old.romData); view.ramData.set(old.ramData); view.focus = old.focus; view.samples = old.samples; view.scale = old.scale; view.fast = old.fast; view.setPick(chosen); view.paintPlan((x) => W.areas[x][0], 'sans-serif', false);
  });

  let last = performance.now(), statusT = 0, statusText = '';
  function frame(t) {
    requestAnimationFrame(frame); const real = (t - last) / 1000, dt = Math.min(0.05, Math.max(0.001, real)); last = t; if (lost) return; clock += dt; quality(real);
    runFlight(dt); runTime(dt); moveCamera(dt);
    const redNow = job && job.phase === 'search' && job.red ? job.wrong : null; view.red += ((redNow ? 1 : 0) - view.red) * (1 - Math.exp(-dt * 5));
    const d = view.netData, k = dt / waveTime; for (let g = 0; g <= N; g++) { const i = g * 4; if (wave[g] < 1) wave[g] = Math.min(1, wave[g] + k); d[i] = level[g]; d[i + 1] = before[g]; d[i + 2] = wave[g]; d[i + 3] = deadGate[g] ? -1 : redNow && redNow[g] ? -2 : heat[g]; }
    // the heart
    const since = clock - beatAt, slow = now.slow; const h = slow ? 0.12 + 1.5 * Math.exp(-since * 3) : 0.72 + 0.2 * Math.sin(clock * 9); d[N * 4] = h; d[N * 4 + 1] = h; d[N * 4 + 2] = 1; d[N * 4 + 3] = 0;
    if (slow) { view.ring.r = since * 95; view.ring.k = Math.exp(-since * 1.7) * (since < 3 ? 0.8 : 0); } else { const q = (clock * 0.62) % 1; view.ring.r = q * 150; view.ring.k = 0.2 * (1 - q) * (1 - q); }
    view.fast += ((slow ? 0 : 1) - view.fast) * (1 - Math.exp(-dt * 7));
    for (let i = 0; i < 512; i++) view.romData[i * 4 + 2] = heatRom[i]; for (let i = 0; i < 256; i++) { view.ramData[i * 4] = now.ram[i]; view.ramData[i * 4 + 1] = heatRam[i]; }
    view.setScreen(now.pix, deadLamp, dt); view.focus.k += ((view.focus.on || 0) - view.focus.k) * (1 - Math.exp(-dt * 3.5));
    view.setCamera(cam);
    const smoke = damage.slice(-14).map((q) => [...view.place(q), q.seed]), beams = []; if (slow && (tour || cam.dist < 150)) { const p = plan.tower(now.pc); beams.push([p[0], 4.2, p[1], 1, 0.6, 0.24, 0.5]); }
    view.draw(clock, dt, { smoke, beams }); drawSigns(); drawNews(dt); card(); markLine();
    if (hover && !touch && walking()) { if ((frame.n = (frame.n || 0) + 1) % 6 === 0) { canvas.classList.toggle('over', !!view.find(hover[0] / innerWidth, hover[1] / innerHeight, 0.1)); } }
    measureT += dt; if (measureT > 0.7) { measured = measureB / measureT; measureT = 0; measureB = 0; }
    if ((statusT -= dt) < 0) {
      statusT = 0.12; let s; if (walking()) { if (slow) { const w = code.words[now.pc]; s = `${paused || job ? W.paused : W.rate(rate)}\n${W.line(now.pc)}: ${order(w || 0)}`; } else s = W.rate(measured > 0 ? Math.min(rate, Math.round(measured / 100) * 100 || measured) : rate); if (s !== statusText) { statusText = s; $('status').innerText = s; } }
      if (mode === 'play') { const q = programs[program].score; const v = q ? `${W.ui.score}: ${now.ram[q]}` : ''; if ($('score').textContent !== v) $('score').textContent = v; }
    }
  }

  // ---------------------------------------------------------------- begin
  if (store.get('sound') === 'off') sound.on = false;
  const known = store.get('lang'); speak(known || (navigator.language.startsWith('ar') ? 'ar' : 'en')); if (!known) store.set('lang', '');
  setRate(60000); load('snake'); drawDock(); view.paintPlan((x) => W.areas[x][0], 'sans-serif', false);
  const welcome = () => { document.body.classList.add('chosen'); $('pick').hidden = true; $('welcome').hidden = false; fly(first(), 0.9); $('b-enter').focus({ preventScroll: true }); };
  const gift = openShared(); $('gift').hidden = !gift; $('playing').hidden = gift; addEventListener('hashchange', () => { if (!tour && !job && mode !== 'flight' && openShared() && mode !== 'start') { setMode('city'); choose(null); fly({ yaw: 0, ...front() }); news(W.ui.gift); } });
  if (known) welcome(); else $('pick').hidden = false;
  document.querySelectorAll('#pick button').forEach((b) => { b.onclick = () => { speak(b.dataset.lang); welcome(); }; });
  $('b-enter').onclick = () => { sound.start(); $('start').classList.add('gone'); setTimeout(() => { $('start').hidden = true; }, 700); if (store.get('seen')) { setMode('city'); fly({ ...wide(), yaw: 0 }, 1.6); } else startFlight(); };
  Object.assign(cam, { ...first(), dist: first().dist * 1.25, yaw: first().yaw * 1.5, pitch: 0.2 }); fly(first(), 0.7);
  now.slow = false; requestAnimationFrame(frame);
  globalThis.logicCity = { get view() { return view; }, now, cam, goal, choose, storm, hurt, repair, load, setRate, damage, get mode() { return mode; }, get rung() { return rung; }, get tour() { return tour; }, get job() { return job; }, get shop() { return shop; }, visit, startJob, accuse, openLearn, get frameT() { return frameT; }, city, heat, level };
})();
