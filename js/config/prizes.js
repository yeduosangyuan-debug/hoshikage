/**
 * 景品マスターデータ（Grade Lv.0 〜 Lv.20 ：全24種）＆多段・2重陳列レイアウト生成
 * - Lv.0〜5：町の縁日の定番景品（キャラメル箱〜特賞ラジコンカー）
 * - Lv.6〜12：懐かしの豪華景品＆縁起物（プラモ大箱〜漆塗り宝箱）
 * - Lv.13〜20：秘宝＆伝説の特賞（クリスタル花瓶〜伝説の縁日神輿）
 * - 同時陳列数 7〜27個（Lv.0〜20）に対応し、13個以上は棚上で手前列＋奥列の2重千鳥陳列を自動生成
 */

export const MAX_PRIZE_GRADE = 20;
export const MAX_SHELF_LEVEL = 20;

export const STAGE_CONFIG = {
  width: 390,
  height: 440,
  shelves: [
    {
      index: 0,
      label: '上段',
      frontY: 186,
      backY: 162,
      leftX: 38,
      rightX: 352,
      depthScale: 0.70,
      flightTime: 0.176,
    },
    {
      index: 1,
      label: '下段',
      frontY: 294,
      backY: 268,
      leftX: 30,
      rightX: 360,
      depthScale: 0.80,
      flightTime: 0.146,
    },
  ],
  muzzleOrigin: {
    x: 195,
    y: 432,
  },
};

export const DEFAULT_CONTROL_MODE = 'B';

/**
 * 初期チューニングパラメータ
 * ※手ブレは控えめ（0.35）に設定し、狙いやすさと爽快感を優先
 */
export const DEFAULT_TUNING = {
  aimSensitivity: 1.45, // 照準感度
  swayStrength: 0.35,   // 手ブレの強さ倍率（控えめ設定）
  bulletPower: 1.55,    // 弾の威力倍率
  reloadTime: 0.85,     // 装填（コッキング）時間（秒）
  bulletDrop: 14,       // 弾道重力ドロップ量（論理px）
};

export const PRIZE_CATALOG = {
  // ===== Grade 0 〜 5（町の縁日） =====
  caramel: {
    type: 'caramel',
    name: 'キャラメル箱',
    shortName: '箱',
    material: 'paper',
    materialGroup: 'paper_wood',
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
    palette: { main: '#f2b830', shade: '#c98618', accent: '#d93829', highlight: '#ffe89e', label: '#fff8e7' },
  },
  menko: {
    type: 'menko',
    name: 'メンコの束',
    shortName: '麺',
    material: 'paper',
    materialGroup: 'paper_wood',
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
    palette: { main: '#e85d3c', shade: '#a82c1d', accent: '#ffd046', highlight: '#ff9c78', label: '#fff6de' },
  },
  ramune: {
    type: 'ramune',
    name: 'ラムネ瓶',
    shortName: '瓶',
    material: 'glass',
    materialGroup: 'glass',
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
    palette: { main: '#7dd4eb', shade: '#3f93b5', accent: '#e64c3c', highlight: '#dffaff', label: '#f7fcff' },
  },
  marble_jar: {
    type: 'marble_jar',
    name: 'ビー玉小瓶',
    shortName: '玉',
    material: 'glass',
    materialGroup: 'glass',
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
    palette: { main: '#9ce6e0', shade: '#4c9ba3', accent: '#d93829', highlight: '#e8fffe', label: '#fff9eb' },
  },
  dagashi_bag: {
    type: 'dagashi_bag',
    name: '駄菓子詰合せ袋',
    shortName: '袋',
    material: 'paper',
    materialGroup: 'paper_wood',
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
    palette: { main: '#ff708d', shade: '#c93a5b', accent: '#ffe066', highlight: '#ffb8c7', label: '#fff7e8' },
  },
  minicar: {
    type: 'minicar',
    name: 'ミニカー',
    shortName: '車',
    material: 'metal',
    materialGroup: 'metal',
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
    palette: { main: '#2e74c7', shade: '#1a4582', accent: '#ff4238', highlight: '#7bb5f5', label: '#eef7ff' },
  },
  woodbox: {
    type: 'woodbox',
    name: '木箱おもちゃ',
    shortName: '木',
    material: 'wood',
    materialGroup: 'paper_wood',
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
    palette: { main: '#b57b4a', shade: '#7c4c28', accent: '#b83227', highlight: '#dfb082', label: '#f2d9b3' },
  },
  tin_robot: {
    type: 'tin_robot',
    name: 'ブリキロボット',
    shortName: '機',
    material: 'metal',
    materialGroup: 'metal',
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
    palette: { main: '#b6c4d1', shade: '#637382', accent: '#e33b2e', highlight: '#f2f8ff', label: '#ffd859' },
  },
  rc_car: {
    type: 'rc_car',
    name: '特賞ラジコンカー',
    shortName: '特',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 5,
    basePt: 1000,
    basePoints: 1000,
    width: 70,
    height: 62,
    depth: 36,
    mass: 4.40,
    friction: 0.86,
    comHeight: 0.48,
    tipAngleZ: 0.54,
    tipAngleFrontZ: 0.56,
    tipAngleX: 0.56,
    restoringK: 24.0,
    angularDamping: 1.0,
    slideScale: 0.36,
    palette: { main: '#292230', shade: '#130f18', accent: '#ffcb3b', highlight: '#5d4f6b', label: '#ff4238' },
  },

  // ===== Grade 6 〜 12（豪華縁日＆昭和レトロ・縁起物） =====
  plamo_box: {
    type: 'plamo_box',
    name: 'プラモデル大箱',
    shortName: '模',
    material: 'paper',
    materialGroup: 'paper_wood',
    unlockGrade: 6,
    basePt: 1800,
    basePoints: 1800,
    width: 68,
    height: 60,
    depth: 34,
    mass: 4.80,
    friction: 0.84,
    comHeight: 0.52,
    tipAngleZ: 0.50,
    tipAngleFrontZ: 0.52,
    tipAngleX: 0.52,
    restoringK: 23.0,
    angularDamping: 0.94,
    slideScale: 0.38,
    palette: { main: '#e8eef5', shade: '#9eb1c7', accent: '#e0352b', highlight: '#ffffff', label: '#1e5bb8' },
  },
  retro_console: {
    type: 'retro_console',
    name: 'レトロゲーム機',
    shortName: '遊',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 7,
    basePt: 3200,
    basePoints: 3200,
    width: 66,
    height: 54,
    depth: 34,
    mass: 5.40,
    friction: 0.85,
    comHeight: 0.49,
    tipAngleZ: 0.52,
    tipAngleFrontZ: 0.54,
    tipAngleX: 0.54,
    restoringK: 24.2,
    angularDamping: 0.98,
    slideScale: 0.36,
    palette: { main: '#f2ece1', shade: '#bfb3a0', accent: '#9e1f2c', highlight: '#fffdf7', label: '#e8b948' },
  },
  daruma: {
    type: 'daruma',
    name: '必勝だるま',
    shortName: '達',
    material: 'wood',
    materialGroup: 'paper_wood',
    unlockGrade: 8,
    basePt: 5800,
    basePoints: 5800,
    width: 56,
    height: 62,
    depth: 34,
    mass: 5.90,
    friction: 0.80,
    comHeight: 0.44,
    tipAngleZ: 0.48,
    tipAngleFrontZ: 0.50,
    tipAngleX: 0.45,
    restoringK: 23.5,
    angularDamping: 0.88,
    slideScale: 0.38,
    palette: { main: '#d62828', shade: '#8a1216', accent: '#f7c948', highlight: '#ff6b6b', label: '#fff4de' },
  },
  maneki_neko: {
    type: 'maneki_neko',
    name: '招き猫（白磁）',
    shortName: '猫',
    material: 'glass',
    materialGroup: 'glass',
    unlockGrade: 9,
    basePt: 10500,
    basePoints: 10500,
    width: 50,
    height: 70,
    depth: 32,
    mass: 6.40,
    friction: 0.80,
    comHeight: 0.54,
    tipAngleZ: 0.46,
    tipAngleFrontZ: 0.48,
    tipAngleX: 0.42,
    restoringK: 22.8,
    angularDamping: 0.88,
    slideScale: 0.36,
    palette: { main: '#f7f5f0', shade: '#c7c2b8', accent: '#e0352b', highlight: '#ffffff', label: '#f5c542' },
  },
  karakuri_clock: {
    type: 'karakuri_clock',
    name: 'からくり置き時計',
    shortName: '時',
    material: 'wood',
    materialGroup: 'paper_wood',
    unlockGrade: 10,
    basePt: 19000,
    basePoints: 19000,
    width: 58,
    height: 74,
    depth: 34,
    mass: 7.20,
    friction: 0.84,
    comHeight: 0.56,
    tipAngleZ: 0.48,
    tipAngleFrontZ: 0.50,
    tipAngleX: 0.46,
    restoringK: 24.0,
    angularDamping: 0.92,
    slideScale: 0.34,
    palette: { main: '#7a4424', shade: '#40200e', accent: '#f2c14e', highlight: '#b8764b', label: '#fff6de' },
  },
  silver_trophy: {
    type: 'silver_trophy',
    name: '純銀のトロフィー',
    shortName: '銀',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 11,
    basePt: 34000,
    basePoints: 34000,
    width: 48,
    height: 80,
    depth: 30,
    mass: 7.80,
    friction: 0.82,
    comHeight: 0.62,
    tipAngleZ: 0.42,
    tipAngleFrontZ: 0.44,
    tipAngleX: 0.38,
    restoringK: 22.4,
    angularDamping: 0.86,
    slideScale: 0.34,
    palette: { main: '#d4e0ec', shade: '#6e8094', accent: '#56c2ff', highlight: '#ffffff', label: '#263445' },
  },
  lacquer_chest: {
    type: 'lacquer_chest',
    name: '漆塗り宝箱',
    shortName: '宝',
    material: 'wood',
    materialGroup: 'paper_wood',
    unlockGrade: 12,
    basePt: 62000,
    basePoints: 62000,
    width: 68,
    height: 58,
    depth: 38,
    mass: 8.60,
    friction: 0.88,
    comHeight: 0.48,
    tipAngleZ: 0.54,
    tipAngleFrontZ: 0.56,
    tipAngleX: 0.54,
    restoringK: 25.5,
    angularDamping: 1.0,
    slideScale: 0.32,
    palette: { main: '#241316', shade: '#0d0608', accent: '#f5c542', highlight: '#592c34', label: '#d93829' },
  },

  // ===== Grade 13 〜 20（秘宝＆伝説の特賞） =====
  crystal_vase: {
    type: 'crystal_vase',
    name: 'クリスタル花瓶',
    shortName: '晶',
    material: 'glass',
    materialGroup: 'glass',
    unlockGrade: 13,
    basePt: 115000,
    basePoints: 115000,
    width: 44,
    height: 82,
    depth: 30,
    mass: 9.20,
    friction: 0.78,
    comHeight: 0.63,
    tipAngleZ: 0.40,
    tipAngleFrontZ: 0.42,
    tipAngleX: 0.35,
    restoringK: 21.8,
    angularDamping: 0.84,
    slideScale: 0.34,
    palette: { main: '#8ceeff', shade: '#4088c9', accent: '#ff9ce6', highlight: '#ffffff', label: '#d4f9ff' },
  },
  gold_neko: {
    type: 'gold_neko',
    name: '黄金の招き猫',
    shortName: '金',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 14,
    basePt: 210000,
    basePoints: 210000,
    width: 52,
    height: 74,
    depth: 34,
    mass: 10.0,
    friction: 0.85,
    comHeight: 0.55,
    tipAngleZ: 0.47,
    tipAngleFrontZ: 0.49,
    tipAngleX: 0.44,
    restoringK: 24.5,
    angularDamping: 0.94,
    slideScale: 0.32,
    palette: { main: '#ffd24c', shade: '#b57b10', accent: '#e0352b', highlight: '#fff7ba', label: '#fff4c2' },
  },
  gold_bar: {
    type: 'gold_bar',
    name: '純金インゴット',
    shortName: '塊',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 15,
    basePt: 390000,
    basePoints: 390000,
    width: 70,
    height: 46,
    depth: 36,
    mass: 11.2,
    friction: 0.90,
    comHeight: 0.46,
    tipAngleZ: 0.55,
    tipAngleFrontZ: 0.57,
    tipAngleX: 0.56,
    restoringK: 26.5,
    angularDamping: 1.04,
    slideScale: 0.30,
    palette: { main: '#ffcf40', shade: '#a86f08', accent: '#fff4b8', highlight: '#fffbe0', label: '#8a5400' },
  },
  jade_dragon: {
    type: 'jade_dragon',
    name: '翡翠の龍像',
    shortName: '龍',
    material: 'glass',
    materialGroup: 'glass',
    unlockGrade: 16,
    basePt: 720000,
    basePoints: 720000,
    width: 54,
    height: 82,
    depth: 34,
    mass: 11.8,
    friction: 0.84,
    comHeight: 0.60,
    tipAngleZ: 0.45,
    tipAngleFrontZ: 0.47,
    tipAngleX: 0.42,
    restoringK: 24.5,
    angularDamping: 0.92,
    slideScale: 0.30,
    palette: { main: '#38c78b', shade: '#136645', accent: '#ffd859', highlight: '#9effd3', label: '#e0fff2' },
  },
  royal_jewelbox: {
    type: 'royal_jewelbox',
    name: '王家の宝石箱',
    shortName: '姫',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 17,
    basePt: 1350000,
    basePoints: 1350000,
    width: 68,
    height: 60,
    depth: 38,
    mass: 12.6,
    friction: 0.88,
    comHeight: 0.50,
    tipAngleZ: 0.52,
    tipAngleFrontZ: 0.54,
    tipAngleX: 0.52,
    restoringK: 26.0,
    angularDamping: 1.0,
    slideScale: 0.30,
    palette: { main: '#8c193a', shade: '#470a1d', accent: '#ffd866', highlight: '#ff6699', label: '#66e6ff' },
  },
  gold_shachi: {
    type: 'gold_shachi',
    name: '秘宝・金の鯱鉾',
    shortName: '鯱',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 18,
    basePt: 2500000,
    basePoints: 2500000,
    width: 56,
    height: 84,
    depth: 34,
    mass: 13.4,
    friction: 0.86,
    comHeight: 0.60,
    tipAngleZ: 0.46,
    tipAngleFrontZ: 0.48,
    tipAngleX: 0.43,
    restoringK: 25.5,
    angularDamping: 0.96,
    slideScale: 0.28,
    palette: { main: '#ffd54f', shade: '#9e6806', accent: '#ff5c38', highlight: '#fff9cc', label: '#fff0a6' },
  },
  star_kaleido: {
    type: 'star_kaleido',
    name: '星屑の万華鏡',
    shortName: '星',
    material: 'glass',
    materialGroup: 'glass',
    unlockGrade: 19,
    basePt: 4600000,
    basePoints: 4600000,
    width: 48,
    height: 84,
    depth: 32,
    mass: 14.0,
    friction: 0.84,
    comHeight: 0.61,
    tipAngleZ: 0.45,
    tipAngleFrontZ: 0.47,
    tipAngleX: 0.41,
    restoringK: 25.0,
    angularDamping: 0.94,
    slideScale: 0.28,
    palette: { main: '#7b4dff', shade: '#241259', accent: '#5ce8ff', highlight: '#f2b8ff', label: '#ffe07a' },
  },
  legend_mikoshi: {
    type: 'legend_mikoshi',
    name: '伝説の縁日神輿',
    shortName: '神',
    material: 'metal',
    materialGroup: 'metal',
    unlockGrade: 20,
    basePt: 8800000,
    basePoints: 8800000,
    width: 72,
    height: 80,
    depth: 40,
    mass: 15.0,
    friction: 0.90,
    comHeight: 0.56,
    tipAngleZ: 0.50,
    tipAngleFrontZ: 0.52,
    tipAngleX: 0.50,
    restoringK: 26.5,
    angularDamping: 1.0,
    slideScale: 0.28,
    palette: { main: '#1c1218', shade: '#0a0608', accent: '#ffd84d', highlight: '#fff3ad', label: '#e83828' },
  },
};

export const PRIZE_GRADE_LABELS = [
  'Lv0: 駄菓子・ラムネ瓶',
  'Lv1: ビー玉瓶・駄菓子袋',
  'Lv2: ミニカー',
  'Lv3: 木箱おもちゃ',
  'Lv4: ブリキロボット',
  'Lv5: 特賞ラジコンカー',
  'Lv6: プラモデル大箱',
  'Lv7: レトロゲーム機',
  'Lv8: 必勝だるま',
  'Lv9: 招き猫（白磁）',
  'Lv10: からくり置き時計',
  'Lv11: 純銀のトロフィー',
  'Lv12: 漆塗り宝箱',
  'Lv13: クリスタル花瓶',
  'Lv14: 黄金の招き猫',
  'Lv15: 純金インゴット',
  'Lv16: 翡翠の龍像',
  'Lv17: 王家の宝石箱',
  'Lv18: 秘宝・金の鯱鉾',
  'Lv19: 星屑の万華鏡',
  'Lv20: 伝説の縁日神輿',
];

/**
 * グレード0〜20ごとの棚出現プール（上位グレードになるほど豪華景品が中心に並ぶ）
 */
const GRADE_ORDER = [
  ['caramel', 'menko', 'ramune'],                     // 0
  ['caramel', 'ramune', 'marble_jar', 'dagashi_bag'], // 1
  ['ramune', 'marble_jar', 'dagashi_bag', 'minicar'], // 2
  ['marble_jar', 'dagashi_bag', 'minicar', 'woodbox'],// 3
  ['dagashi_bag', 'minicar', 'woodbox', 'tin_robot'], // 4
  ['minicar', 'woodbox', 'tin_robot', 'rc_car'],      // 5
  ['woodbox', 'tin_robot', 'rc_car', 'plamo_box'],    // 6
  ['tin_robot', 'rc_car', 'plamo_box', 'retro_console'], // 7
  ['rc_car', 'plamo_box', 'retro_console', 'daruma'], // 8
  ['plamo_box', 'retro_console', 'daruma', 'maneki_neko'], // 9
  ['retro_console', 'daruma', 'maneki_neko', 'karakuri_clock'], // 10
  ['daruma', 'maneki_neko', 'karakuri_clock', 'silver_trophy'], // 11
  ['maneki_neko', 'karakuri_clock', 'silver_trophy', 'lacquer_chest'], // 12
  ['karakuri_clock', 'silver_trophy', 'lacquer_chest', 'crystal_vase'], // 13
  ['silver_trophy', 'lacquer_chest', 'crystal_vase', 'gold_neko'], // 14
  ['lacquer_chest', 'crystal_vase', 'gold_neko', 'gold_bar'], // 15
  ['crystal_vase', 'gold_neko', 'gold_bar', 'jade_dragon'], // 16
  ['gold_neko', 'gold_bar', 'jade_dragon', 'royal_jewelbox'], // 17
  ['gold_bar', 'jade_dragon', 'royal_jewelbox', 'gold_shachi'], // 18
  ['jade_dragon', 'royal_jewelbox', 'gold_shachi', 'star_kaleido'], // 19
  ['royal_jewelbox', 'gold_shachi', 'star_kaleido', 'legend_mikoshi'], // 20
];

/**
 * 現在の屋台グレード（0〜20）・同時陳列数（7〜27個）に応じた2段棚レイアウトを生成
 * - 1段6個以下（合計〜12個）：1列陳列
 * - 1段7個以上（合計13〜27個）：奥列(z≈0.64)＋手前列(z≈0.17)の2重千鳥陳列＋密度微縮小
 */
export function generateShelfLayout(prizeGrade = 0, totalCount = 7) {
  const grade = Math.max(0, Math.min(MAX_PRIZE_GRADE, Math.floor(prizeGrade || 0)));
  const count = Math.max(7, Math.min(27, Math.floor(totalCount || 7)));
  const pool = GRADE_ORDER[grade] || GRADE_ORDER[0];

  const upperCount = Math.floor(count * 0.48);
  const lowerCount = count - upperCount;

  // 高密度になるほどわずかに縮小して全景品がクッキリ狙いやすく＆ドミノ連鎖しやすくする
  const sizeScale =
    count <= 9
      ? 1.0
      : Number(Math.max(0.74, 1.0 - (count - 9) * 0.0145).toFixed(3));

  const featured = pool[pool.length - 1];
  const subFeatured = pool[Math.max(0, pool.length - 2)];

  const pickList = [];
  // 目玉景品を陳列数に応じてしっかり混ぜる
  const featuredCount = Math.max(2, Math.round(count * 0.34));
  const subCount = Math.max(2, Math.round(count * 0.28));
  for (let i = 0; i < featuredCount && pickList.length < count; i++) pickList.push(featured);
  for (let i = 0; i < subCount && pickList.length < count; i++) pickList.push(subFeatured);
  while (pickList.length < count) {
    pickList.push(pool[Math.floor(Math.random() * pool.length)]);
  }

  // シャッフル
  for (let i = pickList.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pickList[i], pickList[j]] = [pickList[j], pickList[i]];
  }

  const layout = [];
  layout.push(...distributeRowSlots(0, pickList.slice(0, upperCount), sizeScale));
  layout.push(...distributeRowSlots(1, pickList.slice(upperCount, upperCount + lowerCount), sizeScale));
  return layout;
}

function distributeRowSlots(shelfIndex, types, sizeScale) {
  const shelf = STAGE_CONFIG.shelves[shelfIndex];
  const n = types.length;
  if (n <= 0) return [];

  // 1段6個までは1列にゆったり並べる
  if (n <= 6) {
    const margin = n >= 5 ? 18 : 24;
    const usableLeft = shelf.leftX + margin;
    const usableRight = shelf.rightX - margin;
    const span = usableRight - usableLeft;

    return types.map((type, idx) => {
      const ratio = n === 1 ? 0.5 : idx / (n - 1);
      const jitter = (Math.random() - 0.5) * (n >= 5 ? 3 : 6);
      const x = Math.round(usableLeft + span * ratio + jitter);
      const z = Number((0.28 + Math.random() * 0.08).toFixed(2));
      return { type, shelfIndex, x, z, sizeScale };
    });
  }

  // 1段7〜14個は「奥列＋手前列」の2重千鳥（スタッガード）陳列！
  const backCount = Math.ceil(n / 2);
  const frontCount = n - backCount;
  const backTypes = types.slice(0, backCount);
  const frontTypes = types.slice(backCount);

  const margin = 16;
  const usableLeft = shelf.leftX + margin;
  const usableRight = shelf.rightX - margin;
  const span = usableRight - usableLeft;

  const slots = [];

  // 奥列（z ≈ 0.62〜0.68：棚奥寄りで少し高い位置に見える）
  backTypes.forEach((type, idx) => {
    const ratio = backCount === 1 ? 0.5 : idx / (backCount - 1);
    const x = Math.round(usableLeft + span * ratio + (Math.random() - 0.5) * 3);
    const z = Number((0.61 + Math.random() * 0.06).toFixed(2));
    slots.push({ type, shelfIndex, x, z, sizeScale });
  });

  // 手前列（z ≈ 0.14〜0.20：奥列の隙間に千鳥配置）
  const frontInset = span / Math.max(2, backCount * 2);
  const frontLeft = usableLeft + frontInset * 0.65;
  const frontRight = usableRight - frontInset * 0.65;
  const frontSpan = Math.max(40, frontRight - frontLeft);

  frontTypes.forEach((type, idx) => {
    const ratio = frontCount === 1 ? 0.5 : idx / (frontCount - 1);
    const x = Math.round(frontLeft + frontSpan * ratio + (Math.random() - 0.5) * 3);
    const z = Number((0.14 + Math.random() * 0.06).toFixed(2));
    slots.push({ type, shelfIndex, x, z, sizeScale });
  });

  return slots;
}

export const INITIAL_SHELF_LAYOUT = [
  { type: 'ramune',  shelfIndex: 0, x: 96,  z: 0.30, sizeScale: 1.0 },
  { type: 'caramel', shelfIndex: 0, x: 195, z: 0.32, sizeScale: 1.0 },
  { type: 'menko',   shelfIndex: 0, x: 292, z: 0.30, sizeScale: 1.0 },

  { type: 'caramel', shelfIndex: 1, x: 84,  z: 0.30, sizeScale: 1.0 },
  { type: 'ramune',  shelfIndex: 1, x: 158, z: 0.32, sizeScale: 1.0 },
  { type: 'ramune',  shelfIndex: 1, x: 214, z: 0.32, sizeScale: 1.0 },
  { type: 'menko',   shelfIndex: 1, x: 292, z: 0.30, sizeScale: 1.0 },
];
