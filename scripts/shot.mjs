// Screenshots of the model in a few states, through headless Chrome. Output: shots/<name>.png
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = 6799;
const server = spawn(process.execPath, ['serve.mjs'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(resolve => server.stdout.once('data', resolve));

const shots = [
  { name: 'closed', curtain: [0, 0], out: [] },
  { name: 'open', curtain: [1, 1], out: [] },
  { name: 'left-only', curtain: [1, 0], out: [] },
  { name: 'right-only', curtain: [0, 1], out: [] },
  { name: 'shoes-out', curtain: [1, 1], out: ['daily', 'slippers', 'shoes'] },
  { name: 'clothes-out', curtain: [0, 1], out: ['jackets', 'hoodies'] },
  { name: 'front', curtain: [1, 1], out: [], view: { yaw: 0, pitch: 0.02, distance: 5.2 }, panels: false },
  { name: 'parting', curtain: [0.45, 0.45], out: [], view: { yaw: -0.5, pitch: 0.22, distance: 5 }, panels: false },
  { name: 'curtain-top', curtain: [0.6, 0.2], out: [], view: { yaw: 0.2, pitch: 0.9, distance: 4.2 }, panels: false },
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  page.on('pageerror', error => console.error('page error:', error.message));
  page.on('console', message => { if (message.type() === 'error') console.error('console:', message.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.closet, null, { timeout: 15000 });
  await mkdir(`${root}shots`, { recursive: true });
  for (const shot of shots) {
    await page.evaluate(({ curtain, out, view, panels }) => {
      const { closet } = window;
      for (const name of Object.keys(closet.state.goal)) closet.state.goal[name] = out.includes(name) ? 1 : 0;
      closet.state.curtainGoal = [...curtain];
      closet.state.curtain = [...curtain];
      closet.snap();
      closet.syncButtons();
      Object.assign(closet.view, { yaw: 0.5, pitch: 0.1, distance: 5.4 }, view ?? {});
      for (const id of ['controls', 'cutlist']) document.getElementById(id).style.visibility = panels === false ? 'hidden' : '';
    }, shot);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${root}shots/${shot.name}.png` });
    console.log(`shots/${shot.name}.png`);
  }
} finally {
  await browser.close();
  server.kill();
}
