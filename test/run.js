// node test/run.js [names]  -  checks the gates against the plain version, one heartbeat at a time
// Give names (random, snake, fractal ...) to check only those, for example in several terminals at once.
const TC = require('../tools/load.js')('computer.js', 'sim.js', 'language.js', 'programs.js', 'missions.js', 'pictures.js', 'workshop.js');
const reference = require('./reference.js');
const c = TC.buildComputer(), p = c.probe, net = TC.netFor(c);
const bus = (sim, ids) => ids.reduce((v, g, b) => v | (sim.out[g] << b), 0);
let failed = 0;
const only = process.argv.slice(2), wanted = (id) => !only.length || only.includes(id);

function compare(name, program, data, cycles, keysAt) {
  const sim = TC.makeSim(net), seed = 0x1a2b, ref = reference(program, data, seed);
  sim.load(program, data, seed);
  const t = process.hrtime.bigint();
  for (let k = 0; k < cycles; k++) {
    if (keysAt) { const v = keysAt(k); ref.keyIn = v; for (let b = 0; b < 5; b++) sim.key(p.keyIn[b], (v >> b) & 1); sim.settle(); }
    const bad = [];
    if (bus(sim, p.pc) !== ref.pc) bad.push(`line ${bus(sim, p.pc)} / ${ref.pc}`);
    for (let r = 0; r < 8; r++) if (bus(sim, p.regs[r]) !== ref.r[r]) bad.push(`pocket ${r}: ${bus(sim, p.regs[r])} / ${ref.r[r]}`);
    if (sim.out[p.flagZ] !== ref.Z || sim.out[p.flagC] !== ref.C || sim.out[p.flagN] !== ref.N) bad.push('signs');
    if (sim.out[p.bell] !== ref.bell) bad.push('bell');
    if (bus(sim, p.dice) !== ref.dice) bad.push('dice');
    if (bus(sim, p.horn) !== ref.horn) bad.push('horn');
    if (k % 97 === 0 || k === cycles - 1) {
      for (let i = 0; i < 256; i++) if (sim.arr[1].mem[i] !== ref.ram[i]) { bad.push('memory ' + i); break; }
      for (let i = 0; i < 1024; i++) if (sim.arr[2].mem[i] !== ref.screen[i]) { bad.push('screen ' + i); break; }
    }
    if (bad.length) { console.log(`FAIL  ${name}: heartbeat ${k}: ${bad.join(', ')}`); failed++; return; }
    sim.cycle(); ref.step();
  }
  const s = Number(process.hrtime.bigint() - t) / 1e9;
  console.log(`ok    ${name}: ${cycles} heartbeats the same, longest thought ${sim.longest} moments, ${(sim.events / cycles).toFixed(0)} answers per heartbeat, ${(cycles / s / 1000).toFixed(0)}k per second with checks`);
}

// orders made of dice throws: every kind of order with every kind of number
let z = 12345;
const rnd = (n) => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return (z >>> 8) % n; };
if (wanted('random')) for (let k = 0; k < 6; k++) compare('random orders ' + (k + 1), Array.from({ length: 512 }, () => rnd(65536)), Array.from({ length: 256 }, () => rnd(256)), 20000, (t) => (t % 50 ? (t >> 6) & 31 : rnd(32)) | 0);
for (const id of Object.keys(TC.programs).filter(wanted)) {
  const made = TC.programs[id].make({});
  const a = TC.assemble(made.source);
  if (a.errors.length) { console.log('FAIL ', id, a.errors.slice(0, 5)); failed++; continue; }
  compare(`${id} (${a.words.length} orders)`, a.words, made.data, 60000, id === 'snake' || id === 'bricks' ? (t) => (t % 30000 > 26000 ? 1 << ((t / 30000 | 0) % 4) : 0) : null);
}

// the repair missions: every wrong light must come from the one building that is broken
if (wanted('missions')) {
  const N = c.gates.length, worker = TC.workerBody(TC.makeSim), LINE = TC.T.LINE; let last; const say = (m) => worker({ net, ...m }, (r) => { last = r; });
  say({ t: 'init', probe: { pc: p.pc, keyIn: p.keyIn, horn: p.horn, isLoad: p.isLoad, memWE: p.memWE } });
  const all = [...TC.missions.filter((m) => !m.live), ...TC.surprises.flatMap((s, i) => TC.surpriseHits[i].list.map(([id, stop]) => ({ ...s, id: `surprise ${i}`, hit: { kind: 'gate', id }, stop })))]; let good = 0;
  for (const m of all) {
    const made = TC.programs[m.program].make(m.options); say({ t: 'mission', words: TC.assemble(made.source).words, data: made.data, seed: TC.SEED, hit: m.hit, stop: m.stop });
    const u = new Uint8Array(last.buf), out = u.subarray(0, N), healthy = u.subarray(2 * N + 2048, 3 * N + 2048), wrong = []; for (let g = 0; g < N; g++) if (out[g] !== healthy[g]) wrong.push(g);
    const first = wrong.filter((g) => c.gates[g].t !== LINE && c.gates[g].in.every((i) => out[i] === healthy[i]));
    if (!wrong.length || (m.hit.kind === 'gate' ? first.length !== 1 || first[0] !== m.hit.id : first.length)) { console.log(`FAIL  mission ${m.id}, building ${m.hit.id}: begins at ${first}`); failed++; } else good++;
  }
  console.log(`ok    ${good} of ${all.length} missions and surprises begin at the broken building`);
}
// the workshop: every task has a solution, and an empty board solves none
if (wanted('workshop')) { const L = TC.workshopLogic; for (const t of TC.tasks.filter((q) => q.want)) { const ok = L.solved(t, L.solution(t)) && !L.solved(t, { parts: [], roads: {} }); console.log(ok ? 'ok   ' : 'FAIL ', 'workshop', t.id); if (!ok) failed++; } }
console.log(failed ? failed + ' failed' : 'all the same');
process.exit(failed ? 1 : 0);
