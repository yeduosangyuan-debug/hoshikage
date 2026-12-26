/**
 * 景品マスターデータ・棚レイアウト・初期パラメータ定義
 * ※第2段階以降（ポイント経済・図鑑・フェーズ進行）へそのまま拡張しやすい構造にしています。
 */

export const STAGE_CONFIG = {
  width: 390,
  height: 440,
  shelves: [
    {
      index: 0,
      label: '上段',
      frontY: 198,
      backY: 170,
      leftX: 34,
      rightX: 356,
      depthScale: 0.91,
      flightTime: 0.165,
    },
    {
      index: 1,
      label: '下段',
      frontY: 320,
      backY: 290,
      leftX: 28,
      rightX: 362,
      depthScale: 1.0,
      flightTime: 0.135,
    },
  ],
  // 銃口の基本位置（論理座標）
  muzzleOrigin: {
    x: 195,
    y: 432,
  },
};

/**
 * 初期チューニングパラメータ（デバッグパネルと完全同期）
 */
export const DEFAULT_TUNING = {
  aimSensitivity: 1.35, // トラックパッド照準感度
  swayStrength: 1.0,    // 手ブレの強さ倍率
  bulletPower: 1.0,     // 弾の威力倍率
  reloadTime: 0.85,     // 装填（コッキング）時間（秒）
  bulletDrop: 14,       // 弾道重力ドロップ量（論理px）
};

/**
 * テスト用景品3種のマスター定義
 * phase / basePoints / description は第2段階以降の拡張用スロット
 */
export const PRIZE_CATALOG = {
  caramel: {
    type: 'caramel',
    name: 'キャラメル箱',
    material: 'paper',
    phase: 1,
    basePoints: 10,
    width: 44,
    height: 60,
    depth: 22,
    mass: 0.8,
    friction: 0.5,
    comHeight: 0.52,
    tipAngleZ: 0.44,
    tipAngleX: 0.48,
    restoringK: 17.5,
    angularDamping: 0.78,
    slideScale: 1.0,
    palette: {
      main: '#f2b830',
      shade: '#c98618',
      accent: '#d93829',
      highlight: '#ffe89e',
      label: '#fff8e7',
    },
  },
  ramune: {
    type: 'ramune',
    name: 'ラムネ瓶',
    material: 'glass',
    phase: 1,
    basePoints: 20,
    width: 26,
    height: 76,
    depth: 24,
    mass: 0.95,
    friction: 0.44,
    comHeight: 0.64,
    tipAngleZ: 0.34,
    tipAngleX: 0.27,
    restoringK: 15.0,
    angularDamping: 0.68,
    slideScale: 0.95,
    palette: {
      main: '#7dd4eb',
      shade: '#3f93b5',
      accent: '#e64c3c',
      highlight: '#dffaff',
      label: '#f7fcff',
    },
  },
  woodbox: {
    type: 'woodbox',
    name: 'おもちゃ木箱',
    material: 'wood',
    phase: 1,
    basePoints: 35,
    width: 58,
    height: 54,
    depth: 34,
    mass: 1.45,
    friction: 0.62,
    comHeight: 0.46,
    tipAngleZ: 0.54,
    tipAngleX: 0.56,
    restoringK: 22.0,
    angularDamping: 0.98,
    slideScale: 0.88,
    palette: {
      main: '#b57b4a',
      shade: '#7c4c28',
      accent: '#b83227',
      highlight: '#dfb082',
      label: '#f2d9b3',
    },
  },
};

/**
 * 2段棚の初期配置（計8個）
 * ラムネと隣接景品の間隔はドミノ連鎖が自然に起きる距離に調整済み
 */
export const INITIAL_SHELF_LAYOUT = [
  // 上段（shelfIndex: 0）
  { type: 'ramune',  shelfIndex: 0, x: 86,  z: 0.26 },
  { type: 'caramel', shelfIndex: 0, x: 142, z: 0.28 },
  { type: 'woodbox', shelfIndex: 0, x: 218, z: 0.22 },
  { type: 'caramel', shelfIndex: 0, x: 298, z: 0.26 },

  // 下段（shelfIndex: 1）
  { type: 'woodbox', shelfIndex: 1, x: 82,  z: 0.22 },
  { type: 'ramune',  shelfIndex: 1, x: 162, z: 0.26 },
  { type: 'ramune',  shelfIndex: 1, x: 214, z: 0.26 },
  { type: 'caramel', shelfIndex: 1, x: 274, z: 0.26 },
];
