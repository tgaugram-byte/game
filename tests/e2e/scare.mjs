import { chromium } from 'playwright';
import { preview } from 'vite';
import { writeFileSync } from 'node:fs';
const t0 = Date.now(); const log = m => console.log(((Date.now() - t0) / 1000).toFixed(1), m);
const server = await preview({ preview: { port: 5199 }, logLevel: 'error' });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await page.goto('http://localhost:5199/?new&bright&noprops&q=low');
await page.waitForFunction(() => window.__ready === true, null, { timeout: 38000 });
await page.evaluate(() => document.querySelector('.mm-item[data-k=new]').click());
await page.waitForFunction(() => !!window.__haunt, null, { timeout: 6000 });
log('haunt ready');
const shots = JSON.parse(process.env.V || '[]');
for (const [name, x, y, z, yaw, pitch, ev] of shots) {
  await page.evaluate(([x, y, z, yaw, pitch, ev]) => { const g = window.__game; g.enemy.spawn(new g.enemy.pos.constructor(13.4, 0, 10.6), 'Idle', 999); g.teleport(x, y, z, yaw, pitch); g.player.flashlightOn = true; window.__haunt.active = null; }, [x, y, z, yaw, pitch, ev]);
  await page.waitForTimeout(350);
  const r = await page.evaluate(ev => ev ? window.__haunt.run(ev) : null, ev);
  await page.waitForTimeout(Number(process.env.W || 700));
  const u = await page.evaluate(() => window.__game.capture());
  writeFileSync(`tests/e2e/out/${name}.png`, Buffer.from(u.split(',')[1], 'base64'));
  log(name + ' ran=' + r + ' active=' + await page.evaluate(() => window.__haunt.active?.name));
}
console.log('ERRORS', JSON.stringify([...new Set(errs)].slice(0, 15), null, 1));
await browser.close(); process.exit(0);
