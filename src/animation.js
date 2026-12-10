// Motion as pure functions of a progress value, so the tests can check it without a renderer.

export const smooth = value => {
  const u = Math.min(1, Math.max(0, value));
  return u * u * (3 - 2 * u);
};

// A curtain is one length of cloth hanging in soft waves. It is drawn as many narrow strips that follow the wave.
// It covers the width from `from` to `to` when closed (`open` 0) and gathers against its `side` when open (1).
//
// The cloth never stretches: its direction swings left and right as you walk along it, and the swing grows
// until the cloth's width fits the span it has to cover. Past a quarter turn it doubles back on itself,
// which is how a real curtain stacks. Returns one { x, z, angle } per strip, in cm.
export function curtainLayout(open, { from, to, side, strips, folds, fullness, stack, plane, thickness = 0 }) {
  const width = to - from;
  const cloth = width * fullness;
  const stripWidth = cloth / strips;
  const span = stack + (width - stack) * (1 - smooth(open));
  const TAU = Math.PI * 2;
  // Folds are a little uneven, as hand-hung cloth is. The two curtains differ, so they do not look mirrored.
  const seed = side === 'left' ? 0 : 2.1;
  const swing = index => {
    const s = (index + 0.5) / strips;
    return Math.cos(TAU * folds * s + 0.4 * Math.sin(TAU * 2 * s + 1.3 + seed)) * (1 + 0.1 * Math.sin(TAU * 3 * s + 0.4 + seed));
  };
  const covered = most => {
    let total = 0;
    for (let index = 0; index < strips; index++) total += Math.cos(most * swing(index));
    return total * stripWidth;
  };
  let low = 0, high = 2.35;
  for (let step = 0; step < 32; step++) {
    const middle = (low + high) / 2;
    if (covered(middle) > span) low = middle; else high = middle;
  }
  const most = (low + high) / 2;
  const start = side === 'left' ? from : to - span;
  const layout = [];
  let x = start, z = 0, zMin = 0, zMax = 0;
  for (let index = 0; index < strips; index++) {
    const angle = most * swing(index);
    const dx = Math.cos(angle) * stripWidth, dz = Math.sin(angle) * stripWidth;
    layout.push({ x: x + dx / 2, z: z + dz / 2, angle });
    x += dx; z += dz;
    zMin = Math.min(zMin, z); zMax = Math.max(zMax, z);
  }
  // Centre the waves on the track.
  const shift = plane - (zMin + zMax) / 2;
  for (const strip of layout) strip.z += shift;
  return { layout, stripWidth, span, start, end: x, zMin: zMin + shift - thickness / 2, zMax: zMax + shift + thickness / 2 };
}

// Progress of item `index` of `count` when the whole group is at `phase` (0 in, 1 out): the items leave one after another.
export function staggered(phase, index, count, overlap = 0.55) {
  if (count <= 1) return smooth(phase);
  const window = 1 / (1 + (count - 1) * (1 - overlap));
  const begin = index * window * (1 - overlap);
  return smooth((phase - begin) / window);
}

// How far an item has moved, in cm, at progress u. It lifts first, then comes out through the front.
export function itemOffset(u, hangs) {
  const lift = hangs ? 4 : 1.5;
  const out = hangs ? 85 : 75;
  return { y: lift * smooth(u / 0.25) * (hangs ? 1 - smooth((u - 0.8) / 0.2) * 0.5 : 1), z: out * smooth((u - 0.12) / 0.88) };
}
