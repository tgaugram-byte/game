import { chromium } from 'playwright';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
await page.goto('http://localhost:5199/?new&q=low');
await page.waitForFunction(() => window.__ready === true && window.__level, null, { timeout: 50000 });
const out = await page.evaluate(() => {
  const g = window.__game, L = window.__level, issues = [];
  const props = [];
  for (const lv of ['B', 'G', 'F']) for (const h of g.props.byLevel[lv]) {
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const r of h.findComponents('render')) for (const mi of r.meshInstances) {
      const b = mi.aabb, c = b.center, e = b.halfExtents;
      mn = [Math.min(mn[0], c.x - e.x), Math.min(mn[1], c.y - e.y), Math.min(mn[2], c.z - e.z)];
      mx = [Math.max(mx[0], c.x + e.x), Math.max(mx[1], c.y + e.y), Math.max(mx[2], c.z + e.z)];
    }
    props.push({ name: h.name, lv, mn, mx });
  }
  const T = (lv, axis, at) => { const f = L.LEVELS[lv].footprint; const ext = axis === 'h' ? (at === f.z0 || at === f.z1) : (at === f.x0 || at === f.x1); return ext ? 0.2 : 0.08; };
  for (const p of props) {
    const cx = (p.mn[0] + p.mx[0]) / 2, cz = (p.mn[2] + p.mx[2]) / 2;
    const room = L.ROOMS.find(r => r.level === p.lv && cx > r.x0 && cx < r.x1 && cz > r.z0 && cz < r.z1);
    if (!room) { issues.push(`${p.name}: centre outside any room (${cx.toFixed(2)},${cz.toFixed(2)})`); continue; }
    const ix0 = room.x0 + T(p.lv, 'v', room.x0), ix1 = room.x1 - T(p.lv, 'v', room.x1), iz0 = room.z0 + T(p.lv, 'h', room.z0), iz1 = room.z1 - T(p.lv, 'h', room.z1);
    const pen = [ix0 - p.mn[0], p.mx[0] - ix1, iz0 - p.mn[2], p.mx[2] - iz1].map(v => +v.toFixed(2));
    if (Math.max(...pen) > 0.03) issues.push(`${p.name} @${room.id}: into wall W${pen[0]} E${pen[1]} N${pen[2]} S${pen[3]}`);
    for (const o of L.OPENINGS) {
      if (o.level !== p.lv || o.kind === 'window') continue;
      const a0 = o.c - o.w / 2 - 0.1, a1 = o.c + o.w / 2 + 0.1;
      const z = o.axis === 'h' ? [o.at - 1.0, o.at + 1.0] : null;
      const hit = o.axis === 'h' ? (p.mx[0] > a0 && p.mn[0] < a1 && p.mx[2] > z[0] && p.mn[2] < z[1]) : (p.mx[2] > a0 && p.mn[2] < a1 && p.mx[0] > o.at - 1.0 && p.mn[0] < o.at + 1.0);
      if (hit && p.mn[1] < L.LEVELS[p.lv].y + 1.9) issues.push(`${p.name} @${room.id}: blocks doorway ${o.id}`);
    }
    if (p.lv === 'F' || p.lv === 'G') for (const o of L.OPENINGS.filter(o => o.kind === 'window' && o.level === p.lv)) {
      const a0 = o.c - o.w / 2, a1 = o.c + o.w / 2, sill = L.LEVELS[p.lv].y + o.sill;
      const hit = o.axis === 'h' ? (p.mx[0] > a0 && p.mn[0] < a1 && Math.min(Math.abs(p.mn[2] - o.at), Math.abs(p.mx[2] - o.at)) < 0.45) : (p.mx[2] > a0 && p.mn[2] < a1 && Math.min(Math.abs(p.mn[0] - o.at), Math.abs(p.mx[0] - o.at)) < 0.45);
      if (hit && p.mx[1] > sill + 0.05) issues.push(`${p.name} @${room.id}: covers window ${o.id}`);
    }
  }
  for (let i = 0; i < props.length; i++) for (let j = i + 1; j < props.length; j++) {
    const a = props[i], b = props[j]; if (a.lv !== b.lv) continue;
    const ox = Math.min(a.mx[0], b.mx[0]) - Math.max(a.mn[0], b.mn[0]), oz = Math.min(a.mx[2], b.mx[2]) - Math.max(a.mn[2], b.mn[2]), oy = Math.min(a.mx[1], b.mx[1]) - Math.max(a.mn[1], b.mn[1]);
    if (ox > 0.05 && oz > 0.05 && oy > 0.05) issues.push(`overlap ${a.name} x ${b.name} (${ox.toFixed(2)}x${oz.toFixed(2)})`);
  }
  return { issues, sizes: props.map(p => `${p.name} ${(p.mx[0]-p.mn[0]).toFixed(2)}x${(p.mx[2]-p.mn[2]).toFixed(2)}x${(p.mx[1]-p.mn[1]).toFixed(2)}`) };
});
console.log(out.issues.join('\n'));
console.log('--- sizes'); console.log([...new Set(out.sizes)].join('\n'));
await browser.close(); await server.close();
