// 商店扩充的装饰物 / 设施图标（按需加载：打开商店、背包或办公室里有人摆了这些东西时才下载，见 app.js NEED_ART）
// 风格同 icons.js：viewBox 0 0 64 64，底部中心 (32,62) 为落地点；左亮右暗两段式平涂，少量高光
(function () {
  if (!window.Icons || !Icons.register) return;
  const pot = (c1 = '#E9E1D6', c2 = '#D6CBBE') => `<path d="M20 44h24l-3 17a2 2 0 0 1-2 1H25a2 2 0 0 1-2-1z" fill="${c1}"/><path d="M32 44h12l-3 17a2 2 0 0 1-2 1h-7z" fill="${c2}"/><rect x="18" y="41" width="28" height="5" rx="2" fill="${c1}"/>`;
  const vase = (c1, c2, top = 50) => `<path d="M24 ${top}h16l-2 ${62 - top}H26z" fill="${c1}"/><path d="M32 ${top}h8l-2 ${62 - top}h-6z" fill="${c2}"/>`;
  // 多肉的莲座：两圈花瓣
  const ros = (cx, cy, r, c1, c2, tip, n = 8) => {
    let s = '';
    for (let i = 0; i < n; i++) s += `<ellipse cx="${cx}" cy="${cy - r * 0.55}" rx="${(r * 0.32).toFixed(1)}" ry="${(r * 0.6).toFixed(1)}" fill="${c1}" transform="rotate(${(i * 360) / n} ${cx} ${cy})"/>`;
    for (let i = 0; i < n; i++) s += `<ellipse cx="${cx}" cy="${cy - r * 0.32}" rx="${(r * 0.22).toFixed(1)}" ry="${(r * 0.38).toFixed(1)}" fill="${c2}" transform="rotate(${(i * 360) / n + 180 / n} ${cx} ${cy})"/>`;
    if (tip) for (let i = 0; i < n; i++) { const a = ((i * 360) / n) * Math.PI / 180; s += `<circle cx="${(cx + Math.sin(a) * r * 1.08).toFixed(1)}" cy="${(cy - Math.cos(a) * r * 1.08).toFixed(1)}" r="1" fill="${tip}"/>`; }
    return s + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.18).toFixed(1)}" fill="${c2}"/>`;
  };
  // 心形叶（绿萝）
  const heart = (x, y, rot, k, c) => `<path d="M0 0c-1-4-7-6-8-1-1 4 4 8 8 11 4-3 9-7 8-11-1-5-7-3-8 1z" fill="${c}" transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"/>`;
  // 小花：5 瓣
  const bloom = (x, y, r, c, mid) => Array.from({ length: 5 }, (_, i) => `<circle cx="${(x + Math.sin(i * 1.2566) * r).toFixed(1)}" cy="${(y - Math.cos(i * 1.2566) * r).toFixed(1)}" r="${(r * 0.9).toFixed(1)}" fill="${c}"/>`).join('') + `<circle cx="${x}" cy="${y}" r="${(r * 0.55).toFixed(1)}" fill="${mid}"/>`;
  // 带支架的相框：外框 c1 / c2，画芯 inner（坐标系 = 画芯左上角 0,0，宽 w 高 h）
  const frame = (w, h, c1, c2, inner, mat = '#F4EFE6') => {
    const x0 = 32 - w / 2 - 3, y0 = 58 - h - 6;
    return `<path d="M${32 + w / 2 - 6} 56l4 6" stroke="${c2}" stroke-width="2"/><rect x="${x0}" y="${y0}" width="${w + 6}" height="${h + 6}" rx="2" fill="${c1}"/><rect x="${x0 + w / 2 + 3}" y="${y0}" width="${w / 2 + 3}" height="${h + 6}" rx="2" fill="${c2}" opacity=".35"/>
      <rect x="${x0 + 3}" y="${y0 + 3}" width="${w}" height="${h}" fill="${mat}"/><svg x="${x0 + 3}" y="${y0 + 3}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden">${inner}</svg>`;
  };
  // 音乐小音箱：左亮右暗 + 网罩
  const spk = (c1, c2, g) => `<rect x="18" y="38" width="28" height="24" rx="6" fill="${c1}"/><rect x="32" y="38" width="14" height="24" rx="6" fill="${c2}"/><circle cx="32" cy="50" r="6.5" fill="${g}"/><circle cx="32" cy="50" r="2.4" fill="${c1}" opacity=".7"/>`;
  const steam = (y = 34) => `<path d="M28 ${y}c-2-3 2-4 0-8M35 ${y}c-2-3 2-4 0-8" stroke="#D9D3CA" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
  const glow = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" opacity=".22"/><circle cx="${cx}" cy="${cy}" r="${r * 0.66}" fill="${c}" opacity=".18"/>`;

  Icons.register({
    // ---------------- 绿植 ----------------
    succulent: `<path d="M12 49h40l-4 11a3 3 0 0 1-3 2H19a3 3 0 0 1-3-2z" fill="#E9E1D6"/><path d="M32 49h20l-4 11a3 3 0 0 1-3 2H32z" fill="#D6CBBE"/><rect x="10" y="46" width="44" height="5" rx="2.5" fill="#EFE8DE"/>
      <path d="M31 46l-2-12 3 3 1-6 2 6 3-3-2 12z" fill="#6E9B72"/><g fill="#EAF1E4"><circle cx="31" cy="40" r=".7"/><circle cx="34" cy="38" r=".7"/><circle cx="33" cy="43" r=".7"/></g>
      ${ros(20, 42, 9, '#9EC0A2', '#B9D5B4', '#E3A5A2')}${ros(44, 41, 8, '#B5A8C9', '#CDC2DD', '#D98E97', 7)}<circle cx="14" cy="47" r="2" fill="#C8B9A6"/><circle cx="50" cy="47" r="1.6" fill="#BCAE9C"/>`,
    pothos: `${pot('#F0ECE5', '#DCD5CA')}
      <path d="M24 42c-5 4-8 9-9 16M41 42c5 3 8 8 8 14M30 41c-2-8-1-14-5-20M34 41c2-7 6-12 11-15" stroke="#6B8F5E" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      ${heart(15, 52, 20, 0.62, '#77A86E')}${heart(18, 46, -30, 0.7, '#8DBA7F')}${heart(49, 51, -15, 0.62, '#77A86E')}${heart(46, 45, 35, 0.68, '#8DBA7F')}
      ${heart(25, 20, -10, 0.85, '#6E9B65')}${heart(45, 25, 25, 0.8, '#7FAF74')}${heart(32, 30, 5, 0.9, '#8DBA7F')}${heart(22, 32, -40, 0.75, '#77A86E')}${heart(41, 34, 40, 0.72, '#6E9B65')}
      <path d="M25 22c1 3 1 6 0 8M32 32c0 3 0 5-1 7M45 27c-1 2-1 4-2 6" stroke="#E4D98E" stroke-width="1" fill="none" stroke-linecap="round" opacity=".8"/>`,
    snake: `${pot('#F3F1EC', '#DEDAD2')}
      <path d="M25 42c-3-9-4-20-1-30 2 8 4 19 5 30z" fill="#4E7A55"/><path d="M24 12c-1 7 0 14 2 21" stroke="#D3C774" stroke-width="1.2" fill="none"/>
      <path d="M31 42c-1-12 0-25 3-36 2 12 2 25 1 36z" fill="#5B8A60"/><path d="M34 6c-2 12-2 24-1 36" stroke="#D3C774" stroke-width="1.2" fill="none"/>
      <path d="M37 42c1-9 3-17 8-25 0 9-2 18-4 25z" fill="#4E7A55"/><path d="M45 17c-3 7-5 15-6 24" stroke="#D3C774" stroke-width="1.2" fill="none"/>
      <path d="M20 42c-4-5-6-11-5-17 3 5 6 11 8 17z" fill="#62916A"/>
      <g stroke="#3F6647" stroke-width="1.1" stroke-linecap="round" opacity=".7"><path d="M25 20l3-1M25 27l3-1M26 34l3-1M32 14l3 0M31 22l3 0M31 30l3 0M32 37l3 0M40 26l3 1M39 33l3 1"/></g>`,
    terrarium: `<rect x="12" y="55" width="40" height="7" rx="2" fill="#C9AE8C"/><rect x="32" y="55" width="20" height="7" rx="2" fill="#B09576"/>
      <path d="M15 55c0-6 6-9 17-9s17 3 17 9z" fill="#7FA36A"/><path d="M15 55c2-4 8-7 15-7-6 1-11 4-12 7z" fill="#9CBF80"/><ellipse cx="40" cy="52" rx="5" ry="3" fill="#B4AFA6"/><ellipse cx="39" cy="51" rx="3" ry="1.5" fill="#CFCBC3"/>
      <path d="M24 52v-5" stroke="#EDE5D6" stroke-width="1.6"/><path d="M20.5 47.5a3.5 3 0 0 1 7 0z" fill="#E08A6F"/><circle cx="23" cy="46" r=".7" fill="#fff"/>
      <path d="M31 50c0-6-3-9-6-11M31 50c0-7 3-11 7-13" stroke="#5E7F62" stroke-width="1.4" fill="none" stroke-linecap="round"/><ellipse cx="25" cy="38.5" rx="3" ry="1.6" fill="#6E9B72" transform="rotate(-30 25 38.5)"/><ellipse cx="38" cy="37" rx="3" ry="1.6" fill="#7FAA80" transform="rotate(25 38 37)"/>
      <path d="M14 55V34a18 18 0 0 1 36 0v21z" fill="#DCEBEE" opacity=".35"/><path d="M14 55V34a18 18 0 0 1 36 0v21" fill="none" stroke="#B5CDD3" stroke-width="1.6"/>
      <path d="M19 44V35a13 13 0 0 1 6-11" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/><circle cx="32" cy="14" r="2.6" fill="#B5CDD3"/>`,
    bonsai: `<path d="M12 50h40l-3 10a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2z" fill="#6F87A6"/><path d="M32 50h20l-3 10a2 2 0 0 1-2 2H32z" fill="#5C7392"/><rect x="10" y="47" width="44" height="4" rx="1.5" fill="#8299B5"/>
      <path d="M14 48c4-2 10-2 14-1" stroke="#7FA36A" stroke-width="2" stroke-linecap="round"/>
      <path d="M30 48c-1-6 3-9 1-14s-6-6-4-12M31 36c4-1 8-4 10-8M29 27c-3-1-7-1-10 1" stroke="#7A5A3A" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M31 40c3-2 4-3 6-3" stroke="#7A5A3A" stroke-width="2" fill="none" stroke-linecap="round"/>
      <g fill="#5E8A64"><ellipse cx="42" cy="26" rx="10" ry="4.6"/><ellipse cx="18" cy="27" rx="8.5" ry="4.2"/><ellipse cx="28" cy="17" rx="10" ry="4.8"/><ellipse cx="39" cy="37" rx="6" ry="3"/></g>
      <g fill="#78A47A"><ellipse cx="41" cy="24.5" rx="7.5" ry="2.8"/><ellipse cx="17" cy="25.5" rx="6" ry="2.6"/><ellipse cx="27" cy="15.5" rx="7.5" ry="3"/><ellipse cx="38" cy="35.8" rx="4" ry="1.8"/></g>`,

    // ---------------- 花 ----------------
    rose: `<path d="M27 50h10l-1 12h-8z" fill="#DCE8EC" opacity=".9"/><path d="M32 50h5l-1 12h-4z" fill="#C3D5DC" opacity=".9"/>
      <path d="M32 50V26M32 50c-1-7-5-11-9-14M32 50c1-8 5-12 10-16" stroke="#5E8A5F" stroke-width="1.6" fill="none"/>
      <path d="M27 42c-4-1-6 1-7 3 3 1 6 0 7-3zM37 40c4-2 6 0 7 2-3 1-6 0-7-2z" fill="#6E9B72"/>
      <circle cx="32" cy="22" r="6.5" fill="#D9737B"/><path d="M28 21c2-3 6-3 8 0-1 3-4 4-6 3" stroke="#B85660" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M30.5 21.5c1-1 2.5-1 3 .5" stroke="#B85660" stroke-width="1.1" fill="none"/>
      <circle cx="22" cy="33" r="5" fill="#E8959A"/><path d="M19.5 32.5c1.5-2 4-2 5 0-1 2-3 2.5-4 1.5" stroke="#C9727A" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <circle cx="43" cy="31" r="5.2" fill="#E07F87"/><path d="M40.5 30.5c1.5-2 4-2 5 0-1 2-3 2.5-4 1.5" stroke="#BE5F68" stroke-width="1.1" fill="none" stroke-linecap="round"/>`,
    lavender: `<path d="M23 46h18v10a6 6 0 0 1-6 6h-6a6 6 0 0 1-6-6z" fill="#E9E3DA"/><path d="M32 46h9v10a6 6 0 0 1-6 6h-3z" fill="#D5CDC1"/><path d="M41 49c4 0 5 6 0 7" stroke="#E9E3DA" stroke-width="2.4" fill="none"/><path d="M22 46h20" stroke="#F3EEE7" stroke-width="2.4" stroke-linecap="round"/>
      <g stroke="#7E9B6E" stroke-width="1.2" fill="none"><path d="M27 46L20 14M30 46l-3-36M33 46l3-34M36 46l8-30M31 46l-6-26"/></g>
      ${[[20.0, 14, -13], [27, 10, -5], [36, 12, 5], [44, 16, 15], [25, 20, -12]].map(([x, y, r]) => `<g transform="rotate(${r} ${x} ${y})" fill="#A38BC4">${[0, 3.2, 6.4, 9.6].map((d, j) => `<ellipse cx="${x - 1.3}" cy="${y + d}" rx="1.5" ry="2" /><ellipse cx="${x + 1.3}" cy="${y + d + 1.4}" rx="1.5" ry="2" fill="${j % 2 ? '#B9A6D6' : '#A38BC4'}"/>`).join('')}</g>`).join('')}`,
    daisy: `<path d="M23 44h18v15a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill="#DCE9EE" opacity=".85"/><path d="M32 44h9v15a3 3 0 0 1-3 3h-6z" fill="#C3D8E0" opacity=".85"/><rect x="22" y="41" width="20" height="4" rx="1.5" fill="#C9AE8C"/><path d="M24 56h16" stroke="#9DBBC6" stroke-width="1"/>
      <path d="M32 42V24M30 42c-2-6-7-9-11-11M34 42c2-6 6-9 11-12" stroke="#6E9B72" stroke-width="1.5" fill="none"/>
      ${[[32, 20, 6], [18, 29, 5], [46, 28, 5]].map(([x, y, r]) => `<g fill="#FFFFFF" stroke="#E8E2D8" stroke-width=".6">${Array.from({ length: 12 }, (_, i) => `<ellipse cx="${x}" cy="${y - r * 0.75}" rx="${(r * 0.22).toFixed(1)}" ry="${(r * 0.55).toFixed(1)}" transform="rotate(${i * 30} ${x} ${y})"/>`).join('')}</g><circle cx="${x}" cy="${y}" r="${(r * 0.38).toFixed(1)}" fill="#F0C55B"/>`).join('')}`,
    hydrangea: `<path d="M22 50a10 10 0 0 0 20 0v-2H22z" fill="#EDE8E0"/><path d="M22 48h20v2a10 10 0 0 1-6 9" fill="none"/><path d="M32 48h10v2a10 10 0 0 1-10 10z" fill="#D9D2C6"/><path d="M27 59h10l1 3H26z" fill="#D9D2C6"/>
      <path d="M44 40c5-1 8 2 8 5-4 1-7-1-8-5zM20 40c-5-1-8 2-8 5 4 1 7-1 8-5z" fill="#6E9B72"/>
      ${[[24, 34, '#A9C1E3'], [40, 34, '#BBA9D9'], [32, 26, '#B3C6E8'], [22, 24, '#C2B3E0'], [42, 23, '#A9C1E3'], [32, 37, '#B9C9EA'], [32, 15, '#C7B9E3']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${c}"/>` ).join('')}
      <g fill="#fff" opacity=".7">${[[22, 32], [27, 36], [38, 32], [42, 37], [30, 24], [35, 28], [20, 22], [25, 25], [40, 21], [45, 25], [30, 38], [35, 35], [30, 14], [34, 17]].map(([x, y]) => `<path d="M${x} ${y - 1.6}l1 1.6-1 1.6-1-1.6z M${x - 1.6} ${y}l1.6-1 1.6 1-1.6 1z" />`).join('')}</g>`,
    babysbreath: `<path d="M28 40h8v4l4 6v10a2 2 0 0 1-2 2H26a2 2 0 0 1-2-2V50l4-6z" fill="#E8EEF1" opacity=".9"/><path d="M32 40h4v4l4 6v10a2 2 0 0 1-2 2h-6z" fill="#D2DEE3" opacity=".9"/><path d="M28 40h8" stroke="#BFD0D7" stroke-width="2"/>
      <g stroke="#8DAA84" stroke-width="1" fill="none" stroke-linecap="round"><path d="M32 41V18M32 30l-9-10M32 26l10-9M32 35l-14-6M32 33l13-4M27 25l-6-1M38 21l3-6M23 30l-3-5M41 30l5-4M32 18l-3-6M32 22l4-7"/></g>
      <g fill="#FFFFFF" stroke="#DCD6CC" stroke-width=".5">${[[23, 20], [21, 24], [20, 18], [25, 16], [42, 17], [44, 13], [41, 15], [46, 18], [18, 29], [16, 26], [20, 25], [45, 29], [47, 26], [43, 26], [29, 12], [27, 14], [31, 10], [36, 15], [38, 12], [33, 14], [21, 23], [40, 18], [24, 26], [44, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join('')}</g>`,
    cherry: `<path d="M27 38h10v20a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z" fill="#EDE7DE"/><path d="M32 38h5v20a4 4 0 0 1-4 4h-1z" fill="#D8CFC3"/><rect x="26" y="36" width="12" height="3" rx="1.5" fill="#F4EFE8"/><path d="M27 48h10" stroke="#C97F86" stroke-width="1.4"/>
      <path d="M31 38c-2-8-6-14-12-20M24 24c-3 0-6-2-8-4M29 31c4-6 9-10 16-12M38 22c1-3 1-6 3-9" stroke="#6B4E3A" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      ${[[19, 17, '#F4B9C2'], [15, 20, '#F7CBD2'], [25, 24, '#F4B9C2'], [44, 19, '#F7CBD2'], [41, 13, '#F4B9C2'], [36, 23, '#F7CBD2'], [22, 20, '#F7CBD2']].map(([x, y, c]) => bloom(x, y, 2.4, c, '#E58A9A')).join('')}
      <circle cx="29" cy="29" r="1.4" fill="#F4B9C2"/><circle cx="47" cy="17" r="1.2" fill="#F4B9C2"/>`,

    // ---------------- 台灯 ----------------
    moonlamp: `${glow(32, 32, 26, '#FFE6B0')}<path d="M20 62h24l-2-4H22z" fill="#C9AE8C"/><path d="M32 62h12l-2-4H32z" fill="#B09576"/><path d="M22 58c0-6 4-8 10-8s10 2 10 8" fill="none" stroke="#B09576" stroke-width="2"/>
      <circle cx="32" cy="34" r="17" fill="#F6EBD2"/><path d="M32 17a17 17 0 0 1 0 34 13 17 0 0 0 0-34z" fill="#E8D9B8"/>
      <g fill="#E3D1AC"><circle cx="25" cy="28" r="3.4"/><circle cx="36" cy="40" r="4.2"/><circle cx="27" cy="42" r="2"/><circle cx="39" cy="26" r="1.8"/><circle cx="31" cy="34" r="1.4"/></g><path d="M20 30a13 13 0 0 1 8-10" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>`,
    saltlamp: `${glow(32, 36, 24, '#F7B37E')}<rect x="19" y="54" width="26" height="8" rx="2" fill="#8E7357"/><rect x="32" y="54" width="13" height="8" rx="2" fill="#7A6049"/>
      <path d="M20 54l-2-14 7-16 9-6 9 9 3 15-4 12z" fill="#F2B48C"/><path d="M34 18l9 9 3 15-4 12H32l2-20z" fill="#E59A72"/><path d="M25 24l9 10-2 20M34 34l12 8M18 40l14-6" stroke="#F8CBA8" stroke-width="1" fill="none"/><path d="M23 30l4-7 6-3" stroke="#FCE1CB" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
    banker: `<rect x="18" y="57" width="28" height="5" rx="2" fill="#C9A15B"/><rect x="32" y="57" width="14" height="5" rx="2" fill="#AD8644"/><path d="M31 57V34h2v23" fill="#B88F4C"/><path d="M24 34h16" stroke="#B88F4C" stroke-width="2"/>
      <ellipse cx="32" cy="40" rx="14" ry="3" fill="#FFF1C9" opacity=".55"/>
      <path d="M14 33c0-8 8-12 18-12s18 4 18 12z" fill="#3E7A5E"/><path d="M32 21c10 0 18 4 18 12H32z" fill="#2F6249"/><path d="M14 33h36" stroke="#C9A15B" stroke-width="1.6"/><path d="M19 28c3-3 7-4 11-4" stroke="#7FB39A" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <path d="M44 34v10" stroke="#C9A15B" stroke-width="1"/><circle cx="44" cy="45" r="1.4" fill="#C9A15B"/>`,
    lantern: `${glow(32, 38, 22, '#FFE3A8')}<rect x="20" y="58" width="24" height="4" rx="1" fill="#6B4E3A"/><rect x="21" y="24" width="22" height="34" fill="#FBF3E2"/><rect x="32" y="24" width="11" height="34" fill="#F1E3C6"/>
      <path d="M21 35.5h22M21 46.5h22M32 24v34" stroke="#C9AE8C" stroke-width="1"/><g fill="#6B4E3A"><rect x="19" y="21" width="3" height="41"/><rect x="42" y="21" width="3" height="41"/><rect x="19" y="21" width="26" height="3"/></g>
      <path d="M24 30c2 3 2 6 0 9" stroke="#E0B97E" stroke-width="1" fill="none" opacity=".6"/>`,
    lemonlamp: `${glow(32, 32, 25, '#FFE680')}<ellipse cx="32" cy="59" rx="11" ry="3" fill="#E9E5DE"/><path d="M23 59v-3h18v3" fill="#F4F1EC"/><path d="M32 56v-6" stroke="#CFC9C0" stroke-width="2"/>
      <path d="M11 33c0-2 1-3 3-4 2-7 9-10 18-10s16 3 18 10c2 1 3 2 3 4s-1 3-3 4c-2 7-9 10-18 10s-16-3-18-10c-2-1-3-2-3-4z" fill="#F6D55C"/><path d="M32 19c9 0 16 3 18 10 2 1 3 2 3 4s-1 3-3 4c-2 7-9 10-18 10 6-3 9-8 9-14s-3-11-9-14z" fill="#EBC33F"/>
      <circle cx="11.5" cy="33" r="1.3" fill="#E1B634"/><circle cx="52.5" cy="33" r="1.3" fill="#D9AA2C"/><path d="M20 28c2-4 6-6 10-6" stroke="#FFF4C2" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M32 19c2-5 7-7 11-6-2 4-6 6-11 6z" fill="#7FAA80"/><path d="M32 19c3-3 6-4 9-5" stroke="#5E8A64" stroke-width=".8" fill="none"/>`,
    cloudlamp: `${glow(32, 30, 24, '#FFEFC7')}<ellipse cx="32" cy="60" rx="9" ry="2.4" fill="#C9C3B9"/><path d="M32 59V42" stroke="#BDB6AB" stroke-width="2"/>
      <path d="M17 42a7 7 0 0 1 1-14 10 10 0 0 1 18-6 8 8 0 0 1 12 6 7 7 0 0 1-1 14z" fill="#FFFFFF"/><path d="M36 22a8 8 0 0 1 12 6 7 7 0 0 1-1 14H34c6-1 9-6 8-11-1-4-4-7-6-9z" fill="#ECEAE6"/>
      <path d="M20 31c1-3 4-5 7-4" stroke="#fff" stroke-width="2" fill="none"/><path d="M17 42h30" stroke="#E2DED7" stroke-width="1.4"/>`,

    // ---------------- 相框 ----------------
    pcat: frame(22, 28, '#3F4448', '#2C3034', `<rect width="22" height="28" fill="#F1E6D6"/><rect y="20" width="22" height="8" fill="#E2D2BC"/>
      <path d="M6 26c0-6 2-9 5-9s5 3 5 9z" fill="#E59E5B"/><circle cx="11" cy="14" r="4.6" fill="#E59E5B"/><path d="M7 11l1-5 3 3zM15 11l-1-5-3 3z" fill="#E59E5B"/><path d="M16 25c4 0 5-3 4-6" stroke="#E59E5B" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="9.5" cy="14" r=".8" fill="#3F3A36"/><circle cx="12.5" cy="14" r=".8" fill="#3F3A36"/><path d="M10.4 16h1.2l-.6.7z" fill="#C46E5A"/><path d="M8 20c1 1 5 1 6 0" stroke="#C88446" stroke-width=".8" fill="none"/>`),
    polaroid: `<g transform="rotate(-8 30 40)"><rect x="12" y="22" width="30" height="36" rx="1.5" fill="#E9E4DC"/></g>
      <g transform="rotate(6 34 40)"><rect x="19" y="20" width="30" height="37" rx="1.5" fill="#FFFFFF" stroke="#E2DDD5"/><rect x="22" y="23" width="24" height="24" fill="#F3C9A0"/><rect x="22" y="36" width="24" height="11" fill="#7FA6C2"/><circle cx="34" cy="35" r="5" fill="#F7E2A8"/><rect x="22" y="35" width="24" height="1.5" fill="#F7E2A8" opacity=".7"/><path d="M22 40c4-1 8 1 12 0s8-1 12 0" stroke="#A7C3D6" stroke-width="1" fill="none"/>
      <path d="M26 52c3-1 6 1 9 0" stroke="#9AA3AA" stroke-width="1" fill="none" stroke-linecap="round"/></g><rect x="27" y="17" width="10" height="5" fill="#F3D98B" opacity=".85" transform="rotate(-6 32 19)"/>`,
    wave: frame(32, 24, '#E8E2D8', '#CFC7BA', `<rect width="32" height="24" fill="#F4EDE0"/><circle cx="25" cy="6" r="3" fill="#E7A27E"/>
      <path d="M0 16c4-1 6-6 11-8 5-2 9 1 8 5-3-2-6 0-5 3 1 2 5 2 7 0 3-3 6-3 11-1v9H0z" fill="#6F87A6"/><path d="M11 8c5-2 9 1 8 5-3-2-6 0-5 3" stroke="#F4EDE0" stroke-width="1.2" fill="none"/>
      <path d="M0 20c5-2 8 0 12-1s9-3 13-1 5 1 7 0v6H0z" fill="#9FB9CF"/><path d="M2 19c3-1 5 0 7 0M18 18c2-1 4-1 6 0" stroke="#fff" stroke-width=".9" fill="none" stroke-linecap="round"/>`),
    stars: frame(24, 28, '#C9AE8C', '#B09576', `<rect width="24" height="28" fill="#2E3A55"/><rect y="12" width="24" height="16" fill="#3B4A68" opacity=".6"/><path d="M17 5a4 4 0 1 0 3 6 3.4 3.4 0 1 1-3-6z" fill="#F6E3A6"/>
      <g fill="#fff">${[[4, 4], [9, 8], [6, 13], [13, 3], [20, 15], [3, 18], [15, 11], [11, 15]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.55 : 0.9}"/>`).join('')}</g>
      <path d="M0 28v-6l5-5 4 4 6-7 9 9v5z" fill="#1F283B"/><path d="M15 14l3 3-2 0-1 2-1-2h-2z" fill="#E9EEF5" opacity=".8"/>`),
    abstract: frame(26, 30, '#F7F5F1', '#DEDAD2', `<rect width="26" height="30" fill="#F3ECE1"/><path d="M0 30V18a8 8 0 0 1 16 0v12z" fill="#9DB8A4"/><circle cx="18" cy="9" r="5.5" fill="#E08E6D"/>
      <rect x="15" y="19" width="11" height="11" fill="#E8C98F"/><path d="M3 6h9" stroke="#3F4448" stroke-width="1.6" stroke-linecap="round"/><circle cx="7" cy="18" r="2" fill="#F3ECE1"/>`, '#FBF9F5'),
    calli: frame(22, 30, '#6B4E3A', '#56402F', `<rect width="22" height="30" fill="#F6F0E2"/>
      <path d="M15.5 8.5a7.5 7.5 0 1 0 2 8" stroke="#2E2A28" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M17.5 16.5c.3 1 .3 1.6 0 2.4" stroke="#2E2A28" stroke-width="1.4" stroke-linecap="round"/><path d="M5 9c1-1 2-2 3.5-2.6" stroke="#2E2A28" stroke-width="1.2" fill="none" opacity=".55"/>
      <rect x="15" y="23" width="3.6" height="3.6" rx=".5" fill="#C9473F"/><path d="M15.8 24.2h2M15.8 25.4h2" stroke="#F6F0E2" stroke-width=".5"/>`),
    herbarium: frame(24, 30, '#B09576', '#93795D', `<rect width="24" height="30" fill="#EADBC2"/><rect x="2" y="2" width="20" height="26" fill="#F2E7D3"/>
      <path d="M12 27c0-8 0-14-1-22" stroke="#6E8A5E" stroke-width="1" fill="none"/>
      ${[6, 9, 12, 15, 18, 21].map((y, i) => `<ellipse cx="${8.2 + i * 0.1}" cy="${y}" rx="${3.6 - i * 0.25}" ry="1.2" fill="${i % 2 ? '#86A374' : '#7A9A68'}" transform="rotate(${20 + i * 2} ${11.5} ${y})"/><ellipse cx="${15}" cy="${y + 1}" rx="${3.6 - i * 0.25}" ry="1.2" fill="${i % 2 ? '#7A9A68' : '#86A374'}" transform="rotate(${-20 - i * 2} ${11.5} ${y + 1})"/>`).join('')}
      <rect x="9" y="22" width="6" height="2.4" fill="#E9DCA8" opacity=".9" transform="rotate(-8 12 23)"/><path d="M4 26h5" stroke="#B09576" stroke-width=".7"/>`),

    // ---------------- 杯子 ----------------
    americano: `<path d="M21 30h22l-2 29a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill="#E6EEF2" opacity=".75"/><path d="M22.4 40h19.2l-1.4 19a2.4 2.4 0 0 1-2.4 2.2H26.2a2.4 2.4 0 0 1-2.4-2.2z" fill="#5A3B28"/><path d="M32 40h9.6l-1.4 19a2.4 2.4 0 0 1-2.4 2.2H32z" fill="#4A3020"/>
      <rect x="25" y="36" width="7" height="7" rx="1.4" fill="#F4F8FA" opacity=".8" transform="rotate(-12 28 39)"/><rect x="32" y="38" width="7" height="7" rx="1.4" fill="#EAF2F5" opacity=".75" transform="rotate(10 35 41)"/>
      <path d="M21 30h22" stroke="#C9D6DD" stroke-width="1.4"/><path d="M24.5 33l1.5 24" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/><path d="M37 30l4-14" stroke="#2E2A28" stroke-width="2.4" stroke-linecap="round"/>`,
    lemontea: `<path d="M20 28h24l-3 31a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill="#EEF3F5" opacity=".7"/><path d="M21.3 34h21.4l-2.5 25a2.6 2.6 0 0 1-2.6 2.4H26.4a2.6 2.6 0 0 1-2.6-2.4z" fill="#E3A44E"/><path d="M32 34h10.7l-2.5 25a2.6 2.6 0 0 1-2.6 2.4H32z" fill="#D18F3A"/>
      <circle cx="28" cy="46" r="4" fill="#F6D55C" opacity=".85"/><circle cx="36" cy="52" r="3.4" fill="#F6D55C" opacity=".8"/><path d="M28 42v8M24 46h8M36 49v6M33 52h6" stroke="#FBEBA0" stroke-width=".7"/>
      <path d="M38 14l-4 40" stroke="#E07A5F" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M38 28a8 8 0 0 1 16 0z" fill="#F6D55C"/><path d="M39.5 28a6.5 6.5 0 0 1 13 0z" fill="#FBEBA0"/><path d="M46 28v-6M46 28l-4.5-4.5M46 28l4.5-4.5" stroke="#F0C93F" stroke-width=".8"/><path d="M24 31l1.4 25" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,
    cocoa: `<path d="M44 44a7 7 0 0 1 0 12" stroke="#C9826B" stroke-width="3.6" fill="none"/><path d="M19 38h26v16a8 8 0 0 1-8 8H27a8 8 0 0 1-8-8z" fill="#D98E74"/><path d="M32 38h13v16a8 8 0 0 1-8 8h-5z" fill="#C47A61"/>
      <ellipse cx="32" cy="38" rx="13" ry="3.2" fill="#7A4E35"/><rect x="24" y="34.5" width="5" height="4.5" rx="1.2" fill="#FFFFFF"/><rect x="30" y="33.5" width="5" height="4.5" rx="1.2" fill="#F7E6EA" transform="rotate(15 32 36)"/><rect x="35" y="35" width="4.5" height="4" rx="1.2" fill="#FFFFFF"/>
      <path d="M24 48c2-2 5-2 7 0 2-2 5-2 7 0" stroke="#F3D3C6" stroke-width="1.4" fill="none" stroke-linecap="round"/>${steam(31)}`,
    boba: `<path d="M20 26h24l-3 33a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill="#E9D2B2"/><path d="M32 26h12l-3 33a3 3 0 0 1-3 3h-6z" fill="#DABF9A"/>
      <g fill="#4A3426">${[[26, 57], [30, 58], [34, 57], [38, 58], [28, 54], [32, 54], [36, 54], [25, 51], [39, 51]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.9"/>`).join('')}</g>
      <path d="M20 26c0-6 5-9 12-9s12 3 12 9z" fill="#F4F1EC" opacity=".9"/><path d="M32 17c7 0 12 3 12 9H32z" fill="#E4E0D8" opacity=".9"/><path d="M18 26h28" stroke="#E4DFD6" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M35 6l-3 20" stroke="#E8A3A6" stroke-width="4" stroke-linecap="round"/><path d="M23 30l2 24" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".55"/><circle cx="32" cy="40" r="4" fill="#F6D55C" opacity=".9"/><path d="M30.5 40h3" stroke="#B9902B" stroke-width="1"/>`,
    gaiwan: `<ellipse cx="32" cy="58" rx="18" ry="4" fill="#BFD3C4"/><ellipse cx="32" cy="57" rx="18" ry="3.4" fill="#D3E3D6"/>
      <path d="M18 44h28c0 7-6 12-14 12s-14-5-14-12z" fill="#C6DBCB"/><path d="M32 44h14c0 7-6 12-14 12z" fill="#AFCBB6"/>
      <path d="M19 44c0-6 6-10 13-10s13 4 13 10z" fill="#D7E7DA"/><path d="M32 34c7 0 13 4 13 10H32z" fill="#C0D7C5"/><ellipse cx="32" cy="32.6" rx="3.4" ry="1.8" fill="#AFCBB6"/><path d="M17 44h30" stroke="#9FBFA7" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M24 49c3 1 6 1 9 0" stroke="#8FAF98" stroke-width="1" fill="none"/>${steam(30)}`,
    soda: `<path d="M21 26h22l-2 33a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3z" fill="#E4F1EE" opacity=".75"/><path d="M22 32h20l-1.6 27a2.4 2.4 0 0 1-2.4 2.2H26a2.4 2.4 0 0 1-2.4-2.2z" fill="#CBE8DF"/><path d="M32 32h10l-1.6 27a2.4 2.4 0 0 1-2.4 2.2H32z" fill="#B6DCD0"/>
      <g fill="#fff" opacity=".9">${[[27, 56, 1.3], [35, 52, 1], [30, 47, 1.5], [37, 43, 1.1], [28, 39, 1], [34, 36, 1.3], [26, 50, .8], [38, 57, .9]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
      <path d="M33 34c3-4 8-5 11-3-2 4-7 5-11 3z" fill="#7FAA80"/><path d="M33 34c3-2 7-3 10-3" stroke="#5E8A64" stroke-width=".7" fill="none"/>
      <path d="M17 30a7 7 0 0 1 14 0z" fill="#A9CF6B"/><path d="M18.5 30a5.5 5.5 0 0 1 11 0z" fill="#E3F0B8"/><path d="M24 30v-5M24 30l-3.6-3.6M24 30l3.6-3.6" stroke="#B7D47E" stroke-width=".8"/><path d="M24.5 34l1.4 23" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,

    // ---------------- 音乐 ----------------
    waves: `${spk('#E7EEF2', '#D3DEE5', '#AFC3D1')}<path d="M12 28c4-5 8-5 12 0s8 5 12 0 8-5 12 0" stroke="#7FA3BF" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M16 20c3-3 6-3 9 0s6 3 9 0 6-3 9 0" stroke="#AFC6D7" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
    fireplace: `${spk('#8E5B48', '#774A3A', '#5E3A2E')}<path d="M32 34c-7-1-9-7-6-12 1 3 3 4 4 3-1-4 1-9 5-11-1 4 2 6 4 9 2 4 0 10-7 11z" fill="#F0A35E"/><path d="M32 34c-3 0-4-3-3-6 1 1 2 1 2 0 0-2 1-4 3-5 0 2 1 3 2 5 1 3-1 6-4 6z" fill="#F6D55C"/><path d="M24 35h16" stroke="#6B4E3A" stroke-width="2.4" stroke-linecap="round"/>`,
    forest: `${spk('#E6EEE4', '#D1DECF', '#A9BFA6')}<path d="M18 30c0-6 4-10 9-10 4 0 7 3 7 7l6-2-4 4c0 4-4 6-8 6h-6c-3 0-4-2-4-5z" fill="#C48C7E"/><path d="M22 27c3 1 6 1 9-1" stroke="#A9705F" stroke-width="1.4" fill="none" stroke-linecap="round"/><circle cx="29" cy="24" r="1.2" fill="#3F3A36"/><path d="M34 24l4-1-4 2" fill="#E1A74B"/>
      <path d="M44 30c-1-6 2-11 7-12 1 6-2 10-7 12z" fill="#7FAA80"/><path d="M44 30c2-4 4-8 6-11" stroke="#5E8A64" stroke-width=".9" fill="none"/>`,
    stream: `${spk('#E4ECEF', '#CFDBE0', '#9DB7C4')}<path d="M10 33c6-3 10 1 16-1s10-5 16-3 8 2 12 0" stroke="#7FA3BF" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M14 25c5-2 8 1 13-1s8-3 12-2" stroke="#AFC6D7" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <ellipse cx="46" cy="22" rx="4" ry="2.4" fill="#B9B4AC"/><ellipse cx="18" cy="35.5" rx="3" ry="1.8" fill="#C9C4BC"/><circle cx="36" cy="18" r="1.4" fill="#AFC6D7"/>`,
    chimes: `<circle cx="32" cy="6" r="2" fill="none" stroke="#A3A9AE" stroke-width="1.4"/><path d="M32 8v4" stroke="#A3A9AE" stroke-width="1.2"/><ellipse cx="32" cy="14" rx="14" ry="3" fill="#C9AE8C"/><path d="M18 14a14 3 0 0 0 28 0v1.6a14 3 0 0 1-28 0z" fill="#B09576"/>
      <g stroke="#A3A9AE" stroke-width=".8"><path d="M21 16v4M27 17v3M32 17v3M37 17v3M43 16v4M32 18v26"/></g>
      ${[[21, 20, 26], [27, 20, 32], [32, 20, 20], [37, 20, 30], [43, 20, 24]].map(([x, y, h], i) => `<rect x="${x - 1.6}" y="${y}" width="3.2" height="${h}" rx="1.6" fill="${['#C9D3DA', '#B7C3CC', '#D5DDE2', '#B7C3CC', '#C9D3DA'][i]}"/><rect x="${x - 1.1}" y="${y + 1}" width="1" height="${h - 3}" rx=".5" fill="#fff" opacity=".7"/>`).join('')}
      <circle cx="32" cy="45" r="2.6" fill="#C9AE8C"/><path d="M32 47.6v4" stroke="#A3A9AE" stroke-width=".8"/><path d="M29 51.6h6l-1 9h-4z" fill="#F3E6C8"/><path d="M32 51.6h3l-1 9h-2z" fill="#E6D4AE"/>`,
    crickets: `${spk('#3F4A58', '#323B47', '#27303A')}<path d="M24 18a8 8 0 1 0 8 11 6.5 6.5 0 1 1-8-11z" fill="#E9C46A"/><g fill="#E9C46A"><circle cx="40" cy="18" r="1.1"/><circle cx="46" cy="25" r=".8"/><circle cx="36" cy="27" r=".7"/></g>
      <path d="M16 38c1-5 2-9 4-12M20 38c0-4 1-7 3-10M44 38c-1-5-2-9-4-12M48 38c0-4-1-7-3-10" stroke="#7FAA80" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,

    // ---------------- 公共设施 ----------------
    f_floorlamp: `${glow(32, 22, 20, '#FFE6B0')}<ellipse cx="32" cy="60" rx="10" ry="2.6" fill="#3F4448"/><path d="M32 60V20" stroke="#4A5055" stroke-width="2.2"/>
      <path d="M21 26l4-18h14l4 18z" fill="#F3EBDD"/><path d="M32 8h7l4 18H32z" fill="#E4D9C6"/><path d="M21 26h22" stroke="#D9CDB9" stroke-width="1.4"/><ellipse cx="32" cy="27" rx="9" ry="2" fill="#FFF1C9" opacity=".8"/><path d="M36 30v5" stroke="#B9AE9C" stroke-width=".9"/><circle cx="36" cy="36" r="1.1" fill="#C9A15B"/>`,
    f_purifier: `<ellipse cx="32" cy="60" rx="12" ry="2.6" fill="rgba(60,50,40,.12)"/><path d="M20 14a12 4 0 0 1 24 0v44a12 4 0 0 1-24 0z" fill="#F6F7F8"/><path d="M32 10a12 4 0 0 1 12 4v44a12 4 0 0 1-12 4z" fill="#E1E5E8"/>
      <ellipse cx="32" cy="14" rx="12" ry="4" fill="#E9ECEE"/><ellipse cx="32" cy="14" rx="9" ry="2.8" fill="#C9D0D5"/><g stroke="#B5BDC3" stroke-width=".8"><path d="M25 14h14M26.5 12.6h11M26.5 15.4h11"/></g>
      <g fill="#C9D0D5">${Array.from({ length: 7 }, (_, r) => Array.from({ length: 5 }, (_, c) => `<circle cx="${23.5 + c * 4.2}" cy="${33 + r * 3.4}" r=".9"/>`).join('')).join('')}</g>
      <ellipse cx="32" cy="24" rx="3.4" ry="1.3" fill="none" stroke="#7FC4C9" stroke-width="1.4"/><path d="M23 20v34" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
    // 桌上足球机：斜上方看的木箱 + 绿场 + 黄 / 蓝两队摇杆
    f_foosball: `<ellipse cx="32" cy="59" rx="25" ry="3" fill="rgba(60,45,30,.14)"/>
      <path d="M12 36v20h3V38zM49 36v20h3V38zM20 40v18h3V41zM41 40v18h3V41z" fill="#4B311B"/>
      <path d="M6 24l26-10 26 10v10L32 44 6 34z" fill="#946340"/><path d="M6 24l26 10v10L6 34z" fill="#B07A4A"/><path d="M58 24L32 34v10l26-10z" fill="#7E5432"/>
      <path d="M6 24l26-10 26 10-26 10z" fill="#C08957"/><path d="M10.5 24L32 15.8 53.5 24 32 32.2z" fill="#2E8B4E"/>
      <path d="M21.25 19.9L42.75 28.1" stroke="#fff" stroke-width=".7" opacity=".8"/><ellipse cx="32" cy="24" rx="3.6" ry="1.6" fill="none" stroke="#fff" stroke-width=".6" opacity=".8" transform="rotate(20 32 24)"/>
      ${[[14.5, 0], [19, 0], [23.5, 1], [28, 0], [36, 1], [40.5, 0], [45, 1], [49.5, 1]].map(([x, tm], i) => { const y0 = 24 - (x - 6) * 0.385 + 0, c = tm ? '#4A78B8' : '#F5C518', d = tm ? '#33598E' : '#C99C0C', y = 15 + Math.abs(x - 32) * 0.36;
        return `<path d="M${x - 5.5} ${(y + 2.1).toFixed(1)}L${x + 5.5} ${(y + 6.3).toFixed(1)}" stroke="#D3D8DC" stroke-width="1"/><rect x="${x - 0.9}" y="${(y + 2.6).toFixed(1)}" width="1.8" height="3.2" rx=".8" fill="${c}" stroke="${d}" stroke-width=".4"/>`
          + (tm ? `<path d="M${x + 5.5} ${(y + 6.3).toFixed(1)}l2.2 .8" stroke="#26221F" stroke-width="2" stroke-linecap="round"/>` : `<path d="M${x - 5.5} ${(y + 2.1).toFixed(1)}l-2.2 -.8" stroke="#26221F" stroke-width="2" stroke-linecap="round"/>`); }).join('')}
      <circle cx="34" cy="25" r="1.3" fill="#fff"/>`,
  });
  // 宠物（category = pet）：侧面、朝右，底部中心 (32,62) 为落地点；办公室里由 pets.js 负责走动 / 翻转 / 坐下（金刚鹦鹉改为飞 / 停，翅膀在 pets.js 里扇）
  const eye = (x, y, r = 1.7) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#2E2622"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.4}" r="${(r * 0.38).toFixed(2)}" fill="#fff"/>`;
  const blush = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="2.2" ry="1.3" fill="#F2A3A0" opacity=".55"/>`;
  const shadow = '<ellipse cx="32" cy="61" rx="17" ry="2.6" fill="#000" opacity=".1"/>';
  Icons.register({
  pet_cat: `${shadow}<path d="M14 44c-6-2-8-10-4-15 1.6-2 4-1 3 1-2.6 4-1 8 3 9z" fill="#E09A4E"/>
    <rect x="17" y="50" width="5" height="11" rx="2.5" fill="#D58B40"/><rect x="34" y="50" width="5" height="11" rx="2.5" fill="#D58B40"/>
    <ellipse cx="28" cy="47" rx="14" ry="9.5" fill="#EFA85A"/><path d="M20 39.5c1.5 3 1.5 6 0 9M25 38c1.5 3 1.5 7 0 10" stroke="#D58B40" stroke-width="2" fill="none" stroke-linecap="round"/>
    <rect x="22" y="50" width="5" height="11" rx="2.5" fill="#EFA85A"/><rect x="38" y="50" width="5" height="11" rx="2.5" fill="#EFA85A"/>
    <path d="M37 33l1.5-9 6 6M49 30l4-7 1 9" fill="#EFA85A"/><path d="M39 31l.8-4.6 3 3M50 29l2.2-3.6.4 4.4" fill="#F6C9A8"/>
    <circle cx="45" cy="38" r="10" fill="#EFA85A"/><path d="M40 30.5c2 1 3 2.6 3 4.5M46 29.2c.6 1.6.6 3 0 4.6" stroke="#D58B40" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <ellipse cx="47" cy="42.5" rx="6" ry="4.2" fill="#FBEBDC"/>${eye(49, 37)}${blush(44.5, 41.5)}<path d="M52.6 40.6l1.6-.2-.8 1.2z" fill="#D9837B"/>
    <path d="M53 43.2c1.6 0 2.6-.6 3.6-1.6M53 42.2l4.4-1" stroke="#C9A58A" stroke-width=".7" fill="none"/>`,
  pet_dog: `${shadow}<path d="M14 42c-4-3-5-8-2-10" stroke="#B9824E" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="17" y="50" width="5.5" height="11" rx="2.7" fill="#AE7744"/><rect x="34" y="50" width="5.5" height="11" rx="2.7" fill="#AE7744"/>
    <ellipse cx="28" cy="46.5" rx="14.5" ry="10" fill="#C8905A"/><ellipse cx="34" cy="49" rx="8" ry="6" fill="#F1DCC0"/>
    <rect x="22.5" y="50" width="5.5" height="11" rx="2.7" fill="#C8905A"/><rect x="38.5" y="50" width="5.5" height="11" rx="2.7" fill="#C8905A"/>
    <circle cx="45" cy="36" r="10.5" fill="#C8905A"/><ellipse cx="51" cy="40.5" rx="6.5" ry="4.8" fill="#F1DCC0"/><ellipse cx="56.2" cy="38.6" rx="2.2" ry="1.8" fill="#3A2C26"/>
    <path d="M40 28c-5 0-7 6-6 13 .4 2.6 3.6 2.6 4.2 0L41 32z" fill="#8F5E35"/>${eye(47.5, 34.5)}${blush(46, 40)}
    <path d="M50.5 44.4c1.4 1.4 3 1.4 4 .2" stroke="#3A2C26" stroke-width=".9" fill="none" stroke-linecap="round"/><path d="M52 45c.4 2.6 2.6 2.6 2.8.4z" fill="#E8828A"/>
    <path d="M36 42.5c3 2 7 2.4 10 .6" stroke="#D9534F" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="41" cy="45.5" r="1.6" fill="#F3C24F"/>`,
  pet_rabbit: `${shadow}<circle cx="15" cy="46" r="4.6" fill="#FFFFFF"/><circle cx="15" cy="46" r="4.6" fill="#E9E4EE" opacity=".5"/>
    <ellipse cx="27" cy="49" rx="13" ry="10" fill="#F4F1F6"/><ellipse cx="22" cy="57" rx="7" ry="3.6" fill="#E6E0EA"/>
    <ellipse cx="37" cy="58.5" rx="3.2" ry="2.4" fill="#E6E0EA"/>
    <path d="M38 30c-2-9-1-17 2-18s4 7 3 17z" fill="#F4F1F6"/><path d="M39.5 28c-1.4-6-.8-11 .8-12s2 5 1.4 11z" fill="#F4C3CC"/>
    <path d="M43 30c1-9 4-16 7-16s2 8-2 17z" fill="#ECE7F0"/><path d="M44.8 28.6c1-6 2.6-10.6 4.2-10.6s1 5-1.6 11z" fill="#F4C3CC"/>
    <circle cx="43" cy="40" r="9.5" fill="#F4F1F6"/>${eye(46, 38.5)}${blush(44.6, 43.4)}<path d="M51.2 41.6l1.6.2-.8 1.2z" fill="#E68E9A"/>
    <path d="M50 44c.8.9 1.8.9 2.6 0" stroke="#B9A7B6" stroke-width=".8" fill="none" stroke-linecap="round"/>`,
  pet_hamster: `${shadow}<ellipse cx="31" cy="49" rx="15" ry="12" fill="#E9B872"/><path d="M22 53c4 6 14 7 21 2-1 6-7 7-11 7s-9-2-10-9z" fill="#FBF0DD"/>
    <ellipse cx="44" cy="50" rx="6.5" ry="6" fill="#FBF0DD"/><circle cx="26" cy="38.5" r="3.4" fill="#E9B872"/><circle cx="26" cy="38.5" r="1.8" fill="#F2B7B4"/>
    <circle cx="38" cy="37.6" r="3.4" fill="#E9B872"/><circle cx="38" cy="37.6" r="1.8" fill="#F2B7B4"/>${eye(41.5, 45, 1.8)}${blush(43, 49.5)}
    <circle cx="49.5" cy="48" r="1.1" fill="#D9837B"/><path d="M48 50.4c.8.8 1.8.8 2.4 0" stroke="#B48A63" stroke-width=".8" fill="none" stroke-linecap="round"/>
    <ellipse cx="41" cy="59.6" rx="2.6" ry="1.6" fill="#F2B7B4"/><ellipse cx="26" cy="60" rx="2.6" ry="1.6" fill="#F2B7B4"/><path d="M27 42c3-2 6-2.6 9-2" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  pet_corgi: `${shadow}<circle cx="14.5" cy="44" r="4" fill="#FBF3E8"/>
    <rect x="18" y="53" width="5" height="8" rx="2.5" fill="#D07C3B"/><rect x="34" y="53" width="5" height="8" rx="2.5" fill="#E8D8C4"/>
    <ellipse cx="28" cy="47" rx="15" ry="8.6" fill="#E2914A"/><path d="M28 55.6c6 0 12-2 14-6l-1-6c-3 4-8 6-13 6z" fill="#FBF3E8"/>
    <rect x="23" y="53" width="5" height="8" rx="2.5" fill="#E2914A"/><rect x="39" y="53" width="5" height="8" rx="2.5" fill="#FBF3E8"/>
    <path d="M38 33l1-12 8 8z" fill="#E2914A"/><path d="M39.8 30.8l.6-6.4 4.2 4.2z" fill="#F7C9A5"/><path d="M46 29l6-10 2 11z" fill="#D07C3B"/>
    <circle cx="45" cy="37" r="9.5" fill="#E2914A"/><path d="M45 28c-1 4-1 7 1 9 2 2 6 3 9 3-1-5-4-6-6-6z" fill="#FBF3E8"/><ellipse cx="50.5" cy="41" rx="6" ry="4.4" fill="#FBF3E8"/>
    <ellipse cx="55.8" cy="39.4" rx="1.9" ry="1.6" fill="#3A2C26"/>${eye(48, 35.5)}${blush(46.4, 40.6)}<path d="M50 44.6c1.4 1.2 3 1.2 4 0" stroke="#3A2C26" stroke-width=".9" fill="none" stroke-linecap="round"/>`,
  pet_shiba: `${shadow}<path d="M17 42c-7-1-8-9-3-11 4-1.6 6 2 4 4-2 1.4-4 0-3-1.4" stroke="#D99A55" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M15.4 33.6c1.6-.4 2.8.4 2.8 1.6" stroke="#FBF0DE" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <rect x="18" y="50" width="5.4" height="11" rx="2.7" fill="#C98645"/><rect x="34" y="50" width="5.4" height="11" rx="2.7" fill="#F1E0C6"/>
    <ellipse cx="28" cy="46.5" rx="14" ry="9.6" fill="#D99A55"/><path d="M30 55.6c6-.4 10-3 12-7l-2-4c-2 4-6 6.6-11 7z" fill="#FBF0DE"/>
    <rect x="23" y="50" width="5.4" height="11" rx="2.7" fill="#D99A55"/><rect x="38.6" y="50" width="5.4" height="11" rx="2.7" fill="#FBF0DE"/>
    <path d="M38 31l1.6-9 6.4 6z" fill="#D99A55"/><path d="M39.8 29l.8-4.4 3.2 3z" fill="#FBF0DE"/><path d="M46.6 28.4l5.6-6.4.6 8.6z" fill="#C98645"/>
    <circle cx="45" cy="37" r="9.6" fill="#D99A55"/><path d="M38 41c3 5 9 7 14 6 4-1 6-3 5.6-6-3 1-7 1-9-1-3 2-7 2-10.6 1z" fill="#FBF0DE"/>
    <ellipse cx="56" cy="38.8" rx="1.9" ry="1.6" fill="#3A2C26"/>${eye(48.4, 35.2, 1.5)}<path d="M46.4 32.6h3" stroke="#FBF0DE" stroke-width="1.4" stroke-linecap="round"/>${blush(46, 41)}
    <path d="M50.4 43.4c1.4 1.2 3 1.2 4 0" stroke="#3A2C26" stroke-width=".9" fill="none" stroke-linecap="round"/>`,
  pet_parrot: `<ellipse class="ish" cx="32" cy="61" rx="10" ry="2.2" fill="#000" opacity=".1"/>
    <g class="pfar" opacity="0"><path d="M30 40C33 28 42 15 53 11c3 6 0 14-6 20-4 4-10 8-16 10z" fill="#2A7F50"/><path d="M32 38C35 28 42 18 51 14c1.6 4.6-.6 10.6-5.4 15.4-3.4 3.4-8.4 6.6-12.6 8.2z" fill="#3A72B0"/><path d="M47 31c3-5 5-11 4.6-17" stroke="#C9483A" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M53 11c-1.4 2-2.6 4.4-3.4 7" stroke="#F4D35E" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>
    <g class="pwing" opacity="0"><path d="M27 41C22 29 13 16 3 12c-3 6 0 14 6 20 4 4 11 8 17 10z" fill="#2F8F5B"/><path d="M25 39C21 29 14 19 5 15c-1.6 4.6.6 10.6 5.4 15.4 3.4 3.4 8.6 6.6 13.2 8.2z" fill="#3E7FC4"/><path d="M9 32C6 27 4 21 4.4 15" stroke="#E4533F" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M3 12c1.4 2 2.6 4.4 3.4 7" stroke="#F4D35E" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>
    <path d="M22 46l-9 12 4 1 9-8z" fill="#2F8F5B"/><path d="M20 50l-6 9 3 .6 6-6z" fill="#3E7FC4"/>
    <path d="M30 55v6M35 55v6" stroke="#9A8A7A" stroke-width="2" stroke-linecap="round"/><path d="M27.6 61h5M32.6 61h5" stroke="#9A8A7A" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="31" cy="44" rx="10" ry="12.5" fill="#4CB76D"/><g class="pfold"><path d="M24 39c-1 7 1 13 6 16-7 0-10-6-10-11 0-3 1.6-5 4-5z" fill="#2F8F5B"/>
    <path d="M23 42c2 5 2 9 0 12" stroke="#E4533F" stroke-width="3" fill="none" stroke-linecap="round"/></g><ellipse cx="35.6" cy="47" rx="4.6" ry="6.4" fill="#F4D35E"/>
    <circle cx="36" cy="30" r="8.6" fill="#E4533F"/><path d="M33 22c1-3 4-4 6-3-1 1-1 2.4 0 3.6z" fill="#E4533F"/>
    <ellipse cx="39.6" cy="30.6" rx="3.6" ry="3.2" fill="#FBF4EE"/>${eye(40, 30, 1.5)}
    <path d="M43.6 27.6c4 0 6 3.4 4.6 7-1-1.4-2.6-2-4.6-1.8z" fill="#3F3A36"/><path d="M43.6 33c1.6.2 2.6 1 2.8 2.4-1.4 0-2.4-.6-2.8-1.4z" fill="#6E655E"/>`,
  pet_turtle: `<ellipse cx="32" cy="61" rx="19" ry="2.6" fill="#000" opacity=".1"/>
    <path d="M13 52l-4 2 4 1z" fill="#9CC48A"/><ellipse cx="18" cy="58" rx="4" ry="3" fill="#8DBB79"/><ellipse cx="40" cy="58.4" rx="4" ry="3" fill="#8DBB79"/>
    <path d="M44 50c3-6 8-7 11-5 2.6 1.6 2.4 6-.6 7.6-2.4 1.2-6 .6-8.4-.4z" fill="#A6CC92"/>${eye(51.6, 47.6, 1.5)}${blush(52, 51)}
    <path d="M54 50.4c.8.6 1.6.6 2.2 0" stroke="#5E8A4E" stroke-width=".8" fill="none" stroke-linecap="round"/>
    <path d="M12 55c0-13 9-20 18-20s18 7 18 20z" fill="#6E9E58"/><path d="M12 55c0-13 9-20 18-20 2 0 4 .4 6 1-8 2-13 10-13 19z" fill="#80B067"/>
    <path d="M20 46l6-6h8l6 6-3 7h-14z" fill="#9AC67F"/><path d="M26 40l-2-3M34 40l2-3M20 46h-6M40 46h6M23 53l-1 2M37 53l1 2" stroke="#5B8848" stroke-width="1.4" stroke-linecap="round"/>
    <rect x="11" y="53.6" width="38" height="3.4" rx="1.7" fill="#C7A66B"/>`,
  // v0.28 新增
  pet_fox: `${shadow}<path d="M17 48C6 50 2 40 7 33c1.6-2.2 4.4-1.6 3.6.6-2.4 5.4 1.6 9.4 7 8.4z" fill="#E07B3C"/><path d="M7.2 34.6c1.4-2 3.8-1.6 3.4.6-1 1.4-2.4 2-3.8 1.4-.4-.6-.2-1.4.4-2z" fill="#FBF3E8"/>
    <rect x="18" y="50" width="4.6" height="11" rx="2.3" fill="#B85A2A"/><rect x="34" y="50" width="4.6" height="11" rx="2.3" fill="#3E3330"/>
    <ellipse cx="28" cy="47" rx="14" ry="9" fill="#E8854A"/><path d="M24 55.4c6 .6 12-1.6 15-6l-2-3c-3 3.6-8 5.4-13 5.2z" fill="#FBF3E8"/>
    <rect x="23" y="50" width="4.6" height="11" rx="2.3" fill="#E8854A"/><rect x="38.6" y="50" width="4.6" height="11" rx="2.3" fill="#3E3330"/>
    <path d="M36 31l-1-13 10 8z" fill="#E8854A"/><path d="M37.4 27.6l-.4-6.2 4.8 3.8z" fill="#3E3330"/><path d="M46 27l7-10 1.6 12z" fill="#D06A33"/><path d="M48.6 25.6l3.6-5.2.8 6.2z" fill="#3E3330"/>
    <path d="M45 27.5c6 0 10 4 10.4 9 1.8.6 3 1.8 2.6 3-.6 1.8-3.4 2.4-6 2.2-4 1.6-9 1-12-2.4-1.6-1.8-1.6-5 .4-7.6 1.4-2.4 3-4.2 4.6-4.2z" fill="#E8854A"/>
    <path d="M44 40c3 2.6 8 3 12 .4.4 1.6-.6 3-2.4 3.6-3.6 1.2-7.6.4-9.6-2.2z" fill="#FBF3E8"/>
    <ellipse cx="57" cy="38.4" rx="1.8" ry="1.4" fill="#2E2622"/>${eye(48.6, 35.4, 1.6)}${blush(46.4, 40)}
    <path d="M53.6 42.2c1 .8 2 .8 2.8 0" stroke="#8A4A2A" stroke-width=".8" fill="none" stroke-linecap="round"/>`,
  pet_hedgehog: `${shadow}<path d="M14 52C12 36 22 27 33 27c9 0 16 6 17.6 15" fill="#8A6244"/>
    <path d="M15 46l-3-6 5 2.4M18 39l-1.6-6.6 5 3.4M24 33l.4-6.6 4 4.6M31 29.4l2-6 2.6 5.4M38 29.6l3.6-5 1 5.6M44.6 32.4l4.6-3.6-.6 5.6M49 37.6l5-2-2 5" stroke="#6E4C33" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M20 44l1.6-4M27 38l1-4M35 35.6l.6-4M42 37l1.4-3.6M47 41.6l2.6-2.4" stroke="#A37A57" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="M22 56c0-8 6-13 13-13 6 0 10 3 12.6 6.6 3.4.4 6.4 2 7.6 4.4 1 2.2-.6 4.6-3.6 5.4-6 1.6-14 1.6-20.6.4-5-.8-9-1.6-9-3.8z" fill="#EBCBA4"/>
    <ellipse cx="30" cy="59.6" rx="3.4" ry="1.6" fill="#D9B089"/><ellipse cx="41" cy="59.8" rx="3.2" ry="1.6" fill="#D9B089"/>
    ${eye(47.6, 49.6, 1.6)}${blush(46.4, 53.6)}<circle cx="54.6" cy="53.4" r="1.5" fill="#4A3430"/>
    <path d="M52.4 56c.8.7 1.8.7 2.4 0" stroke="#9A7456" stroke-width=".8" fill="none" stroke-linecap="round"/>`,
  pet_penguin: `${shadow}<ellipse cx="15" cy="50" rx="4" ry="2.4" fill="#33404F" transform="rotate(-30 15 50)"/>
    <ellipse cx="26" cy="60" rx="4" ry="1.8" fill="#F0A43C"/><ellipse cx="38" cy="60" rx="4" ry="1.8" fill="#F0A43C"/>
    <ellipse cx="32" cy="42" rx="14" ry="18" fill="#33404F"/><ellipse cx="34" cy="46" rx="9.6" ry="13" fill="#FBF8F2"/>
    <path d="M18.6 38c-2 6-1.6 12 1 17 1.6-5.4 1.6-11.6-.2-17z" fill="#28323E"/>
    <ellipse cx="35" cy="27" rx="11" ry="9.6" fill="#33404F"/><path d="M28 30c2-3.4 5-4.6 8-4.4 3.4.2 6 2 7.2 5-1.6 3.6-4.6 5.4-8 5.2-3.4-.2-6-2-7.2-5.8z" fill="#FBF8F2"/>
    ${eye(33, 28.4, 1.6)}${eye(40.6, 28.4, 1.6)}${blush(30.6, 32.4)}
    <path d="M36 31.4h4.4l-2.2 3z" fill="#F0A43C"/>`,
  pet_panda: `${shadow}<circle cx="15" cy="47" r="3" fill="#2E2A2A"/>
    <rect x="17" y="49" width="6" height="12" rx="3" fill="#2E2A2A"/><rect x="34" y="49" width="6" height="12" rx="3" fill="#2E2A2A"/>
    <ellipse cx="28" cy="46" rx="14.5" ry="11" fill="#FBF8F2"/><path d="M16 40c3-3 8-4.6 13-4.4-2 4-2.4 9-1 14.6-5 .4-9.6-1.4-12-4.6-1-1.6-1-4 0-5.6z" fill="#2E2A2A"/>
    <rect x="23" y="50" width="6" height="11" rx="3" fill="#2E2A2A"/><rect x="39" y="50" width="6" height="11" rx="3" fill="#FBF8F2" stroke="#E4DED6" stroke-width=".6"/>
    <circle cx="38" cy="27" r="4.4" fill="#2E2A2A"/><circle cx="51" cy="26" r="4.4" fill="#2E2A2A"/>
    <circle cx="45" cy="36" r="11" fill="#FBF8F2" stroke="#E4DED6" stroke-width=".6"/>
    <ellipse cx="41.6" cy="36" rx="3.4" ry="4.4" fill="#2E2A2A" transform="rotate(-20 41.6 36)"/><ellipse cx="50" cy="35.4" rx="3.4" ry="4.4" fill="#2E2A2A" transform="rotate(20 50 35.4)"/>
    <circle cx="42" cy="35.6" r="1.5" fill="#fff"/><circle cx="49.6" cy="35" r="1.5" fill="#fff"/>${blush(38.4, 41.6)}
    <ellipse cx="47" cy="42" rx="2" ry="1.4" fill="#2E2A2A"/><path d="M47 43.4v1.2M45.4 45.4c.6.7 1.2.7 1.6.2.4.5 1 .5 1.6-.2" stroke="#2E2A2A" stroke-width=".7" fill="none" stroke-linecap="round"/>`,
});
})();
