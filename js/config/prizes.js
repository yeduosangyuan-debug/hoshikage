/**
 * Phase 1（町の夕涼み縁日）景品マスターデータ（全9種）
 * 各景品に material（音用材質）、materialGroup（圧縮ブレンド用：paper_wood / glass / metal）、
 * mass（重量）、basePt（基礎Pt）を定義。
 * ※第1段階で調整済みの操作感・初期パラメータはそのまま維持しています。
 */

export const STAGE_CONFIG = {
  width: 390,
  height: 440,
  shelves: [
    {
      index: 0,
      label: '上段',
      frontY: 186,
      backY: 164,
      leftX: 42,
      rightX: 348,
      depthScale: 0.70,
      flightTime: 0.176,
    },
    {
      index: 1,
      label: '下段',
      frontY: 294,
      backY: 270,
      leftX: 34,
      rightX: 356,
      depthScale: 0.80,
      flightTime: 0.146,
    },
  ],
  muzzleOrigin: {
    x: 195,
    y: 432,
  },
};

/**
 * デフォルト操作モード（第1段階調整済み設定を維持）
 */
export const DEFAULT_CONTROL_MODE = 'B';

/**
 * 初期チューニングパラメータ（第1段階実機調整値をそのまま維持）
 */
export const DEFAULT_TUNING = {
  aimSensitivity: 1.45, // 照準感度
  swayStrength: 1.60,   // 手ブレの強さ倍率
  bulletPower: 1.55,    // 弾の威力倍率
  reloadTime: 0.85,     // 装填（コッキング）時間（秒）
  bulletDrop: 14,       // 弾道重力ドロップ量（論理px）
};

/**
 * Phase 1 景品ラインナップ（9種）
 * unlockGrade: 屋台「景品グレード」の解放レベル（0〜5）
 */
export const PRIZE_CATALOG = {
  caramel: {
    type: 'caramel',
    name: 'キャラメル箱',
    shortName: '箱',
    material: 'paper',
    materialGroup: 'paper_wood',
    phase: 1,
    unlockGrade: 0,
    basePt: 10,
    basePoints: 10,
    width: 42,
    height: 58,
    depth: 22,
    mass: 0.76,
    friction: 0.68,
    comHeight: 0.52,
    tipAngleZ: 0.42,
    tipAngleFrontZ: 0.44,
    tipAngleX: 0.46,
    restoringK: 17.0,
    angularDamping: 0.78,
    slideScale: 0.60,
    palette: {
      main: '#f2b830',
      shade: '#c98618',
      accent: '#d93829',
      highlight: '#ffe89e',
      label: '#fff8e7',
    },
  },
  menko: {
    type: 'menko',
    name: 'メンコの束',
    shortName: '麺',
    material: 'paper',
    materialGroup: 'paper_wood',
    phase: 1,
    unlockGrade: 0,
    basePt: 20,
    basePoints: 20,
    width: 44,
    height: 44,
    depth: 24,
    mass: 0.92,
    friction: 0.72,
    comHeight: 0.50,
    tipAngleZ: 0.45,
    tipAngleFrontZ: 0.47,
    tipAngleX: 0.48,
    restoringK: 18.2,
    angularDamping: 0.82,
    slideScale: 0.58,
    palette: {
      main: '#e85d3c',
      shade: '#a82c1d',
      accent: '#ffd046',
      highlight: '#ff9c78',
      label: '#fff6de',
    },
  },
  ramune: {
    type: 'ramune',
    name: 'ラムネ瓶',
    shortName: '瓶',
    material: 'glass',
    materialGroup: 'glass',
    phase: 1,
    unlockGrade: 0,
    basePt: 35,
    basePoints: 35,
    width: 26,
    height: 76,
    depth: 24,
    mass: 0.96,
    friction: 0.64,
    comHeight: 0.63,
    tipAngleZ: 0.33,
    tipAngleFrontZ: 0.35,
    tipAngleX: 0.27,
    restoringK: 14.8,
    angularDamping: 0.68,
    slideScale: 0.54,
    palette: {
      main: '#7dd4eb',
      shade: '#3f93b5',
      accent: '#e64c3c',
      highlight: '#dffaff',
      label: '#f7fcff',
    },
  },
  marble_jar: {
    type: 'marble_jar',
    name: 'ビー玉小瓶',
    shortName: '玉',
    material: 'glass',
    materialGroup: 'glass',
    phase: 1,
    unlockGrade: 1,
    basePt: 60,
    basePoints: 60,
    width: 38,
    height: 54,
    depth: 28,
    mass: 1.42,
    friction: 0.72,
    comHeight: 0.48,
    tipAngleZ: 0.46,
    tipAngleFrontZ: 0.48,
    tipAngleX: 0.44,
    restoringK: 19.5,
    angularDamping: 0.85,
    slideScale: 0.52,
    palette: {
      main: '#9ce6e0',
      shade: '#4c9ba3',
      accent: '#d93829',
      highlight: '#e8fffe',
      label: '#fff9eb',
    },
  },
  dagashi_bag: {
    type: 'dagashi_bag',
    name: '駄菓子詰合せ袋',
    shortName: '袋',
    material: 'paper',
    materialGroup: 'paper_wood',
    phase: 1,
    unlockGrade: 1,
    basePt: 100,
    basePoints: 100,
    width: 48,
    height: 68,
    depth: 26,
    mass: 1.60,
    friction: 0.74,
    comHeight: 0.54,
    tipAngleZ: 0.44,
    tipAngleFrontZ: 0.46,
    tipAngleX: 0.44,
    restoringK: 18.8,
    angularDamping: 0.84,
    slideScale: 0.50,
    palette: {
      main: '#ff708d',
      shade: '#c93a5b',
      accent: '#ffe066',
      highlight: '#ffb8c7',
      label: '#fff7e8',
    },
  },
  minicar: {
    type: 'minicar',
    name: 'ミニカー',
    shortName: '車',
    material: 'metal',
    materialGroup: 'metal',
    phase: 1,
    unlockGrade: 2,
    basePt: 180,
    basePoints: 180,
    width: 58,
    height: 46,
    depth: 30,
    mass: 2.15,
    friction: 0.78,
    comHeight: 0.47,
    tipAngleZ: 0.52,
    tipAngleFrontZ: 0.54,
    tipAngleX: 0.54,
    restoringK: 21.5,
    angularDamping: 0.92,
    slideScale: 0.46,
    palette: {
      main: '#2e74c7',
      shade: '#1a4582',
      accent: '#ff4238',
      highlight: '#7bb5f5',
      label: '#eef7ff',
    },
  },
  woodbox: {
    type: 'woodbox',
    name: '木箱おもちゃ',
    shortName: '木',
    material: 'wood',
    materialGroup: 'paper_wood',
    phase: 1,
    unlockGrade: 3,
    basePt: 300,
    basePoints: 300,
    width: 62,
    height: 58,
    depth: 34,
    mass: 2.85,
    friction: 0.82,
    comHeight: 0.48,
    tipAngleZ: 0.54,
    tipAngleFrontZ: 0.56,
    tipAngleX: 0.56,
    restoringK: 22.8,
    angularDamping: 0.96,
    slideScale: 0.42,
    palette: {
      main: '#b57b4a',
      shade: '#7c4c28',
      accent: '#b83227',
      highlight: '#dfb082',
      label: '#f2d9b3',
    },
  },
  tin_robot: {
    type: 'tin_robot',
    name: 'ブリキロボット',
    shortName: '機',
    material: 'metal',
    materialGroup: 'metal',
    phase: 1,
    unlockGrade: 4,
    basePt: 520,
    basePoints: 520,
    width: 48,
    height: 76,
    depth: 30,
    mass: 3.45,
    friction: 0.82,
    comHeight: 0.58,
    tipAngleZ: 0.46,
    tipAngleFrontZ: 0.48,
    tipAngleX: 0.42,
    restoringK: 21.5,
    angularDamping: 0.88,
    slideScale: 0.40,
    palette: {
      main: '#b6c4d1',
      shade: '#637382',
      accent: '#e33b2e',
      highlight: '#f2f8ff',
      label: '#ffd859',
    },
  },
  rc_car: {
    type: 'rc_car',
    name: '特賞ラジコンカー',
    shortName: '特',
    material: 'metal',
    materialGroup: 'metal',
    phase: 1,
    unlockGrade: 5,
    basePt: 1000,
    basePoints: 1000,
    width: 72,
    height: 64,
    depth: 38,
    mass: 5.20,
    friction: 0.88,
    comHeight: 0.48,
    tipAngleZ: 0.56,
    tipAngleFrontZ: 0.58,
    tipAngleX: 0.58,
    restoringK: 25.0,
    angularDamping: 1.04,
    slideScale: 0.34,
    palette: {
      main: '#292230',
      shade: '#130f18',
      accent: '#ffcb3b',
      highlight: '#5d4f6b',
      label: '#ff4238',
    },
  },
};

/**
 * グレード別の棚景品出現プール（安い景品を圧縮素材にしつつ上位景品を狙う構成）
 */
const GRADE_POOLS = {
  0: ['caramel', 'menko', 'ramune'],
  1: ['caramel', 'ramune', 'marble_jar', 'dagashi_bag'],
  2: ['ramune', 'marble_jar', 'dagashi_bag', 'minicar'],
  3: ['ramune', 'dagashi_bag', 'minicar', 'woodbox'],
  4: ['marble_jar', 'minicar', 'woodbox', 'tin_robot'],
  5: ['ramune', 'minicar', 'woodbox', 'tin_robot', 'rc_car'],
};

/**
 * 現在の屋台グレード・同時陳列数に応じた2段棚レイアウトを生成する
 */
export function generateShelfLayout(prizeGrade = 0, totalCount = 7) {
  const grade = Math.max(0, Math.min(5, Math.floor(prizeGrade || 0)));
  const count = Math.max(7, Math.min(9, Math.floor(totalCount || 7)));
  const pool = GRADE_POOLS[grade] || GRADE_POOLS[0];

  const upperCount = count >= 8 ? 4 : 3;
  const lowerCount = count - upperCount;

  const featured = pool[pool.length - 1];
  const subFeatured = pool[Math.max(0, pool.length - 2)];
  // 圧縮用の軽め素材も常に混ぜ、現場調合しやすくする
  const fodder = pool[0];

  const pickList = [featured, featured, subFeatured, fodder];
  while (pickList.length < count) {
    const type = pool[Math.floor(Math.random() * pool.length)];
    pickList.push(type);
  }

  for (let i = pickList.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pickList[i], pickList[j]] = [pickList[j], pickList[i]];
  }

  const layout = [];
  layout.push(...distributeRowSlots(0, pickList.slice(0, upperCount)));
  layout.push(...distributeRowSlots(1, pickList.slice(upperCount, upperCount + lowerCount)));
  return layout;
}

function distributeRowSlots(shelfIndex, types) {
  const shelf = STAGE_CONFIG.shelves[shelfIndex];
  const margin = 24;
  const usableLeft = shelf.leftX + margin;
  const usableRight = shelf.rightX - margin;
  const span = usableRight - usableLeft;
  const n = types.length;

  return types.map((type, idx) => {
    const ratio = n === 1 ? 0.5 : idx / (n - 1);
    const jitter = (Math.random() - 0.5) * 6;
    const x = Math.round(usableLeft + span * ratio + jitter);
    const z = Number((0.28 + Math.random() * 0.08).toFixed(2));
    return { type, shelfIndex, x, z };
  });
}

export const INITIAL_SHELF_LAYOUT = [
  { type: 'ramune',  shelfIndex: 0, x: 96,  z: 0.30 },
  { type: 'caramel', shelfIndex: 0, x: 195, z: 0.32 },
  { type: 'menko',   shelfIndex: 0, x: 292, z: 0.30 },

  { type: 'caramel', shelfIndex: 1, x: 84,  z: 0.30 },
  { type: 'ramune',  shelfIndex: 1, x: 158, z: 0.32 },
  { type: 'ramune',  shelfIndex: 1, x: 214, z: 0.32 },
  { type: 'menko',   shelfIndex: 1, x: 292, z: 0.30 },
];
