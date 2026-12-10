// The closet as data. Everything is in centimetres.
// Axes: x from the left wall, y up from the floor, z out from the back wall.
// No rendering code here, so the tests can run it in Node.

export const DEFAULTS = {
  niche: { width: 156, height: 250, depth: 65 },
  board: 2.2,                    // plank thickness
  shelfDepth: 60,
  slats: 3,                      // planks per shelf, front to back
  slatGap: 2.25,                 // air gap between the slats of a shoe shelf
  bayLeft: 84,                   // clear width of the shoe bay; the divider starts here
  rackTop: 6,                    // top of the slatted floor rack
  // Clear height above each level of the shoe bay, bottom up. The first is the floor rack.
  zones: [
    { holds: 'floor', clear: 40 },
    { holds: 'slippers', clear: 14 },
    { holds: 'shoes', clear: 20 },
    { holds: 'shoes', clear: 20 },
    { holds: 'shoes', clear: 20 },
  ],
  spareShelfTops: [168],         // extra shelves above the shoes (hats, gloves, bags)
  topShelfTop: 205,              // full-width shelf; boxes go above it
  cleat: { height: 4, inset: 1.5 },
  rail: { diameter: 3, fromBack: 30, upper: 192, lower: 92, blockWidth: 10, blockAbove: 4, blockBelow: 5 },
  // Two curtains that meet in the middle. strips, folds and stack are per curtain.
  curtain: { plane: 62.6, panels: 2, strips: 88, folds: 11, fullness: 1.4, top: 246.5, bottom: 2.5, stack: 12, track: 2, thickness: 0.35 },
  counts: { daily: 2, boots: 2, slippers: 8, shoes: 16, jackets: 8, hoodies: 9 },
  // Footprint of one pair and its height, used for the slots and the capacity checks.
  pair: {
    daily: { width: 23, length: 29, height: 12 },
    boots: { width: 25, length: 29, height: 32 },
    slippers: { width: 20, length: 27, height: 8 },
    shoes: { width: 23, length: 29, height: 14 },
  },
  garment: {
    jackets: { length: 80, width: 52, thickness: 7, drop: 6 },
    hoodies: { length: 68, width: 50, thickness: 5.5, drop: 6 },
  },
};

const round = value => Math.round(value * 100) / 100;
const USES = { shelf: 'Shelf slat', cleat: 'Shelf cleat', divider: 'Divider plank', block: 'Rail block', rail: 'Rail', track: 'Track' };

export function createDesign(overrides = {}) {
  const p = { ...DEFAULTS, ...overrides };
  const { width: W, height: H, depth: D } = p.niche;
  const t = p.board;
  const boards = [];
  const add = (group, name, min, max, extra = {}) => {
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const board = { group, name, use: USES[group], min: min.map(round), max: max.map(round), cut: [...size].sort((a, b) => b - a).map(round), ...extra };
    boards.push(board);
    return board;
  };

  const slatWidth = (p.shelfDepth - (p.slats - 1) * p.slatGap) / p.slats;
  const plankWidth = p.shelfDepth / p.slats;
  const dividerX = p.bayLeft;
  const rightBay = [dividerX + t, W];
  const cleatZ = [p.cleat.inset, p.shelfDepth - p.cleat.inset];
  const topShelfBottom = p.topShelfTop - t;

  // ---- shoe bay: floor rack, then one shelf above each zone ----
  const levels = [{ top: p.rackTop, holds: p.zones[0].holds, clear: p.zones[0].clear }];
  for (let index = 1; index < p.zones.length; index++) {
    const below = levels[index - 1];
    levels.push({ top: round(below.top + below.clear + t), holds: p.zones[index].holds, clear: p.zones[index].clear });
  }
  const lastZone = levels[levels.length - 1];
  const shelfTops = [...levels.slice(1).map(level => level.top), round(lastZone.top + lastZone.clear + t), ...p.spareShelfTops];

  for (let slat = 0; slat < p.slats; slat++) {
    const z0 = slat * (slatWidth + p.slatGap);
    add('shelf', `Floor rack slat ${slat + 1}`, [0, p.rackTop - t, z0], [dividerX, p.rackTop, z0 + slatWidth]);
  }
  for (const [index, x] of [0, (dividerX - t) / 2, dividerX - t].entries()) {
    add('cleat', `Floor rack runner ${index + 1}`, [x, 0, cleatZ[0]], [x + t, p.rackTop - t, cleatZ[1]], { use: 'Floor rack runner' });
  }
  shelfTops.forEach((top, shelf) => {
    for (let slat = 0; slat < p.slats; slat++) {
      const z0 = slat * (slatWidth + p.slatGap);
      add('shelf', `Shelf ${shelf + 1} slat ${slat + 1}`, [0, top - t, z0], [dividerX, top, z0 + slatWidth]);
    }
    add('cleat', `Shelf ${shelf + 1} cleat, left wall`, [0, top - t - p.cleat.height, cleatZ[0]], [t, top - t, cleatZ[1]]);
    add('cleat', `Shelf ${shelf + 1} cleat, divider`, [dividerX - t, top - t - p.cleat.height, cleatZ[0]], [dividerX, top - t, cleatZ[1]]);
  });

  // ---- the one upright, and the full-width top shelf ----
  for (let plank = 0; plank < p.slats; plank++) {
    add('divider', `Divider plank ${plank + 1}`, [dividerX, 0, plank * plankWidth], [dividerX + t, topShelfBottom, (plank + 1) * plankWidth]);
    add('shelf', `Top shelf plank ${plank + 1}`, [0, topShelfBottom, plank * plankWidth], [W, p.topShelfTop, (plank + 1) * plankWidth], { use: 'Top shelf plank' });
  }
  const topCleatY = [topShelfBottom - p.cleat.height, topShelfBottom];
  add('cleat', 'Top shelf cleat, left wall', [0, topCleatY[0], cleatZ[0]], [t, topCleatY[1], cleatZ[1]]);
  add('cleat', 'Top shelf cleat, right wall', [W - t, topCleatY[0], cleatZ[0]], [W, topCleatY[1], cleatZ[1]]);
  add('cleat', 'Top shelf cleat, back wall left', [t, topCleatY[0], 0], [dividerX, topCleatY[1], t], { use: 'Top shelf cleat, back wall' });
  add('cleat', 'Top shelf cleat, back wall right', [rightBay[0], topCleatY[0], 0], [W - t, topCleatY[1], t], { use: 'Top shelf cleat, back wall' });

  // ---- hanging bay: two rails in open-topped blocks ----
  const rails = [];
  for (const [name, y, holds] of [['Upper', p.rail.upper, 'jackets'], ['Lower', p.rail.lower, 'hoodies']]) {
    const blockY = [y - p.rail.blockBelow, y + p.rail.blockAbove];
    const blockZ = [p.rail.fromBack - p.rail.blockWidth / 2, p.rail.fromBack + p.rail.blockWidth / 2];
    add('block', `${name} rail block, divider`, [rightBay[0], blockY[0], blockZ[0]], [rightBay[0] + t, blockY[1], blockZ[1]]);
    add('block', `${name} rail block, right wall`, [W - t, blockY[0], blockZ[0]], [W, blockY[1], blockZ[1]]);
    const radius = p.rail.diameter / 2;
    const x = [rightBay[0] + 0.3, W - 0.3];
    rails.push({ name: `${name} rail`, holds, y, z: p.rail.fromBack, x, radius, length: round(x[1] - x[0]) });
    add('rail', `${name} rail`, [x[0], y - radius, p.rail.fromBack - radius], [x[1], y + radius, p.rail.fromBack + radius], { round: true });
  }

  const track = add('track', 'Curtain track', [0, H - p.curtain.track, p.curtain.plane - 1], [W, H, p.curtain.plane + 1]);

  // ---- where everything goes ----
  const items = [];
  const rows = { back: p.shelfDepth / 4, front: (p.shelfDepth * 3) / 4 };
  const slot = (kind, group, level, across, index, row) => {
    items.push({ kind, group, id: `${kind}-${items.filter(item => item.kind === kind).length + 1}`,
      x: round(((index + 0.5) * dividerX) / across), y: level.top, z: rows[row], row, level: levels.indexOf(level), ...p.pair[kind] });
  };
  const floor = levels[0];
  for (let index = 0; index < p.counts.boots; index++) slot('boots', 'daily', floor, 3, index, 'back');
  for (let index = 0; index < p.counts.daily; index++) slot('daily', 'daily', floor, 3, index, 'front');
  const fill = (kind, group, holds, across, count) => {
    let left = count;
    for (const level of levels.filter(candidate => candidate.holds === holds)) {
      for (const row of ['back', 'front']) {
        for (let index = 0; index < across && left > 0; index++, left--) slot(kind, group, level, across, index, row);
      }
    }
    return left;
  };
  const unplaced = fill('slippers', 'slippers', 'slippers', 4, p.counts.slippers) + fill('shoes', 'shoes', 'shoes', 3, p.counts.shoes);

  for (const rail of rails) {
    const count = p.counts[rail.holds];
    const garment = p.garment[rail.holds];
    const span = rightBay[1] - rightBay[0];
    for (let index = 0; index < count; index++) {
      items.push({ kind: rail.holds, group: rail.holds, id: `${rail.holds}-${index + 1}`, hangs: true,
        x: round(rightBay[0] + ((index + 0.5) * span) / count), y: rail.y, z: rail.z, pitch: round(span / count), ...garment });
    }
  }

  const capacity = {
    pairs: 3 * 2 + levels.filter(level => level.holds === 'slippers').length * 8 + levels.filter(level => level.holds === 'shoes').length * 6,
    needed: p.counts.daily + p.counts.boots + p.counts.slippers + p.counts.shoes,
    unplaced,
  };

  // Heights worth reading off the model.
  const labels = [
    { text: `${W} wide`, at: [W / 2, H + 6, D] },
    { text: `${H} high`, at: [W + 8, H - 12, D] },
    { text: `${D} deep`, at: [W + 8, 4, D / 2] },
    { text: `rack ${p.rackTop}`, at: [-8, p.rackTop, p.shelfDepth] },
    ...shelfTops.map(top => ({ text: `${top}`, at: [-8, top, p.shelfDepth] })),
    { text: `top shelf ${p.topShelfTop}`, at: [W + 8, p.topShelfTop, p.shelfDepth] },
    ...rails.map(rail => ({ text: `rail ${rail.y}`, at: [W + 8, rail.y, rail.z] })),
    { text: `divider at ${dividerX}`, at: [dividerX + t / 2, -6, p.shelfDepth] },
  ];

  // Each curtain covers its share of the width and gathers against its own wall.
  const curtains = Array.from({ length: p.curtain.panels }, (_, index) => ({
    from: (index * W) / p.curtain.panels, to: ((index + 1) * W) / p.curtain.panels, side: index < p.curtain.panels / 2 ? 'left' : 'right',
  }));
  // Which curtains have to be open before an item can come out: every one its path crosses.
  for (const item of items) {
    const half = (item.hangs ? item.thickness : item.width) / 2;
    item.behind = curtains.map((curtain, index) => (item.x + half > curtain.from && item.x - half < curtain.to ? index : -1)).filter(index => index >= 0);
  }

  return { p, boards, rails, track, items, curtains, levels, shelfTops, capacity, labels, slatWidth: round(slatWidth), plankWidth: round(plankWidth), rightBay };
}

// Wood to cut, grouped by identical size. Rails and the curtain track are hardware, listed apart.
export function cutList(design) {
  const wood = new Map();
  for (const board of design.boards) {
    if (board.group === 'rail' || board.group === 'track') continue;
    const key = board.cut.join(' x ');
    const row = wood.get(key) ?? { size: board.cut, count: 0, uses: new Set() };
    row.count++;
    row.uses.add(board.use);
    wood.set(key, row);
  }
  const rows = [...wood.values()]
    .map(row => ({ length: row.size[0], width: row.size[1], thickness: row.size[2], count: row.count, uses: [...row.uses].join(', ') }))
    .sort((a, b) => b.width - a.width || b.length - a.length);
  const metres = rows.reduce((sum, row) => sum + (row.length * row.count) / 100, 0);
  const hardware = [
    ...design.rails.map(rail => ({ item: `${rail.name}: round bar, ${design.p.rail.diameter} cm`, length: rail.length })),
    { item: 'Curtain track, ceiling mounted', length: design.p.niche.width },
    { item: `${design.p.curtain.panels} curtains, each about ${Math.round((design.p.niche.width / design.p.curtain.panels) * design.p.curtain.fullness)} wide`, length: design.p.curtain.top - design.p.curtain.bottom },
  ];
  return { rows, metres: round(metres), pieces: rows.reduce((sum, row) => sum + row.count, 0), hardware };
}
