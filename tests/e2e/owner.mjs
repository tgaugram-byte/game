import { chromium } from 'playwright';
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
const t0 = Date.now(); const log = m => console.log(((Date.now() - t0) / 1000).toFixed(1), m);
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
await page.goto('http://localhost:5199/?new&bright&noprops&q=low');
await page.waitForFunction(() => window.__ready === true, null, { timeout: 38000 });
log('ready');
await page.evaluate(() => document.querySelector('.mm-item[data-k=new]').click());
await page.waitForFunction(() => !!window.__game.enemy, null, { timeout: 5000 });
log('story');
const views = JSON.parse(process.env.V || '[["enemy_front",13.4,9.0,180,8]]');
for (const [name, x, z, yaw, pitch] of views) {
  await page.evaluate(([x, z, yaw, pitch, name]) => { const g = window.__game; g.enemy.spawn(new g.enemy.pos.constructor(13.4, 0, 10.6), 'Idle', 999); g.enemy.yaw = 180; g.teleport(x, name==='attic'?5.9:(name==='pipes'?-2.5:0), z, yaw, pitch); g.player.flashlightOn = true; }, [x, z, yaw, pitch, name]);
  await page.waitForTimeout(600);
  const u = await page.evaluate(() => window.__game.capture());
  writeFileSync(`tests/e2e/out/${name}.png`, Buffer.from(u.split(',')[1], 'base64'));
  log(name);
}
await browser.close(); process.exit(0);
