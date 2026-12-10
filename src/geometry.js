// Mesh helpers. Everything is plain { positions, normals, indices } data, which is what 67js takes.

export function createBuilder() {
  const positions = [], normals = [], indices = [];

  // Four corners and the normal the face should show. The winding is worked out from the corners.
  // A triangle is a quad with a doubled corner.
  function quad(a, b, c, d, normal) {
    const corners = [a, b, c, d];
    let nx = 0, ny = 0, nz = 0; // Newell's method
    for (let index = 0; index < 4; index++) {
      const p = corners[index], q = corners[(index + 1) % 4];
      nx += (p[1] - q[1]) * (p[2] + q[2]);
      ny += (p[2] - q[2]) * (p[0] + q[0]);
      nz += (p[0] - q[0]) * (p[1] + q[1]);
    }
    if (Math.hypot(nx, ny, nz) < 1e-12) return;
    const flip = nx * normal[0] + ny * normal[1] + nz * normal[2] < 0;
    const base = positions.length / 3;
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(...normal);
    }
    if (flip) indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    else indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  return {
    quad,
    geometry: () => ({ positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) }),
  };
}

export function block(builder, [x0, y0, z0], [x1, y1, z1]) {
  builder.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  builder.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
  builder.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
  builder.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0]);
  builder.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
  builder.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
}

// A round bar along x.
export function barX(builder, x0, x1, y, z, radius, segments = 20) {
  for (let index = 0; index < segments; index++) {
    const a0 = (index / segments) * Math.PI * 2, a1 = ((index + 1) / segments) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    const at = (x, angle) => [x, y + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
    builder.quad(at(x0, a0), at(x0, a1), at(x1, a1), at(x1, a0), [0, Math.cos(mid), Math.sin(mid)]);
    builder.quad([x0, y, z], [x0, y, z], at(x0, a0), at(x0, a1), [-1, 0, 0]);
    builder.quad([x1, y, z], [x1, y, z], at(x1, a0), at(x1, a1), [1, 0, 0]);
  }
}

// A side profile, given as [z, y] points, extruded from x0 to x1. The profile may be slightly concave
// as long as its centroid can see every edge.
export function prismX(builder, x0, x1, profile) {
  const cz = profile.reduce((sum, point) => sum + point[0], 0) / profile.length;
  const cy = profile.reduce((sum, point) => sum + point[1], 0) / profile.length;
  for (let index = 0; index < profile.length; index++) {
    const [z0, y0] = profile[index];
    const [z1, y1] = profile[(index + 1) % profile.length];
    let nz = y1 - y0, ny = -(z1 - z0);
    const length = Math.hypot(nz, ny);
    if (length < 1e-9) continue;
    if (nz * ((z0 + z1) / 2 - cz) + ny * ((y0 + y1) / 2 - cy) < 0) { nz = -nz; ny = -ny; }
    builder.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], [0, ny / length, nz / length]);
    builder.quad([x0, cy, cz], [x0, cy, cz], [x0, y0, z0], [x0, y1, z1], [-1, 0, 0]);
    builder.quad([x1, cy, cz], [x1, cy, cz], [x1, y0, z0], [x1, y1, z1], [1, 0, 0]);
  }
}

export function shape(draw) {
  const builder = createBuilder();
  draw(builder);
  return builder.geometry();
}

// ---- things that go in the closet. Built in metres from centimetre profiles; origin at the sole, between the two shoes. ----

const cm = points => points.map(([z, y]) => [z / 100, y / 100]);

// Heel towards the front of the shelf (+z), toe towards the wall.
const PROFILES = {
  daily: [[-14.5, 0], [14.5, 0], [14.5, 9], [5, 10], [-2, 6.5], [-13, 4.5], [-14.5, 2.5]],
  shoes: [[-14.5, 0], [14.5, 0], [14.5, 10], [5, 12], [-2, 7], [-13, 4.5], [-14.5, 2.5]],
  boots: [[-14.5, 0], [14.5, 0], [14.5, 32], [3, 32], [0.5, 12], [-13, 6], [-14.5, 3]],
  slippers: [[-13.5, 0], [13.5, 0], [13.5, 2], [0, 2.5], [-3, 7.5], [-12, 6.5], [-13.5, 3]],
};

export function pairGeometry(kind, pairWidth) {
  const shoe = (pairWidth - 2.5) / 2 / 100;
  const gap = 1.25 / 100;
  return shape(builder => {
    prismX(builder, -gap - shoe, -gap, cm(PROFILES[kind]));
    prismX(builder, gap, gap + shoe, cm(PROFILES[kind]));
  });
}

// A garment on a hanger. Origin at the rail centre; it hangs down from there, shoulders across z.
export function garmentGeometry({ length, width, thickness, drop }, hood = false) {
  const half = width / 2, top = -drop, bottom = -drop - length, shoulder = top - 9;
  const body = cm([[-half + 3, bottom], [half - 3, bottom], [half, shoulder], [7, top], [-7, top], [-half, shoulder]]);
  return shape(builder => {
    prismX(builder, -thickness / 200, thickness / 200, body);
    if (hood) prismX(builder, -thickness / 200 - 0.02, -thickness / 200, cm([[-11, top - 24], [11, top - 24], [13, top - 4], [0, top + 1], [-13, top - 4]]));
    // The hanger's neck and hook.
    block(builder, [-0.004, top / 100, -0.004], [0.004, 0.02, 0.004]);
    block(builder, [-0.004, 0.016, -0.03], [0.004, 0.024, 0.03]);
  });
}
