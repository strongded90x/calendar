// Renders launcher icons and the widget preview from icons/icon.svg. Run: node android/tools/images.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const res = path.join(root, 'android', 'res');
const svg = fs.readFileSync(path.join(root, 'icons', 'icon.svg'), 'utf8');
const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const glyph = inner.replace(/<rect width="512" height="512" rx="112" fill="#e5412d"\/>/, '');
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const shot = async (w, h, html, file) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
    await p.waitForTimeout(50);
    await p.screenshot({ path: file, omitBackground: true });
  };
  for (const [d, k] of Object.entries(dens)) {
    const s = Math.round(48 * k), f = Math.round(108 * k);
    await shot(s, s, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${s}" height="${s}">${inner}</svg>`, path.join(res, `mipmap-${d}`, 'ic_launcher.png'));
    await shot(f, f, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${f}" height="${f}"><g transform="translate(256 256) scale(0.866) translate(-256 -256)">${glyph}</g></svg>`, path.join(res, `mipmap-${d}`, 'ic_launcher_fg.png'));
  }
  // widget picker preview: the wide layout at 250 x 110 dp, drawn at 2x
  await p.setViewportSize({ width: 500, height: 220 });
  await p.setContent(`<html><body style="margin:0;background:transparent;font-family:Roboto,Arial,sans-serif">
    <div style="width:500px;height:220px;border-radius:48px;background:#fff;display:flex;overflow:hidden">
      <div style="width:236px;background:#e5412d;color:#fff;padding:24px 20px 20px 28px;box-sizing:border-box;display:flex;flex-direction:column">
        <div style="font-weight:700;font-size:32px;line-height:1.15">Monday</div>
        <div style="font-size:26px;opacity:.9">December</div>
        <div style="flex:1;display:flex;align-items:center;font:700 120px/0.8 'Roboto Condensed','Arial Narrow',Arial,sans-serif;letter-spacing:-5px">21</div>
      </div>
      <div style="flex:1;min-width:0;padding:18px 24px 18px 28px;display:flex;flex-direction:column;justify-content:center;gap:12px">
        ${[['#039be5', 'Design review', 'Today · 15:00'], ['#ec4f8c', 'Book club', 'Tomorrow · 19:00'], ['#33b679', 'Ski trip', 'Tue 29']].map(([c, t, s]) =>
          `<div style="display:flex;gap:16px;min-width:0"><span style="color:${c};font-size:18px;padding-top:5px">●</span><div style="min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><div style="font-weight:700;font-size:26px;color:#17171a;line-height:1.2">${t}</div><div style="font-size:20px;color:#6f6f77;line-height:1.25">${s}</div></div></div>`).join('')}
      </div>
    </div></body></html>`);
  fs.mkdirSync(path.join(res, 'drawable-nodpi'), { recursive: true });
  await p.screenshot({ path: path.join(res, 'drawable-nodpi', 'widget_preview.png'), omitBackground: true });
  await b.close();
})();
