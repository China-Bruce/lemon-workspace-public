// 办公室背景音乐：下载 → 统一响度 → 转码 → 带哈希的文件名 → 曲目表 + 授权记录。开发机上运行一次即可，产物进仓库。
// 用法：node scripts/music.mjs        （需要 ffmpeg/ffprobe，带 libopus 与 aac 编码器；会联网到 upload.wikimedia.org）
// 产物：
//   public/music/<id>.<hash8>.webm   Opus 64 kbps（Chrome / Edge / Firefox / 新版 Safari）
//   public/music/<id>.<hash8>.m4a    AAC-LC 64 kbps（旧版 Safari / iOS 的兜底）
//   lib/music-tracks.js              曲目表（服务端读取，进办公室时随页面数据下发；时长用于全办公室同步播放）
//   LICENSES/MUSIC.md                每首曲目的标题、作者、来源页面、授权
// 选曲规则：只用 CC0 / 公有领域（作品本身和这份录音都必须是），逐个核对过 Wikimedia Commons 文件页上的授权模板；
//          不用 CC BY / BY-SA / NC，不用 YouTube / Pixabay / 授权不清楚的来源。源文件用 sha1 校验，来源页面变了会报错。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'music');
const CACHE = process.env.MUSIC_CACHE || path.join(os.tmpdir(), 'lemon-music-src');
const BITRATE = '64k';
const LUFS = -20; // 背景音乐：比一般流媒体（-14）轻一些

// kind：piano / lofi / ambient（面板里显示成「钢琴 / Lo-fi / 氛围」）
export const SOURCES = [
  { id: 'bach-prelude', kind: 'piano', title: '巴赫：C 大调前奏曲 BWV 846', author: 'J. S. Bach（作曲）· Kimiko Ishizaka（演奏，Open Well-Tempered Clavier）',
    file: 'Kimiko Ishizaka - Bach - Well-Tempered Clavier, Book 1 - 01 Prelude No. 1 in C major, BWV 846.ogg', sha1: '520967d5e00d780e1e9ff6344dbbf0bf414530c1', license: 'CC0 1.0' },
  { id: 'goldberg-aria', kind: 'piano', title: '巴赫：哥德堡变奏曲 · 咏叹调', author: 'J. S. Bach（作曲）· Kimiko Ishizaka（演奏，The Open Goldberg Variations）',
    file: 'Kimiko Ishizaka - 01 - Aria.ogg', sha1: 'dc04bd23c1bcbac792f37e1fa5472146634a1fdb', license: 'CC0 1.0' },
  { id: 'gymnopedie-1', kind: 'piano', title: '萨蒂：第一号吉姆诺佩迪', author: 'Erik Satie（作曲）· Teknopazzo（演奏）',
    file: 'Gymnopedie No. 1..ogg', sha1: '1465775de774068e2d0d24b9ea852b323b4fb0d1', license: 'CC0 1.0' },
  { id: 'gnossienne-1', kind: 'piano', title: '萨蒂：第一号格诺西安舞曲', author: 'Erik Satie（作曲）· Jaan Patterson（演奏）',
    file: 'Jaan Patterson - 05 - Gnossiennes No1 ric Alfred Leslie Satie.ogg', sha1: 'b0595166c9340d6b92a86a2f770f4d05b18490f2', license: 'CC0 1.0' },
  { id: 'nocturne-9-2', kind: 'piano', title: '肖邦：降 E 大调夜曲 Op.9 No.2', author: 'Frédéric Chopin（作曲）· Peter Johnston（演奏，Musopen）',
    file: 'Chopin Nocturne No. 2 in E Flat Major, Op. 9.ogg', sha1: '2c27d9180690551cb8c4e05a5b69a92026f6fff9', license: 'CC0 1.0' },
  { id: 'nocturne-72-1', kind: 'piano', title: '肖邦：e 小调夜曲 Op.72 No.1', author: 'Frédéric Chopin（作曲）· Luke Faulkner（演奏，Musopen）',
    file: 'Chopin - Nocturne Op. posth. 72 no. 1.ogg', sha1: '956b71c630fb364245c848230f6e739aaa1533c3', license: 'CC0 1.0' },
  { id: 'softly', kind: 'lofi', title: 'Softly（轻声）', author: 'Loyalty Freak Music（专辑 MELODIES WITH A BEAT）',
    file: 'Loyalty Freak Music - 06 - Softly.ogg', sha1: '45d8a2a0e8654486b05a186db28ece66c8fb17ca', license: 'CC0 1.0' },
  { id: 'work', kind: 'lofi', title: 'Work（工作）', author: 'Loyalty Freak Music（专辑 MELODIES WITH A BEAT）',
    file: 'Loyalty Freak Music - 13 - Work.ogg', sha1: 'ae13e092e39d7d1f90a3404d13ecd115af085264', license: 'CC0 1.0' },
  { id: 'lofi-001', kind: 'lofi', title: 'Lofi Music 001', author: 'Luisalvaz',
    file: 'Lofi music 001.wav', sha1: 'd62e1a98d6cd493a2e2842ad957f86cfab5b953c', license: 'CC0 1.0' },
  { id: 'delicate', kind: 'ambient', title: 'Delicate（轻柔）', author: 'Monplaisir（专辑 Loops）',
    file: 'Monplaisir - 07 - Delicate.ogg', sha1: '753ceb504f33b7d71b1dd7de7ecc062abf5bc2b9', license: 'CC0 1.0' },
  { id: 'ambient-keys', kind: 'ambient', title: '氛围键盘（Yamaha CK61）', author: 'Wilfredo Rafael Rodriguez Hernandez',
    file: 'Ambient music test, Yamaha CK61.flac', sha1: 'fbe9e5fbe4b727fac1608dec68c94a956d9cbd65', license: 'CC0 1.0' },
];
const pageUrl = f => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f.replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')');
const md5Path = f => { const n = f.replace(/ /g, '_'); const h = crypto.createHash('md5').update(n).digest('hex'); return `https://upload.wikimedia.org/wikipedia/commons/${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(n)}`; };
const sha = (buf, a = 'sha1') => crypto.createHash(a).update(buf).digest('hex');
const sh = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 }).toString();

async function fetchSrc(s) {
  fs.mkdirSync(CACHE, { recursive: true });
  const p = path.join(CACHE, s.id + path.extname(s.file));
  if (!fs.existsSync(p) || sha(fs.readFileSync(p)) !== s.sha1) {
    const r = await fetch(md5Path(s.file), { headers: { 'User-Agent': 'LemonWorkspace-music-build/1.0 (https://github.com/China-Bruce)' } });
    if (!r.ok) throw new Error(`${s.id}: 下载失败 HTTP ${r.status}`);
    fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
  const got = sha(fs.readFileSync(p));
  if (got !== s.sha1) throw new Error(`${s.id}: 源文件 sha1 不符（${got}），来源页面可能换了文件，请重新核对授权`);
  return p;
}
const TRIM = 'silenceremove=start_periods=1:start_threshold=-60dB,areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse';
function encode(src, id) {
  // 两遍 loudnorm（linear）：先测量，再按测量值线性增益，不改变动态
  const err = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', src, '-af', `${TRIM},loudnorm=I=${LUFS}:TP=-1.5:LRA=20:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 << 20 }).stderr;
  const j = JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1));
  const af = `${TRIM},loudnorm=I=${LUFS}:TP=-1.5:LRA=20:linear=true:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset},aresample=48000`;
  const tmp = path.join(CACHE, id);
  const outs = {};
  for (const [ext, args] of [['webm', ['-c:a', 'libopus', '-b:a', BITRATE, '-vbr', 'on', '-application', 'audio', '-f', 'webm']], ['m4a', ['-c:a', 'aac', '-b:a', BITRATE, '-movflags', '+faststart', '-f', 'mp4']]]) {
    const f = `${tmp}.${ext}`;
    execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-loglevel', 'error', '-y', '-i', src, '-vn', '-map_metadata', '-1', '-ac', '2', '-af', af, ...args, '-fflags', '+bitexact', f]);
    const buf = fs.readFileSync(f), name = `${id}.${sha(buf, 'sha256').slice(0, 8)}.${ext}`;
    fs.writeFileSync(path.join(OUT, name), buf); outs[ext] = { name, bytes: buf.length };
  }
  const dur = Number(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(OUT, outs.webm.name)]));
  return { outs, dur: Math.floor(dur * 10) / 10 };
}

const tracks = [], fmt = { webm: 0, m4a: 0 };
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/\.(webm|m4a)$/.test(f)) fs.rmSync(path.join(OUT, f));
for (const s of SOURCES) {
  const src = await fetchSrc(s);
  const { outs, dur } = encode(src, s.id);
  tracks.push({ id: s.id, kind: s.kind, title: s.title, author: s.author, license: s.license, source: pageUrl(s.file), duration: dur, webm: '/music/' + outs.webm.name, m4a: '/music/' + outs.m4a.name, bytes: outs.webm.bytes + outs.m4a.bytes });
  fmt.webm += outs.webm.bytes; fmt.m4a += outs.m4a.bytes;
  console.log(`${s.id}: ${dur.toFixed(1)}s  webm ${(outs.webm.bytes / 1024).toFixed(0)} KB  m4a ${(outs.m4a.bytes / 1024).toFixed(0)} KB`);
}
const total = tracks.reduce((a, t) => a + t.bytes, 0), secs = tracks.reduce((a, t) => a + t.duration, 0);
const kbps = b => Math.round(b * 8 / secs / 1000), mbh = b => Math.round(b / secs * 3600 / 1e6);
fs.writeFileSync(path.join(ROOT, 'lib', 'music-tracks.js'), `// 由 scripts/music.mjs 生成，请勿手改。授权记录见 LICENSES/MUSIC.md\n// 共 ${tracks.length} 首，${(secs / 60).toFixed(1)} 分钟，${(total / 1048576).toFixed(1)} MB（Opus ${BITRATE} + AAC ${BITRATE}）\nmodule.exports = ${JSON.stringify(tracks.map(({ bytes, ...t }) => t), null, 1)};\n`);
const KIND = { piano: '钢琴 Piano', lofi: 'Lo-fi', ambient: '氛围 Ambient' };
fs.writeFileSync(path.join(ROOT, 'LICENSES', 'MUSIC.md'), `# 办公室背景音乐的来源与授权 / Office music: sources and licences

办公室右下角 ♪ 面板里的曲目全部来自 Wikimedia Commons，**作品本身和这份录音都是 CC0 1.0（公有领域贡献）**：
可以商用、可以修改、不需要署名。我们仍然在这里和面板的「音乐来源」里列出作者和来源，以示感谢。
逐个核对过文件页上的授权模板（{{cc-zero}} / {{cc0}}，来自 Free Music Archive 的还带有 Commons 的 License review）；
没有使用 CC BY / BY-SA / NC、YouTube、Pixabay 或授权不清楚的来源。

All tracks in the ♪ panel come from Wikimedia Commons. **Both the composition and the recording are CC0 1.0**
(free for commercial use, modification allowed, no attribution required). We credit them here and in the panel's
"Music sources" anyway. Each file page's licence template was checked by hand; nothing CC BY / BY-SA / NC,
YouTube, Pixabay or of unclear licence is used.

处理：去掉首尾静音、统一响度到 ${LUFS} LUFS（线性增益，不压缩动态），转成 Opus ${BITRATE}（WebM）和 AAC-LC ${BITRATE}（M4A）。
Processing: leading/trailing silence trimmed, loudness normalised to ${LUFS} LUFS (linear gain), encoded to Opus ${BITRATE} (WebM) and AAC-LC ${BITRATE} (M4A).
重新生成 / Regenerate: \`node scripts/music.mjs\`

| # | 曲目 Title | 类型 Kind | 作者 Author | 时长 Length | 授权 Licence | 来源 Source |
|---|---|---|---|---|---|---|
${tracks.map((t, i) => `| ${i + 1} | ${t.title} | ${KIND[t.kind]} | ${t.author} | ${Math.floor(t.duration / 60)}:${String(Math.round(t.duration % 60)).padStart(2, '0')} | [${t.license}](https://creativecommons.org/publicdomain/zero/1.0/) | <${t.source}> |`).join('\n')}

合计 / Total: ${tracks.length} 首 tracks, ${(secs / 60).toFixed(1)} min, ${(total / 1048576).toFixed(1)} MB（两种格式合计 / both formats）。
每位收听者 / per listener: Opus 实测平均约 ${kbps(fmt.webm)} kbps ≈ ${mbh(fmt.webm)} MB/小时 hour，AAC ${kbps(fmt.m4a)} kbps ≈ ${mbh(fmt.m4a)} MB/小时 hour（循环播放时浏览器从缓存读，不会重复下载 / loops are served from the browser cache）。
`);
console.log(`共 ${tracks.length} 首，${(secs / 60).toFixed(1)} 分钟，${(total / 1048576).toFixed(1)} MB → public/music/、lib/music-tracks.js、LICENSES/MUSIC.md`);
