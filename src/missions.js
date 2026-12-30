// The repair missions. In each one, a single real part of the city is broken, and a real program goes wrong.
// stop: how many heartbeats the city makes before it is stopped. Then the broken part gives its first wrong light that matters.
// area: where to look first. pins: how many buildings are marked. red: does the player see the wrong lights from the beginning?
(function (root) {
  const TC = (root.TC = root.TC || {});
  const stairs = `
        set r1, 0
        set r5, 1
rows:   send y, r1
        set r0, 0
cols:   send x, r0
        send color, r5
        compare r0, r1
        jump done if same
        add r0, 1
        jump cols
done:   add r1, 1
        add r5, 1
        and r5, 7
        jump good if different
        set r5, 1
good:   compare r1, 32
        jump rows if less
end:    jump end`.slice(1);
  const wall = `
        set r1, 0
rows:   send y, r1
        set r0, 0
cols:   send x, r0
        add r2, r0, r1
        half r2
        half r2
        and r2, 7
        jump good if different
        set r2, 5
good:   send color, r2
        add r0, 1
        compare r0, 32
        jump cols if less
        add r1, 1
        compare r1, 32
        jump rows if less
end:    jump end`.slice(1);
  const own = (source) => ({ program: 'own', options: { source } }), gate = (id) => ({ kind: 'gate', id });

  TC.missions = [
    { id: 'lamp', ...own(wall), rate: 5200, hit: { kind: 'lamp', id: 13 * 32 + 20 }, live: true },
    { id: 'column', ...own(stairs), rate: 2100, hit: gate(824), stop: 456, area: 'painter', pins: 3, same: true },
    { id: 'stripes', ...own(stairs), rate: 2100, hit: gate(805), stop: 5, area: 'painter', pins: 4, same: true },
    { id: 'crooked', ...own(stairs), rate: 2100, hit: gate(282), stop: 6, area: 'calculator', pins: 5 },
    { id: 'seventeen', program: 'sum', options: { a: 9, b: 9, sign: 2 }, rate: 1600, hit: gate(510), stop: 237, area: 'multiplier', red: true },
    { id: 'holes', program: 'snake', options: {}, rate: 26000, hit: gate(795), stop: 24, red: true },
    { id: 'frozen', program: 'snake', options: {}, rate: 60000, hit: gate(770), stop: 7, home: true, hint: 'bell' },
    { id: 'colors', ...own(stairs), rate: 2100, hit: { kind: 'tower', id: 11 }, stop: 9, red: true },
    { id: 'tail', program: 'snake', options: {}, rate: 60000, hit: { kind: 'house', id: 129, bit: 1 }, stop: 50257, red: true },
  ];
  // the programs for the surprises, after the nine missions
  TC.surprises = [
    { ...own(stairs), rate: 2100 }, { ...own(wall), rate: 5200 }, { program: 'snake', options: {}, rate: 60000 }, { program: 'life', options: {}, rate: 60000 },
    { program: 'sum', options: { a: 27, b: 15, sign: 0 }, rate: 1600 }, { program: 'sum', options: { a: 12, b: 95, sign: 1 }, rate: 1600 }, { program: 'sum', options: { a: 99, b: 87, sign: 2 }, rate: 1600 },
  ];
  TC.SEED = 7;
})(typeof self !== 'undefined' ? self : globalThis);
