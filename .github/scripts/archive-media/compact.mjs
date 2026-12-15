import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

// Only work on the disposable Pages build. Never touch the current edition,
// the six previous editions, the editorial sources or the original artwork.
const root = await fs.realpath(process.argv[2]);
const read = file => fs.readFile(path.join(root, file),'utf8');
if (!(await read('mirror-plan.html')).includes('janet-public-artifact') ||
    await fs.stat(path.join(root, '.git')).catch(() => null)) throw Error('Expected prepared Pages copy');
const {latest_edition_id: latest, editions} = JSON.parse(await read('data/news-index.json'));
const valid = /^\d{4}-\d\d-\d\d(?:-v\d+)?$/;
if (!valid.test(latest) || !editions.some(e => e.edition_id === latest)) throw Error('Unknown current issue');
const dates = [...new Set(editions.map(e => e.date))].sort().reverse();
const queue = [];
const search = {}, sources = new Map(), issues = [];
const since = new Date(Date.parse(latest.slice(0,10)) - 29*86400000).toISOString().slice(0,10);
for (const {edition_id:id,date} of editions) {
  if (!valid.test(id)) continue;
  const content = JSON.parse(await read('data/' + id + '/content.json'));
  const items = Object.values(content.sections || {}).flatMap(s => s.items || []);
  if (id === latest) {
    // Check actual pixels, not just a 200 status and a plausible header.
    for (const {image} of items) {
      if (!/^images[/][A-Za-z0-9._-]+$/.test(image)) throw Error('Bad current image path');
      await sharp(path.join(root,'data',id,image), {failOn:'error'}).stats();
    }
  }
  search[id] = items.filter(x => x.title).map(x=>[x.title,x.source || '']);
  if (date < since || date > latest.slice(0,10) || !items.length) continue;
  issues.push(id);
  for (const item of items) {
    let host;
    try { host = new URL(item.url).hostname.toLowerCase().replace(/^www[.]/,''); } catch { continue; }
    if (!host) continue;
    if (!sources.has(host)) sources.set(host,{host, stories:0, days:new Set(), images:0});
    const row=sources.get(host);
    row.days.add(date);
    row.stories++;
    if (/^https?:[/][/]/i.test(item.image_source_url || '')) row.images++;
  }
}
const coverage = [...sources.values()].map(x=>({...x,days:x.days.size}))
  .sort((a,b)=>b.stories-a.stories || a.host.localeCompare(b.host));
await fs.writeFile(path.join(root,'data/archive-search.json'),JSON.stringify({latest,search}));
await fs.writeFile(path.join(root,'data/source-coverage.json'),JSON.stringify({latest,since,issues,coverage}));
await sharp(path.join(root,'data',latest,'cover.png')).resize(850).webp({quality:86})
  .toFile(path.join(root,'data',latest,'preview.webp'));

for (const {edition_id:id,date} of editions) {
  if (!valid.test(id) || !id.startsWith(date) || id === latest || date >= dates[6] || dates.length <= 7) continue;
  const dir = 'data/' + id;
  for (const part of [dir, dir + '/images']) {
    const entries = await fs.readdir(path.join(root, part), {withFileTypes:true}).catch(e => {
      if (e.code === 'ENOENT') return [];
      throw e;
    });
    for (const f of entries) {
      if (!f.isFile() || !(part === dir ? f.name === 'cover.png' : /\.(?:png|jpe?g|webp|avif|gif)$/i.test(f.name))) continue;
      queue.push(part + '/' + f.name);
    }
  }
}
const changes = [], warnings = [], invalid = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
sharp.concurrency(1);
sharp.cache(false);
async function optimize(file) {
  const dest = path.join(root, file);
  const {size} = await fs.stat(dest);

  if (await fs.realpath(dest) !== dest) throw Error('Unexpected media symlink');
  const input = await fs.readFile(dest);
  // Some legacy "images" are saved webpages, scripts or fonts. Never
  // offer those as pictures. Keep all originals in Git for editorial review.
  const signature = input.subarray(0,12).toString('hex');
  if (!/^(89504e470d0a1a0a|ffd8ff|47494638|52494646.{8}57454250|.{8}66747970)/.test(signature)) {
    if (file.endsWith('/cover.png')) throw Error('Invalid cover '+file);
    invalid.push(file);
    return;
  }
  if (size < 120000 || !/^(89504e47|ffd8ff)/.test(signature)) return;
  let output;
  try {
    const img = sharp(input, {failOn:'error'});
    const info = await img.metadata();
    if (!['png','jpeg'].includes(info.format) || info.pages > 1 || info.orientation > 1) return;
    const width = file.endsWith('/cover.png') ? 1400 : 1440;
    img.resize({width, withoutEnlargement:true});
    output = await (info.format === 'png'
      ? img.png({palette:true, colours:256, effort:1, dither:0.6})
      : img.jpeg({quality:81, progressive:true})).toBuffer();
    if (output.length >= size * .92) return;
    const check = await sharp(output).metadata();
    if (check.format !== info.format || check.width !== Math.min(info.width,width) ||
        Math.abs(check.height - info.height * check.width / info.width) > 1) throw Error('Dimensions changed unexpectedly');
    await sharp(output).stats();
  } catch {
    warnings.push(file); // Non-standard legacy images stay byte-identical.
    return;
  }
  await fs.writeFile(dest + '.compact', output, {flag:'wx'});
  await fs.rename(dest + '.compact',dest);
  changes.push({file, original:hash(input), public:hash(output), saved:size-output.length});
}
const jobs = [...new Set(queue)];
await Promise.all(Array.from({length:3},async () => {
  while (jobs.length) await optimize(jobs.pop());
}));
// Only replace a figure in the rendered copy when an exact article matches.
for (const id of new Set(invalid.map(f => f.split('/')[1]))) {
  const dir = 'data/' + id + '/';
  const items = Object.values(JSON.parse(await read(dir+'content.json')).sections || {}).flatMap(s=>s.items || []);
  const original = await read(dir+'output.html');
  let html = original;
  for (const file of invalid.filter(f=>f.startsWith(dir))) {
    const name = file.slice(dir.length);
    const item = items.find(x=>x.image===name);
    if (item && /^https?:[/][/]/i.test(item.url)) {
      const url = new URL(item.url).href.replaceAll('&','&amp;').replaceAll('"','&quot;');
      html = html.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi, block =>
        block.includes('src="'+name+'"') ? '<p class="item-meta">历史配图缺失 · <a rel="noopener" target="_blank" href="'+url+'">查看报道原文 ↗</a></p>' : block);
    }
    if (html.includes('src="'+name+'"')) throw Error('Unresolved archive image: '+file);
    // Omit invalid downloads only from this disposable build.
    await fs.unlink(path.join(root,file));
  }
  if (html !== original) await fs.writeFile(path.join(root, dir+'output.html'),html);
}
const saved = changes.reduce((sum,c)=>sum+c.saved,0);
await fs.writeFile(root+'.archive-media.json',JSON.stringify({latest, saved, invalid, warnings, changes},null,2));
console.log('archive_media', {files:changes.length, saved, kept_on_error:warnings.length, invalid_downloads:invalid.length});
