// 预设头像与装饰物图标（纯 SVG，无外部资源）
(function () {
  const AV = {
    a1: { bg: ['#E8EEE6', '#CFDCCB'], skin: '#F1D3BC', hair: '#3B3532', style: 'short', shirt: '#7E9A86' },
    a2: { bg: ['#F3E6E1', '#E6CFC6'], skin: '#F4DAC6', hair: '#5A3E33', style: 'long', shirt: '#C48C7E' },
    a3: { bg: ['#E3EAF2', '#C9D6E6'], skin: '#E7C1A3', hair: '#26262B', style: 'bun', shirt: '#6F87A6' },
    a4: { bg: ['#F2EEE2', '#E3DBC4'], skin: '#F0CFB4', hair: '#8A6A4B', style: 'curly', shirt: '#B9A27A' },
    a5: { bg: ['#ECE6F1', '#D8CCE4'], skin: '#D9AE8E', hair: '#2E2A28', style: 'cap', shirt: '#8C7BA6' },
    a6: { bg: ['#E5EFEE', '#C8DEDB'], skin: '#F3D6C1', hair: '#B9875A', style: 'bob', shirt: '#6E9E98' },
    a7: { bg: ['#F1E9E4', '#E2D2C7'], skin: '#C89878', hair: '#1F1C1B', style: 'short', shirt: '#4F5D6E' },
    a8: { bg: ['#EAE9EE', '#D3D1DC'], skin: '#F2D1BB', hair: '#9A9AA3', style: 'long', shirt: '#A58C9C' },
    a9: { bg: ['#EEF0E4', '#D9DDC4'], skin: '#E9C3A6', hair: '#6B4A35', style: 'bun', shirt: '#8E9A6A' },
    a10: { bg: ['#E6ECF0', '#CCD7DF'], skin: '#F0D5C2', hair: '#403A44', style: 'bob', shirt: '#5F7A8C' },
  };
  function hair(c) {
    switch (c.style) {
      case 'long': return `<path d="M17 30c0-10 7-16 15-16s15 6 15 16v14h-5V31c-3-2-7-5-10-9-3 4-8 7-10 9v13h-5z" fill="${c.hair}"/>`;
      case 'bun': return `<circle cx="32" cy="12" r="5" fill="${c.hair}"/><path d="M20 30c0-9 5-14 12-14s12 5 12 14c-4-4-8-7-12-7s-8 3-12 7z" fill="${c.hair}"/>`;
      case 'curly': return `<g fill="${c.hair}"><circle cx="23" cy="22" r="6"/><circle cx="31" cy="18" r="7"/><circle cx="40" cy="22" r="6"/><circle cx="21" cy="28" r="4"/><circle cx="43" cy="28" r="4"/></g>`;
      case 'cap': return `<path d="M19 27c0-8 6-13 13-13s13 5 13 13z" fill="${c.hair}"/><path d="M38 25h12c0 2-2 3-4 3h-8z" fill="${c.hair}"/>`;
      case 'bob': return `<path d="M18 33c0-12 6-18 14-18s14 6 14 18v4h-5v-8c-5 0-12-3-15-8-1 4-2 6-3 8v8h-5z" fill="${c.hair}"/>`;
      default: return `<path d="M20 29c0-9 5-14 12-14s12 4 12 12c-3-2-6-4-12-4-5 0-8 2-12 6z" fill="${c.hair}"/>`;
    }
  }
  function avatar(key) {
    const c = AV[key] || AV.a1;
    const id = 'g' + key;
    return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></linearGradient><clipPath id="c${id}"><circle cx="32" cy="32" r="32"/></clipPath></defs>
<g clip-path="url(#c${id})"><rect width="64" height="64" fill="url(#${id})"/>
<path d="M12 64c0-12 9-19 20-19s20 7 20 19z" fill="${c.shirt}"/>
<rect x="28" y="38" width="8" height="8" rx="3" fill="${c.skin}"/>
<ellipse cx="32" cy="30" rx="11" ry="12" fill="${c.skin}"/>${hair(c)}
<circle cx="28" cy="31" r="1.2" fill="#3a302b"/><circle cx="36" cy="31" r="1.2" fill="#3a302b"/>
<path d="M29.5 36c1.5 1 3.5 1 5 0" stroke="#b07a66" stroke-width="1.3" fill="none" stroke-linecap="round"/></g></svg>`;
  }

  // 装饰物：viewBox 0 0 64 64，底部中心 (32,62) 为落地点
  const pot = (c1 = '#E9E1D6', c2 = '#D6CBBE') => `<path d="M20 44h24l-3 17a2 2 0 0 1-2 1H25a2 2 0 0 1-2-1z" fill="${c1}"/><path d="M32 44h12l-3 17a2 2 0 0 1-2 1h-7z" fill="${c2}"/><rect x="18" y="41" width="28" height="5" rx="2" fill="${c1}"/>`;
  const ITEMS = {
    monstera: `${'<path d="M32 44C31 34 27 26 18 20" stroke="#5E7F62" stroke-width="2" fill="none"/><path d="M32 44c1-12 5-20 14-26" stroke="#5E7F62" stroke-width="2" fill="none"/><path d="M32 44V16" stroke="#5E7F62" stroke-width="2"/>'}
      <path d="M18 20c-9-1-14 6-12 13 7 2 15-2 12-13z" fill="#6E9B72"/><path d="M46 18c8-4 15 1 14 9-7 4-15 0-14-9z" fill="#7FAA80"/>
      <path d="M32 16c-6-9 1-16 0-16s7 7 0 16z" fill="#8DB78C"/><path d="M33 13c-10-4-18 3-16 12 9 3 18-2 16-12z" fill="#77A479"/><path d="M31 12c10-5 18 2 16 11-9 3-18-1-16-11z" fill="#6A9A6E"/>
      <path d="M22 19l4 3M42 18l-4 3M24 23l3 1M40 22l-3 1" stroke="#E9F1E5" stroke-width="1.4" stroke-linecap="round"/>${pot()}`,
    cactus: `<path d="M27 44V22a5 5 0 0 1 10 0v22z" fill="#7FAA80"/><path d="M27 34h-4a3 3 0 0 1-3-3v-5a2 2 0 0 1 4 0v4h3z" fill="#6E9B72"/><path d="M37 30h4v-6a2 2 0 0 1 4 0v7a3 3 0 0 1-3 3h-5z" fill="#6E9B72"/>
      <path d="M32 20v22" stroke="#9CC39B" stroke-width="1.2"/><circle cx="32" cy="17.5" r="2.2" fill="#E9A9A0"/>${pot('#E6D3C4', '#D2BCAB')}`,
    olive: `<path d="M32 44V22M32 30l-7-6M32 27l7-7" stroke="#8B7A66" stroke-width="2" stroke-linecap="round"/>
      <g fill="#9DAF87"><ellipse cx="22" cy="19" rx="9" ry="7"/><ellipse cx="41" cy="16" rx="10" ry="8"/><ellipse cx="32" cy="10" rx="9" ry="7"/></g>
      <g fill="#8A9C74"><ellipse cx="27" cy="23" rx="7" ry="5"/><ellipse cx="40" cy="23" rx="7" ry="5"/></g>
      <g fill="#55604A"><circle cx="24" cy="17" r="1.3"/><circle cx="43" cy="14" r="1.3"/><circle cx="34" cy="9" r="1.3"/></g>${pot('#E4DDD3', '#CFC5B8')}`,
    tulip: `<path d="M32 50V30M26 52c0-8-6-12-6-18M38 52c0-8 6-11 7-17" stroke="#6E9B72" stroke-width="1.8" fill="none"/>
      <path d="M20 26c-3 0-4 6 0 9 3 1 5-1 5-4 0-3-2-5-5-5z" fill="#E8A3A6"/><path d="M45 28c-3 0-5 5-1 8 3 1 5-1 5-4s-2-4-4-4z" fill="#EFB9AE"/>
      <path d="M27 22c0 6 2 9 5 9s5-3 5-9l-3 3-2-5-2 5z" fill="#E28F97"/>
      <path d="M24 50h16l-2 12H26z" fill="#DCE5EA"/><path d="M32 50h8l-2 12h-6z" fill="#C7D3DA"/>`,
    sunflower: `<path d="M32 52V28" stroke="#6E9B72" stroke-width="2"/><path d="M32 42c-6-1-9-5-9-5 5-1 9 2 9 5z" fill="#7FAA80"/>
      <g fill="#F0C55B">${Array.from({ length: 12 }, (_, i) => `<ellipse cx="32" cy="14" rx="3" ry="7" transform="rotate(${i * 30} 32 22)"/>`).join('')}</g>
      <circle cx="32" cy="22" r="6" fill="#7A5A3A"/><circle cx="32" cy="22" r="3.5" fill="#5E4329"/>
      <path d="M24 50h16l-2 12H26z" fill="#E5DDD2"/><path d="M32 50h8l-2 12h-6z" fill="#D1C6B8"/>`,
    lamp: `<ellipse cx="32" cy="60" rx="10" ry="2.6" fill="#3F4448"/><path d="M32 59L24 34" stroke="#4A5055" stroke-width="2.2" stroke-linecap="round"/><path d="M24 34l13-12" stroke="#4A5055" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M33 16l14 6-6 10-13-7z" fill="#E7E2DA"/><path d="M41 32l-13-7" stroke="#F7E7B9" stroke-width="2"/><ellipse cx="38" cy="36" rx="9" ry="4" fill="#FFF1C9" opacity=".55"/>`,
    mushroom: `<path d="M28 60h8l-1-18h-6z" fill="#EFE7DC"/><path d="M14 42c0-12 8-20 18-20s18 8 18 20z" fill="#F0B27E"/><path d="M14 42c0-12 8-20 18-20 3 0 6 1 8 2-9 1-15 9-16 18z" fill="#F6C595"/>
      <ellipse cx="32" cy="42" rx="18" ry="3" fill="#E39B66"/><circle cx="32" cy="34" r="20" fill="#FFD9A8" opacity=".22"/>`,
    frame: `<path d="M16 60l4-40h24l4 40" fill="none"/><rect x="18" y="20" width="28" height="36" rx="2" fill="#C9AE8C"/><rect x="21" y="23" width="22" height="30" fill="#F4EFE6"/>
      <path d="M21 45l7-9 5 6 4-4 6 7v8H21z" fill="#94AE9A"/><path d="M21 49l9-7 6 5 7-3v9H21z" fill="#7C9A84"/><circle cx="37" cy="30" r="2.5" fill="#EFC98B"/>
      <path d="M40 56l4 6" stroke="#B09576" stroke-width="2"/>`,
    latte: `<path d="M44 46a6 6 0 0 1 0 10" stroke="#E7E1D8" stroke-width="3.4" fill="none"/><path d="M20 40h24v14a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8z" fill="#F4F0EA"/><path d="M32 40h12v14a8 8 0 0 1-8 8h-4z" fill="#E4DED5"/>
      <ellipse cx="32" cy="40" rx="12" ry="3" fill="#C49A6C"/><path d="M29 39.5c2-1.5 4-1.5 6 0-2 1.2-4 1.2-6 0z" fill="#F3E4CF"/>
      <path d="M28 34c-2-3 2-4 0-8M35 34c-2-3 2-4 0-8" stroke="#D9D3CA" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
    matcha: `<path d="M18 44h28l-3 13a6 6 0 0 1-6 5H27a6 6 0 0 1-6-5z" fill="#3E4A44"/><path d="M32 44h14l-3 13a6 6 0 0 1-6 5h-5z" fill="#333E38"/>
      <ellipse cx="32" cy="44" rx="14" ry="3.4" fill="#A7C47D"/><path d="M27 43.5c3 1 7 1 10 0" stroke="#C5DB9F" stroke-width="1.2" fill="none"/>
      <path d="M29 38c-2-3 2-4 0-7M36 38c-2-3 2-4 0-7" stroke="#D9D3CA" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
    whitenoise: `<rect x="18" y="34" width="28" height="28" rx="7" fill="#EDEAE5"/><rect x="32" y="34" width="14" height="28" rx="7" fill="#DEDAD3"/><circle cx="32" cy="48" r="8" fill="#CFCAC2"/><circle cx="32" cy="48" r="3" fill="#B7B1A8"/>
      <path d="M14 22c4-4 8 4 12 0s8 4 12 0 8 4 12 0" stroke="#9BB4C6" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    rain: `<rect x="18" y="38" width="28" height="24" rx="6" fill="#E3E9EE"/><rect x="32" y="38" width="14" height="24" rx="6" fill="#D1DAE1"/><circle cx="32" cy="50" r="6" fill="#B9C6D0"/>
      <path d="M22 20a7 7 0 0 1 13-3 6 6 0 0 1 9 5 4 4 0 0 1-1 8H23a5 5 0 0 1-1-10z" fill="#C9D5DF"/><path d="M26 31l-2 4M33 31l-2 4M40 31l-2 4" stroke="#7FA3BF" stroke-width="1.8" stroke-linecap="round"/>`,
    cafe: `<rect x="16" y="36" width="32" height="26" rx="5" fill="#8B6B55"/><rect x="32" y="36" width="16" height="26" rx="5" fill="#765A47"/><circle cx="32" cy="49" r="7" fill="#5E4738"/><circle cx="32" cy="49" r="2.5" fill="#C9A77F"/>
      <path d="M26 22v10M26 22l12-3v10" stroke="#B79473" stroke-width="2" fill="none"/><ellipse cx="24" cy="32" rx="3" ry="2.2" fill="#B79473"/><ellipse cx="36" cy="29" rx="3" ry="2.2" fill="#B79473"/>`,

    // ---- 公共设施（商店卡片用）----
    f_coffee_pro: `<rect x="10" y="44" width="44" height="18" rx="2" fill="#D9CBB8"/><rect x="10" y="44" width="44" height="4" fill="#EEE8DF"/>
      <rect x="14" y="20" width="36" height="24" rx="4" fill="#C9CED3"/><rect x="14" y="20" width="36" height="6" rx="3" fill="#3E4448"/><rect x="32" y="26" width="18" height="18" fill="#B5BBC1"/>
      <rect x="20" y="32" width="8" height="4" rx="1" fill="#3E4448"/><rect x="36" y="32" width="8" height="4" rx="1" fill="#3E4448"/><rect x="21" y="39" width="6" height="5" rx="1" fill="#fff"/><rect x="37" y="39" width="6" height="5" rx="1" fill="#fff"/>
      <circle cx="44" cy="23" r="1.5" fill="#E07A5F"/><rect x="18" y="14" width="6" height="6" rx="1" fill="#fff"/><rect x="26" y="15" width="6" height="5" rx="1" fill="#F4F0EA"/>`,
    f_water: `<rect x="20" y="30" width="24" height="32" rx="3" fill="#EEF1F3"/><rect x="32" y="30" width="12" height="32" rx="3" fill="#DCE1E5"/>
      <path d="M22 8h20v20a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z" fill="#A9CDE6" opacity=".9"/><path d="M32 8h10v20a4 4 0 0 1-4 4h-6z" fill="#8FBBDA" opacity=".9"/><rect x="27" y="5" width="10" height="4" rx="1.5" fill="#5F8FB8"/>
      <rect x="24" y="40" width="4" height="4" rx="1" fill="#E07A5F"/><rect x="36" y="40" width="4" height="4" rx="1" fill="#5F8FB8"/><rect x="23" y="50" width="18" height="2.5" rx="1" fill="#C3CACF"/>`,
    f_sofa: `<rect x="8" y="28" width="48" height="18" rx="6" fill="#B3A28F"/><rect x="6" y="36" width="52" height="18" rx="5" fill="#C9B9A6"/><rect x="12" y="38" width="19" height="9" rx="3" fill="#D6C8B6"/><rect x="33" y="38" width="19" height="9" rx="3" fill="#D6C8B6"/>
      <rect x="4" y="34" width="7" height="20" rx="3" fill="#BEAD9A"/><rect x="53" y="34" width="7" height="20" rx="3" fill="#BEAD9A"/><rect x="10" y="54" width="3" height="6" fill="#8E7B67"/><rect x="51" y="54" width="3" height="6" fill="#8E7B67"/><rect x="40" y="30" width="10" height="9" rx="3" fill="#9DB8A4"/>`,
    f_meeting: `<ellipse cx="32" cy="34" rx="22" ry="9" fill="#E4D3BC"/><ellipse cx="32" cy="36" rx="22" ry="9" fill="#CDB79B" opacity=".6"/><ellipse cx="32" cy="34" rx="22" ry="9" fill="#E4D3BC"/>
      <rect x="30" y="40" width="4" height="16" fill="#B49C7F"/><ellipse cx="32" cy="57" rx="9" ry="3" fill="#B49C7F"/>
      <g fill="#7E9A86"><ellipse cx="10" cy="48" rx="6" ry="3"/><ellipse cx="54" cy="48" rx="6" ry="3"/><ellipse cx="32" cy="22" rx="6" ry="3"/></g><rect x="26" y="29" width="9" height="6" rx="1" fill="#fff"/>`,
    f_plant: `<path d="M32 50V18" stroke="#6B5A47" stroke-width="2.4"/>
      <g fill="#6E9B72"><ellipse cx="22" cy="20" rx="8" ry="6" transform="rotate(-30 22 20)"/><ellipse cx="42" cy="16" rx="8" ry="6" transform="rotate(25 42 16)"/><ellipse cx="25" cy="34" rx="8" ry="6" transform="rotate(-20 25 34)"/><ellipse cx="40" cy="30" rx="8" ry="6" transform="rotate(30 40 30)"/></g>
      <g fill="#86B184"><ellipse cx="32" cy="9" rx="6" ry="7"/><ellipse cx="35" cy="24" rx="7" ry="5" transform="rotate(20 35 24)"/><ellipse cx="28" cy="42" rx="6" ry="4"/></g>${pot('#E0D6C8', '#CBBFAF')}`,
    f_bookshelf: `<rect x="12" y="6" width="40" height="56" rx="2" fill="#C9AE8C"/><rect x="15" y="9" width="34" height="50" fill="#8E7357"/>
      <rect x="15" y="22" width="34" height="2.5" fill="#C9AE8C"/><rect x="15" y="36" width="34" height="2.5" fill="#C9AE8C"/><rect x="15" y="49" width="34" height="2.5" fill="#C9AE8C"/>
      <g><rect x="17" y="12" width="4" height="10" fill="#9DB2A1"/><rect x="22" y="13" width="3" height="9" fill="#D8B4A0"/><rect x="26" y="11" width="4" height="11" fill="#A7B5C6"/><rect x="38" y="14" width="8" height="8" rx="4" fill="#7FAA80"/>
      <rect x="17" y="27" width="3" height="9" fill="#E5D3B3"/><rect x="21" y="26" width="4" height="10" fill="#B8A3B8"/><rect x="30" y="28" width="12" height="3" fill="#9DB2A1"/><rect x="30" y="31" width="12" height="5" fill="#D8B4A0"/>
      <rect x="18" y="40" width="4" height="9" fill="#A7B5C6"/><rect x="23" y="41" width="3" height="8" fill="#E5D3B3"/><rect x="36" y="40" width="4" height="9" fill="#9DB2A1"/><rect x="41" y="42" width="3" height="7" fill="#B8A3B8"/></g>`,
    f_whiteboard: `<rect x="6" y="10" width="52" height="36" rx="2" fill="#B9BEC2"/><rect x="8" y="12" width="48" height="32" fill="#FBFCFC"/>
      <path d="M13 22c5-4 9 3 14-1s8 2 12-1" stroke="#6F87A6" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M13 31h16M13 36h11" stroke="#C48C7E" stroke-width="1.8" stroke-linecap="round"/>
      <rect x="40" y="26" width="9" height="9" fill="#F3D98B"/><rect x="45" y="16" width="8" height="8" fill="#BFD7C4"/><rect x="10" y="46" width="44" height="3" rx="1" fill="#A3A9AE"/><path d="M22 49l-4 12M42 49l4 12" stroke="#A3A9AE" stroke-width="2"/>`,
  };
  // 背影（正面视角里背对镜头的人）：同一配色，只看到后脑勺 + 耳朵 + 肩膀
  function avatarBack(key) {
    const c = AV[key] || AV.a1, h = c.hair;
    const id = 'b' + key;
    const extra = {
      long: `<path d="M20 30c0-9 5-15 12-15s12 6 12 15v16c-3 2-7 3-12 3s-9-1-12-3z" fill="${h}"/>`,
      bun: `<circle cx="32" cy="16" r="6" fill="${h}"/><circle cx="32" cy="16" r="6" fill="#000" opacity=".08"/>`,
      curly: `<g fill="${h}"><circle cx="23" cy="24" r="6"/><circle cx="32" cy="19" r="7"/><circle cx="41" cy="24" r="6"/><circle cx="24" cy="34" r="5.5"/><circle cx="40" cy="34" r="5.5"/><circle cx="32" cy="36" r="6"/></g>`,
      cap: `<path d="M20 29c0-9 5-14 12-14s12 5 12 14z" fill="${h}"/><path d="M27 27h10v2.4H27z" fill="#fff" opacity=".35"/>`,
      bob: `<path d="M19 33c0-11 6-17 13-17s13 6 13 17v6c-4 1-8 2-13 2s-9-1-13-2z" fill="${h}"/>`,
    }[c.style] || '';
    return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.bg[0]}"/><stop offset="1" stop-color="${c.bg[1]}"/></linearGradient><clipPath id="c${id}"><circle cx="32" cy="32" r="32"/></clipPath></defs>
<g clip-path="url(#c${id})"><rect width="64" height="64" fill="url(#${id})"/>
<path d="M12 64c0-12 9-19 20-19s20 7 20 19z" fill="${c.shirt}"/><path d="M24 47c2 2 5 3 8 3s6-1 8-3" stroke="#000" stroke-opacity=".12" stroke-width="1.6" fill="none"/>
<rect x="27.5" y="37" width="9" height="9" rx="3" fill="${c.skin}"/>
<ellipse cx="20.6" cy="31" rx="2.4" ry="3.4" fill="${c.skin}"/><ellipse cx="43.4" cy="31" rx="2.4" ry="3.4" fill="${c.skin}"/>
<ellipse cx="32" cy="30" rx="11.4" ry="12.4" fill="${h}"/>${extra}
<path d="M26 22c3-2 9-2 12 0" stroke="#fff" stroke-opacity=".18" stroke-width="2" fill="none" stroke-linecap="round"/></g></svg>`;
  }
  function item(slug) {
    return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${ITEMS[slug] || ''}</svg>`;
  }
  const _u = new Map();
  const uri = svg => { let v = _u.get(svg); if (!v) { v = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); if (_u.size < 500) _u.set(svg, v); } return v; };
  const shirt = k => (AV[k] || AV.a1).shirt;
  // 商店扩充的图标在 icons-more.js 里按需加载，加载后注册进来
  const register = more => { Object.assign(ITEMS, more); window.Icons.itemKeys = Object.keys(ITEMS); };
  const has = slug => !!ITEMS[slug];
  // ---------- 自定义头像照片 ----------
  // 用户上传的照片（256×256 WebP/JPEG）：地址 /api/photo/<内容哈希>，换照片地址就变 → 浏览器可长期缓存
  const photoUrl = h => (/^[0-9a-f]{24}$/.test(String(h || '')) ? '/api/photo/' + h : null);
  // <img> 用：有照片用照片，否则用预设头像（u 可以是用户对象或预设 key）
  const face = u => (u && typeof u === 'object' && photoUrl(u.photo)) || uri(avatar(u && typeof u === 'object' ? u.avatar : u));
  // SVG 里用的圆形裁剪：全页只放一份（objectBoundingBox → 对任何大小的 <image> 都是内切圆）
  function ensureClip() {
    if (typeof document === 'undefined' || document.getElementById('lwPhC')) return;
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    s.innerHTML = '<defs><clipPath id="lwPhC" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>';
    (document.body || document.documentElement).appendChild(s);
  }
  // 人物头部（SVG 片段）：正脸 + 有照片 → 衣服颜色的描边圈 + 圆形照片；背影仍画预设的后脑勺（照片只有正脸）
  // cls：给 walker / sitter 用来切换正脸 / 背影的 class（'fc' / 'bk'）
  const n1 = v => Math.round(v * 10) / 10;
  function head(u, cx, cy, r, back, cls) {
    const c = cls ? ` class="${cls}"` : '', hide = cls === 'bk' ? ' style="display:none"' : '';
    const url = !back && photoUrl(u.photo);
    if (!url) return `<image${c}${hide} href="${uri(back ? avatarBack(u.avatar) : avatar(u.avatar))}" x="${n1(cx - r)}" y="${n1(cy - r)}" width="${n1(2 * r)}" height="${n1(2 * r)}"/>`;
    ensureClip();
    const ring = Math.max(1.2, r * 0.13);
    return `<g${c}${hide}><circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r + ring)}" fill="${shirt(u.avatar)}"/><circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}" fill="#F1E7DC"/>`
      + `<image class="ph" href="${url}" x="${n1(cx - r)}" y="${n1(cy - r)}" width="${n1(2 * r)}" height="${n1(2 * r)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#lwPhC)" decoding="async"/></g>`;
  }
  window.Icons = { avatar, avatarBack, shirt, item, uri, register, has, face, head, photoUrl, avatarKeys: Object.keys(AV), itemKeys: Object.keys(ITEMS) };
})();
