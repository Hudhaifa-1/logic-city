// Prepares the repair missions: runs every mission twice, healthy and broken, checks it, and writes the pictures to src/pictures.js.
// It also looks for good surprises: one broken building that makes a wrong picture people can see.
//   node tools/build-missions.js
const fs = require('fs'), path = require('path'), { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const TC = require('./load.js')('computer.js', 'sim.js', 'language.js', 'programs.js', 'missions.js');
const BEATS = { lamp: 14000, column: 12000, stripes: 12000, crooked: 12000, seventeen: 8000, holes: 40000, frozen: 60000, colors: 12000, tail: 240000 };

const city = TC.buildComputer(), N = city.gates.length, net = TC.netFor(city), LINE = TC.T.LINE;
const p = city.probe, worker = TC.workerBody(TC.makeSim); let last;
const say = (m) => worker({ net, ...m }, (r) => { last = r; });
say({ t: 'init', probe: { pc: p.pc, keyIn: p.keyIn, horn: p.horn, isLoad: p.isLoad, memWE: p.memWE } });

const prepare = (m) => { const made = TC.programs[m.program].make(m.options), a = TC.assemble(made.source); if (a.errors.length) throw new Error(m.id + ': ' + JSON.stringify(a.errors)); return { words: a.words, data: made.data, seed: TC.SEED }; };
function picture(m, hit, beats) {
  say({ t: 'repair' }); say({ t: 'load', ...prepare(m) }); if (hit) say({ t: 'break', ...hit });
  for (let b = 0; b < beats; b += 2000) say({ t: 'step', beats: 2000, budget: 1e9 }); return Uint8Array.from(new Uint8Array(last.buf, 2 * N + 1024, 1024));
}
// a picture as text: color, then how many lamps have it
const pack = (q) => { let s = ''; for (let i = 0; i < 1024;) { let n = 1; while (i + n < 1024 && q[i + n] === q[i] && n < 35) n++; s += q[i] + n.toString(36); i += n; } return s; };
// All buildings that give a wrong answer although everything that comes in is right.
// The memory streets are not buildings: when a building is broken, they are only wrong because of the address
function origins(m, hit, stop, limit) {
  say({ t: 'repair' }); say({ t: 'mission', ...prepare(m), hit, stop, limit }); if (last.stopped < 0) return null;
  const u = new Uint8Array(last.buf), out = u.subarray(0, N), good = u.subarray(2 * N + 2048, 3 * N + 2048), wrong = []; for (let g = 0; g < N; g++) if (out[g] !== good[g]) wrong.push(g);
  return { stop: last.stopped, wrong, first: wrong.filter((g) => (hit.kind !== 'gate' || city.gates[g].t !== LINE) && city.gates[g].in.every((i) => out[i] === good[i])) };
}

if (isMainThread) {
  const jobs = [...TC.missions.map((m, i) => ({ mission: i })), ...TC.surprises.map((s, i) => ({ surprise: i }))], out = { good: {}, bad: {}, surprises: [] };
  let open = 0, next = 0; const t0 = Date.now();
  const start = () => {
    if (next >= jobs.length) { if (!open) finish(); return; } const j = jobs[next++]; open++;
    const w = new Worker(__filename, { workerData: j }); w.on('message', (r) => { if (j.mission !== undefined) { const id = TC.missions[j.mission].id; out.good[id] = r.good; out.bad[id] = r.bad; } else out.surprises[j.surprise] = r; console.log(r.note); }); w.on('error', (e) => { console.error(e); process.exitCode = 1; }); w.on('exit', () => { open--; start(); });
  };
  const finish = () => {
    fs.writeFileSync(path.join(__dirname, '../src/pictures.js'), `// Made by tools/build-missions.js: what the big screen shows in a healthy and in a broken city, and good surprises.\n(function (root) { root.TC.pictures = ${JSON.stringify({ good: out.good, bad: out.bad })};\nroot.TC.surpriseHits = ${JSON.stringify(out.surprises.map((s) => s.hits))}; })(typeof self !== 'undefined' ? self : globalThis);\n`);
    console.log('done in', ((Date.now() - t0) / 1000).toFixed(0), 's');
  };
  for (let i = 0; i < 6; i++) start();
} else if (workerData.mission !== undefined) {
  const m = TC.missions[workerData.mission], beats = BEATS[m.id], good = picture(m, null, beats), bad = picture(m, m.hit, beats); let note = `${m.id}: ${good.filter((v, i) => v !== bad[i]).length} lamps differ`;
  if (!m.live) { const o = origins(m, m.hit, m.stop); note += `, ${o.wrong.length} wrong lights, they begin at ${o.first.map((g) => (city.gates[g].t === LINE ? 'line ' : '') + g)}`; if (m.hit.kind === 'gate' && (o.first.length !== 1 || o.first[0] !== m.hit.id)) throw new Error(m.id + ' does not begin at one building'); if (!o.wrong.length) throw new Error(m.id + ' shows nothing wrong'); }
  parentPort.postMessage({ good: pack(good), bad: pack(bad), note });
} else {
  const m = TC.surprises[workerData.surprise], beats = m.program === 'snake' ? 60000 : m.program === 'life' ? 40000 : 12000, good = picture(m, null, beats), hits = [], seen = new Set(), used = {}, end = Date.now() + 25000;
  let r = 12345 + workerData.surprise * 77; const dice = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const all = city.gates.map((g, i) => i).filter((i) => ![LINE, TC.T.KEY, TC.T.HORN].includes(city.gates[i].t)); for (let i = all.length - 1; i > 0; i--) { const j = (dice() * (i + 1)) | 0; [all[i], all[j]] = [all[j], all[i]]; }
  let tried = 0; for (const id of all) {
    if (Date.now() > end || hits.length >= 14) break; const d = city.gates[id].d; if ((used[d] || 0) >= 4) continue; tried++;
    const hit = { kind: 'gate', id }, o = origins(m, hit, undefined, 16000); if (!o || o.wrong.length < 3 || o.first.length !== 1 || o.first[0] !== id) continue;
    const q = picture(m, hit, beats), k = pack(q); if (seen.has(k) || good.filter((v, i) => v !== q[i]).length < 14 || q.filter((v) => v).length < 24) continue;
    seen.add(k); used[d] = (used[d] || 0) + 1; hits.push([id, o.stop, k]);
  }
  parentPort.postMessage({ hits: { good: pack(good), list: hits }, note: `${m.program} ${JSON.stringify(m.options).slice(0, 30)}: ${hits.length} surprises from ${tried} tries, districts ${Object.keys(used).map((d) => city.districts[d].id)}` });
}
