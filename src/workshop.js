// The workshop: a board where people connect parts with roads and build small machines.
// Every machine is checked with all possible lights, and later it can be visited in the city.
(function (root) {
  const TC = (root.TC = root.TC || {});
  const RULE = { and: (v) => v.every(Boolean), or: (v) => v.some(Boolean), xor: (v) => v[0] !== v[1], not: (v) => !v[0], mux: (v) => (v[0] ? v[2] : v[1]) }, ROADS = { and: 2, or: 2, xor: 2, not: 1, mux: 3 };

  // inputs, lamps, the parts people may use, what the lamps should say, and one good solution: parts [kind, x, y] and roads [from, to, which road]
  TC.tasks = [
    { id: 'both', in: 2, out: 1, parts: ['and', 'or'], want: (a, b) => [a && b], fix: { parts: [['and', 0.5, 0.5]], roads: [['i0', 'p0', 0], ['i1', 'p0', 1], ['p0', 'o0', 0]] } },
    { id: 'stairs', in: 2, out: 1, parts: ['and', 'or', 'not'], want: (a, b) => [a !== b], fix: { parts: [['or', 0.12, 0.24], ['and', 0.05, 0.76], ['not', 0.52, 0.76], ['and', 1, 0.5]], roads: [['i0', 'p0', 0], ['i1', 'p0', 1], ['i0', 'p1', 0], ['i1', 'p1', 1], ['p1', 'p2', 0], ['p0', 'p3', 0], ['p2', 'p3', 1], ['p3', 'o0', 0]] } },
    { id: 'half', in: 2, out: 2, parts: ['and', 'or', 'xor'], marks: [2, 1], want: (a, b) => [a && b, a !== b], fix: { parts: [['and', 0.5, 0.27], ['xor', 0.5, 0.73]], roads: [['i0', 'p0', 0], ['i1', 'p0', 1], ['i0', 'p1', 0], ['i1', 'p1', 1], ['p0', 'o0', 0], ['p1', 'o1', 0]] } },
    { id: 'full', in: 3, out: 2, parts: ['and', 'or', 'xor'], marks: [2, 1], want: (a, b, c) => [a + b + c > 1, (a + b + c) % 2 === 1], fix: { parts: [['and', 0.16, 0.13], ['xor', 0.02, 0.47], ['and', 0.52, 0.5], ['or', 1, 0.3], ['xor', 0.6, 0.86]], roads: [['i0', 'p0', 0], ['i1', 'p0', 1], ['i0', 'p1', 0], ['i1', 'p1', 1], ['p1', 'p2', 0], ['i2', 'p2', 1], ['p1', 'p4', 0], ['i2', 'p4', 1], ['p0', 'p3', 0], ['p2', 'p3', 1], ['p3', 'o0', 0], ['p4', 'o1', 0]] } },
    { id: 'choose', in: 3, out: 1, parts: ['and', 'or', 'not'], want: (a, b, c) => [c ? b : a], fix: { parts: [['not', 0, 0.62], ['and', 0.5, 0.2], ['and', 0.5, 0.8], ['or', 1, 0.5]], roads: [['i2', 'p0', 0], ['i0', 'p1', 0], ['p0', 'p1', 1], ['i1', 'p2', 0], ['i2', 'p2', 1], ['p1', 'p3', 0], ['p2', 'p3', 1], ['p3', 'o0', 0]] } },
    { id: 'free', in: 3, out: 2, parts: ['and', 'or', 'xor', 'not', 'mux'] },
  ];

  // a machine: parts {id, kind, x, y} with x and y from 0 to 1, and roads {'p1:0': 'i0'}: what comes in at road 0 of part 1
  const answer = (task, m, press) => {
    const seen = {}, of = (id) => { if (id === undefined) return false; if (id[0] === 'i') return !!press[+id.slice(1)]; if (id in seen) return seen[id]; seen[id] = false; const p = m.parts.find((q) => q.id === id); return (seen[id] = p ? !!RULE[p.kind](Array.from({ length: ROADS[p.kind] }, (_, k) => of(m.roads[`${id}:${k}`]))) : false); };
    return { of, lamps: Array.from({ length: task.out }, (_, k) => of(m.roads[`o${k}:0`])) };
  };
  const rows = (task) => Array.from({ length: 1 << task.in }, (_, v) => Array.from({ length: task.in }, (_, k) => (v >> (task.in - 1 - k)) & 1));
  const solved = (task, m) => !!task.want && rows(task).every((r) => { const w = task.want(...r), a = answer(task, m, r).lamps; return w.every((v, k) => !!v === a[k]); });
  const solution = (task) => ({ parts: task.fix.parts.map(([kind, x, y], i) => ({ id: 'p' + i, kind, x, y })), roads: Object.fromEntries(task.fix.roads.map(([from, to, k]) => [`${to}:${k}`, from])) });
  TC.workshopLogic = { answer, rows, solved, solution, RULE, ROADS };

  TC.startWorkshop = ({ dialog, words, sound, store, done, onDone, onSee }) => {
    const $ = (s) => dialog.querySelector(s), svg = $('#shop-board > svg'), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let task = TC.tasks[0], m = { parts: [], roads: {} }, press = [0, 0, 0], W0 = 600, H0 = 400, S = 40, side = 110, drag = null, wait = null, pickd = null, hintAt = 0, helped = false, won = false, note = '';
    const W = () => words(), save = () => store.set('shop-' + task.id, JSON.stringify(m));

    // parts live between the buttons and the lamps: x is 0 beside the buttons and 1 beside the lamps
    const px = (p) => side + p.x * (W0 - 2 * side), py = (p) => p.y * H0;
    const where = (id) => { if (id[0] === 'i') return [34, H0 * ((+id.slice(1) + 0.5) / task.in * 0.86 + 0.07)]; if (id[0] === 'o') return [W0 - 34, H0 * ((+id.slice(1) + 0.5) / task.out * 0.8 + 0.1)]; const p = m.parts.find((q) => q.id === id); return [px(p), py(p)]; };
    const outPort = (id) => { const [x, y] = where(id); return [x + (id[0] === 'i' ? 31 : S * 0.95), y]; };
    const inPort = (key) => { const [id, k] = key.split(':'), [x, y] = where(id); if (id[0] === 'o') return [x - 31, y]; const n = ROADS[m.parts.find((q) => q.id === id).kind]; return [x - S * 0.95, y + (n === 1 ? 0 : (k - (n - 1) / 2) * S * (n === 2 ? 0.62 : 0.42))]; };
    const ports = () => [...Array.from({ length: task.in }, (_, k) => ({ out: 'i' + k })), ...m.parts.map((p) => ({ out: p.id })), ...m.parts.flatMap((p) => Array.from({ length: ROADS[p.kind] }, (_, k) => ({ in: `${p.id}:${k}` }))), ...Array.from({ length: task.out }, (_, k) => ({ in: `o${k}:0` }))].map((p) => ({ ...p, at: p.out ? outPort(p.out) : inPort(p.in) }));

    // a road with round corners, like the streets of the city
    function road(a, b, k) {
      const pts = [a], gap = b[0] - a[0]; if (gap > 16) { const x = a[0] + 7 + (gap - 14) * (0.2 + 0.2 * (k % 4)); pts.push([x, a[1]], [x, b[1]]); } else { const y = Math.abs(a[1] - b[1]) > 70 ? (a[1] + b[1]) / 2 : Math.max(a[1], b[1]) + S * 1.1 + (k % 3) * 7; pts.push([a[0] + 14, a[1]], [a[0] + 14, y], [b[0] - 14, y], [b[0] - 14, b[1]]); } pts.push(b);
      let d = `M${a[0].toFixed(1)} ${a[1].toFixed(1)}`; for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], u = pts[i - 1], v = pts[i + 1], l1 = Math.hypot(p[0] - u[0], p[1] - u[1]), l2 = Math.hypot(v[0] - p[0], v[1] - p[1]), r = Math.min(9, l1 / 2, l2 / 2); if (r < 0.5) { d += `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`; continue; } d += `L${(p[0] + ((u[0] - p[0]) / l1) * r).toFixed(1)} ${(p[1] + ((u[1] - p[1]) / l1) * r).toFixed(1)}Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${(p[0] + ((v[0] - p[0]) / l2) * r).toFixed(1)} ${(p[1] + ((v[1] - p[1]) / l2) * r).toFixed(1)}`; } return d + `L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
    }
    const shape = (k, s, x, y) => TC.shapes.plans[k].map((p) => 'M' + p.map(([u, v]) => `${(x + u * s).toFixed(1)} ${(y + v * s).toFixed(1)}`).join('L') + 'z').join('');

    function draw() {
      const w = W(), a = answer(task, m, press), ids = [...Array.from({ length: task.in }, (_, k) => 'i' + k), ...m.parts.map((p) => p.id)]; let h = '';
      const street = (d, on) => `<path class="lane" d="${d}"/><path class="wire ${on ? 'on' : ''}" d="${d}"/>${on ? `<path class="pulse" d="${d}"/>` : ''}`;
      for (const key in m.roads) if (!(drag && drag.key === key)) h += street(road(outPort(m.roads[key]), inPort(key), ids.indexOf(m.roads[key])), a.of(m.roads[key]));
      if (drag && drag.port && drag.moved) h += street(drag.port.out ? road(drag.port.at, drag.to, 1) : road(drag.to, drag.port.at, 1), drag.port.out ? a.of(drag.port.out) : false);
      for (let k = 0; k < task.in; k++) { const [x, y] = where('i' + k), on = press[k]; h += `<g class="press ${on ? 'on' : ''}" data-press="${k}"><rect x="${x - 23}" y="${y - 23}" width="46" height="46" rx="12"/><text x="${x}" y="${y + 6}">${w.shop.names[k]}</text></g>`; }
      for (let k = 0; k < task.out; k++) { const [x, y] = where('o' + k), on = a.lamps[k]; h += `<g class="lamp ${on ? 'on' : ''}">${on ? `<circle class="halo" cx="${x}" cy="${y}" r="34"/>` : ''}<circle cx="${x}" cy="${y}" r="21"/>${task.marks ? `<text x="${x}" y="${y + 6}">${task.marks[k]}</text>` : ''}</g>`; }
      for (const p of m.parts) { const x = px(p), y = py(p), on = a.of(p.id), n = ROADS[p.kind]; h += `<g class="part ${on ? 'on' : ''} ${pickd === p.id ? 'at' : ''}" data-part="${p.id}">`; for (let k = 0; k < n; k++) { const q = inPort(`${p.id}:${k}`); h += `<path class="stub ${a.of(m.roads[`${p.id}:${k}`]) ? 'on' : ''}" d="M${q[0]} ${q[1]}H${x - S * 0.4}"/>`; } h += `<path class="stub ${on ? 'on' : ''}" d="M${x + S * 0.5} ${y}H${x + S * 0.95}"/><path class="body" d="${shape(p.kind, S, x, y)}"/></g>`; }
      const free = drag && drag.port && drag.moved ? drag.port : wait; for (const p of ports()) { const used = p.in && m.roads[p.in], call = free && (free.out ? p.in : p.out) && !loops(free, p); h += `<circle class="port ${call ? 'call' : ''} ${used ? 'used' : ''} ${wait && wait.out === p.out && wait.in === p.in ? 'wait' : ''}" cx="${p.at[0].toFixed(1)}" cy="${p.at[1].toFixed(1)}" r="${call ? 8.5 : 6.5}"/>`; }
      if (pickd) { const p = m.parts.find((q) => q.id === pickd); if (p) h += `<g class="away" data-away><circle cx="${px(p) + S * 0.62}" cy="${py(p) - S * 0.95}" r="15"/><path d="M${px(p) + S * 0.62 - 5} ${py(p) - S * 0.95 - 5}l10 10m0 -10l-10 10"/></g>`; }
      if (!m.parts.length && !drag) h += `<text class="tell" x="${W0 / 2}" y="${H0 / 2 - 8}">${esc(w.shop.tell[0])}</text><text class="tell" x="${W0 / 2}" y="${H0 / 2 + 18}">${esc(w.shop.tell[1])}</text>`;
      svg.innerHTML = h; table(a);
    }
    function table(now) {
      const w = W(), dot = (v, c = '') => `<i class="${v ? 'on' : ''} ${c}"></i>`, tick = (ok) => `<svg class="i ${ok ? 'ok' : 'no'}" viewBox="0 0 24 24"><path d="${ok ? 'M5 12.500l4.500 4.500L19 7.500' : 'M7 7l10 10M17 7L7 17'}"/></svg>`;
      let h = `<tr>${Array.from({ length: task.in }, (_, k) => `<th>${w.shop.names[k]}</th>`).join('')}${task.want ? `<th class="gap" colspan="${task.out}">${w.shop.want}</th>` : ''}<th class="gap" colspan="${task.out}">${w.shop.yours}</th>${task.want ? '<th></th>' : ''}</tr>`;
      for (const r of rows(task)) { const y = answer(task, m, r).lamps, v = task.want && task.want(...r).map(Boolean), here = r.every((q, k) => q === press[k]); h += `<tr class="${here ? 'here' : ''}" data-row="${r.join('')}">${r.map((q) => `<td>${dot(q, 'b')}</td>`).join('')}${v ? v.map((q, k) => `<td class="${k ? '' : 'gap'}">${dot(q)}</td>`).join('') : ''}${y.map((q, k) => `<td class="${k ? '' : 'gap'}">${dot(q)}</td>`).join('')}${v ? `<td>${m.parts.length ? tick(v.every((q, k) => q === y[k])) : ''}</td>` : ''}</tr>`; }
      $('table').innerHTML = h; void now;
    }
    const same = (p, q) => p && q && p.in === q.in && p.out === q.out;
    // would this road bring the light back to where it came from?
    function loops(p, q) { const from = p.out || q.out, to = (p.in || q.in || '').split(':')[0], go = (id) => id === to || (id && id[0] === 'p' && Object.keys(m.roads).some((k) => k.startsWith(id + ':') && go(m.roads[k]))); return !!from && from[0] === 'p' && go(from); }
    function connect(p, q) { if (loops(p, q)) { say(W().shop.loop); return; } m.roads[p.in || q.in] = p.out || q.out; sound.moment(3); changed(); }
    function changed() { save(); draw(); check(); }
    function check() { const ok = solved(task, m); if (ok && !won) { won = true; if (!helped) { done[task.id] = 1; onDone(); } sound.right(); note = ''; } else if (!ok) won = false; text(); }
    function say(t) { note = t; text(); }
    function text() {
      const w = W(), q = w.shop.tasks[task.id], u = w.shop; $('h2').textContent = u.title; $('#shop-text h3').textContent = q[0]; $('#shop-text p').textContent = won ? q[3] : hintAt ? q[2] : q[1]; $('#shop-text .say').textContent = note; $('#shop-text .say').hidden = !note; $('#shop-side').classList.toggle('won', won);
      $('#s-hint').hidden = won || !task.want; $('#s-hint').textContent = hintAt ? u.show : w.ui.hint; $('#s-clear').textContent = u.clear; $('#s-see').hidden = !won; $('#s-see').textContent = u.see; $('#s-next').hidden = !won; $('#s-next').textContent = w.ui.next;
      $('#shop-tabs').innerHTML = TC.tasks.map((t, i) => `<button data-task="${i}" aria-pressed="${t === task}">${done[t.id] ? '<svg class="i ok" viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>' : ''}${esc(u.tasks[t.id][0])}</button>`).join('');
      $('#tray').innerHTML = task.parts.map((k) => `<button data-kind="${k}" title="${esc(w.kinds[k][1])}"><svg viewBox="0 0 46 40" aria-hidden="true"><path d="${shape(k, 23, 23, 20)}"/></svg><span>${esc(w.kinds[k][0])}</span></button>`).join('');
    }
    function open(i) {
      task = TC.tasks[i]; press = [0, 0, 0]; pickd = wait = drag = null; hintAt = 0; helped = false; note = ''; m = { parts: [], roads: {} };
      try { const s = JSON.parse(store.get('shop-' + task.id)); if (s && s.parts.every((p) => task.parts.includes(p.kind) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) m = { parts: s.parts, roads: s.roads }; } catch { /* nothing kept */ }
      won = solved(task, m); text(); if (!dialog.open) dialog.showModal(); size(); const t = $('#shop-tabs [aria-pressed="true"]'); t.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    function size() { const r = svg.getBoundingClientRect(); if (!r.width) return; W0 = r.width; H0 = r.height; S = Math.max(26, Math.min(46, W0 / 13.5, H0 / 6.4)); side = 86 + S * 0.95; svg.setAttribute('viewBox', `0 0 ${W0} ${H0}`); draw(); }
    new ResizeObserver(() => dialog.open && size()).observe(svg);

    function add(kind, x, y) {
      let n = 0; while (m.parts.some((p) => p.id === 'p' + n)) n++; if (m.parts.length >= 14) return null;
      if (x === undefined) { const spots = [[0.5, 0.5], [0.5, 0.2], [0.5, 0.8], [0, 0.32], [0, 0.72], [1, 0.32], [1, 0.72], [0.25, 0.12], [0.75, 0.9], [0.25, 0.9]], far = (q) => Math.min(9, ...m.parts.map((p) => Math.hypot((p.x - q[0]) * (W0 - 2 * side), (p.y - q[1]) * H0) / S)); [x, y] = spots.find((q) => far(q) > 1.9) || spots.reduce((p, q) => (far(q) > far(p) ? q : p)); }
      const p = { id: 'p' + n, kind, x, y }; m.parts.push(p); return p;
    }
    function away(id) { m.parts = m.parts.filter((p) => p.id !== id); for (const k in m.roads) if (k.startsWith(id + ':') || m.roads[k] === id) delete m.roads[k]; pickd = null; changed(); }

    // fingers and the mouse
    const at = (e) => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const near = (q, ok = () => true, reach = 24) => ports().filter(ok).map((p) => [p, Math.hypot(p.at[0] - q[0], p.at[1] - q[1])]).filter((p) => p[1] < reach).sort((p, r) => p[1] - r[1])[0]?.[0];
    const fits = (p) => (q) => (p.out ? q.in : q.out) && !same(p, q);
    svg.addEventListener('pointerdown', (e) => {
      if (drag) return; e.preventDefault(); sound.start(); const q = at(e), hit = e.target.closest('[data-part],[data-press],[data-away]'); try { svg.setPointerCapture(e.pointerId); } catch { /* a test finger */ } note = '';
      if (hit && hit.dataset.away !== undefined) { away(pickd); return; }
      const port = near(q, undefined, 20); if (port) {
        if (wait && fits(wait)(port)) { const p = wait; wait = null; connect(p, port); return; }
        const old = port.in && m.roads[port.in]; drag = old ? { id: e.pointerId, key: port.in, port: { out: old, at: outPort(old) }, start: q, to: q, old: port } : { id: e.pointerId, port, start: q, to: q }; pickd = null; draw(); return;
      }
      wait = null; if (hit && hit.dataset.part) { const p = m.parts.find((r) => r.id === hit.dataset.part); drag = { id: e.pointerId, part: p, start: q, off: [px(p) - q[0], py(p) - q[1]] }; } else if (hit && hit.dataset.press) { press[+hit.dataset.press] ^= 1; sound.beat(0.5); pickd = null; } else pickd = null; draw();
    });
    addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return; const q = at(e); if (Math.hypot(q[0] - drag.start[0], q[1] - drag.start[1]) > 5) drag.moved = true; if (!drag.moved) return;
      if (drag.part) { const h = S / H0; drag.part.x = Math.min(1, Math.max(0, (q[0] + drag.off[0] - side) / (W0 - 2 * side))); drag.part.y = Math.min(1 - h * 0.8, Math.max(h * 0.8, (q[1] + drag.off[1]) / H0)); drag.gone = q[1] > H0 + 26 || q[1] < -40 || q[0] < -40 || q[0] > W0 + 40; } else { const n = near(q, fits(drag.port)); drag.to = n ? n.at : q; } draw();
    });
    const drop = (e) => {
      if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (e.type === 'pointercancel') { draw(); return; }
      if (d.part) { if (d.gone) away(d.part.id); else { if (!d.moved) pickd = d.fresh || pickd === d.part.id ? null : d.part.id; else pickd = null; changed(); } return; }
      if (d.moved) { const n = near(at(e), fits(d.port)); if (d.key && (!n || n.in !== d.key)) delete m.roads[d.key]; if (n) connect(d.port, n); else changed(); } else if (d.key) { delete m.roads[d.key]; changed(); } else { wait = same(wait, d.port) ? null : d.port; draw(); }
    };
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    $('#tray').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b || drag) return; e.preventDefault(); sound.start(); const p = add(b.dataset.kind); if (!p) return; const q = at(e); drag = { id: e.pointerId, part: p, start: q, off: [0, 0], fresh: true }; wait = pickd = null; try { svg.setPointerCapture(e.pointerId); } catch { /* a test finger */ } draw(); });
    $('#tray').addEventListener('keydown', (e) => { const b = e.target.closest('button'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (add(b.dataset.kind)) changed(); $(`#tray [data-kind="${b.dataset.kind}"]`).focus(); } });
    $('table').addEventListener('click', (e) => { const r = e.target.closest('[data-row]'); if (r) { press = [...r.dataset.row].map(Number); while (press.length < 3) press.push(0); draw(); } });
    $('#shop-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(+b.dataset.task); });
    $('#s-hint').onclick = () => { if (!hintAt) { hintAt = 1; text(); return; } helped = true; m = solution(task); pickd = wait = null; changed(); };
    $('#s-clear').onclick = () => { m = { parts: [], roads: {} }; pickd = wait = null; helped = false; won = false; note = ''; changed(); };
    $('#s-next').onclick = () => open((TC.tasks.indexOf(task) + 1) % TC.tasks.length); $('#s-see').onclick = () => { dialog.close(); onSee(task); };
    dialog.querySelector('.x').onclick = () => dialog.close(); dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && pickd) { e.preventDefault(); away(pickd); } });
    return { open, redraw: () => { if (dialog.open) { text(); draw(); } }, get state() { return { task, m, press, won, helped, wait, pickd, ports: ports() }; } };
  };
})(typeof self !== 'undefined' ? self : globalThis);
