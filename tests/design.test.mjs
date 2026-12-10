import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesign, cutList } from '../src/design.js';
import { curtainLayout, itemOffset, staggered } from '../src/animation.js';

const design = createDesign();
const { p } = design;
const { width: W, height: H, depth: D } = p.niche;

test('every board is inside the niche', () => {
  for (const board of design.boards) {
    for (const [axis, limit] of [W, H, D].entries()) {
      assert.ok(board.min[axis] >= 0 && board.max[axis] <= limit + 1e-9, `${board.name} leaves the niche on axis ${axis}`);
      assert.ok(board.max[axis] > board.min[axis], `${board.name} has no size on axis ${axis}`);
    }
  }
});

test('no two boards overlap', () => {
  const overlap = (a, b) => [0, 1, 2].every(axis => a.min[axis] < b.max[axis] - 1e-6 && b.min[axis] < a.max[axis] - 1e-6);
  // A rail sits in the notch of its blocks, so that pair is meant to intersect.
  const notch = (a, b) => (a.group === 'rail' && b.group === 'block') || (a.group === 'block' && b.group === 'rail');
  for (const [index, a] of design.boards.entries()) {
    for (const b of design.boards.slice(index + 1)) {
      if (!notch(a, b)) assert.ok(!overlap(a, b), `${a.name} overlaps ${b.name}`);
    }
  }
});

test('all 28 pairs have a slot that fits', () => {
  assert.equal(design.capacity.unplaced, 0);
  const pairs = design.items.filter(item => !item.hangs);
  assert.equal(pairs.length, 28);
  assert.ok(design.capacity.pairs >= design.capacity.needed);
  for (const item of pairs) {
    const level = design.levels[item.level];
    assert.ok(item.height <= level.clear, `${item.id} is taller than its shelf gap`);
    assert.ok(item.x - item.width / 2 >= 0 && item.x + item.width / 2 <= p.bayLeft, `${item.id} sticks out sideways`);
    assert.ok(item.z - item.length / 2 >= 0 && item.z + item.length / 2 <= p.shelfDepth, `${item.id} sticks out front or back`);
  }
  for (const [index, a] of pairs.entries()) {
    for (const b of pairs.slice(index + 1)) {
      if (a.level !== b.level || a.row !== b.row) continue;
      assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2, `${a.id} and ${b.id} share a spot`);
    }
  }
});

test('clothes hang clear of what is below them', () => {
  const [upper, lower] = design.rails;
  const jacket = p.garment.jackets, hoodie = p.garment.hoodies;
  assert.ok(upper.y - jacket.drop - jacket.length > lower.y + lower.radius + 5, 'jackets reach the lower rail');
  assert.ok(lower.y - hoodie.drop - hoodie.length > 5, 'hoodies reach the floor');
  assert.ok(upper.y + upper.radius + 6 <= p.topShelfTop - p.board - p.cleat.height + 4 + 1e-9, 'no room to lift a hanger off the upper rail');
  for (const item of design.items.filter(candidate => candidate.hangs)) {
    assert.ok(item.z + item.width / 2 <= p.curtain.plane - 2 && item.z - item.width / 2 >= 0, `${item.id} touches the wall or the curtain`);
    assert.ok(item.pitch >= item.thickness, `${item.id} has no room on the rail`);
  }
});

test('the two curtains cover the opening when closed and clear the shelves', () => {
  assert.equal(design.curtains.length, 2);
  assert.deepEqual(design.curtains.map(curtain => [curtain.from, curtain.to, curtain.side]), [[0, W / 2, 'left'], [W / 2, W, 'right']]);
  for (const curtain of design.curtains) {
    const settings = { ...p.curtain, ...curtain };
    const closed = curtainLayout(0, settings);
    assert.ok(Math.abs(closed.start - curtain.from) < 1e-9 && Math.abs(closed.end - curtain.to) < 0.01, `the ${curtain.side} curtain does not cover its half`);
    for (const open of [0, 0.25, 0.5, 0.75, 1]) {
      const shape = curtainLayout(open, settings);
      assert.ok(Math.abs(shape.end - shape.start - shape.span) < 0.01, `the cloth does not cover its span at ${open}`);
      assert.ok(shape.start >= curtain.from - 1e-9 && shape.end <= curtain.to + 0.01, `the ${curtain.side} curtain leaves its half at ${open}`);
      assert.ok(shape.zMin > p.shelfDepth, `the folds touch the shelf fronts at ${open}`);
      assert.ok(shape.zMax < D, `the folds stick out of the niche at ${open}`);
      // The cloth keeps its length: neighbouring strips meet end to end.
      for (const [index, strip] of shape.layout.entries()) {
        if (index === 0) continue;
        const before = shape.layout[index - 1];
        const gap = Math.hypot(
          strip.x - Math.cos(strip.angle) * shape.stripWidth / 2 - (before.x + Math.cos(before.angle) * shape.stripWidth / 2),
          strip.z - Math.sin(strip.angle) * shape.stripWidth / 2 - (before.z + Math.sin(before.angle) * shape.stripWidth / 2));
        assert.ok(gap < 1e-9, `the cloth tears between strips ${index - 1} and ${index}`);
      }
    }
    // Open, it gathers against its own wall.
    const gathered = curtainLayout(1, settings);
    assert.ok(Math.abs(gathered.span - p.curtain.stack) < 1e-9);
    assert.ok(Math.abs((curtain.side === 'left' ? gathered.start - curtain.from : gathered.end - curtain.to)) < 0.01);
  }
});

test('every item knows which curtains hang in front of it', () => {
  for (const item of design.items) {
    assert.ok(item.behind.length >= 1, `${item.id} is behind no curtain`);
    if (item.hangs) assert.deepEqual(item.behind, [1], `${item.id} should only need the right curtain`);
  }
});

test('items start in place and end outside the curtain', () => {
  assert.deepEqual(itemOffset(0, false), { y: 0, z: 0 });
  for (const item of design.items) {
    const out = itemOffset(1, Boolean(item.hangs));
    const back = item.z - (item.hangs ? item.width : item.length) / 2 + out.z;
    assert.ok(back > p.curtain.plane, `${item.id} does not clear the curtain`);
  }
  for (const count of [1, 2, 8, 16]) {
    for (let index = 0; index < count; index++) {
      assert.equal(staggered(0, index, count), 0);
      assert.equal(staggered(1, index, count), 1);
    }
  }
});

test('the cut list accounts for every wooden board', () => {
  const list = cutList(design);
  const wooden = design.boards.filter(board => board.group !== 'rail' && board.group !== 'track');
  assert.equal(list.pieces, wooden.length);
  for (const row of list.rows) assert.ok(row.thickness > 0 && row.length <= Math.max(W, H));
});
