/**
 * 景品マスターデータ・棚レイアウト・初期パラメータ定義
 * ※第2段階以降（ポイント経済・図鑑・フェーズ進行）へそのまま拡張しやすい構造にしています。
 */

export const STAGE_CONFIG = {
  width: 390,
  height: 440,
  // 元の景品を遠めの位置・サイズに配置（ロックオンズームで狙い込む前提の距離感）
  shelves: [
    {
      index: 0,
      label: '上段',
      frontY: 186,
      backY: 164,
      leftX: 48,
      rightX: 342,
      depthScale: 0.68,
      flightTime: 0.176,
    },
    {
      index: 1,
      label: '下段',
      frontY: 294,
      backY: 270,
      leftX: 40,
      rightX: 350,
      depthScale: 0.78,
      flightTime: 0.146,
    },
  ],
  // 銃口の基本位置（論理座標）
  muzzleOrigin: {
    x: 195,
    y: 432,
  },
};

/**
 * デフォルト操作モード
 */
export const DEFAULT_CONTROL_MODE = 'B';

/**
 * 初期チューニングパラメータ（実機フィードバック反映済み）
 */
export const DEFAULT_TUNING = {
  aimSensitivity: 0.70, // 照準感度
  swayStrength: 2.50,   // 手ブレの強さ倍率
  bulletPower: 1.20,    // 弾の威力倍率
  reloadTime: 0.85,     // 装填（コッキング）時間（秒）
  bulletDrop: 14,       // 弾道重力ドロップ量（論理px）
};

/**
 * テスト用景品3種のマスター定義
 * phase / basePoints は第2段階以降の拡張用スロット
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
    mass: 0.78,
    friction: 0.82,
    comHeight: 0.52,
    tipAngleZ: 0.42,
    tipAngleFrontZ: 0.44,
    tipAngleX: 0.46,
    restoringK: 17.0,
    angularDamping: 0.78,
    slideScale: 0.45,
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
    mass: 0.92,
    friction: 0.76,
    comHeight: 0.62,
    tipAngleZ: 0.33,
    tipAngleFrontZ: 0.35,
    tipAngleX: 0.27,
    restoringK: 14.8,
    angularDamping: 0.68,
    slideScale: 0.42,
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
    mass: 1.42,
    friction: 0.92,
    comHeight: 0.46,
    tipAngleZ: 0.52,
    tipAngleFrontZ: 0.54,
    tipAngleX: 0.56,
    restoringK: 21.5,
    angularDamping: 0.95,
    slideScale: 0.35,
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
 * 2段棚の初期配置（計8個・遠距離スケールに合わせて間隔調整）
 */
export const INITIAL_SHELF_LAYOUT = [
  // 上段（shelfIndex: 0）
  { type: 'ramune',  shelfIndex: 0, x: 104, z: 0.32 },
  { type: 'caramel', shelfIndex: 0, x: 146, z: 0.32 },
  { type: 'woodbox', shelfIndex: 0, x: 208, z: 0.30 },
  { type: 'caramel', shelfIndex: 0, x: 274, z: 0.32 },

  // 下段（shelfIndex: 1）
  { type: 'woodbox', shelfIndex: 1, x: 98,  z: 0.30 },
  { type: 'ramune',  shelfIndex: 1, x: 164, z: 0.32 },
  { type: 'ramune',  shelfIndex: 1, x: 206, z: 0.32 },
  { type: 'caramel', shelfIndex: 1, x: 254, z: 0.32 },
];
