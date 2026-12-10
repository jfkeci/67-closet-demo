import { Renderer67 } from '67js';
import { createRuntime } from '67js/addons/runtime';
import { createDesign, cutList } from './design.js';
import { curtainLayout, itemOffset, staggered } from './animation.js';
import { buildScene } from './scene.js';

const M = 0.01;
const $ = selector => document.querySelector(selector);

const design = createDesign();
const scene = buildScene(design);
const { p } = design;

// ---------- state: where things are, and where they are heading ----------

const GROUPS = ['daily', 'slippers', 'shoes', 'jackets', 'hoodies'];
const PANELS = design.curtains.map((_, index) => index);
// The curtains each group has to get past: every one that hangs in front of any of its items.
const BEHIND = Object.fromEntries(GROUPS.map(name => [name, PANELS.filter(panel => (scene.groups[name] ?? []).some(entry => entry.item.behind.includes(panel)))]));
const state = {
  curtain: PANELS.map(() => 0), curtainGoal: PANELS.map(() => 0),   // per curtain: 0 closed, 1 gathered against its wall
  phase: Object.fromEntries(GROUPS.map(name => [name, 0])),
  goal: Object.fromEntries(GROUPS.map(name => [name, 0])),
};
const CURTAIN_SECONDS = 2.2;
const GROUP_SECONDS = 2.6;

// setCurtain([1, 0]) opens the left curtain and closes the right one.
function setCurtain(goals) {
  state.curtainGoal = [...goals];
  // Closing a curtain puts back whatever was taken out through it.
  for (const name of GROUPS) if (BEHIND[name].some(panel => goals[panel] < 1)) state.goal[name] = 0;
  syncButtons();
}
function setGroup(name, out) {
  state.goal[name] = out ? 1 : 0;
  // Nothing comes out through a closed curtain.
  if (out) for (const panel of BEHIND[name]) state.curtainGoal[panel] = 1;
  syncButtons();
}

const approach = (value, goal, step) => (value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step));

function advance(delta) {
  for (const panel of PANELS) {
    // A curtain waits for the things in front of it before it closes over them.
    const blocked = GROUPS.some(name => state.phase[name] > 0.001 && BEHIND[name].includes(panel));
    const goal = blocked ? Math.max(state.curtainGoal[panel], state.curtain[panel], 0.98) : state.curtainGoal[panel];
    state.curtain[panel] = approach(state.curtain[panel], goal, delta / CURTAIN_SECONDS);
  }
  for (const name of GROUPS) {
    const open = BEHIND[name].every(panel => state.curtain[panel] > 0.9);
    const goal = open ? state.goal[name] : Math.min(state.goal[name], state.phase[name]);
    state.phase[name] = approach(state.phase[name], goal, delta / GROUP_SECONDS);
  }
}

function updateScene() {
  const drop = (p.curtain.top - p.curtain.bottom) * M;
  const centreY = ((p.curtain.top + p.curtain.bottom) / 2) * M;
  const perFold = p.curtain.strips / p.curtain.folds;
  scene.curtains.forEach((curtain, panel) => {
    const { layout, stripWidth, zMin, zMax } = curtainLayout(state.curtain[panel], { ...p.curtain, from: curtain.from, to: curtain.to, side: curtain.side });
    curtain.strips.forEach((part, index) => {
      const { x, z, angle } = layout[index];
      // Each strip runs along the cloth (a little long, so neighbours overlap at the bends) and is as thick as the cloth.
      const c = Math.cos(angle), s = Math.sin(angle), w = stripWidth * 1.12 * M, d = p.curtain.thickness * M;
      const m = part.matrix;
      m[0] = c * w; m[2] = s * w; m[5] = drop; m[8] = -s * d; m[10] = c * d;
      m[12] = x * M; m[13] = centreY; m[14] = z * M;
      // Cloth is darker down in a fold than on the ridge that faces the room.
      const depth = (z - zMin) / Math.max(zMax - zMin, 1e-6);
      const shade = 0.58 + 0.42 * depth * depth * (3 - 2 * depth);
      for (let channel = 0; channel < 3; channel++) part.material.color[channel] = part.base[channel] * shade;
    });
    // One glider per fold, on the track above the cloth.
    curtain.gliders.forEach((part, fold) => {
      const m = part.matrix;
      m[0] = 0.012; m[5] = (p.niche.height - p.curtain.track - p.curtain.top + 0.6) * M; m[10] = 0.012;
      m[12] = layout[Math.floor(fold * perFold)].x * M;
      m[13] = ((p.niche.height - p.curtain.track + p.curtain.top - 0.6) / 2) * M;
      m[14] = p.curtain.plane * M;
    });
  });
  for (const name of GROUPS) {
    const entries = scene.groups[name] ?? [];
    entries.forEach(({ part, item }, index) => {
      const offset = itemOffset(staggered(state.phase[name], index, entries.length), item.hangs);
      part.matrix[13] = (item.y + offset.y) * M;
      part.matrix[14] = (item.z + offset.z) * M;
    });
  }
}

const settled = () => PANELS.every(panel => state.curtain[panel] === state.curtainGoal[panel]) && GROUPS.every(name => state.phase[name] === state.goal[name]);

// ---------- the tour: everything once, in order ----------

let tour = 0;
async function playAll() {
  const run = ++tour;
  const until = () => new Promise(resolve => {
    const check = () => (run !== tour || settled() ? resolve() : requestAnimationFrame(check));
    requestAnimationFrame(check);
  });
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  $('#tour').setAttribute('aria-pressed', 'true');
  const steps = [
    () => setCurtain([0, 0]), () => setCurtain([1, 1]),
    ...GROUPS.flatMap(name => [() => setGroup(name, true), () => setGroup(name, false)]),
    () => setCurtain([0, 0]), () => setCurtain([1, 0]), () => setCurtain([0, 0]), () => setCurtain([0, 1]), () => setCurtain([0, 0]),
  ];
  for (const step of steps) {
    if (run !== tour) return;
    step();
    await until();
    await pause(350);
  }
  if (run === tour) $('#tour').setAttribute('aria-pressed', 'false');
}
function stopTour() {
  tour++;
  $('#tour').setAttribute('aria-pressed', 'false');
}

// ---------- camera ----------

const canvas = $('#view');
const PHONE = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 520px)');
const view = { target: [0.78, 1.22, 0.3], yaw: 0.5, pitch: 0.1, distance: 5.4, fov: 36 };

function eyeOf(camera) {
  const flat = Math.cos(camera.pitch) * camera.distance;
  return [camera.target[0] + Math.sin(camera.yaw) * flat, camera.target[1] + Math.sin(camera.pitch) * camera.distance, camera.target[2] + Math.cos(camera.yaw) * flat];
}
function project(point) {
  const eye = eyeOf(view);
  let fx = view.target[0] - eye[0], fy = view.target[1] - eye[1], fz = view.target[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz);
  fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const vx = point[0] - eye[0], vy = point[1] - eye[1], vz = point[2] - eye[2];
  const depth = vx * fx + vy * fy + vz * fz;
  if (depth < 0.1) return null;
  const tan = Math.tan((view.fov * Math.PI) / 360);
  const aspect = canvas.clientWidth / canvas.clientHeight;
  return [(((vx * rx + vz * rz) / (depth * tan * aspect) + 1) / 2) * canvas.clientWidth, ((1 - (vx * ux + vy * uy + vz * uz) / (depth * tan)) / 2) * canvas.clientHeight];
}

// One finger (or the mouse) turns the view; two fingers pinch to zoom.
const pointers = new Map();
let pinch = 0;
const spread = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
canvas.addEventListener('pointerdown', event => {
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  canvas.setPointerCapture(event.pointerId);
  if (pointers.size === 2) pinch = spread();
});
canvas.addEventListener('pointermove', event => {
  const last = pointers.get(event.pointerId);
  if (!last) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 2) {
    const now = spread();
    if (pinch > 0 && now > 0) view.distance = Math.max(2.2, Math.min(12, (view.distance * pinch) / now));
    pinch = now;
  } else if (pointers.size === 1) {
    view.yaw = Math.max(-1.45, Math.min(1.45, view.yaw - (event.clientX - last.x) * 0.006));
    view.pitch = Math.max(-0.15, Math.min(1.2, view.pitch + (event.clientY - last.y) * 0.005));
  }
});
for (const type of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(type, event => { pointers.delete(event.pointerId); pinch = 0; });
}
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  view.distance = Math.max(2.2, Math.min(12, view.distance * Math.exp(event.deltaY * 0.0012)));
}, { passive: false });

// ---------- labels and the cut list ----------

const labelLayer = $('#labels');
const labels = design.labels.map(label => {
  const element = document.createElement('span');
  element.textContent = label.text;
  labelLayer.append(element);
  return { element, at: label.at.map(value => value * M) };
});
function updateLabels() {
  if (labelLayer.hidden) return;
  for (const label of labels) {
    const spot = project(label.at);
    label.element.style.display = spot ? '' : 'none';
    if (spot) label.element.style.transform = `translate(-50%, -50%) translate(${spot[0]}px, ${spot[1]}px)`;
  }
}

function fillCutList() {
  const list = cutList(design);
  const number = value => (Number.isInteger(value) ? value : value.toFixed(1));
  $('#cuts tbody').innerHTML = list.rows.map(row =>
    `<tr><td>${row.count}×</td><td>${number(row.length)} × ${number(row.width)} × ${number(row.thickness)}</td><td>${row.uses}</td></tr>`).join('');
  $('#cuts-total').textContent = `${list.pieces} pieces, ${list.metres.toFixed(1)} m of plank in total. All sizes in cm, length × width × thickness.`;
  $('#hardware').innerHTML = list.hardware.map(row => `<li>${row.item} — ${number(row.length)} cm</li>`).join('');
  $('#capacity').textContent = `${design.capacity.needed} pairs stored, room for ${design.capacity.pairs}. ${p.counts.jackets} jackets, ${p.counts.hoodies} hoodies.`;
}

// ---------- controls ----------

function syncButtons() {
  for (const button of document.querySelectorAll('[data-curtain]')) button.setAttribute('aria-pressed', String(button.dataset.curtain === state.curtainGoal.join(',')));
  for (const button of document.querySelectorAll('[data-group]')) button.setAttribute('aria-pressed', String(state.goal[button.dataset.group] === 1));
}
for (const button of document.querySelectorAll('[data-curtain]')) {
  button.addEventListener('click', () => { stopTour(); setCurtain(button.dataset.curtain.split(',').map(Number)); });
}
for (const button of document.querySelectorAll('[data-group]')) {
  button.addEventListener('click', () => { stopTour(); setGroup(button.dataset.group, state.goal[button.dataset.group] !== 1); });
}
$('#tour').addEventListener('click', () => ($('#tour').getAttribute('aria-pressed') === 'true' ? stopTour() : playAll()));
$('#collapse').addEventListener('click', event => {
  const collapsed = $('#controls').classList.toggle('collapsed');
  event.currentTarget.textContent = collapsed ? 'Show' : 'Hide';
  event.currentTarget.setAttribute('aria-expanded', String(!collapsed));
  // On a phone the card covers the bottom of the screen, so the closet is framed above it; collapsed, it gets the whole screen.
  if (PHONE.matches) Object.assign(view, collapsed ? { distance: 8.2, target: [0.78, 1.15, 0.3] } : { distance: 11, target: [0.78, 0.1, 0.3] });
});
$('#toggle-labels').addEventListener('click', event => {
  labelLayer.hidden = !labelLayer.hidden;
  event.currentTarget.setAttribute('aria-pressed', String(!labelLayer.hidden));
});
$('#toggle-cuts').addEventListener('click', event => {
  $('#cutlist').hidden = !$('#cutlist').hidden;
  event.currentTarget.setAttribute('aria-pressed', String(!$('#cutlist').hidden));
});

// ---------- renderer and loop ----------

// The key light comes in low through the open front, so the shelves do not shade the whole back wall.
const LIGHT = [0.35, 0.38, 1];
const lightLength = Math.hypot(...LIGHT);
const SHADOW = { target: [0.78, 1.25, 0.3], eye: [0.78, 1.25, 0.3].map((value, axis) => value + (LIGHT[axis] / lightLength) * 7), up: [0, 1, 0], extent: 2.4, near: 0.5, far: 14 };

let renderer;
try {
  renderer = new Renderer67(canvas, scene.parts, {
    world: true,
    ground: false,
    hdr: true,
    samples: 4,
    pixelRatio: Math.min(devicePixelRatio, 2),
    shadowBounds: SHADOW,
    environment: {
      lightDirection: LIGHT,
      keyColor: [1, 0.96, 0.9],
      keyIntensity: 1.7,
      fillIntensity: 1.1,
      ambientIntensity: 1.7,
      skyTop: [0.8, 0.78, 0.74],
      skyBottom: [0.8, 0.77, 0.72],
      fogColor: [0.74, 0.73, 0.71],
      fogDensity: 0.004,
    },
  });
} catch (error) {
  $('#error').hidden = false;
  $('#error').textContent = `67js could not start (it needs WebGL2).\n\n${error.message}`;
  throw error;
}
addEventListener('resize', () => renderer.resize());

fillCutList();
if (PHONE.matches) {
  Object.assign(view, { distance: 11, target: [0.78, 0.1, 0.3] });
  $('#cutlist').hidden = true;
  $('#toggle-cuts').setAttribute('aria-pressed', 'false');
}
syncButtons();
updateScene();

const runtime = createRuntime(renderer, {
  mode: 'variable',
  systems: [{ name: 'closet', update(delta) { advance(delta); updateScene(); } }],
  frame: context => {
    renderer.updateParts(scene.dynamic);
    renderer.shadowsDirty = true;
    updateLabels();
    return { eye: eyeOf(view), target: view.target, fov: view.fov, time: context.elapsedSeconds, effects: { vignette: 0.12, contrast: 1.03 } };
  },
});
runtime.start();

// Handles for the console and for the screenshot script. `snap` jumps straight to the goal.
window.closet = {
  design, state, view, renderer, runtime, syncButtons, setCurtain, setGroup, playAll, settled,
  snap() {
    for (let step = 0; step < 400 && !settled(); step++) advance(0.1);
    updateScene();
  },
};
