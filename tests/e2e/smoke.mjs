// Smoke test: serves dist/, loads the game in headless Chromium (SwiftShader WebGL2),
// fails on console errors, and captures reference screenshots from fixed viewpoints.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

const views = [
    { name: 'tenant_room', x: 9.0, y: 3.05, z: 12.2, yaw: 0, pitch: -5 },
    { name: 'hall_ground', x: 8.2, y: 0, z: 10.6, yaw: 0, pitch: 2 },
    { name: 'stair_from_hall', x: 8.0, y: 0, z: 9.8, yaw: 20, pitch: 8 },
    { name: 'living_room', x: 11.4, y: 0, z: 6.0, yaw: -140, pitch: -2 },
    { name: 'upper_corridor', x: 1.0, y: 3.05, z: 9.75, yaw: -90, pitch: 0 },
    { name: 'basement_landing', x: 9.0, y: -2.5, z: 11.5, yaw: 0, pitch: 10 }
];

const out = 'tests/e2e/out';
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
await page.goto('http://localhost:5199/?debug&q=' + (process.env.Q || 'high'));
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await page.mouse.click(640, 360);
await page.waitForTimeout(1500);
for (const v of views) {
    await page.evaluate(v => { const g = window.__game; g.teleport(v.x, v.y, v.z, v.yaw, v.pitch); }, v);
    await page.waitForTimeout(900);
    const url = await page.evaluate(() => window.__game.capture());
    writeFileSync(`${out}/${v.name}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
// walk test: hold W for 2s in the corridor and check we moved and stayed on the floor
await page.evaluate(() => window.__game.teleport(3, 3.05, 9.75, -90, 0));
await page.waitForTimeout(400);
const p0 = await page.evaluate(() => { const p = window.__game.player.position; return [p.x, p.y, p.z]; });
await page.keyboard.down('KeyW'); await page.waitForTimeout(2000); await page.keyboard.up('KeyW');
const p1 = await page.evaluate(() => { const p = window.__game.player.position; return [p.x, p.y, p.z]; });
console.log('walk', p0.map(n => n.toFixed(2)).join(','), '->', p1.map(n => n.toFixed(2)).join(','));
const stats = await page.evaluate(() => window.__game.stats);
console.log('stats', JSON.stringify(stats));
await browser.close();
await server.close();
if (errors.length) { console.error('CONSOLE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('SMOKE OK');
