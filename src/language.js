// The small language the city understands. Turns readable lines into the numbers that go on the library shelves.
(function (root) {
  const OP = { ALU: 1, SET: 2, ADDI: 3, CMPI: 4, CMP: 5, ANDI: 6, MUL: 7, LD: 8, ST: 9, LDA: 10, STA: 11, IN: 12, OUT: 13, JUMP: 14, CALL: 15 };
  const FN = { add: 0, sub: 1, addc: 2, subc: 3, and: 4, or: 5, xor: 6, half: 7 };
  const EARS = { keys: 0, dice: 1, pixel: 2, bell: 3 }, DOORS = { x: 0, y: 1, color: 2, bell: 3, horn: 4 };
  const IF = { same: 2, different: 3, notless: 4, less: 5, minus: 6, plus: 7 };

  // returns { words, lines, labels, errors }. lines[k] is the source line of word k
  function assemble(source) {
    const names = {}, labels = {}, errors = [], items = [];
    source.split('\n').forEach((raw, i) => {
      let text = raw.replace(/;.*$/, '').trim();
      const def = /^([a-z_]\w*)\s*=\s*(\d+)$/i.exec(text);
      if (def) { names[def[1].toLowerCase()] = +def[2]; return; }
      const lab = /^([a-z_]\w*)\s*:/i.exec(text);
      if (lab) {
        const l = lab[1].toLowerCase();
        if (l in labels) errors.push({ line: i, kind: 'twice', what: lab[1] });
        labels[l] = items.length; text = text.slice(lab[0].length).trim();
      }
      if (text) items.push({ text, line: i });
    });
    const words = items.map(({ text, line }) => {
      const fail = (kind, what) => { throw { line, kind, what }; };
      try {
        const m = /^(\w+)\s*(.*)$/.exec(text);
        if (!m) fail('order', text);
        const verb = m[1].toLowerCase(), rest = m[2].trim();
        const args = rest ? rest.split(',').map((s) => s.trim().toLowerCase()) : [];
        const isReg = (s) => /^r[0-7]$/.test(s || '');
        const reg = (s) => (isReg(s) ? +s[1] : fail('pocket', s || ''));
        const num = (s) => {
          const v = /^-?\d+$/.test(s || '') ? +s : s in names ? names[s] : NaN;
          if (!(v >= -128 && v <= 255)) fail('number', s || '');
          return v & 255;
        };
        const label = (s) => (s in labels ? labels[s] : fail('place', s || ''));
        const w = (op, a, b) => (op << 12) | (a << 9) | b;
        const alu = (f, d, a, b) => w(OP.ALU, d, (a << 6) | (b << 3) | f);
        const inside = (s) => { const k = /^\[\s*(\w+)\s*\]$/.exec(s || ''); return k ? k[1] : fail('address', s || ''); };
        switch (verb) {
          case 'nothing': return 0;
          case 'set': return isReg(args[1]) ? alu(FN.or, reg(args[0]), reg(args[1]), reg(args[1])) : w(OP.SET, reg(args[0]), num(args[1]));
          case 'double': return alu(FN.add, reg(args[0]), reg(args[1] || args[0]), reg(args[1] || args[0]));
          case 'half': return alu(FN.half, reg(args[0]), reg(args[1] || args[0]), 0);
          case 'add': case 'sub': case 'and': case 'or': case 'xor': case 'addc': case 'subc':
            if (args.length === 2 && !isReg(args[1])) {
              if (verb === 'add') return w(OP.ADDI, reg(args[0]), num(args[1]));
              if (verb === 'sub') return w(OP.ADDI, reg(args[0]), -num(args[1]) & 255);
              if (verb === 'and') return w(OP.ANDI, reg(args[0]), num(args[1]));
              fail('pocket', args[1]);
            }
            return args.length > 2 ? alu(FN[verb], reg(args[0]), reg(args[1]), reg(args[2])) : alu(FN[verb], reg(args[0]), reg(args[0]), reg(args[1]));
          case 'mul': case 'mulh': return w(OP.MUL, reg(args[0]), (reg(args[1]) << 6) | (reg(args[2]) << 3) | +(verb === 'mulh'));
          case 'compare': return isReg(args[1]) ? w(OP.CMP, 0, (reg(args[0]) << 6) | (reg(args[1]) << 3)) : w(OP.CMPI, reg(args[0]), num(args[1]));
          case 'load': { const a = inside(args[1]); return isReg(a) ? w(OP.LD, reg(args[0]), reg(a) << 6) : w(OP.LDA, reg(args[0]), num(a)); }
          case 'save': { const a = inside(args[0]); return isReg(a) ? w(OP.ST, reg(args[1]), reg(a) << 6) : w(OP.STA, reg(args[1]), num(a)); }
          case 'read': return args[1] in EARS ? w(OP.IN, reg(args[0]), EARS[args[1]]) : fail('door', args[1] || '');
          case 'send': return args[0] in DOORS ? w(OP.OUT, reg(args[1]), DOORS[args[0]]) : fail('door', args[0] || '');
          case 'jump': {
            const j = /^(\w+)(?:\s+if\s+(\w+))?$/.exec(rest.toLowerCase());
            if (!j) fail('place', rest);
            if (j[2] && !(j[2] in IF)) fail('condition', j[2]);
            return w(OP.JUMP, j[2] ? IF[j[2]] : 0, label(j[1]));
          }
          case 'call': return w(OP.CALL, 0, label(args[0]));
          case 'return': return w(OP.CALL, 1, 0);
          default: return fail('order', verb);
        }
      } catch (e) { if (!e.kind) throw e; errors.push(e); return 0; }
    });
    if (words.length > 512) errors.push({ line: items[512].line, kind: 'long', what: String(words.length) });
    return { words, lines: items.map((x) => x.line), labels, names, errors };
  }

  // the other way round: what does this number tell the city to do?
  function explain(w) {
    const op = w >> 12, rd = (w >> 9) & 7, rs = (w >> 6) & 7, rt = (w >> 3) & 7, fn = w & 7, imm = w & 255, to = w & 511;
    const f = ['add', 'sub', 'addc', 'subc', 'and', 'or', 'xor', 'half'][fn];
    switch (op) {
      case 0: return { kind: 'nothing' };
      case 1: return rs === rt && fn === 5 ? { kind: 'copy', d: rd, a: rs } : fn === 7 ? { kind: 'half', d: rd, a: rs } : { kind: f, d: rd, a: rs, b: rt };
      case 2: return { kind: 'set', d: rd, n: imm };
      case 3: return imm > 127 ? { kind: 'subn', d: rd, n: 256 - imm } : { kind: 'addn', d: rd, n: imm };
      case 4: return { kind: 'comparen', d: rd, n: imm };
      case 5: return { kind: 'compare', a: rs, b: rt };
      case 6: return { kind: 'andn', d: rd, n: imm };
      case 7: return { kind: 'mul', d: rd, a: rs, b: rt };
      case 8: return { kind: 'load', d: rd, a: rs };
      case 9: return { kind: 'save', d: rd, a: rs };
      case 10: return { kind: 'loadn', d: rd, n: imm };
      case 11: return { kind: 'saven', d: rd, n: imm };
      case 12: return { kind: ['keys', 'dice', 'pixel', 'bell'][w & 3], d: rd };
      case 13: return { kind: ['sendx', 'sendy', 'paint', 'calm', 'horn', 'nothing', 'nothing', 'nothing'][fn], d: rd };
      case 14: return { kind: ['jump', 'never', 'ifsame', 'ifdifferent', 'ifnotless', 'ifless', 'ifminus', 'ifplus'][rd], n: to };
      default: return rd & 1 ? { kind: 'return' } : { kind: 'call', n: to };
    }
  }

  root.TC = root.TC || {};
  root.TC.assemble = assemble;
  root.TC.explain = explain;
})(typeof self !== 'undefined' ? self : globalThis);
