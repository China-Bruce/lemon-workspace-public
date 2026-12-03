// 办公室场景配置（数据驱动）：1–7 人每种 2 个风格（共 14 个）；8 人 6 个风格、12 人 4 个风格，
//   每个风格都有窄桌（3×1.5）和宽桌（3×3）两个版本（8 人 12 个 + 12 人 8 个），共 34 个
// scene.style 风格（= 主题 key，选房间时按它分组）；scene.desk 桌子尺寸（默认 3×1.5 窄桌）
// view: 默认视角 'iso' 斜视等距 | 'front' 正面 2.5D；每个布局两种视角都能画，个人可自选
// 坐标单位 = 地面网格；x 向右下，y 向左下；后墙在 y=0，左墙在 x=0
// pods: 桌组 {x,y,dir:'h'|'v',k:人数}，四人一组两两对坐，中间有矮隔板
// fac:  公共设施位置（是否显示取决于是否已添置；coffee 默认自带基础款）
//       靠墙类 {wall:'back'|'left', at}；落地类 {x,y}；沙发 {x,y,dir:'down'|'right'}
// 以后加场景：往 SCENES 里追加一个对象即可，寻路障碍会根据桌组 / 设施自动生成
(function (root) {
  const THEMES = {
    studio: { name: '暖木', wallB: ['#F6F3EE', '#EFEBE5'], wallL: ['#ECE7E0', '#E3DDD4'], floor: ['#EFE9E1', '#E6DED3'], pattern: 'planks', line: '#DED5C9', trim: '#E2DBD1',
      desk: ['#E4D3BC', '#CDB79B', '#D8C4A8'], leg: ['#CDB89C', '#B49C7F', '#BFA88B'], chair: ['#5B636B', '#474E55', '#3F454B'], divider: '#C9D6CC', rug: '#E4DCD0', sofa: ['#C9B9A6', '#B3A28F', '#BEAD9A'], frame: '#FFFFFF', window: 'grid', accent: '#7E9A86' },
    loft: { name: 'Loft 红砖', wallB: ['#C99B84', '#BC8C74'], brick: true, wallL: ['#E6E0D9', '#DCD5CD'], floor: ['#DAD7D2', '#CFCBC5'], pattern: 'concrete', line: '#C8C4BE', trim: '#5A5550',
      desk: ['#B89A78', '#8E7357', '#A3866A'], leg: ['#3E4247', '#2E3236', '#35393D'], chair: ['#3B3F44', '#2E3236', '#272A2E'], divider: '#A7B3B0', rug: '#B9A48E', sofa: ['#8C6A55', '#73563F', '#7F604A'], frame: '#3E4247', window: 'factory', accent: '#B0674A' },
    zen: { name: '日式木质', wallB: ['#F4EEE2', '#ECE4D4'], wallL: ['#EDE5D6', '#E3D9C7'], floor: ['#E8D6B8', '#DDC8A6'], pattern: 'planks', line: '#D2BC99', trim: '#C8AE88',
      desk: ['#E3C9A0', '#C9AB7E', '#D6BB8F'], leg: ['#C4A57A', '#A88A61', '#B6976C'], chair: ['#B48D62', '#9A764F', '#A8825A'], divider: '#EFE6D2', rug: '#D9D2A5', sofa: ['#D9CDB4', '#C2B496', '#CEC0A4'], frame: '#B8946A', window: 'shoji', accent: '#8C9F6E' },
    minimal: { name: '极简白', wallB: ['#FBFBFA', '#F4F4F2'], wallL: ['#F1F1EF', '#E9E9E6'], floor: ['#F0F0EE', '#E7E7E4'], pattern: 'tiles', line: '#E0E0DC', trim: '#E4E4E0',
      desk: ['#FAFAF9', '#DCDCD9', '#ECECE9'], leg: ['#D4D4D0', '#B9B9B5', '#C7C7C3'], chair: ['#D7DADD', '#BFC3C7', '#CBCFD2'], divider: '#E3E9EC', rug: '#E6E6E2', sofa: ['#E2E2DE', '#C9C9C4', '#D6D6D1'], frame: '#FFFFFF', window: 'tall', accent: '#3E4448' },
    industrial: { name: '工业风', wallB: ['#AEB4B8', '#A1A8AD'], wallL: ['#BFC4C7', '#B3B8BC'], floor: ['#C9C7C3', '#BDBAB5'], pattern: 'concrete', line: '#B3B0AB', trim: '#4A4F54',
      desk: ['#9B7F62', '#7A6049', '#8A6E54'], leg: ['#3A3E43', '#2B2F33', '#33373B'], chair: ['#2F3337', '#24272A', '#1F2225'], divider: '#8E9AA0', rug: '#9EA3A6', sofa: ['#5E6A72', '#4B555C', '#555F67'], frame: '#33373B', window: 'factory', accent: '#D08A3C' },
    green: { name: '绿植系', wallB: ['#E3EBDF', '#D8E2D3'], wallL: ['#DAE4D6', '#CFDACA'], floor: ['#EDE3D3', '#E3D7C4'], pattern: 'planks', line: '#D9CCB6', trim: '#BFD0BA',
      desk: ['#EADFCB', '#D2C3A9', '#DFD1B9'], leg: ['#D0C1A7', '#B5A58A', '#C3B398'], chair: ['#7E9A86', '#67826F', '#718C79'], divider: '#BFD3C2', rug: '#CFDCC6', sofa: ['#A9BCA5', '#8FA48B', '#9CB098'], frame: '#FFFFFF', window: 'grid', accent: '#5F8A6A' },
    nordic: { name: '北欧', wallB: ['#EEF2F4', '#E4EAED'], wallL: ['#E6ECEF', '#DAE2E6'], floor: ['#F0E8DB', '#E7DDCD'], pattern: 'herring', line: '#DDD1BE', trim: '#D9E0E4',
      desk: ['#F2E8D7', '#D9CAB2', '#E7DAC5'], leg: ['#E0D3BE', '#C6B79F', '#D3C5AE'], chair: ['#A9B7C3', '#8E9DAA', '#9AA9B5'], divider: '#D5E0E6', rug: '#DCE3E6', sofa: ['#B8C4CC', '#9DABB4', '#AAB7C0'], frame: '#FFFFFF', window: 'tall', accent: '#6F87A6' },
    cream: { name: '奶油文创', wallB: ['#F7ECE2', '#F0E1D4'], wallL: ['#F1E3D6', '#E8D7C8'], floor: ['#EEDFCC', '#E5D3BD'], pattern: 'herring', line: '#DCC9B1', trim: '#E6D2BE',
      desk: ['#F5E6D2', '#DEC8AC', '#EBD8C0'], leg: ['#E2CDB2', '#C9B193', '#D6BFA2'], chair: ['#C98E72', '#B0775C', '#BC8266'], divider: '#F0D9C8', rug: '#EBCFBD', sofa: ['#D9A28A', '#C08870', '#CC957D'], frame: '#FFFFFF', window: 'arch', accent: '#C27A5E' },
    // 正面视角专用主题
    lemon: { name: '柠檬奶白', wallB: ['#FDF9EF', '#F7F0DF'], wallL: ['#F4ECD9', '#ECE2CC'], floor: ['#F3E9D6', '#EADDC6'], pattern: 'planks', line: '#E2D3B9', trim: '#EADDC5',
      desk: ['#FFFDF8', '#E7DECD', '#F3EDE1'], leg: ['#E6D8C0', '#CBBA9E', '#D9C9AE'], chair: ['#F6D55C', '#D9B63C', '#E9C74C'], divider: '#D7E8CF', rug: '#F4E8BC', sofa: ['#B4CFA9', '#93B088', '#A3C098'], frame: '#FFFFFF', window: 'grid', accent: '#F5C518',
      wainscot: '#FFFFFF', stripe: '#F5C518' },
    walnut: { name: '胡桃深木', wallB: ['#6A5040', '#5B4335'], wallL: ['#5C4436', '#4F392D'], floor: ['#8C6649', '#7D593F'], pattern: 'herring', line: '#6C4C36', trim: '#3B2B21',
      desk: ['#A3734D', '#6F4A31', '#8A5E3F'], leg: ['#2F2621', '#221B17', '#29211C'], chair: ['#D19A62', '#A8744A', '#BC8655'], divider: '#E3CFAF', rug: '#B48A62', sofa: ['#B9693F', '#924F2F', '#A75C37'], frame: '#2F2621', window: 'tall', accent: '#F0B44C',
      slats: '#4E3829' },
  };

  const S = (o) => o;
  const SCENES = [
    // ---------- 1 人 ----------
    S({ id: 'n1-studio', seats: 1, name: '暖木小书房', theme: 'studio', W: 7, D: 5.9,
      pods: [{ x: 3.4, y: 2.6, dir: 'h', k: 1 }],
      windows: [{ wall: 'back', at: 0.7, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 4.9 }, bookshelf: { wall: 'back', at: 2.9 }, water: { wall: 'left', at: 1.4 }, sofa: { x: 0, y: 2.7, dir: 'right' }, whiteboard: { wall: 'left', at: 3.0 }, meeting: { x: 5.75, y: 4.6 }, plant: { x: 6.55, y: 2.0 }, floorlamp: { x: 2.7, y: 4.3 }, purifier: { x: 4.2, y: 5.3 } },
      props: [{ type: 'plant', slug: 'olive', x: 0.6, y: 0.6, size: 1.4 }, { type: 'rug', x: 0.25, y: 2.5, w: 2.6, d: 3.0 }, { type: 'clock', wall: 'left', at: 2.2, z: 2.3 }],
      logo: { wall: 'back', at: 4.85, w: 1.8 } }),
    S({ id: 'n1-zen', seats: 1, name: '日式茶室', theme: 'zen', W: 6.6, D: 6.3,
      pods: [{ x: 2.6, y: 2.0, dir: 'v', k: 1 }],
      windows: [{ wall: 'back', at: 3.8, w: 2.2 }],
      fac: { coffee: { wall: 'back', at: 0.5 }, water: { wall: 'back', at: 2.6 }, bookshelf: { wall: 'left', at: 3.9 }, sofa: { x: 3.7, y: 3.0, dir: 'down' }, meeting: { x: 2.3, y: 5.05 }, whiteboard: { wall: 'left', at: 1.2 }, plant: { x: 6.15, y: 1.5 }, floorlamp: { x: 6.2, y: 2.4 }, purifier: { x: 3.9, y: 5.9 },
        foosball: { x: 4.6, y: 2.1, dir: 'h' } }, // 茶室太小，自动找位放不下，手动摆在窗前（v0.11：落地灯挪到右侧，球桌两条长边各留 0.3 m 站人）
      props: [{ type: 'rug', x: 3.5, y: 2.75, w: 2.8, d: 3.0, color: 'tatami' }, { type: 'plant', slug: 'cactus', x: 6.15, y: 5.85, size: 0.9 }],
      logo: { wall: 'back', at: 0.45, w: 1.8 } }),
    // ---------- 2 人 ----------
    S({ id: 'n2-white', seats: 2, name: '极简白 · 双人间', theme: 'minimal', W: 9, D: 6.2,
      pods: [{ x: 1.6, y: 2.4, dir: 'h', k: 2 }],
      windows: [{ wall: 'back', at: 0.6, w: 2.6 }],
      fac: { coffee: { wall: 'back', at: 3.8 }, water: { wall: 'back', at: 5.8 }, whiteboard: { wall: 'back', at: 6.6 }, bookshelf: { wall: 'left', at: 4.6 }, sofa: { x: 4.2, y: 3.0, dir: 'down' }, meeting: { x: 7.7, y: 4.75 }, plant: { x: 8.5, y: 1.6 }, floorlamp: { x: 7.2, y: 3 }, purifier: { x: 8.6, y: 3.2 } },
      props: [{ type: 'rug', x: 4.0, y: 2.8, w: 2.8, d: 2.8 }, { type: 'art', wall: 'left', at: 2.0 }],
      logo: { wall: 'back', at: 3.75, w: 1.8 } }),
    S({ id: 'n2-green', seats: 2, name: '绿植小屋 · 双人间', theme: 'green', W: 8.3, D: 7,
      pods: [{ x: 3.0, y: 1.9, dir: 'v', k: 2 }],
      windows: [{ wall: 'left', at: 1.4, w: 2.4 }],
      fac: { bookshelf: { wall: 'back', at: 0.6 }, water: { wall: 'back', at: 2.4 }, whiteboard: { wall: 'back', at: 3.4 }, coffee: { wall: 'back', at: 5.6 }, sofa: { x: 3.2, y: 4.4, dir: 'down' }, meeting: { x: 6.9, y: 4.6 }, plant: { x: 1.0, y: 6.4 }, floorlamp: { x: 7.8, y: 3.6 }, purifier: { x: 2.3, y: 4.8 },
        foosball: { x: 6.8, y: 2.2, dir: 'h' } },
      props: [{ type: 'plant', slug: 'monstera', x: 1.1, y: 4.8, size: 1.3 }, { type: 'plant', slug: 'olive', x: 7.9, y: 6.6, size: 1.3 }, { type: 'rug', x: 3.0, y: 4.2, w: 2.8, d: 2.9 }, { type: 'shelf', wall: 'left', at: 4.4 }],
      logo: { wall: 'back', at: 5.55, w: 1.8 } }),
    // ---------- 3 人 ----------
    S({ id: 'n3-loft', seats: 3, name: 'Loft 红砖 · 三人', theme: 'loft', W: 9, D: 7.5,
      pods: [{ x: 1.8, y: 2.6, dir: 'h', k: 3 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 3.0, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 5.4 }, water: { wall: 'back', at: 7.5 }, bookshelf: { wall: 'left', at: 5.0 }, whiteboard: { wall: 'left', at: 1.6 }, sofa: { x: 5.6, y: 3.4, dir: 'down' }, meeting: { x: 3.3, y: 6.2 }, plant: { x: 8.4, y: 2.2 }, floorlamp: { x: 8.6, y: 0.4 }, purifier: { x: 5.5, y: 1.9 } },
      props: [{ type: 'rug', x: 5.4, y: 3.1, w: 2.8, d: 2.9 }, { type: 'floorlamp', x: 8.5, y: 3.6 }, { type: 'plant', slug: 'olive', x: 0.6, y: 0.6, size: 1.4 }],
      logo: { wall: 'back', at: 5.35, w: 1.8 } }),
    S({ id: 'n3-nordic', seats: 3, name: '北欧 · 三人', theme: 'nordic', W: 8.6, D: 7.8,
      pods: [{ x: 2.4, y: 2.3, dir: 'v', k: 3 }],
      windows: [{ wall: 'back', at: 1.2, w: 2.4 }],
      fac: { coffee: { wall: 'back', at: 4.6 }, water: { wall: 'back', at: 6.7 }, whiteboard: { wall: 'left', at: 0.6 }, bookshelf: { wall: 'left', at: 6.0 }, sofa: { x: 5.6, y: 3.6, dir: 'down' }, meeting: { x: 3.2, y: 6.5 }, plant: { x: 8.2, y: 6.9 }, floorlamp: { x: 7.8, y: 0.4 }, purifier: { x: 6.9, y: 2 } },
      props: [{ type: 'rug', x: 1.0, y: 1.9, w: 4.3, d: 3.9 }, { type: 'plant', slug: 'monstera', x: 8.1, y: 1.4, size: 1.2 }],
      logo: { wall: 'back', at: 4.55, w: 1.8 } }),
    // ---------- 4 人 ----------
    S({ id: 'n4-industrial', seats: 4, name: '工业风 · 四人', theme: 'industrial', W: 9.4, D: 7.8,
      pods: [{ x: 1.8, y: 2.6, dir: 'h', k: 4 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 3.0, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 5.6 }, water: { wall: 'back', at: 7.8 }, bookshelf: { wall: 'left', at: 5.4 }, whiteboard: { wall: 'left', at: 1.6 }, sofa: { x: 6.0, y: 3.4, dir: 'down' }, meeting: { x: 3.4, y: 6.5 }, plant: { x: 9.0, y: 6.8 }, floorlamp: { x: 9, y: 0.4 }, purifier: { x: 0.8, y: 4.6 } },
      props: [{ type: 'rug', x: 5.8, y: 3.1, w: 2.8, d: 2.9 }, { type: 'floorlamp', x: 9.0, y: 3.4 }],
      logo: { wall: 'back', at: 5.55, w: 1.8 } }),
    S({ id: 'n4-cream', seats: 4, name: '奶油文创 · 四人', theme: 'cream', W: 9.4, D: 8,
      pods: [{ x: 3.6, y: 2.4, dir: 'v', k: 4 }],
      windows: [{ wall: 'left', at: 1.0, w: 2.6 }],
      fac: { coffee: { wall: 'back', at: 0.6 }, water: { wall: 'back', at: 2.7 }, whiteboard: { wall: 'back', at: 3.8 }, bookshelf: { wall: 'back', at: 6.0 }, sofa: { x: 6.7, y: 4.0, dir: 'down' }, meeting: { x: 1.6, y: 6.4 }, plant: { x: 5.2, y: 7.3 }, floorlamp: { x: 8.5, y: 0.4 }, purifier: { x: 6.9, y: 6.7 } },
      props: [{ type: 'rug', x: 0.5, y: 5.2, w: 2.3, d: 2.4 }, { type: 'floorlamp', x: 9.05, y: 3.4 }, { type: 'plant', slug: 'olive', x: 8.9, y: 7.4, size: 1.3 }],
      logo: { wall: 'left', at: 4.2, w: 1.8 } }),
    // ---------- 5 人 ----------
    S({ id: 'n5-green', seats: 5, name: '绿植系 · 五人', theme: 'green', W: 10.4, D: 8,
      pods: [{ x: 1.8, y: 2.6, dir: 'h', k: 4 }, { x: 5.6, y: 2.6, dir: 'h', k: 1 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 3.0, w: 1.8 }],
      fac: { bookshelf: { wall: 'back', at: 5.4 }, coffee: { wall: 'back', at: 7.6 }, water: { wall: 'back', at: 9.6 }, whiteboard: { wall: 'left', at: 1.6 }, sofa: { x: 6.6, y: 4.6, dir: 'down' }, meeting: { x: 3.4, y: 6.5 }, plant: { x: 10.0, y: 7.5 }, floorlamp: { x: 0.4, y: 6.1 }, purifier: { x: 9.1, y: 2.2 } },
      props: [{ type: 'plant', slug: 'olive', x: 0.6, y: 0.6, size: 1.4 }, { type: 'plant', slug: 'monstera', x: 9.9, y: 3.4, size: 1.3 }, { type: 'plant', slug: 'monstera', x: 0.7, y: 7.4, size: 1.2 }, { type: 'rug', x: 6.4, y: 4.3, w: 2.8, d: 2.9 }, { type: 'shelf', wall: 'left', at: 4.4 }],
      logo: { wall: 'back', at: 7.55, w: 1.8 } }),
    S({ id: 'n5-white', seats: 5, name: '极简白 · 五人', theme: 'minimal', W: 10, D: 8,
      pods: [{ x: 2.6, y: 2.2, dir: 'v', k: 3 }, { x: 6.6, y: 2.2, dir: 'v', k: 2 }],
      windows: [{ wall: 'back', at: 0.6, w: 2.2 }],
      fac: { coffee: { wall: 'back', at: 3.2 }, water: { wall: 'back', at: 5.3 }, bookshelf: { wall: 'back', at: 7.4 }, whiteboard: { wall: 'left', at: 5.6 }, sofa: { x: 6.4, y: 5.0, dir: 'down' }, meeting: { x: 3.3, y: 6.6 }, plant: { x: 9.6, y: 4.4 }, floorlamp: { x: 1.4, y: 6.6 }, purifier: { x: 9.6, y: 6.7 } },
      props: [{ type: 'rug', x: 6.2, y: 4.7, w: 2.8, d: 2.9 }, { type: 'art', wall: 'left', at: 3.2 }],
      logo: { wall: 'left', at: 1.4, w: 1.8 } }),
    // ---------- 6 人 ----------
    S({ id: 'n6-loft', seats: 6, name: 'Loft 红砖 · 六人', theme: 'loft', W: 11, D: 8.2,
      pods: [{ x: 1.8, y: 2.6, dir: 'h', k: 4 }, { x: 5.8, y: 2.6, dir: 'h', k: 2 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 3.0, w: 1.8 }, { wall: 'back', at: 5.4, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 7.9 }, water: { wall: 'back', at: 10.0 }, bookshelf: { wall: 'left', at: 5.6 }, whiteboard: { wall: 'left', at: 1.6 }, sofa: { x: 8.0, y: 3.6, dir: 'down' }, meeting: { x: 3.4, y: 6.6 }, plant: { x: 10.5, y: 7.6 }, floorlamp: { x: 5.7, y: 7.9 }, purifier: { x: 0.7, y: 4.5 } },
      props: [{ type: 'rug', x: 7.8, y: 3.3, w: 2.8, d: 2.9 }, { type: 'floorlamp', x: 10.6, y: 3.3 }, { type: 'plant', slug: 'monstera', x: 7.0, y: 7.6, size: 1.2 }],
      logo: { wall: 'back', at: 7.85, w: 1.8 } }),
    S({ id: 'n6-zen', seats: 6, name: '日式木质 · 六人', theme: 'zen', W: 10.6, D: 8.6,
      pods: [{ x: 2.4, y: 2.4, dir: 'v', k: 3 }, { x: 6.4, y: 2.4, dir: 'v', k: 3 }],
      windows: [{ wall: 'back', at: 1.0, w: 2.2 }, { wall: 'back', at: 5.7, w: 2.2 }],
      fac: { water: { wall: 'back', at: 3.4 }, whiteboard: { wall: 'back', at: 3.95 }, bookshelf: { wall: 'back', at: 8.4 }, coffee: { wall: 'left', at: 5.8 }, sofa: { x: 7.4, y: 6.0, dir: 'down' }, meeting: { x: 3.6, y: 7.0 }, plant: { x: 10.2, y: 1.6 }, floorlamp: { x: 1.7, y: 8.2 }, purifier: { x: 10.2, y: 3.2 } },
      props: [{ type: 'rug', x: 1.2, y: 1.9, w: 8.4, d: 4.1, color: 'tatami' }, { type: 'plant', slug: 'cactus', x: 10.2, y: 4.6, size: 0.9 }],
      logo: { wall: 'back', at: 8.2, w: 1.8 } }),
    // ---------- 7 人 ----------
    S({ id: 'n7-nordic', seats: 7, name: '北欧 · 七人', theme: 'nordic', W: 11.6, D: 8.4,
      pods: [{ x: 1.8, y: 2.6, dir: 'h', k: 4 }, { x: 5.6, y: 2.6, dir: 'h', k: 3 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 3.4, w: 1.8 }, { wall: 'back', at: 6.2, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 9.0 }, water: { wall: 'left', at: 1.4 }, bookshelf: { wall: 'left', at: 5.8 }, whiteboard: { wall: 'left', at: 3.0 }, sofa: { x: 9.0, y: 4.0, dir: 'down' }, meeting: { x: 3.4, y: 6.6 }, plant: { x: 7.4, y: 7.4 }, floorlamp: { x: 1.2, y: 8.1 }, purifier: { x: 9.3, y: 7.1 } },
      props: [{ type: 'rug', x: 8.8, y: 3.7, w: 2.8, d: 2.9 }, { type: 'floorlamp', x: 11.2, y: 3.4 }, { type: 'plant', slug: 'olive', x: 11.1, y: 7.8, size: 1.3 }],
      logo: { wall: 'back', at: 8.95, w: 1.8 } }),
    S({ id: 'n7-industrial', seats: 7, name: '工业风 · 七人', theme: 'industrial', W: 11, D: 9,
      pods: [{ x: 2.4, y: 2.2, dir: 'v', k: 4 }, { x: 6.4, y: 2.2, dir: 'v', k: 3 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 6.8, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 2.9 }, water: { wall: 'back', at: 4.9 }, bookshelf: { wall: 'back', at: 9.0 }, whiteboard: { wall: 'left', at: 6.0 }, sofa: { x: 7.0, y: 6.2, dir: 'down' }, meeting: { x: 3.4, y: 7.0 }, plant: { x: 10.5, y: 4.0 }, floorlamp: { x: 1.4, y: 6.6 }, purifier: { x: 10.6, y: 7.7 } },
      props: [{ type: 'rug', x: 6.8, y: 5.9, w: 2.8, d: 2.9 }, { type: 'floorlamp', x: 10.5, y: 6.4 }],
      logo: { wall: 'left', at: 2.0, w: 2.0 } }),
    // ---------- 8 人 ----------
    S({ id: 'n8-studio', seats: 8, name: '暖木 · 八人 · 窄桌', theme: 'studio', W: 12, D: 8.6,
      pods: [{ x: 1.8, y: 2.6, dir: 'h', k: 4 }, { x: 5.6, y: 2.6, dir: 'h', k: 4 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 3.4, w: 1.8 }, { wall: 'back', at: 6.2, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 9.0 }, water: { wall: 'back', at: 11.1 }, bookshelf: { wall: 'left', at: 5.8 }, whiteboard: { wall: 'left', at: 3.0 }, sofa: { x: 9.2, y: 4.0, dir: 'down' }, meeting: { x: 3.4, y: 6.8 }, plant: { x: 7.6, y: 7.4 }, floorlamp: { x: 1.2, y: 8.1 }, purifier: { x: 1.8, y: 6.1 } },
      props: [{ type: 'plant', slug: 'olive', x: 0.6, y: 0.6, size: 1.4 }, { type: 'rug', x: 9.0, y: 3.7, w: 2.8, d: 2.9 }, { type: 'floorlamp', x: 11.6, y: 3.4 }, { type: 'clock', wall: 'left', at: 1.6, z: 2.3 }],
      logo: { wall: 'back', at: 8.95, w: 1.8 } }),
    S({ id: 'n8-green', seats: 8, name: '绿植系 · 八人 · 窄桌', theme: 'green', W: 11.6, D: 9.2,
      pods: [{ x: 2.4, y: 2.2, dir: 'v', k: 4 }, { x: 6.4, y: 2.2, dir: 'v', k: 4 }],
      windows: [{ wall: 'back', at: 1.2, w: 2.0 }, { wall: 'left', at: 6.2, w: 2.2 }],
      fac: { coffee: { wall: 'back', at: 3.6 }, water: { wall: 'back', at: 5.6 }, whiteboard: { wall: 'back', at: 6.6 }, bookshelf: { wall: 'back', at: 9.2 }, sofa: { x: 9.1, y: 3.0, dir: 'down' }, meeting: { x: 4.6, y: 7.2 }, plant: { x: 11.0, y: 8.6 }, floorlamp: { x: 11.2, y: 0.4 }, purifier: { x: 0.4, y: 5 } },
      props: [{ type: 'plant', slug: 'monstera', x: 9.6, y: 7.2, size: 1.3 }, { type: 'plant', slug: 'olive', x: 1.0, y: 8.5, size: 1.3 }, { type: 'rug', x: 8.9, y: 2.7, w: 2.8, d: 2.9 }, { type: 'plant', slug: 'cactus', x: 11.1, y: 6.2, size: 0.9 }],
      logo: { wall: 'back', at: 3.55, w: 1.8 } }),
    // ---------- 8 人 · 默认正面视角（view: 'front'，其余场景默认 'iso' 斜视） ----------
    S({ id: 'f8-lemon', seats: 8, view: 'front', name: '柠檬奶白 · 八人 · 窄桌', theme: 'lemon', W: 12, D: 8.6,
      pods: [{ x: 1.3, y: 2.7, dir: 'h', k: 4 }, { x: 5.3, y: 2.7, dir: 'h', k: 4 }],
      windows: [{ wall: 'back', at: 2.1, w: 1.9 }],
      fac: { bookshelf: { wall: 'back', at: 0.3 }, whiteboard: { wall: 'back', at: 7.25 }, coffee: { wall: 'back', at: 9.3 }, water: { wall: 'back', at: 11.2 },
        sofa: { x: 9.2, y: 2.2, dir: 'down' }, meeting: { x: 3.0, y: 7.0 }, plant: { x: 11.3, y: 7.9 }, floorlamp: { x: 0.4, y: 6.5 }, purifier: { x: 9.9, y: 5.8 } },
      props: [{ type: 'rug', x: 1.6, y: 5.6, w: 2.8, d: 2.8, color: '#F6EBC2' }, { type: 'rug', x: 8.95, y: 2.0, w: 2.8, d: 2.9, color: '#E6EEDC' },
        { type: 'plant', slug: 'olive', x: 4.5, y: 0.55, size: 1.3 }, { type: 'plant', slug: 'monstera', x: 8.0, y: 7.6, size: 1.3 }, { type: 'plant', slug: 'cactus', x: 0.6, y: 8.0, size: 1.0 },
        { type: 'floorlamp', x: 11.6, y: 5.3 }, { type: 'clock', wall: 'back', at: 10.15, z: 2.4 }],
      logo: { wall: 'back', at: 4.35, w: 2.7 } }),
    S({ id: 'f8-walnut', seats: 8, view: 'front', name: '胡桃深木 · 八人 · 窄桌', theme: 'walnut', W: 12, D: 8.6,
      pods: [{ x: 3.7, y: 2.7, dir: 'h', k: 4 }, { x: 7.7, y: 2.7, dir: 'h', k: 4 }],
      windows: [{ wall: 'back', at: 7.4, w: 1.9 }],
      fac: { coffee: { wall: 'back', at: 0.4 }, water: { wall: 'back', at: 2.3 }, whiteboard: { wall: 'back', at: 3.15 }, bookshelf: { wall: 'back', at: 10.2 },
        sofa: { x: 0.5, y: 2.3, dir: 'down' }, meeting: { x: 9.0, y: 7.0 }, plant: { x: 0.7, y: 7.9 }, floorlamp: { x: 2.7, y: 6.5 }, purifier: { x: 11.6, y: 5.4 } },
      props: [{ type: 'rug', x: 0.3, y: 2.1, w: 2.8, d: 2.9 }, { type: 'rug', x: 7.6, y: 5.6, w: 2.8, d: 2.8 },
        { type: 'plant', slug: 'monstera', x: 11.3, y: 7.7, size: 1.35 }, { type: 'plant', slug: 'olive', x: 7.05, y: 0.55, size: 1.3 }, { type: 'plant', slug: 'cactus', x: 4.2, y: 8.0, size: 1.0 },
        { type: 'floorlamp', x: 0.5, y: 5.3 }, { type: 'clock', wall: 'back', at: 9.75, z: 2.35 }],
      logo: { wall: 'back', at: 4.65, w: 2.7 } }),
    // ---------- 12 人：在 8 人布局基础上把后墙 / 地面加长，多一组 4 人工位；道具和人物尺寸不变 ----------
    S({ id: 'n12-studio', seats: 12, name: '暖木 · 十二人 · 窄桌', theme: 'studio', W: 15.8, D: 8.6,
      pods: [{ x: 1.8, y: 2.6, dir: 'h', k: 4 }, { x: 5.6, y: 2.6, dir: 'h', k: 4 }, { x: 9.4, y: 2.6, dir: 'h', k: 4 }],
      windows: [{ wall: 'back', at: 0.8, w: 1.8 }, { wall: 'back', at: 3.4, w: 1.8 }, { wall: 'back', at: 6.2, w: 1.8 }, { wall: 'back', at: 9.0, w: 1.8 }],
      fac: { coffee: { wall: 'back', at: 12.8 }, water: { wall: 'back', at: 14.9 }, bookshelf: { wall: 'left', at: 5.8 }, whiteboard: { wall: 'left', at: 3.0 }, sofa: { x: 13.0, y: 4.0, dir: 'down' }, meeting: { x: 3.4, y: 6.8 }, plant: { x: 9.6, y: 7.4 }, floorlamp: { x: 1.2, y: 8.1 }, purifier: { x: 1.8, y: 6.1 } },
      props: [{ type: 'plant', slug: 'olive', x: 0.6, y: 0.6, size: 1.4 }, { type: 'rug', x: 12.8, y: 3.7, w: 2.8, d: 2.9 }, { type: 'floorlamp', x: 15.4, y: 3.4 }, { type: 'clock', wall: 'left', at: 1.6, z: 2.3 },
        { type: 'plant', slug: 'monstera', x: 15.1, y: 7.9, size: 1.3 }],
      logo: { wall: 'back', at: 10.95, w: 1.8 } }),
    S({ id: 'f12-lemon', seats: 12, view: 'front', name: '柠檬奶白 · 十二人 · 窄桌', theme: 'lemon', W: 16, D: 8.6,
      pods: [{ x: 1.3, y: 2.7, dir: 'h', k: 4 }, { x: 5.3, y: 2.7, dir: 'h', k: 4 }, { x: 9.3, y: 2.7, dir: 'h', k: 4 }],
      windows: [{ wall: 'back', at: 2.1, w: 1.9 }, { wall: 'back', at: 10.1, w: 1.9 }],
      fac: { bookshelf: { wall: 'back', at: 0.3 }, whiteboard: { wall: 'back', at: 7.25 }, coffee: { wall: 'back', at: 13.3 }, water: { wall: 'back', at: 15.2 },
        sofa: { x: 13.2, y: 2.2, dir: 'down' }, meeting: { x: 3.0, y: 7.0 }, plant: { x: 15.3, y: 7.9 }, floorlamp: { x: 0.4, y: 6.5 }, purifier: { x: 13.9, y: 5.8 } },
      props: [{ type: 'rug', x: 1.6, y: 5.6, w: 2.8, d: 2.8, color: '#F6EBC2' }, { type: 'rug', x: 12.95, y: 2.0, w: 2.8, d: 2.9, color: '#E6EEDC' },
        { type: 'plant', slug: 'olive', x: 4.5, y: 0.55, size: 1.3 }, { type: 'plant', slug: 'olive', x: 8.5, y: 0.55, size: 1.3 }, { type: 'plant', slug: 'monstera', x: 8.0, y: 7.6, size: 1.3 }, { type: 'plant', slug: 'cactus', x: 0.6, y: 8.0, size: 1.0 },
        { type: 'floorlamp', x: 15.6, y: 5.3 }, { type: 'clock', wall: 'back', at: 14.15, z: 2.4 }],
      logo: { wall: 'back', at: 4.35, w: 2.7 } }),
  ];
  // ---------- 宽桌（3 × 3）+ 窄 / 宽双胞胎：8 人、12 人的每个风格都有窄桌和宽桌 ----------
  // 宽桌沿用窄桌原型布局的坐标；桌子加深 1.5 → 房间也加深 1.5，桌组前面的东西整体后移（人和道具尺寸不变）
  // h 桌组（沿 x 排）往 y 方向加深；v 桌组（沿 y 排）往 x 方向加宽，每组后面的东西依次右移
  const WIDE = { w: 3, d: 3 };
  const copy = baseId => { const b = JSON.parse(JSON.stringify(SCENES.find(s => s.id === baseId))); b.props.forEach(p => delete p.color); return b; };
  const wide = (baseId, o) => {
    const b = JSON.parse(JSON.stringify(SCENES.find(s => s.id === baseId))), dd = WIDE.d - 1.5;
    if (b.pods.every(p => p.dir === 'v')) {
      const xs = [...new Set(b.pods.map(p => p.x))].sort((a, c) => a - c), sh = x => dd * xs.filter(px => x >= px + 0.75).length;
      b.pods.forEach(p => { p.x = +(p.x + dd * xs.indexOf(p.x)).toFixed(2); });
      const mv = x => { if (!x) return; if (x.wall === 'back' && x.at != null) x.at = +(x.at + sh(x.at)).toFixed(2); else if (x.wall == null && x.x != null) x.x = +(x.x + sh(x.x)).toFixed(2); };
      Object.values(b.fac).forEach(mv); b.props.forEach(p => { mv(p); delete p.color; }); (b.windows || []).forEach(mv); mv(b.logo);
      return { ...b, W: +(b.W + dd * xs.length).toFixed(2), desk: WIDE, ...o };
    }
    const cut = Math.max(...b.pods.map(p => p.y)) + 1.5, mv = x => { if (x && x.y != null && x.y > cut) x.y = +(x.y + dd).toFixed(2); };
    Object.values(b.fac).forEach(mv); b.props.forEach(p => { mv(p); delete p.color; });
    return { ...b, D: +(b.D + dd).toFixed(2), desk: WIDE, ...o };
  };
  SCENES.push(
    wide('n8-studio', { id: 'n8w-nordic', name: '北欧 · 八人 · 宽桌', theme: 'nordic' }),
    wide('f8-lemon', { id: 'f8w-cream', name: '奶油文创 · 八人 · 宽桌', theme: 'cream' }),
    wide('n12-studio', { id: 'n12w-green', name: '绿植系 · 十二人 · 宽桌', theme: 'green' }),
    wide('f12-lemon', { id: 'f12w-walnut', name: '胡桃深木 · 十二人 · 宽桌', theme: 'walnut' }),
    // v0.09 补齐：已有窄桌的风格补宽桌，已有宽桌的风格补窄桌（同风格同配色同摆件，只有桌深 / 房间进深不同）
    wide('n8-studio', { id: 'n8w-studio', name: '暖木 · 八人 · 宽桌' }),
    wide('n8-green', { id: 'n8w-green', name: '绿植系 · 八人 · 宽桌', W: 14.8 }),
    wide('f8-lemon', { id: 'f8w-lemon', name: '柠檬奶白 · 八人 · 宽桌' }),
    wide('f8-walnut', { id: 'f8w-walnut', name: '胡桃深木 · 八人 · 宽桌' }),
    { ...copy('n8-studio'), id: 'n8-nordic', name: '北欧 · 八人 · 窄桌', theme: 'nordic' },
    { ...copy('f8-lemon'), id: 'f8-cream', name: '奶油文创 · 八人 · 窄桌', theme: 'cream' },
    wide('n12-studio', { id: 'n12w-studio', name: '暖木 · 十二人 · 宽桌' }),
    wide('f12-lemon', { id: 'f12w-lemon', name: '柠檬奶白 · 十二人 · 宽桌' }),
    { ...copy('n12-studio'), id: 'n12-green', name: '绿植系 · 十二人 · 窄桌', theme: 'green' },
    { ...copy('f12-lemon'), id: 'f12-walnut', name: '胡桃深木 · 十二人 · 窄桌', theme: 'walnut' },
  );
  SCENES.forEach(s => { s.style = s.style || s.theme; });
  // 同一套坐标两种投影都能画：每个布局都支持「斜视 / 正面」，个人可自选（布局本身仍由管理员统一决定）
  SCENES.forEach(s => { if (!s.view) s.view = 'iso'; if (!s.views) s.views = ['iso', 'front']; });
  // 一个布局（同一套坐标）能用哪些视角渲染：views 显式声明；否则只有自己的 view
  const viewsOf = sc => sc.views || [sc.view];
  const viewFor = (sc, pref) => (pref && viewsOf(sc).includes(pref) ? pref : sc.view);
  // 皮肤 = 一整套主题（个人皮肤 / 办公室皮肤 / 体验办公室皮肤都走这里）：墙面、地面、踢脚线等 + 家具（桌、桌腿、椅子、沙发、隔板、地毯、窗框、窗型、点缀色）全部换成该主题；
  //   场景里写死的地毯颜色（props[].color）在有皮肤时也让位给皮肤的 rug；桌子尺寸（窄桌 / 宽桌）、布局、物品不受影响。'' = 场景默认
  const SKIN_KEYS = [...new Set(Object.values(THEMES).flatMap(Object.keys))].filter(k => k !== 'name');
  const SKINS = ['studio', 'minimal', 'nordic', 'green', 'cream', 'lemon', 'walnut', 'loft'];
  const skinned = (T, skin) => {
    if (!skin || !SKINS.includes(skin) || !THEMES[skin]) return T;
    const o = { ...T }; SKIN_KEYS.forEach(k => { o[k] = THEMES[skin][k]; }); o.skin = skin; return o;
  };
  const byId = Object.fromEntries(SCENES.map(s => [s.id, s]));
  const forSeats = n => SCENES.filter(s => s.seats === n);
  const isWide = sc => !!(sc && sc.desk && sc.desk.d >= 3);
  // 选房间用：某个人数有宽桌时按风格分组 [{ style, name, narrow, wide }]（顺序 = 场景首次出现顺序）；没有宽桌返回 null（照旧平铺）
  const styleGroups = list => {
    if (!list.some(isWide)) return null;
    const g = new Map();
    list.forEach(s => { if (!g.has(s.style)) g.set(s.style, { style: s.style, name: (THEMES[s.style] || THEMES[s.theme]).name, narrow: null, wide: null }); const e = g.get(s.style); e[isWide(s) ? 'wide' : 'narrow'] = e[isWide(s) ? 'wide' : 'narrow'] || s; });
    return [...g.values()];
  };
  const api = { THEMES, SCENES, byId, forSeats, defaultFor: n => forSeats(n)[0], viewsOf, viewFor, SKINS, SKIN_KEYS, skinned, isWide, styleGroups };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Scenes = api;
})(typeof window !== 'undefined' ? window : globalThis);
