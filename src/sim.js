// Runs the city. Every gate takes one moment to answer, so a change travels from house to house like a wave.
// This one function is also sent, as text, to a background worker: it must not use anything from outside.
(function (root) {
  function makeSim(net) {
    const { type, inputs, arrays } = net, n = type.length;
    const NOT = 1, AND = 2, OR = 3, XOR = 4, MUX = 5, KEEP = 6, HORN = 8;
    const out = new Uint8Array(n), cnt = new Uint8Array(n), base = new Int32Array(n), dead = new Uint8Array(n), mark = new Uint8Array(n);
    const flips = new Uint32Array(n);

    // the answer of a gate depends only on how many of its inputs are on (for a switch: which ones)
    const lut = [], seen = new Map();
    const table = (t, k) => {
      const key = t * 16 + k;
      if (!seen.has(key)) {
        seen.set(key, lut.length);
        for (let c = 0; c < 16; c++) lut.push(+(t === NOT ? !c : t === AND ? c === k : t === OR || t === HORN ? c > 0 : t === XOR ? c & 1 : t === MUX ? (c & 4 ? c & 2 : c & 1) > 0 : 0));
      }
      return seen.get(key);
    };
    const targets = Array.from({ length: n }, () => []), keeps = [];
    for (let g = 0; g < n; g++) {
      base[g] = table(type[g], inputs[g].length);
      if (type[g] === KEEP) { keeps.push(g); continue; }
      inputs[g].forEach((s, k) => targets[s].push(g, type[g] === MUX ? [4, 1, 2][k] : 1));
    }
    const LUT = Uint8Array.from(lut);
    const arr = arrays.map((a) => {
      const cells = a.nr * a.nc;
      return { ...a, mem: new Uint16Array(cells), mask: new Uint16Array(cells).fill(0xffff), row: 0, col: 0, dirty: false, touched: 0 };
    });
    arr.forEach((a, i) => {
      a.rows.forEach((s, k) => targets[s].push(n + i * 2, k));
      a.cols.forEach((s, k) => targets[s].push(n + i * 2 + 1, k));
    });
    const start = new Int32Array(n + 1), flat = [];
    targets.forEach((t, g) => { flat.push(...t); start[g + 1] = flat.length; });
    const TO = Int32Array.from(flat);
    const kD = Int32Array.from(keeps, (g) => inputs[g][0]), kE = Int32Array.from(keeps, (g) => (inputs[g].length > 1 ? inputs[g][1] : -1)), kG = Int32Array.from(keeps);

    let changed = new Int32Array(n * 2), nChanged = 0, next = new Int32Array(n * 2), nNext = 0;
    const dirty = new Int32Array(n + 8);
    const S = { out, flips, arr, dead, cycles: 0, moment: 0, longest: 0, events: 0 };

    const set = (g, v) => { if (dead[g]) v = 0; if (out[g] !== v) { out[g] = v; flips[g]++; changed[nChanged++] = g; } };

    function readArray(a) {
      let v = 0;
      for (let r = a.row; r; r &= r - 1) {
        const y = (31 - Math.clz32(r & -r)) * a.nc;
        for (let c = a.col; c; c &= c - 1) { const i = y + 31 - Math.clz32(c & -c); v |= a.mem[i] & a.mask[i]; }
      }
      return v;
    }

    // one moment: everybody looks at the roads, then everybody answers at once
    function moment() {
      let nd = 0;
      for (let i = 0; i < nChanged; i++) {
        const g = changed[i], on = out[g];
        for (let k = start[g], e = start[g + 1]; k < e; k += 2) {
          const t = TO[k], w = TO[k + 1];
          if (t < n) {
            cnt[t] += on ? w : -w;
            if (!mark[t]) { mark[t] = 1; dirty[nd++] = t; }
          } else {
            const a = arr[(t - n) >> 1];
            if ((t - n) & 1) a.col = on ? a.col | (1 << w) : a.col & ~(1 << w); else a.row = on ? a.row | (1 << w) : a.row & ~(1 << w);
            a.dirty = true;
          }
        }
      }
      S.events += nd;
      nNext = 0;
      for (let i = 0; i < nd; i++) {
        const t = dirty[i], v = dead[t] ? 0 : LUT[base[t] + cnt[t]];
        mark[t] = 0;
        if (out[t] !== v) { out[t] = v; flips[t]++; next[nNext++] = t; }
      }
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        if (!a.dirty) continue;
        a.dirty = false;
        const v = readArray(a);
        for (let b = 0; b < a.bits; b++) { const g = a.outs[b], bit = dead[g] ? 0 : (v >> b) & 1; if (out[g] !== bit) { out[g] = bit; flips[g]++; next[nNext++] = g; } }
      }
      const s = changed; changed = next; next = s; nChanged = nNext;
      S.moment++;
      return nChanged;
    }

    // the heart beats: every keeper takes its new value at the same time
    const takes = new Int32Array(keeps.length * 2);
    function beat() {
      let nt = 0;
      for (let i = 0; i < kG.length; i++) {
        const e = kE[i];
        if (e >= 0 && !out[e]) continue;
        const g = kG[i], v = dead[g] ? 0 : out[kD[i]];
        if (v !== out[g]) { takes[nt++] = g; takes[nt++] = v; }
      }
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        if (!a.data || !out[a.we]) continue;
        let v = 0;
        for (let b = 0; b < a.bits; b++) v |= out[a.data[b]] << b;
        for (let r = a.row; r; r &= r - 1) {
          const y = (31 - Math.clz32(r & -r)) * a.nc;
          for (let c = a.col; c; c &= c - 1) { const k = y + 31 - Math.clz32(c & -c); if (a.mem[k] !== v) { a.mem[k] = v; a.touched++; } }
        }
        a.dirty = true;
      }
      for (let i = 0; i < nt; i += 2) set(takes[i], takes[i + 1]);
      S.cycles++; S.moment = 0;
    }

    const waiting = () => nChanged > 0 || arr.some((a) => a.dirty);
    function settle(limit = 400) {
      let k = 0;
      while ((nChanged || arr[0].dirty || arr[1].dirty || arr[2].dirty) && k < limit) { moment(); k++; }
      if (k > S.longest) S.longest = k;
      return k;
    }
    function cycle() { beat(); return settle(); }

    // work out every light again from nothing
    function rebuild() {
      cnt.fill(0); nChanged = 0;
      for (const a of arr) { a.row = 0; a.col = 0; a.dirty = true; }
      const isKeep = new Uint8Array(n); kG.forEach((g) => { isKeep[g] = 1; });
      for (let g = 0; g < n; g++) if (!isKeep[g] && type[g]) out[g] = 0;
      for (let g = 0; g < n; g++) if (dead[g]) out[g] = 0;
      for (let g = 0; g < n; g++) if (out[g]) changed[nChanged++] = g;
      // gates that answer yes to nothing, like NOT, have to be asked once
      moment();
      for (let g = 0; g < n; g++) if (!isKeep[g] && type[g] && type[g] !== 7) { const v = dead[g] ? 0 : LUT[base[g] + cnt[g]]; if (out[g] !== v) { out[g] = v; changed[nChanged++] = g; } }
      settle();
    }

    function load(program, data, seed) {
      out.fill(0); flips.fill(0);
      arr[0].mem.fill(0); arr[0].mem.set(program);
      arr[1].mem.fill(0); if (data) arr[1].mem.set(data);
      arr[2].mem.fill(0);
      if (seed) net.dice.forEach((g, b) => { if (!dead[g]) out[g] = (seed >> b) & 1; });
      S.cycles = 0; S.longest = 0;
      rebuild();
    }

    function kill(g, on) {
      dead[g] = on ? 1 : 0;
      if (type[g] === KEEP) { if (on) set(g, 0); return; }
      if (type[g] === 7) { arr.forEach((a) => { a.dirty = true; }); return; }
      if (type[g] === 0) { set(g, 0); return; }
      set(g, LUT[base[g] + cnt[g]]);
    }
    // a part of a big block: which = 0 library, 1 memory, 2 screen; bits = which of its lights are lost
    function killCell(which, i, bits, on) { const a = arr[which]; if (on) a.mask[i] &= ~bits; else a.mask[i] |= bits; a.dirty = true; }
    const key = (g, v) => set(g, v ? 1 : 0);
    // become an exact copy of another city, but without its damage
    function copy(o) {
      out.set(o.out);
      arr.forEach((a, i) => a.mem.set(o.arr[i].mem));
      S.cycles = o.cycles; rebuild();
    }

    return Object.assign(S, { moment1: moment, beat, settle, cycle, load, kill, killCell, key, copy, waiting, rebuild, changedNow: () => changed.subarray(0, nChanged) });
  }

  // the background worker around it. The page asks for some work, the worker answers with the state of every light
  function workerBody(makeSim) {
    let sim = null, twin = null, N = 0, probe = null, mistake = -1, hurt = 0;
    const heatRom = new Float32Array(512), heatRam = new Float32Array(256);
    const bus = (o, ids) => { let v = 0; for (let b = 0; b < ids.length; b++) v |= o[ids[b]] << b; return v; };
    const differs = () => { if (bus(sim.out, probe.pc) !== bus(twin.out, probe.pc)) return true; for (const k of [1, 2]) { const a = sim.arr[k].mem, b = twin.arr[k].mem; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true; } return false; };
    const count = () => {
      const o = sim.out, a = sim.arr[0]; if (a.row && a.col) heatRom[(31 - Math.clz32(a.row & -a.row)) * 32 + 31 - Math.clz32(a.col & -a.col)]++;
      if (o[probe.isLoad] || o[probe.memWE]) { const m = sim.arr[1]; if (m.row && m.col) heatRam[(31 - Math.clz32(m.row & -m.row)) * 16 + 31 - Math.clz32(m.col & -m.col)]++; }
    };
    const heal = () => { for (let g = 0; g < N; g++) if (sim.dead[g]) sim.kill(g, false); for (const a of sim.arr) { a.mask.fill(0xffff); a.dirty = true; } };
    const hurtOne = (m) => { if (m.kind === 'gate') sim.kill(m.id, true); else sim.killCell(m.kind === 'tower' ? 0 : m.kind === 'house' ? 1 : 2, m.id, m.kind === 'house' ? 1 << m.bit : 0xffff, true); };
    // a repair mission: stop the city just before the broken building spoils something that is remembered.
    // At that moment, the wrong lights form one path, and it begins at the broken building
    const mission = (m) => {
      const keeps = []; m.net.type.forEach((t, g) => { if (t === 6) keeps.push(g); });
      const spoiled = () => { for (const g of keeps) if (sim.out[g] !== twin.out[g]) return true; for (const k of [1, 2]) { const a = sim.arr[k].mem, b = twin.arr[k].mem; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true; } return false; };
      const begin = () => { heal(); sim.load(m.words, m.data, m.seed); twin = makeSim(m.net); twin.load(m.words, m.data, m.seed); hurtOne(m.hit); sim.settle(); };
      if (m.stop !== undefined) { // the moment is known: until then nothing is different, so one city is enough
        heal(); sim.load(m.words, m.data, m.seed); sim.settle(); for (let i = 0; i < m.stop; i++) sim.cycle(); sim.settle(); twin = makeSim(m.net); twin.copy(sim); hurtOne(m.hit); sim.settle();
        mistake = m.stop + 1; hurt = m.stop; sim.flips.fill(0); return m.stop;
      }
      begin(); let k = 0; const end = performance.now() + 1500;
      while (!spoiled()) { if (k >= m.limit || performance.now() > end) { heal(); twin = null; mistake = -1; return -1; } sim.cycle(); twin.cycle(); k++; }
      const stop = m.hit.kind === 'gate' && m.net.type[m.hit.id] === 6 ? k : k - 1; begin(); for (let i = 0; i < stop; i++) { sim.cycle(); twin.cycle(); }
      mistake = stop + 1; hurt = stop; sim.flips.fill(0); return stop;
    };
    return (m, reply) => {
      let stopped;
      switch (m.t) {
        case 'init': sim = makeSim(m.net); N = m.net.type.length; probe = m.probe; m.back = null; break;
        case 'load': sim.load(m.words, m.data, m.seed); if (twin) { twin.copy(sim); mistake = -1; hurt = 0; } heatRom.fill(0); heatRam.fill(0); break;
        case 'key': sim.key(probe.keyIn[m.i], m.v); if (twin) twin.key(probe.keyIn[m.i], m.v); break;
        case 'break':
          if (!twin) { sim.settle(); twin = makeSim(m.net); twin.copy(sim); mistake = -1; hurt = 0; }
          hurtOne(m); break;
        case 'mend': for (let g = 0; g < N; g++) if (sim.dead[g]) { sim.kill(g, false); if (twin && m.net.type[g] === 6) sim.key(g, twin.out[g]); } for (const a of sim.arr) { a.mask.fill(0xffff); a.dirty = true; } break;
        case 'repair':
          heal(); twin = null; mistake = -1; break;
        case 'mission': stopped = mission(m); // then answer like after any other step
        // falls through
        case 'step': {
          const end = performance.now() + (m.budget || 13), o = sim.out; let beats = 0;
          sim.flips.fill(0);
          if (m.beats) {
            sim.settle(); if (twin) twin.settle();
            while (beats < m.beats) {
              sim.cycle(); beats++; count();
              if (twin && mistake < 0) { twin.cycle(); hurt++; if (bus(o, probe.pc) !== bus(twin.out, probe.pc)) mistake = hurt; }
              if (m.until !== undefined && bus(o, probe.pc) === m.until) break;
              if (!(beats & 31) && performance.now() > end) break;
            }
            if (twin && mistake < 0 && differs()) mistake = hurt;
          } else {
            let k = m.moments || 0;
            if (m.beat) { sim.settle(); if (twin && mistake < 0) { twin.settle(); twin.cycle(); hurt++; } sim.beat(); beats = 1; k--; }
            while (k-- > 0 && sim.waiting()) sim.moment1();
            if (twin && mistake < 0 && !sim.waiting() && differs()) mistake = hurt;
          }
          const buf = m.buf || new ArrayBuffer(N * 3 + 512 + 256 + 256 + 1024), u = new Uint8Array(buf); let p = 0;
          u.set(o, p); p += N;
          for (let g = 0; g < N; g++) { const f = sim.flips[g]; u[p + g] = beats && m.beats ? Math.min(255, (f / beats) * 170) : Math.min(255, f); } p += N;
          if (m.beats) { for (let i = 0; i < 512; i++) { u[p + i] = Math.min(255, Math.sqrt(heatRom[i] / beats) * 420); heatRom[i] = 0; } }
          else { u.fill(0, p, p + 512); const a = sim.arr[0]; for (let r = 0; r < 16; r++) if ((a.row >> r) & 1) for (let c = 0; c < 32; c++) if ((a.col >>> c) & 1) u[p + r * 32 + c] = 255; }
          p += 512; { const a = sim.arr[1]; for (let i = 0; i < 256; i++) u[p + i] = a.mem[i] & a.mask[i]; } p += 256;
          if (m.beats) { for (let i = 0; i < 256; i++) { u[p + i] = Math.min(255, Math.sqrt(heatRam[i] / beats) * 500); heatRam[i] = 0; } }
          else { u.fill(0, p, p + 256); if (o[probe.isLoad] || o[probe.memWE]) { const a = sim.arr[1]; for (let r = 0; r < 16; r++) if ((a.row >> r) & 1) for (let c = 0; c < 16; c++) if ((a.col >> c) & 1) u[p + r * 16 + c] = 255; } }
          p += 256; { const a = sim.arr[2]; for (let i = 0; i < 1024; i++) u[p + i] = a.mem[i] & a.mask[i]; } if (twin && !m.beats) u.set(twin.out, p + 1024); // what a healthy city would say
          reply({ t: 'state', buf, beats, cycles: sim.cycles, pc: bus(o, probe.pc), moment: sim.moment, waiting: sim.waiting(), horn: bus(o, probe.horn), mistake, twin: !!twin, stopped, tag: m.tag }, [buf]);
          return;
        }
      }
    };
  }

  // the small part of the plans that the simulation needs
  function netFor(c) {
    return {
      type: c.gates.map((g) => g.t), inputs: c.gates.map((g) => g.in), dice: c.probe.dice,
      arrays: c.arrays.map(({ rows, cols, outs, data, we, bits, nr, nc }) => ({ rows, cols, outs, data, we, bits, nr, nc })),
    };
  }
  root.TC = root.TC || {};
  root.TC.makeSim = makeSim;
  root.TC.workerBody = workerBody;
  root.TC.startWorker = (city, onState) => {
    const p = city.probe, net = netFor(city), init = { t: 'init', net, probe: { pc: p.pc, keyIn: p.keyIn, horn: p.horn, isLoad: p.isLoad, memWE: p.memWE } };
    let send;
    try {
      const code = `const makeSim=${makeSim};const handle=(${workerBody})(makeSim);onmessage=(e)=>handle(e.data,(m,t)=>postMessage(m,t));`;
      const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); w.onmessage = (e) => onState(e.data); w.onerror = (e) => console.error('worker', e.message);
      send = (m, t) => w.postMessage(m, t || []);
    } catch (e) { // some browsers do not allow it for files: then the page does the work itself
      const handle = workerBody(makeSim); send = (m) => setTimeout(() => handle({ budget: 6, ...m }, onState), 0);
    }
    send(init);
    return (m, t) => send(m.t === 'break' || m.t === 'mission' || m.t === 'mend' ? { ...m, net } : m, t);
  };
  root.TC.netFor = netFor;
})(typeof self !== 'undefined' ? self : globalThis);
