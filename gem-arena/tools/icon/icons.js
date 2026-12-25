// Renders the Last Rank app icon (Kael from the real engine + 2D composition). Picked: A (sunburst).
//   node gem-arena/tests/play.mjs gem-arena/tools/icon/icons.js --size 932x430 --dpr 1
// Writes icon-<job>.png next to this file; resize into gem-arena/icons with ffmpeg (lanczos).
const fs = process.getBuiltinModule('fs');
const OUT = process.argv[2].replace(/[^/]*$/, '');
await evalJS(fs.readFileSync(OUT + 'kael-render.js', 'utf8'));
await evalJS(fs.readFileSync(OUT + 'compose.js', 'utf8'));
const jobs = JSON.parse(fs.readFileSync(OUT + 'jobs.json', 'utf8'));
for (const [name, [opt, pose, mask]] of Object.entries(jobs)) {
  const url = await evalJS(`__icon(${JSON.stringify(opt)}, ${JSON.stringify(pose)}, ${!!mask})`);
  fs.writeFileSync(OUT + 'icon-' + name + '.png', Buffer.from(url.split(',')[1], 'base64'));
}
console.log('done', Object.keys(jobs).join(','));
