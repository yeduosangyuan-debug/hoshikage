import {
  AMMO_LIST,
  AMMO_MAP,
  AMMO_ROUTE_LABELS,
  getAmmoByRoute,
  isAmmoAvailableToBuy,
} from '../config/ammo.js?v=4.1';
import {
  getUpgradeCost,
  SHOP_TABS,
  UPGRADE_DEFS,
} from '../config/upgrades.js?v=4.1';
import {
  getWeaponsByRoute,
  isWeaponAvailableToBuy,
  WEAPON_LIST,
  WEAPON_MAP,
  WEAPON_ROUTES,
} from '../config/weapons.js?v=4.1';
import { drawAmmoPreview, drawWeaponPreview } from '../engine/weapon_renderer.js?v=4.1';
import { formatPoints } from './hud.js?v=4.1';

const ROUTE_MAP = Object.fromEntries(WEAPON_ROUTES.map((r) => [r.id, r]));

/**
 * 購入可能な武器・弾/矢・強化の合計数をカウント（通知バッジ用）
 */
export function countAffordableShopItems(points, upgrades, unlockedWeapons, unlockedAmmo) {
  let count = 0;
  const unlockedWeaponSet = new Set(unlockedWeapons || []);
  const unlockedAmmoSet = new Set(unlockedAmmo || []);

  for (const weapon of WEAPON_LIST) {
    if (isWeaponAvailableToBuy(weapon, unlockedWeaponSet) && points >= weapon.cost) {
      count++;
    }
  }

  for (const ammo of AMMO_LIST) {
    if (isAmmoAvailableToBuy(ammo, unlockedAmmoSet) && points >= ammo.cost) {
      count++;
    }
  }

  for (const def of UPGRADE_DEFS) {
    const lv = upgrades[def.id] || 0;
    const cost = getUpgradeCost(def.id, lv);
    if (cost !== null && points >= cost) {
      count++;
    }
  }
  return count;
}

/**
 * スマホ片手操作特化のビジュアルショップ（ボトムシート）UIコントローラ
 * - 🔫 銃・弾タブ：「銃本体の進化＆強化」と「銃の弾の進化＆強化」を分離表示
 * - 🏹 弓・矢タブ：「弓本体の進化＆強化」と「矢・ボルトの進化＆強化」を分離表示
 * - ✨ 異次元タブ：「異次元兵器の進化＆強化」と「異次元コア弾の進化＆強化」を分離表示
 * - 🏮 屋台タブ：景品グレード解放・棚補充＆陳列数
 */
export class ShopController {
  constructor({
    overlayEl,
    closeBtnEl,
    pointsDisplayEl,
    tabsContainerEl,
    listContainerEl,
    getState,
    onBuyUpgrade,
    onBuyWeapon,
    onEquipWeapon,
    onBuyAmmo,
    onEquipAmmo,
    onClose,
  }) {
    this.overlayEl = overlayEl;
    this.closeBtnEl = closeBtnEl;
    this.pointsDisplayEl = pointsDisplayEl;
    this.tabsContainerEl = tabsContainerEl;
    this.listContainerEl = listContainerEl;
    this.getState = getState;
    this.onBuyUpgrade = onBuyUpgrade;
    this.onBuyWeapon = onBuyWeapon;
    this.onEquipWeapon = onEquipWeapon;
    this.onBuyAmmo = onBuyAmmo;
    this.onEquipAmmo = onEquipAmmo;
    this.onClose = onClose;

    this.activeTab = 'firearm'; // 'firearm' | 'bow' | 'exotic' | 'stall'
    this.isOpen = false;

    this._renderTabs();
    this._bindEvents();
  }

  open(tabId = null) {
    if (tabId && SHOP_TABS.some((t) => t.id === tabId)) {
      this.activeTab = tabId;
      this._updateTabClasses();
    }
    this.isOpen = true;
    this.render();
    this.overlayEl.classList.remove('hidden');
  }

  close() {
    this.isOpen = false;
    this.overlayEl.classList.add('hidden');
    if (typeof this.onClose === 'function') {
      this.onClose();
    }
  }

  _bindEvents() {
    this.closeBtnEl.addEventListener('click', () => this.close());
    this.overlayEl.addEventListener('click', (e) => {
      if (e.target === this.overlayEl) {
        this.close();
      }
    });

    this.listContainerEl.addEventListener('click', (e) => {
      // 武器装備切替
      const equipWeaponBtn = e.target.closest('button[data-equip-weapon]');
      if (equipWeaponBtn && !equipWeaponBtn.disabled) {
        this.onEquipWeapon(equipWeaponBtn.dataset.equipWeapon);
        this.render();
        return;
      }

      // 武器購入
      const buyWeaponBtn = e.target.closest('button[data-buy-weapon]');
      if (buyWeaponBtn && !buyWeaponBtn.disabled) {
        this.onBuyWeapon(buyWeaponBtn.dataset.buyWeapon);
        this.render();
        return;
      }

      // 弾・矢装備切替
      const equipAmmoBtn = e.target.closest('button[data-equip-ammo]');
      if (equipAmmoBtn && !equipAmmoBtn.disabled) {
        this.onEquipAmmo(equipAmmoBtn.dataset.equipAmmo);
        this.render();
        return;
      }

      // 弾・矢購入
      const buyAmmoBtn = e.target.closest('button[data-buy-ammo]');
      if (buyAmmoBtn && !buyAmmoBtn.disabled) {
        this.onBuyAmmo(buyAmmoBtn.dataset.buyAmmo);
        this.render();
        return;
      }

      // 本体チューン・弾強化・屋台強化購入
      const upgBtn = e.target.closest('button[data-upgrade-id]');
      if (upgBtn && !upgBtn.disabled) {
        this.onBuyUpgrade(upgBtn.dataset.upgradeId);
        this.render();
      }
    });
  }

  _renderTabs() {
    this.tabsContainerEl.innerHTML = '';
    for (const tab of SHOP_TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-tab${tab.id === this.activeTab ? ' active' : ''}`;
      btn.dataset.tab = tab.id;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        this.activeTab = tab.id;
        this._updateTabClasses();
        this.render();
      });
      this.tabsContainerEl.appendChild(btn);
    }
  }

  _updateTabClasses() {
    const buttons = this.tabsContainerEl.querySelectorAll('.shop-tab');
    buttons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === this.activeTab);
    });
  }

  render() {
    const {
      points,
      upgrades,
      tuning,
      unlockedWeapons,
      equippedWeaponId,
      unlockedAmmo,
      equippedAmmoByRoute,
    } = this.getState();
    this.pointsDisplayEl.textContent = `${formatPoints(points)} Pt`;

    if (this.activeTab === 'stall') {
      this._renderUpgradeSection('stall', points, upgrades, tuning);
      return;
    }

    this._renderRouteArsenal(
      this.activeTab,
      points,
      upgrades,
      tuning,
      unlockedWeapons,
      equippedWeaponId,
      unlockedAmmo,
      equippedAmmoByRoute
    );
  }

  _renderRouteArsenal(
    routeId,
    points,
    upgrades,
    tuning,
    unlockedWeapons,
    equippedWeaponId,
    unlockedAmmo,
    equippedAmmoByRoute
  ) {
    const route = ROUTE_MAP[routeId] || WEAPON_ROUTES[0];
    const ammoLabels = AMMO_ROUTE_LABELS[routeId] || AMMO_ROUTE_LABELS.firearm;
    const unlockedWeaponSet = new Set(unlockedWeapons || []);
    const unlockedAmmoSet = new Set(unlockedAmmo || []);
    const equippedAmmoId = equippedAmmoByRoute ? equippedAmmoByRoute[routeId] : null;

    const bodyUpgradeDef = UPGRADE_DEFS.find(
      (d) => d.category === routeId && d.group === 'weapon'
    );
    const ammoUpgradeDef = UPGRADE_DEFS.find(
      (d) => d.category === routeId && d.group === 'ammo'
    );

    const weapons = getWeaponsByRoute(routeId);
    const ammoList = getAmmoByRoute(routeId);

    const weaponCardsHtml = weapons
      .map((w) => {
        const isUnlocked = unlockedWeaponSet.has(w.id);
        const isEquipped = equippedWeaponId === w.id;
        const isNextUnlock = isWeaponAvailableToBuy(w, unlockedWeaponSet);
        const canBuy = isNextUnlock && points >= w.cost;

        if (isUnlocked) {
          const reloadSec = Math.max(0.24, tuning.reloadTime * w.reloadMul).toFixed(2);
          return `
            <div class="weapon-card unlocked${isEquipped ? ' equipped' : ''}">
              <canvas class="weapon-thumb" width="88" height="54" data-weapon-id="${w.id}" data-silhouette="0"></canvas>
              <div class="weapon-card-info">
                <div class="weapon-card-head">
                  <span class="weapon-tier-tag route-${w.route}">T${w.tier}</span>
                  <span class="weapon-name">${w.name}</span>
                </div>
                <div class="weapon-stats-row">
                  <span>本体威力×${w.powerMul.toFixed(2)}</span>
                  <span>装填${reloadSec}s</span>
                  <span>ブレ×${w.swayMul.toFixed(2)}</span>
                </div>
                <p class="weapon-trait">${w.traitSummary}</p>
              </div>
              <button
                type="button"
                class="weapon-action-btn${isEquipped ? ' is-equipped' : ' can-equip'}"
                data-equip-weapon="${w.id}"
                ${isEquipped ? 'disabled' : ''}
              >
                ${isEquipped ? '装備中' : '装備する'}
              </button>
            </div>
          `;
        }

        if (isNextUnlock) {
          return `
            <div class="weapon-card next-unlock${canBuy ? ' affordable' : ''}">
              <canvas class="weapon-thumb" width="88" height="54" data-weapon-id="${w.id}" data-silhouette="1"></canvas>
              <div class="weapon-card-info">
                <div class="weapon-card-head">
                  <span class="weapon-tier-tag route-${w.route}">T${w.tier}</span>
                  <span class="weapon-name unknown">？？？</span>
                </div>
                <div class="weapon-stats-row">
                  <span>本体威力×${w.powerMul.toFixed(2)}</span>
                  <span>ブレ×${w.swayMul.toFixed(2)}</span>
                </div>
                <p class="weapon-trait">${w.traitSummary}</p>
              </div>
              <button
                type="button"
                class="shop-buy-btn${canBuy ? ' can-buy' : ''}"
                data-buy-weapon="${w.id}"
                ${canBuy ? '' : 'disabled'}
              >
                <span class="buy-main">${formatPoints(w.cost)}</span>
                <span class="buy-unit">Pt</span>
              </button>
            </div>
          `;
        }

        const reqWeapon = w.requires ? WEAPON_MAP[w.requires] : null;
        const reqLabel =
          reqWeapon && unlockedWeaponSet.has(reqWeapon.id) ? reqWeapon.name : `Tier ${w.tier - 1}`;
        return `
          <div class="weapon-card locked-far">
            <canvas class="weapon-thumb" width="88" height="54" data-weapon-id="${w.id}" data-silhouette="1"></canvas>
            <div class="weapon-card-info">
              <div class="weapon-card-head">
                <span class="weapon-tier-tag route-${w.route}">T${w.tier}</span>
                <span class="weapon-name unknown">？？？</span>
              </div>
              <p class="weapon-trait">前の本体（${reqLabel}）解放で出現</p>
            </div>
            <button type="button" class="weapon-action-btn is-locked" disabled>🔒</button>
          </div>
        `;
      })
      .join('');

    const ammoCardsHtml = ammoList
      .map((a) => {
        const isUnlocked = unlockedAmmoSet.has(a.id);
        const isEquipped = equippedAmmoId === a.id;
        const isNextUnlock = isAmmoAvailableToBuy(a, unlockedAmmoSet);
        const canBuy = isNextUnlock && points >= a.cost;

        if (isUnlocked) {
          return `
            <div class="weapon-card ammo-card unlocked${isEquipped ? ' equipped' : ''}">
              <canvas class="weapon-thumb" width="88" height="54" data-ammo-id="${a.id}" data-silhouette="0"></canvas>
              <div class="weapon-card-info">
                <div class="weapon-card-head">
                  <span class="weapon-tier-tag route-${a.route}">${ammoLabels.short}T${a.tier}</span>
                  <span class="weapon-name">${a.name}</span>
                </div>
                <div class="weapon-stats-row">
                  <span>弾威力×${a.powerMul.toFixed(2)}</span>
                  <span>ドロップ×${a.dropMul.toFixed(2)}</span>
                  ${a.pierceBonus > 0 ? `<span>貫通+${a.pierceBonus}</span>` : ''}
                </div>
                <p class="weapon-trait">${a.traitSummary}</p>
              </div>
              <button
                type="button"
                class="weapon-action-btn${isEquipped ? ' is-equipped' : ' can-equip'}"
                data-equip-ammo="${a.id}"
                ${isEquipped ? 'disabled' : ''}
              >
                ${isEquipped ? '装填中' : '装填する'}
              </button>
            </div>
          `;
        }

        if (isNextUnlock) {
          return `
            <div class="weapon-card ammo-card next-unlock${canBuy ? ' affordable' : ''}">
              <canvas class="weapon-thumb" width="88" height="54" data-ammo-id="${a.id}" data-silhouette="1"></canvas>
              <div class="weapon-card-info">
                <div class="weapon-card-head">
                  <span class="weapon-tier-tag route-${a.route}">${ammoLabels.short}T${a.tier}</span>
                  <span class="weapon-name unknown">？？？</span>
                </div>
                <div class="weapon-stats-row">
                  <span>弾威力×${a.powerMul.toFixed(2)}</span>
                  <span>ドロップ×${a.dropMul.toFixed(2)}</span>
                </div>
                <p class="weapon-trait">${a.traitSummary}</p>
              </div>
              <button
                type="button"
                class="shop-buy-btn${canBuy ? ' can-buy' : ''}"
                data-buy-ammo="${a.id}"
                ${canBuy ? '' : 'disabled'}
              >
                <span class="buy-main">${formatPoints(a.cost)}</span>
                <span class="buy-unit">Pt</span>
              </button>
            </div>
          `;
        }

        const reqAmmo = a.requires ? AMMO_MAP[a.requires] : null;
        const reqLabel =
          reqAmmo && unlockedAmmoSet.has(reqAmmo.id) ? reqAmmo.name : `Tier ${a.tier - 1}`;
        return `
          <div class="weapon-card ammo-card locked-far">
            <canvas class="weapon-thumb" width="88" height="54" data-ammo-id="${a.id}" data-silhouette="1"></canvas>
            <div class="weapon-card-info">
              <div class="weapon-card-head">
                <span class="weapon-tier-tag route-${a.route}">${ammoLabels.short}T${a.tier}</span>
                <span class="weapon-name unknown">？？？</span>
              </div>
              <p class="weapon-trait">前の${ammoLabels.short}（${reqLabel}）解放で出現</p>
            </div>
            <button type="button" class="weapon-action-btn is-locked" disabled>🔒</button>
          </div>
        `;
      })
      .join('');

    const bodyUpgradeHtml = bodyUpgradeDef
      ? this._buildUpgradeCardHtml(bodyUpgradeDef, points, upgrades, tuning, `${route.icon} 本体強化`)
      : '';
    const ammoUpgradeHtml = ammoUpgradeDef
      ? this._buildUpgradeCardHtml(
          ammoUpgradeDef,
          points,
          upgrades,
          tuning,
          `${ammoLabels.icon} ${ammoLabels.short}強化`
        )
      : '';

    const weaponSectionTitle =
      routeId === 'bow'
        ? '🏹 弓本体の進化・強化'
        : routeId === 'exotic'
          ? '✨ 異次元兵器（本体）の進化・強化'
          : '🔫 銃本体の進化・強化';

    const ammoSectionTitle =
      routeId === 'bow'
        ? '➴ 矢・ボルトの進化・強化（弓と別に強化）'
        : routeId === 'exotic'
          ? '🔮 異次元コア弾の進化・強化（本体と別に強化）'
          : '💥 銃の弾丸の進化・強化（銃と別に強化）';

    this.listContainerEl.innerHTML = `
      <div class="weapon-route-section">
        <div class="weapon-route-header">
          <span class="route-title">${weaponSectionTitle}</span>
          <span class="route-desc">${route.desc}</span>
        </div>
        ${bodyUpgradeHtml}
        <div class="weapon-route-cards">${weaponCardsHtml}</div>
      </div>

      <div class="weapon-route-section ammo-route-section">
        <div class="weapon-route-header">
          <span class="route-title">${ammoSectionTitle}</span>
          <span class="route-desc">解放した${ammoLabels.title}は同系統のどの武器とも自由に組み合わせ可能</span>
        </div>
        ${ammoUpgradeHtml}
        <div class="weapon-route-cards">${ammoCardsHtml}</div>
      </div>
    `;

    // 武器サムネイル描画
    this.listContainerEl.querySelectorAll('canvas[data-weapon-id]').forEach((cv) => {
      const w = WEAPON_MAP[cv.dataset.weaponId];
      if (w) drawWeaponPreview(cv, w, { silhouette: cv.dataset.silhouette === '1' });
    });

    // 弾・矢・コアサムネイル描画
    this.listContainerEl.querySelectorAll('canvas[data-ammo-id]').forEach((cv) => {
      const a = AMMO_MAP[cv.dataset.ammoId];
      if (a) drawAmmoPreview(cv, a, { silhouette: cv.dataset.silhouette === '1' });
    });
  }

  _renderUpgradeSection(category, points, upgrades, tuning) {
    const items = UPGRADE_DEFS.filter((def) => def.category === category);
    const html = items
      .map((def) => this._buildUpgradeCardHtml(def, points, upgrades, tuning, '🏮 屋台'))
      .join('');
    this.listContainerEl.innerHTML = html;
  }

  _buildUpgradeCardHtml(def, points, upgrades, tuning, tagLabel) {
    const lv = upgrades[def.id] || 0;
    const isMax = lv >= def.maxLevel;
    const cost = getUpgradeCost(def.id, lv);
    const canAfford = cost !== null && points >= cost;
    const currVal = def.formatValue(lv, tuning.reloadTime);
    const nextVal = isMax ? '最大強化済み' : def.formatValue(lv + 1, tuning.reloadTime);

    return `
      <div class="shop-card${canAfford ? ' affordable' : ''}${isMax ? ' maxed' : ''}">
        <div class="shop-card-info">
          <div class="shop-card-top">
            <span class="shop-cat-tag cat-${def.group || def.category}">${tagLabel}</span>
            <span class="shop-card-name">${def.name}</span>
            <span class="shop-card-lv">Lv.${lv}/${def.maxLevel}</span>
          </div>
          <p class="shop-card-desc">${def.desc}</p>
          <div class="shop-card-effect">
            <span class="effect-curr">${currVal}</span>
            ${isMax ? '' : `<span class="effect-arrow">→</span><span class="effect-next">${nextVal}</span>`}
          </div>
        </div>
        <button
          type="button"
          class="shop-buy-btn${canAfford ? ' can-buy' : ''}${isMax ? ' is-max' : ''}"
          data-upgrade-id="${def.id}"
          ${isMax || !canAfford ? 'disabled' : ''}
        >
          ${
            isMax
              ? '<span class="buy-main">MAX</span>'
              : `<span class="buy-main">${formatPoints(cost)}</span><span class="buy-unit">Pt</span>`
          }
        </button>
      </div>
    `;
  }
}
