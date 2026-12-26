import { AMMO_MAP, DEFAULT_AMMO_BY_ROUTE } from '../config/ammo.js?v=4.1';
import { DEFAULT_CONTROL_MODE } from '../config/prizes.js?v=4.1';
import { createInitialUpgradeLevels, UPGRADE_DEFS } from '../config/upgrades.js?v=4.1';
import { DEFAULT_WEAPON_ID, WEAPON_MAP } from '../config/weapons.js?v=4.1';

export const SAVE_STORAGE_KEY = 'ennichi_shateki_save_v2';

/**
 * 初期セーブデータを生成する（武器解放・弾/矢解放・系統別強化・統計・設定）
 */
export function createDefaultSaveData() {
  return {
    version: 4,
    points: 0,
    totalPoints: 0,
    upgrades: createInitialUpgradeLevels(),
    unlockedWeapons: [DEFAULT_WEAPON_ID],
    equippedWeaponId: DEFAULT_WEAPON_ID,
    unlockedAmmo: Object.values(DEFAULT_AMMO_BY_ROUTE),
    equippedAmmoByRoute: { ...DEFAULT_AMMO_BY_ROUTE },
    stats: {
      shotsFired: 0,
      hits: 0,
      drops: 0,
      maxChain: 0,
      shelfClears: 0,
      playTimeSec: 0,
    },
    settings: {
      mode: DEFAULT_CONTROL_MODE,
      muted: false,
    },
    updatedAt: new Date().toISOString(),
  };
}

function reportRuntimeError(context, err) {
  const msg = `${context}: ${err instanceof Error ? err.message : String(err)}`;
  if (typeof window.__SHATEKI_REPORT_ERROR__ === 'function') {
    window.__SHATEKI_REPORT_ERROR__(msg);
  }
}

/**
 * 旧セーブ（ピット／圧縮弾があった v2 / v3 を含む）を安全にマイグレーション＆サニタイズする
 * - 旧ピット内に未売却の景品が残っていた場合は自動的に Pt へ換金加算し、損をしないよう保護
 * - 旧銃強化（gunPower / reload / stability）は firearmAmmo / firearmBody へ引き継ぎ
 */
export function sanitizeSaveData(raw) {
  const base = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') return base;

  const num = (v, fallback = 0) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

  let migratedPitPt = 0;
  if (Array.isArray(raw.pitItems) && raw.pitItems.length > 0) {
    for (const it of raw.pitItems) {
      if (it && typeof it === 'object') {
        migratedPitPt += Math.floor(num(it.sellPt, num(it.basePt, 0)));
      }
    }
  }

  base.points = Math.floor(num(raw.points, 0)) + migratedPitPt;
  base.totalPoints = Math.max(
    base.points,
    Math.floor(num(raw.totalPoints, base.points)) + migratedPitPt
  );

  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const def of UPGRADE_DEFS) {
      const lv = Math.floor(num(raw.upgrades[def.id], 0));
      base.upgrades[def.id] = Math.min(def.maxLevel, lv);
    }

    // 旧v2/v3セーブの銃強化を銃本体／銃弾強化へ引き継ぎ（既に新キーがある場合は大きい方を採用）
    if (raw.upgrades.gunPower != null && base.upgrades.firearmAmmo === 0) {
      base.upgrades.firearmAmmo = Math.min(10, Math.floor(num(raw.upgrades.gunPower, 0)));
    }
    const legacyBodyLv = Math.max(
      Math.floor(num(raw.upgrades.reload, 0)),
      Math.floor(num(raw.upgrades.stability, 0))
    );
    if (legacyBodyLv > 0 && base.upgrades.firearmBody === 0) {
      base.upgrades.firearmBody = Math.min(10, legacyBodyLv);
    }
  }

  // 武器解放・装備状態の後方互換ロード
  const unlockedWeaponSet = new Set([DEFAULT_WEAPON_ID]);
  if (Array.isArray(raw.unlockedWeapons)) {
    for (const wid of raw.unlockedWeapons) {
      if (typeof wid === 'string' && WEAPON_MAP[wid]) {
        unlockedWeaponSet.add(wid);
      }
    }
  }
  base.unlockedWeapons = Array.from(unlockedWeaponSet);

  if (
    typeof raw.equippedWeaponId === 'string' &&
    WEAPON_MAP[raw.equippedWeaponId] &&
    unlockedWeaponSet.has(raw.equippedWeaponId)
  ) {
    base.equippedWeaponId = raw.equippedWeaponId;
  } else {
    base.equippedWeaponId = DEFAULT_WEAPON_ID;
  }

  // 弾・矢・異次元コア弾の解放・装備状態ロード（各系統の初期弾は必ず解放済み）
  const unlockedAmmoSet = new Set(Object.values(DEFAULT_AMMO_BY_ROUTE));
  if (Array.isArray(raw.unlockedAmmo)) {
    for (const aid of raw.unlockedAmmo) {
      if (typeof aid === 'string' && AMMO_MAP[aid]) {
        unlockedAmmoSet.add(aid);
      }
    }
  }
  base.unlockedAmmo = Array.from(unlockedAmmoSet);

  const rawEquippedAmmo =
    raw.equippedAmmoByRoute && typeof raw.equippedAmmoByRoute === 'object'
      ? raw.equippedAmmoByRoute
      : {};
  for (const route of Object.keys(DEFAULT_AMMO_BY_ROUTE)) {
    const candidate = rawEquippedAmmo[route];
    if (
      typeof candidate === 'string' &&
      AMMO_MAP[candidate] &&
      AMMO_MAP[candidate].route === route &&
      unlockedAmmoSet.has(candidate)
    ) {
      base.equippedAmmoByRoute[route] = candidate;
    } else {
      base.equippedAmmoByRoute[route] = DEFAULT_AMMO_BY_ROUTE[route];
    }
  }

  if (raw.stats && typeof raw.stats === 'object') {
    base.stats.shotsFired = Math.floor(num(raw.stats.shotsFired, 0));
    base.stats.hits = Math.floor(num(raw.stats.hits, 0));
    base.stats.drops = Math.floor(num(raw.stats.drops, 0));
    base.stats.maxChain = Math.floor(num(raw.stats.maxChain, 0));
    base.stats.shelfClears = Math.floor(num(raw.stats.shelfClears, 0));
    base.stats.playTimeSec = num(raw.stats.playTimeSec, 0);
  }

  if (raw.settings && typeof raw.settings === 'object') {
    base.settings.mode = raw.settings.mode === 'A' ? 'A' : 'B';
    base.settings.muted = Boolean(raw.settings.muted);
  }

  return base;
}

export class SaveManager {
  constructor(getSnapshot) {
    this.getSnapshot = getSnapshot;
    this.debounceTimer = null;
    this.intervalId = null;
  }

  load() {
    try {
      const rawText = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!rawText) return createDefaultSaveData();
      const parsed = JSON.parse(rawText);
      return sanitizeSaveData(parsed);
    } catch (err) {
      reportRuntimeError('SaveLoadError', err);
      return createDefaultSaveData();
    }
  }

  saveNow() {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    try {
      const data = sanitizeSaveData(this.getSnapshot());
      data.updatedAt = new Date().toISOString();
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (err) {
      reportRuntimeError('SaveWriteError', err);
      return false;
    }
  }

  scheduleSave(delayMs = 700) {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.saveNow();
    }, delayMs);
  }

  startAutoSave(intervalMs = 10000) {
    if (this.intervalId) clearInterval(this.intervalId);
    this.intervalId = setInterval(() => {
      this.saveNow();
    }, intervalMs);

    window.addEventListener('pagehide', () => {
      this.saveNow();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.saveNow();
      }
    });
  }

  reset() {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch (err) {
      reportRuntimeError('SaveResetError', err);
    }
    return createDefaultSaveData();
  }

  exportJson() {
    const data = sanitizeSaveData(this.getSnapshot());
    data.updatedAt = new Date().toISOString();
    return JSON.stringify(data, null, 2);
  }
}
