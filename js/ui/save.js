import { DEFAULT_CONTROL_MODE } from '../config/prizes.js?v=2.2';
import { createInitialUpgradeLevels, UPGRADE_DEFS } from '../config/upgrades.js?v=2.2';

export const SAVE_STORAGE_KEY = 'ennichi_shateki_save_v2';

/**
 * 初期セーブデータを生成する（ピット内景品・装填中の圧縮弾も含む）
 */
export function createDefaultSaveData() {
  return {
    version: 2,
    points: 0,
    totalPoints: 0,
    upgrades: createInitialUpgradeLevels(),
    pitItems: [],
    loadedAmmo: null,
    stats: {
      shotsFired: 0,
      hits: 0,
      drops: 0,
      compressedShots: 0,
      soldCount: 0,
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

function sanitizeSaveData(raw) {
  const base = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') return base;

  const num = (v, fallback = 0) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

  base.points = Math.floor(num(raw.points, 0));
  base.totalPoints = Math.max(base.points, Math.floor(num(raw.totalPoints, base.points)));

  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const def of UPGRADE_DEFS) {
      const lv = Math.floor(num(raw.upgrades[def.id], 0));
      base.upgrades[def.id] = Math.min(def.maxLevel, lv);
    }
  }

  if (Array.isArray(raw.pitItems)) {
    base.pitItems = raw.pitItems
      .filter((it) => it && typeof it === 'object' && typeof it.type === 'string')
      .slice(0, 20)
      .map((it) => ({
        uid: Math.floor(num(it.uid, 1)),
        type: String(it.type),
        name: String(it.name || it.type),
        shortName: String(it.shortName || String(it.name || '品').slice(0, 1)),
        material: String(it.material || 'paper'),
        materialGroup: String(it.materialGroup || 'paper_wood'),
        mass: Math.max(0.2, num(it.mass, 0.8)),
        basePt: Math.max(1, Math.floor(num(it.basePt, 10))),
        sellPt: Math.max(1, Math.floor(num(it.sellPt, num(it.basePt, 10)))),
        bonusTags: Array.isArray(it.bonusTags) ? it.bonusTags.map(String).slice(0, 4) : [],
        color: String(it.color || '#d49a62'),
        accent: String(it.accent || '#ffd479'),
      }));
  }

  if (raw.loadedAmmo && typeof raw.loadedAmmo === 'object' && raw.loadedAmmo.isCompressed) {
    base.loadedAmmo = { ...raw.loadedAmmo };
  }

  if (raw.stats && typeof raw.stats === 'object') {
    base.stats.shotsFired = Math.floor(num(raw.stats.shotsFired, 0));
    base.stats.hits = Math.floor(num(raw.stats.hits, 0));
    base.stats.drops = Math.floor(num(raw.stats.drops, 0));
    base.stats.compressedShots = Math.floor(num(raw.stats.compressedShots, 0));
    base.stats.soldCount = Math.floor(num(raw.stats.soldCount, 0));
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
