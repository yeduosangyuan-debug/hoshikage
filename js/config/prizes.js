/**
 * 景品マスターデータ（Phase 1：町の夕涼み縁日 全9種）・棚レイアウト生成・初期パラメータ定義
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
 * デフォルト操作モード（第1段階フィードバック反映）
 */
export const DEFAULT_CONTROL_MODE = 'B';

/**
 * 初期チューニングパラメータ（第1段階実機フィードバック反映済み）
 */
export const DEFAULT_TUNING = {
  aimSensitivity: 1.45, // 照準感度
  swayStrength: 1.60,   // 手ブレの強さ倍率
  bulletPower: 1.55,    // 弾の威力倍率
  reloadTime: 0.85,     // 装填（コッキング）時間（秒）
  bulletDrop: 14,       // 弾道重力ドロップ量（論理px）
};

/**
 * Phase 1（町の夕涼み縁日）景品ラインナップ 全9種
 * unlockGrade: 屋台「景品グレード解放」の必要レベル（0〜5）
 */
export const PRIZE_CATALOG = {
  caramel: {
    type: 'caramel',
    name: 'キャラメル箱',
    material: 'paper',
    phase: 1,
    unlockGrade: 0,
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
    material: 'paper',
    phase: 1,
    unlockGrade: 0,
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
    material: 'glass',
    phase: 1,
    unlockGrade: 0,
    basePoints: 35,
    width: 26,
    height: 76,
    depth: 24,
    mass: 0.94,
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
    name: 'ビー玉入り小瓶',
    material: 'glass',
    phase: 1,
    unlockGrade: 1,
    basePoints: 60,
    width: 38,
    height: 54,
    depth: 28,
    mass: 1.38,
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
    name: '駄菓子詰め合わせ袋',
    material: 'paper',
    phase: 1,
    unlockGrade: 1,
    basePoints: 100,
    width: 48,
    height: 68,
    depth: 26,
    mass: 1.56,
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
    name: 'ミニカーの箱',
    material: 'paper',
    phase: 1,
    unlockGrade: 2,
    basePoints: 180,
    width: 60,
    height: 46,
    depth: 30,
    mass: 2.05,
    friction: 0.78,
    comHeight: 0.47,
    tipAngleZ: 0.52,
    tipAngleFrontZ: 0.54,
    tipAngleX: 0.54,
    restoringK: 21.5,
    angularDamping: 0.92,
    slideScale: 0.48,
    palette: {
      main: '#2e74c7',
      shade: '#1a4582',
      accent: '#ff4238',
      highlight: '#7bb5f5',
      label: '#eef7ff',
    },
  },
  tin_robot: {
    type: 'tin_robot',
    name: 'ブリキのロボット',
    material: 'metal',
    phase: 1,
    unlockGrade: 3,
    basePoints: 320,
    width: 46,
    height: 76,
    depth: 30,
    mass: 2.75,
    friction: 0.80,
    comHeight: 0.58,
    tipAngleZ: 0.44,
    tipAngleFrontZ: 0.46,
    tipAngleX: 0.40,
    restoringK: 21.0,
    angularDamping: 0.86,
    slideScale: 0.45,
    palette: {
      main: '#b6c4d1',
      shade: '#637382',
      accent: '#e33b2e',
      highlight: '#f2f8ff',
      label: '#ffd859',
    },
  },
  plamo_box: {
    type: 'plamo_box',
    name: 'プラモデル大箱',
    material: 'wood',
    phase: 1,
    unlockGrade: 4,
    basePoints: 550,
    width: 66,
    height: 62,
    depth: 34,
    mass: 3.45,
    friction: 0.84,
    comHeight: 0.49,
    tipAngleZ: 0.54,
    tipAngleFrontZ: 0.56,
    tipAngleX: 0.56,
    restoringK: 23.0,
    angularDamping: 0.98,
    slideScale: 0.42,
    palette: {
      main: '#3c5aa6',
      shade: '#1e2f61',
      accent: '#ffbe33',
      highlight: '#7ea2eb',
      label: '#fff4d6',
    },
  },
  rc_car: {
    type: 'rc_car',
    name: '特賞ラジコンカー',
    material: 'metal',
    phase: 1,
    unlockGrade: 5,
    basePoints: 1000,
    width: 72,
    height: 64,
    depth: 38,
    mass: 4.55,
    friction: 0.88,
    comHeight: 0.48,
    tipAngleZ: 0.56,
    tipAngleFrontZ: 0.58,
    tipAngleX: 0.58,
    restoringK: 24.5,
    angularDamping: 1.02,
    slideScale: 0.38,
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
 * グレード別の棚景品出現プール（グレード解放で豪華な景品が優先的に並ぶ）
 */
const GRADE_POOLS = {
  0: ['caramel', 'menko', 'ramune'],
  1: ['caramel', 'ramune', 'marble_jar', 'dagashi_bag'],
  2: ['ramune', 'marble_jar', 'dagashi_bag', 'minicar'],
  3: ['ramune', 'dagashi_bag', 'minicar', 'tin_robot'],
  4: ['dagashi_bag', 'minicar', 'tin_robot', 'plamo_box'],
  5: ['minicar', 'tin_robot', 'plamo_box', 'rc_car'],
};

/**
 * 現在の屋台グレード・同時配置数に応じた2段棚レイアウトを生成する
 * 同じ棚に並ぶ景品同士の重なりを防ぎつつ、ドミノ連鎖も起きる間隔に配置する。
 */
export function generateShelfLayout(prizeGrade = 0, totalCount = 7) {
  const grade = Math.max(0, Math.min(5, Math.floor(prizeGrade || 0)));
  const count = Math.max(7, Math.min(9, Math.floor(totalCount || 7)));
  const pool = GRADE_POOLS[grade] || GRADE_POOLS[0];

  // 上段・下段の個数配分（7個: 上3/下4, 8個: 上4/下4, 9個: 上4/下5）
  const upperCount = count >= 8 ? 4 : 3;
  const lowerCount = count - upperCount;

  // 最新解放グレードの目玉景品が最低2個は必ず出るように構成
  const featured = pool[pool.length - 1];
  const subFeatured = pool[Math.max(0, pool.length - 2)];

  const pickList = [];
  pickList.push(featured, featured, subFeatured);
  while (pickList.length < count) {
    const type = pool[Math.floor(Math.random() * pool.length)];
    pickList.push(type);
  }

  // シャッフル（極端に偏らないよう軽くシャッフル）
  for (let i = pickList.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pickList[i], pickList[j]] = [pickList[j], pickList[i]];
  }

  const layout = [];
  const upperTypes = pickList.slice(0, upperCount);
  const lowerTypes = pickList.slice(upperCount, upperCount + lowerCount);

  layout.push(...distributeRowSlots(0, upperTypes));
  layout.push(...distributeRowSlots(1, lowerTypes));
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

// 互換用エクスポート（初期7個・グレード0のサンプル配列）
export const INITIAL_SHELF_LAYOUT = [
  { type: 'ramune',  shelfIndex: 0, x: 96,  z: 0.30 },
  { type: 'caramel', shelfIndex: 0, x: 195, z: 0.32 },
  { type: 'menko',   shelfIndex: 0, x: 292, z: 0.30 },

  { type: 'caramel', shelfIndex: 1, x: 84,  z: 0.30 },
  { type: 'ramune',  shelfIndex: 1, x: 158, z: 0.32 },
  { type: 'ramune',  shelfIndex: 1, x: 214, z: 0.32 },
  { type: 'menko',   shelfIndex: 1, x: 292, z: 0.30 },
];
