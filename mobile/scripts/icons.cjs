// Turns the design's icons (Lucide, ISC licence) and the specialties' shapes into one path each,
// so a screen draws an icon as a single <Path>. Run: node scripts/icons.cjs
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '..', '..', 'docs', 'app-design', 'source', 'src');
const icons = { ...JSON.parse(fs.readFileSync(path.join(from, 'lucide.json'), 'utf8')), ...JSON.parse(fs.readFileSync(path.join(from, 'extra-icons.json'), 'utf8')) };
const at = (s) => Object.fromEntries([...s.matchAll(/([a-z0-9]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const n = (x) => +(+x).toFixed(3);
// Joined into one path, a shape may not begin with a relative move: it would start from the end of the one before it
const NUM = '-?(?:\\d+\\.?\\d*|\\.\\d+)', FIRST = new RegExp(`^m\\s*(${NUM})[\\s,]*(${NUM})([^]*)$`);
const start = (d) => { const m = d.match(FIRST); return m ? `M${m[1]} ${m[2]}${/^\s*[-.\d]/.test(m[3]) ? 'l' : ''}${m[3].trimStart()}` : d; };
function one(markup) {
  return [...markup.matchAll(/<(\w+)([^>]*?)\/?>/g)].map(([, tag, raw]) => {
    const a = at(raw);
    if (tag === 'path') return start(a.d);
    if (tag === 'circle') return `M${n(a.cx - a.r)} ${a.cy}a${a.r} ${a.r} 0 1 0 ${n(2 * a.r)} 0a${a.r} ${a.r} 0 1 0 ${n(-2 * a.r)} 0`;
    if (tag === 'line') return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
    if (tag === 'rect') {
      const x = +(a.x || 0), y = +(a.y || 0), w = +a.width, h = +a.height, r = Math.min(+(a.rx || a.ry || 0), w / 2, h / 2);
      return r ? `M${n(x + r)} ${y}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${w}v${h}h${-w}z`;
    }
    throw new Error('unknown shape ' + tag);
  }).join('');
}
const data = fs.readFileSync(path.join(from, 'data.js'), 'utf8');
const pick = (name) => { const m = data.match(new RegExp('const ' + name + '=(\\{.*?\\});?\\r?\\n')) || data.match(new RegExp('const ' + name + '=(\\{[\\s\\S]*?\\});?(?:\\nconst|$)')); return JSON.parse(m[1]); };
const GLYPH = pick('GLYPH'), BRAND = pick('BRAND');
const out = `// Made by scripts/icons.cjs from the approved design. Do not edit by hand.
// Icons: Lucide (ISC). Shapes of the specialties: Font Awesome Free (CC BY 4.0), as on the website.
export const ICONS = {
${Object.entries(icons).map(([k, v]) => `  '${k}': '${one(v)}',`).join('\n')}
} as const;
export type IconName = keyof typeof ICONS;

export const GLYPHS: Record<string, readonly [number, number, string]> = {
${Object.entries({ ...GLYPH, ...BRAND }).map(([k, v]) => `  '${k}': [${v[0]}, ${v[1]}, '${v[2]}'],`).join('\n')}
};
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', 'kit', 'icon-data.ts'), out);
console.log(Object.keys(icons).length, 'icons', Object.keys(GLYPH).join(' '), '|', Object.keys(BRAND).join(' '), Math.round(out.length / 1024) + 'KB');
