import { chromium } from 'playwright';
import { createServer } from 'vite';
import { writeFileSync, mkdirSync } from 'node:fs';
const views = JSON.parse(process.env.VIEWS || '[]');
mkdirSync('tests/e2e/out', { recursive: true });
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--no-sandbox', '--js-flags=--max-old-space-size=900'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', e => errs.push(String(e)));
page.on('crash', () => errs.push('PAGE CRASHED'));
await page.goto('http://localhost:5199/?debug&new&q=' + (process.env.Q || 'low'));
await page.waitForFunction(() => window.__ready === true, null, { timeout: 45000 });
console.log('ready');
for (const v of views) {
  await page.evaluate(v => window.__game.teleport(v.x, v.y, v.z, v.yaw, v.pitch), v);
  await page.evaluate(() => { const g = window.__game; g.player.flashlightOn = false; g.player.flashlight.light.enabled = false; }); await page.waitForTimeout(500);
  const url = await page.evaluate(() => window.__game.capture());
  writeFileSync(`tests/e2e/out/${v.name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log('shot', v.name);
}
console.log('errors', errs.slice(0, 5).join(' | '));
await browser.close(); await server.close();
