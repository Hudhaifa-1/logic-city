// The computer itself: every gate, where it stands in the city, and what feeds it.
// Nothing here knows about drawing. `sim.js` runs this list of parts, `tools/build-roads.js` connects them with roads.
(function (root) {
  const T = { KEY: 0, NOT: 1, AND: 2, OR: 3, XOR: 4, MUX: 5, KEEP: 6, LINE: 7, HORN: 8 };

  // Positions are in blocks. x grows to the east, z grows to the south, towards the viewer.
  const COLS = 72, ROWS = 50;

  function build() {
    const gates = [], districts = [];
    let D = null;
    const district = (id, x, z, w, h) => { D = { id, x, z, w, h, index: districts.length }; districts.push(D); return D; };
    const g = (t, inputs, x, z, name) => { gates.push({ t, in: inputs, d: D.index, x: D.x + x, z: D.z + z, name: name || '' }); return gates.length - 1; };
    const NOT = (a, x, z, n) => g(T.NOT, [a], x, z, n);
    const AND = (a, x, z, n) => g(T.AND, a, x, z, n);
    const OR = (a, x, z, n) => g(T.OR, a, x, z, n);
    const XOR = (a, x, z, n) => g(T.XOR, a, x, z, n);
    const MUX = (s, a, b, x, z, n) => g(T.MUX, [s, a, b], x, z, n); // s off: a, s on: b
    const KEEP = (x, z, n) => g(T.KEEP, [], x, z, n);               // inputs come later: value, and when to take it
    const feed = (keep, value, when) => { gates[keep].in = when === undefined ? [value] : [value, when]; };
    // the lines that come out of a big block of memory. `x` is the place on its southern edge
    const LINE = (x, z, n) => g(T.LINE, [], x, z, n);
    const range = (n) => [...Array(n).keys()];

    // ---------------------------------------------------------------- the three big blocks: library, memory, screen
    const rom = { id: 'rom', x: 1, z: 1, w: 21, h: 13, rows: [], cols: [], outs: [], bits: 16, nr: 16, nc: 32 };
    const ram = { id: 'ram', x: 50, z: 1, w: 21, h: 13, rows: [], cols: [], outs: [], data: [], we: -1, bits: 8, nr: 16, nc: 16 };
    const screen = { id: 'screen', x: 28, z: 1, w: 16, h: 1, rows: [], cols: [], outs: [], data: [], we: -1, bits: 3, nr: 32, nc: 32 };

    district('library', 1, 1, 21, 13);
    const I = range(16).map((b) => LINE(-0.5 + (2 * b + 1) * 21 / 32, 12.5, 'order ' + b));
    district('memory', 50, 1, 21, 13);
    const M = range(8).map((b) => LINE(-0.5 + (2 * b + 1) * 21 / 16, 12.5, 'read ' + b));
    district('screen', 28, 1, 16, 7);
    const P = range(3).map((b) => LINE(-0.35 + b * 0.1, 0.5, 'pixel ' + b));

    const imm = I.slice(0, 8), rt = I.slice(3, 6), rs = I.slice(6, 9), rd = I.slice(9, 12), fn = I.slice(0, 3);

    // ---------------------------------------------------------------- the translator: which order is this?
    district('translator', 13, 20, 8, 10);
    const nop = range(4).map((b) => NOT(I[12 + b], 0, 1 + b * 2, 'not'));
    const pick = (n, k) => (n >> k) & 1;
    const op = range(16).map((n) => n && AND(range(4).map((b) => (pick(n, b) ? I[12 + b] : nop[b])), 1 + (n & 1), n >> 1, 'order ' + n));
    const [, ALU, LDI, ADDI, CMPI, CMP, ANDI, MUL, LD, ST, LDA, STA, IN, OUT, JUMP, CALL] = op;
    const nfn2 = NOT(fn[2], 3, 0);
    const aluSub = AND([ALU, fn[0], nfn2], 4, 0, 'subtract');
    const sub = OR([aluSub, CMPI, CMP], 5, 0, 'subtract');
    const useCarry = AND([ALU, fn[1], nfn2], 4, 1, 'with carry');
    const aluLogic = AND([ALU, fn[2]], 3, 1);
    const logic = OR([aluLogic, ANDI], 5, 1, 'logic');
    const s0 = AND([ALU, fn[0]], 3, 2), s1 = AND([ALU, fn[1]], 4, 2);
    const shr = AND([logic, s0, s1], 6, 1, 'half');
    const useImm = OR([ADDI, CMPI, ANDI], 3, 3, 'use the number');
    const useRs = OR([ALU, CMP, MUL, LD, ST], 4, 3);
    const useRdB = OR([ST, STA, OUT], 5, 3);
    const isAbs = OR([LDA, STA], 3, 4);
    const memWE = OR([ST, STA], 4, 4, 'write to memory');
    const isLoad = OR([LD, LDA], 5, 4, 'read from memory');
    const flagsWE = OR([ALU, ADDI, CMPI, CMP, ANDI], 3, 5, 'keep the signs');
    const nlogic = NOT(logic, 6, 2);
    const cOk = OR([nlogic, shr], 7, 1);
    const cWE = AND([flagsWE, cOk], 7, 2);
    const regWE = OR([ALU, LDI, ADDI, ANDI, MUL, isLoad, IN], 6, 4, 'write to a pocket');
    const nI9 = NOT(rd[0], 3, 7);
    const ret = AND([CALL, rd[0]], 4, 7, 'go back'), call = AND([CALL, nI9], 4, 6, 'visit');

    // ---------------------------------------------------------------- the pockets: 8 numbers the city keeps at hand
    district('pockets', 1, 33, 22, 12);
    const wb = []; // filled in by the sorting office below
    const aSel = range(3).map((b) => MUX(useRs, rd[b], rs[b], 9 + b, 1, 'pocket A'));
    const bSel = range(3).map((b) => MUX(useRdB, rt[b], rd[b], 16 + b, 1, 'pocket B'));
    const nrd = range(3).map((b) => NOT(rd[b], 1 + b * 2, 0));
    const we = range(8).map((r) => AND([regWE, ...range(3).map((b) => (pick(r, b) ? rd[b] : nrd[b]))], r, 1, 'open pocket ' + r));
    const regs = range(8).map((r) => range(8).map((b) => KEEP(r, 3 + b, `pocket ${r}, bit ${b}`)));
    const readPort = (sel, x0) => range(8).map((b) => {
      const l1 = range(4).map((k) => MUX(sel[0], regs[k * 2][b], regs[k * 2 + 1][b], x0 + k, 3 + b));
      const l2 = range(2).map((k) => MUX(sel[1], l1[k * 2], l1[k * 2 + 1], x0 + 4 + k, 3 + b));
      return MUX(sel[2], l2[0], l2[1], x0 + 6, 3 + b, 'pocket out ' + b);
    });
    const A = readPort(aSel, 8), B = readPort(bSel, 15);

    // ---------------------------------------------------------------- the calculator
    district('calculator', 26, 32, 14, 13);
    const flagC = KEEP(12, 1, 'carry sign'), flagZ = KEEP(9, 0, 'same sign'), flagN = KEEP(13, 2, 'minus sign');
    const cin = MUX(useCarry, sub, flagC, 5, 1, 'first carry');
    const ns0 = NOT(s0, 10, 1);
    const R = [];
    let c = cin;
    for (const b of range(8)) {
      const z = 4 + b;
      const y = MUX(useImm, B[b], imm[b], 0, z), ys = XOR([y, sub], 1, z);
      const p = XOR([A[b], ys], 2, z), s = XOR([p, c], 3, z, 'sum ' + b);
      const q = AND([A[b], ys], 4, z), t = AND([p, c], 5, z);
      c = OR([q, t], 6, z, 'carry ' + b);
      const a = AND([A[b], y], 7, z), o = OR([A[b], y], 8, z), x = XOR([A[b], y], 9, z);
      const l0 = MUX(s0, a, o, 10, z), l1 = b < 7 ? MUX(s0, x, A[b + 1], 11, z) : AND([x, ns0], 11, z);
      const l = MUX(s1, l0, l1, 12, z);
      R.push(MUX(logic, s, l, 13, z, 'result ' + b));
    }
    const lo = OR(R.slice(0, 4), 6, 0), hi = OR(R.slice(4), 6, 1), some = OR([lo, hi], 7, 0), zero = NOT(some, 8, 0, 'is it zero?');
    feed(flagZ, zero, flagsWE);
    feed(flagN, R[7], flagsWE);
    feed(flagC, MUX(logic, c, A[0], 11, 1, 'last carry'), cWE);

    // ---------------------------------------------------------------- the multiplier: 64 small sums in a grid
    district('multiplier', 47, 30, 24, 18);
    const ga = range(8).map((b) => AND([A[b], MUL], 1 + b * 3, 0, 'gate A' + b));
    const gb = range(8).map((b) => AND([B[b], MUL], -1, 2 + b * 2, 'gate B' + b));
    const product = [];
    let row = null, top = null;
    for (const i of range(8)) {
      const next = []; let carry = null;
      for (const j of range(8)) {
        const x = j * 3, z = 1 + i * 2;
        const pp = AND([ga[j], gb[i]], x, z);
        if (!row) { next.push(pp); continue; }
        const a = j < 7 ? row[j + 1] : top;
        if (a === null) { // the end of the first line has nothing to add from above
          next.push(XOR([pp, carry], x + 2, z)); carry = AND([pp, carry], x + 1, z + 1); continue;
        }
        const p = XOR([a, pp], x + 1, z), q = AND([a, pp], x, z + 1);
        if (carry === null) { next.push(p); carry = q; continue; }
        next.push(XOR([p, carry], x + 2, z));
        const t = AND([p, carry], x + 1, z + 1);
        carry = OR([q, t], x + 2, z + 1);
      }
      row = next; top = carry; product.push(row[0]);
    }
    for (const j of range(7)) product.push(row[j + 1]);
    product.push(top);
    const mul = range(8).map((b) => MUX(fn[0], product[b], product[b + 8], 1 + b * 3, 17, 'product ' + b));

    // ---------------------------------------------------------------- the harbour: keys, dice, bell and horn
    district('keys', 24, 19, 7, 9);
    const keyIn = range(5).map((b) => g(T.KEY, [], 0, 1 + b, ['up', 'right', 'down', 'left', 'button'][b]));
    const keys = keyIn.map((k, b) => { const id = KEEP(1, 1 + b, 'key ' + b); feed(id, k); return id; });

    district('dice', 41, 24, 5, 4);
    const dice = range(16).map((b) => KEEP(b < 8 ? b % 4 : 3 - (b % 4), b >> 2, 'dice ' + b));
    const dx = XOR([dice[15], dice[13], dice[12], dice[10]], 4, 3), dn = NOT(dx, 4, 1);
    dice.forEach((k, b) => feed(k, b ? dice[b - 1] : dn));

    const portN = []; // which door does an order want? used by the screen, the bell and the horn
    district('bell', 41, 17, 6, 5);
    const count = range(10).map((b) => KEEP(b % 5, b < 5 ? 0 : 2, 'count ' + b));
    let run = count[0];
    feed(count[0], NOT(count[0], 0, 1));
    for (const b of range(9)) {
      const k = b + 1, x = k % 5, z = k < 5 ? 1 : 3;
      feed(count[k], XOR([count[k], run], x, z));
      run = AND([count[k], run], b < 4 ? 1 + b : b - 4, b < 4 ? 4 : 5, 'chain');
    }
    const bell = KEEP(5, 1, 'the bell');

    // ---------------------------------------------------------------- the screen office: column, line, color
    district('painter', 27, 8, 18, 7);
    range(3).forEach((b) => portN.push(NOT(I[b], 0, 1 + b)));
    const port = (n, x, z, name) => AND([OUT, ...range(3).map((b) => (pick(n, b) ? I[b] : portN[b]))], x, z, name);
    const outX = port(0, 0, 4, 'set column'), outY = port(1, 0, 5, 'set line'), outC = port(2, 0, 0, 'paint'), outBell = port(3, 17, 4, 'calm the bell'), outHorn = port(4, 17, 5, 'sound');
    const X = range(5).map((b) => { const k = KEEP(2 + b * 3, 6, 'column ' + b); feed(k, B[b], outX); return k; });
    const Y = range(5).map((b) => { const k = KEEP(3 + b * 3, 6, 'line ' + b); feed(k, B[b], outY); return k; });
    const nX = X.map((k, b) => NOT(k, 2 + b * 3, 5)), nY = Y.map((k, b) => NOT(k, 3 + b * 3, 5));
    const decode = (v, nv, n, bits) => range(bits).map((b) => (pick(n, b) ? v[b] : nv[b]));
    screen.cols = range(32).map((n) => AND(decode(X, nX, n, 5), 1 + (n >> 1), n & 1 ? 0 : 1, 'column ' + n));
    screen.rows = range(32).map((n) => AND(decode(Y, nY, n, 5), 1 + (n >> 1), n & 1 ? 2 : 3, 'line ' + n));
    screen.data = [B[0], B[1], B[2]]; screen.we = outC; screen.outs = P;

    // back to the bell and the horn, now that their doors exist
    D = districts.find((d) => d.id === 'bell');
    const calm = NOT(outBell, 5, 2), stay = AND([bell, calm], 5, 4);
    feed(bell, OR([run, stay], 5, 3));
    district('horn', 41, 30, 4, 4);
    const horn = range(8).map((b) => { const k = KEEP(b & 1, b >> 1, 'note ' + b); feed(k, B[b], outHorn); return k; });
    const hornGate = g(T.HORN, horn, 3, 1.5, 'the horn');

    // what the city hears: one of keys, dice, pixel, bell
    D = districts.find((d) => d.id === 'keys');
    const nI0 = NOT(I[0], 2, 0), nI1 = NOT(I[1], 3, 0);
    const door = range(4).map((n) => AND([pick(n, 0) ? I[0] : nI0, pick(n, 1) ? I[1] : nI1], 2 + n, 1, ['hear keys', 'hear dice', 'see pixel', 'hear bell'][n]));
    const heard = range(8).map((b) => {
      const parts = [];
      if (b < 5) parts.push(AND([keys[b], door[0]], 2, 2 + b));
      parts.push(AND([dice[[3, 9, 6, 14, 1, 11, 4, 12][b]], door[1]], b < 5 ? 3 : b - 1, b < 5 ? 2 + b : 7));
      if (b < 3) parts.push(AND([P[b], door[2]], 4, 2 + b));
      if (b === 0) parts.push(AND([bell, door[3]], 5, 2));
      return parts.length > 1 ? OR(parts, b < 3 ? 6 : 5, 2 + b, 'heard ' + b) : parts[0];
    });

    // ---------------------------------------------------------------- the sorting office: which answer goes home?
    district('sorting', 42, 36, 4, 9);
    for (const b of range(8)) {
      const z = b;
      const w1 = MUX(LDI, R[b], imm[b], 0, z), w2 = MUX(isLoad, w1, M[b], 1, z), w3 = MUX(IN, w2, heard[b], 2, z);
      wb.push(MUX(MUL, w3, mul[b], 3, z, 'answer ' + b));
    }
    regs.forEach((r, n) => r.forEach((k, b) => feed(k, wb[b], we[n])));

    // ---------------------------------------------------------------- the counter: which line of the program is next?
    district('counter', 2, 19, 8, 12);
    const pc = range(9).map((b) => KEEP(0, 1 + b, 'line ' + b)), link = range(9).map((b) => KEEP(5, 1 + b, 'way back ' + b));
    const nCond0 = NOT(rd[1], 3, 0), nCond1 = NOT(rd[2], 4, 0);
    const always = AND([nCond0, nCond1], 5, 0), ifZ = AND([rd[1], nCond1, flagZ], 6, 0), ifC = AND([nCond0, rd[2], flagC], 6, 1), ifN = AND([rd[1], rd[2], flagN], 6, 2);
    const cond = OR([always, ifZ, ifC, ifN], 7, 1), cond2 = XOR([cond, rd[0]], 7, 2), take = AND([JUMP, cond2], 7, 3, 'jump');
    const go = OR([take, call], 7, 4, 'jump or visit');
    let cc = pc[0];
    range(9).forEach((b) => {
      let inc;
      if (!b) inc = NOT(pc[0], 1, 1);
      else {
        inc = XOR([pc[b], cc], 1, 1 + b, 'next ' + b);
        if (b < 8) cc = AND([pc[b], cc], 2, 1 + b, 'chain');
      }
      const n1 = MUX(go, inc, I[b], 3, 1 + b), n2 = MUX(ret, n1, link[b], 4, 1 + b);
      feed(pc[b], n2);
      feed(link[b], inc, call);
    });

    // ---------------------------------------------------------------- the library keepers: find the right line
    district('shelves', 2, 15, 20, 3);
    const npc = pc.map((k, b) => NOT(k, b < 5 ? b * 4 : 19, b < 5 ? 2 : 0));
    // four of these would share one place, so the last ones move
    npc.slice(5).forEach((id, k) => { gates[id].x = D.x + 17 + k; gates[id].z = D.z + 2; });
    rom.cols = range(32).map((n) => AND(decode(pc, npc, n, 5), n >> 1, n & 1, 'shelf ' + n));
    district('floors', 22, 1, 3, 13);
    rom.rows = range(16).map((n) => AND(decode(pc.slice(5), npc.slice(5), n, 4), n & 1 ? 1 : 0, (n >> 1) + (n >> 1 > 3 ? 2 : 1), 'floor ' + n));
    rom.outs = I;

    // ---------------------------------------------------------------- the memory keepers: find the right house
    district('address', 50, 15, 20, 4);
    const addr = range(8).map((b) => MUX(isAbs, A[b], imm[b], 1 + b * 2.0, 3, 'address ' + b));
    const nad = addr.map((k, b) => NOT(k, 2 + b * 2, 3));
    ram.cols = range(16).map((n) => AND(decode(addr, nad, n, 4), 1 + n, n & 1, 'street ' + n));
    district('streets', 47, 1, 3, 13);
    ram.rows = range(16).map((n) => AND(decode(addr.slice(4), nad.slice(4), n, 4), n & 1 ? 1 : 0, (n >> 1) + (n >> 1 > 3 ? 2 : 1), 'avenue ' + n));
    ram.data = B; ram.we = memWE; ram.outs = M;

    district('heart', 33, 18, 5, 5);

    const probe = { pc, regs, I, A, B, R, X, Y, bell, dice, keyIn, horn, hornGate, wb, take, go, flagC, flagZ, flagN, op, carry: gates.map((x, i) => i).filter((i) => /^carry \d/.test(gates[i].name)), addr, M, count, mul, isLoad, memWE, ret, logic, regWE };
    return { gates, districts, arrays: [rom, ram, screen], probe, COLS, ROWS };
  }

  root.TC = root.TC || {};
  root.TC.T = T;
  root.TC.buildComputer = build;
})(typeof self !== 'undefined' ? self : globalThis);
