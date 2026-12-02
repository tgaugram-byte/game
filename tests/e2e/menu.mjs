import { chromium } from 'playwright';
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const log = m => console.log(new Date().toISOString().slice(11, 19), m);
const errs = []; page.on('pageerror', e => errs.push(String(e)));
await page.goto('http://localhost:5199/?new&q=low');
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
log('ready');
await page.waitForTimeout(3800);
const bg = await page.evaluate(() => window.__game.capture());
writeFileSync('tests/e2e/out/menu_bg.png', Buffer.from(bg.split(',')[1], 'base64'));
await page.evaluate(() => { document.getElementById('game').style.visibility = 'hidden'; document.body.style.background = '#3a2a1c'; });
// dom shot done separately
await page.evaluate(() => { document.getElementById('game').style.visibility = 'visible'; });
await page.click('.mm-item[data-k=new]');
await page.waitForFunction(() => !!window.__game.enemy, null, { timeout: 15000 });
for (const [name, cam] of [['enemy_front', [13.4, 9.15, 180, 6]], ['enemy_close', [13.4, 9.75, 180, 14]]]) {
  await page.evaluate(([x, z, yaw, pitch]) => { const g = window.__game; g.enemy.spawn(new g.enemy.pos.constructor(13.4, 0, 10.6), 'Idle', 999); g.enemy.yaw = 180; g.teleport(x, 0, z, yaw, pitch); }, cam);
  await page.waitForTimeout(800);
  const u = await page.evaluate(() => window.__game.capture());
  writeFileSync(`tests/e2e/out/${name}.png`, Buffer.from(u.split(',')[1], 'base64'));
}
log('enemy shots; errors: ' + errs.slice(0, 3).join(' | '));
await browser.close(); await server.close();
