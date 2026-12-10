// Turns the design (centimetres) into 67js parts (metres).
import { barX, block, garmentGeometry, pairGeometry, shape } from './geometry.js';

const M = 0.01;
const material = (color, roughness = 0.75, extra = {}) => ({ color: [...color], metallic: 0, roughness, emission: 0, ...extra });

const WOOD = { shelf: [0.74, 0.55, 0.34], divider: [0.7, 0.51, 0.31], cleat: [0.56, 0.39, 0.23], block: [0.56, 0.39, 0.23], rail: [0.8, 0.64, 0.42] };
const SHOE_COLORS = [[0.12, 0.12, 0.13], [0.85, 0.85, 0.83], [0.45, 0.27, 0.15], [0.16, 0.22, 0.36], [0.55, 0.12, 0.12], [0.3, 0.33, 0.28], [0.62, 0.55, 0.45], [0.2, 0.2, 0.22]];
const SLIPPER_COLORS = [[0.5, 0.52, 0.58], [0.72, 0.6, 0.48], [0.36, 0.42, 0.5], [0.6, 0.36, 0.34]];
const JACKET_COLORS = [[0.1, 0.11, 0.13], [0.33, 0.36, 0.27], [0.16, 0.2, 0.3], [0.42, 0.44, 0.47], [0.24, 0.26, 0.2], [0.13, 0.13, 0.15], [0.5, 0.2, 0.16], [0.6, 0.65, 0.55]];
const HOODIE_COLORS = [[0.38, 0.41, 0.32], [0.62, 0.63, 0.66], [0.14, 0.15, 0.18], [0.2, 0.28, 0.42], [0.72, 0.68, 0.6], [0.45, 0.2, 0.22], [0.25, 0.25, 0.28], [0.3, 0.45, 0.42], [0.8, 0.8, 0.8]];

// Scale a unit box (centred on the origin) to span min..max.
function spanning(min, max) {
  return new Float32Array([
    (max[0] - min[0]) * M, 0, 0, 0,
    0, (max[1] - min[1]) * M, 0, 0,
    0, 0, (max[2] - min[2]) * M, 0,
    ((min[0] + max[0]) / 2) * M, ((min[1] + max[1]) / 2) * M, ((min[2] + max[2]) / 2) * M, 1,
  ]);
}
const at = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x * M, y * M, z * M, 1]);

export function buildScene(design) {
  const { p } = design;
  const { width: W, height: H, depth: D } = p.niche;
  // A unit cube with flat faces, centred on the origin.
  const unit = shape(builder => block(builder, [-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]));
  const parts = [];
  const add = (name, geometry, matrix, look) => {
    const part = { name, geometry, matrix, material: look };
    parts.push(part);
    return part;
  };

  // ---- the niche: walls only as deep as the closet, so the camera can look in from the side ----
  const wall = () => material([0.9, 0.89, 0.86], 0.95);
  add('Floor', unit, spanning([-900, -6, -12], [W + 900, 0, 2400]), material([0.6, 0.41, 0.3], 0.85));
  add('Back wall', unit, spanning([-12, 0, -12], [W + 12, H, 0]), wall());
  add('Left wall', unit, spanning([-12, 0, 0], [0, H, D]), wall());
  add('Right wall', unit, spanning([W, 0, 0], [W + 12, H, D]), wall());
  add('Ceiling', unit, spanning([-12, H, -12], [W + 12, H + 6, D]), wall());

  // ---- wood ----
  for (const board of design.boards) {
    if (board.group === 'track') {
      add(board.name, unit, spanning(board.min, board.max), material([0.82, 0.83, 0.85], 0.4, { metallic: 0.6 }));
    } else if (board.round) {
      const rail = design.rails.find(candidate => candidate.name === board.name);
      add(board.name, shape(builder => barX(builder, rail.x[0] * M, rail.x[1] * M, rail.y * M, rail.z * M, rail.radius * M)), at(0, 0, 0), material(WOOD.rail, 0.6));
    } else {
      // A little variation plank to plank, so the slats read as separate boards.
      const tone = 0.94 + 0.12 * ((parts.length * 7) % 5) / 4;
      add(board.name, unit, spanning(board.min, board.max), material(WOOD[board.group].map(channel => channel * tone)));
    }
  }

  // ---- curtains: narrow strips that main.js lays along the cloth's waves every frame, and the gliders they hang from ----
  const LINEN = [0.8, 0.6, 0.38];
  const curtains = design.curtains.map((curtain, panel) => {
    const strips = [], gliders = [];
    for (let index = 0; index < p.curtain.strips; index++) {
      // A faint weave: slow drifts in tone across the cloth, never a stripe per strip.
      const s = index / p.curtain.strips + panel * 0.37;
      const tone = 0.97 + 0.03 * Math.sin(s * 23) + 0.02 * Math.sin(s * 91 + 1);
      const strip = add(`Curtain ${panel + 1} strip ${index + 1}`, unit, at(0, 0, 0), material(LINEN.map(channel => channel * tone), 1));
      strip.base = [...strip.material.color];
      strips.push(strip);
    }
    for (let fold = 0; fold < p.curtain.folds; fold++) {
      gliders.push(add(`Curtain ${panel + 1} glider ${fold + 1}`, unit, at(0, 0, 0), material([0.93, 0.93, 0.92], 0.5)));
    }
    return { ...curtain, strips, gliders };
  });

  // ---- shoes and clothes ----
  const pairs = {};
  for (const kind of Object.keys(p.pair)) pairs[kind] = pairGeometry(kind, p.pair[kind].width);
  const garments = { jackets: garmentGeometry(p.garment.jackets), hoodies: garmentGeometry(p.garment.hoodies, true) };
  const groups = {};
  design.items.forEach((item, index) => {
    const palette = item.kind === 'slippers' ? SLIPPER_COLORS : item.kind === 'jackets' ? JACKET_COLORS : item.kind === 'hoodies' ? HOODIE_COLORS : SHOE_COLORS;
    const color = item.kind === 'boots' ? [[0.3, 0.2, 0.12], [0.1, 0.1, 0.11]][index % 2] : palette[(index * 3 + (item.level ?? 0)) % palette.length];
    const part = add(item.id, item.hangs ? garments[item.kind] : pairs[item.kind], at(item.x, item.y, item.z), material(color, item.hangs ? 0.9 : 0.6));
    (groups[item.group] ??= []).push({ part, item });
  });

  return { parts, curtains, groups, dynamic: [...curtains.flatMap(curtain => [...curtain.strips, ...curtain.gliders]), ...Object.values(groups).flat().map(entry => entry.part)] };
}
