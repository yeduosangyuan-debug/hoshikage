import {
  getUpgradeCost,
  SHOP_TABS,
  UPGRADE_DEFS,
} from '../config/upgrades.js?v=3.0';
import {
  getWeaponsByRoute,
  isWeaponAvailableToBuy,
  WEAPON_LIST,
  WEAPON_MAP,
  WEAPON_ROUTES,
} from '../config/weapons.js?v=3.0';
import { drawWeaponPreview } from '../engine/weapon_renderer.js?v=3.0';
import { formatPoints } from './hud.js?v=3.0';

/**
 * 購入可能な武器＋強化（プレス機・屋台）の合計数をカウント（通知バッジ用）
 */
export function countAffordableShopItems(points, upgrades, unlockedWeapons) {
  let count = 0;
  const unlockedSet = new Set(unlockedWeapons || []);

  for (const weapon of WEAPON_LIST) {
    if (isWeaponAvailableToBuy(weapon, unlockedSet) && points >= weapon.cost) {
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
 * - 🔫 武器タブ：3系統×4段階の進化ツリー（Canvasサムネイル・未解放シルエット・ワンタップ購入＆装備切替）
 * - 🗜️ プレス機タブ：圧縮キャパ・高密度圧縮率・ピット容量
 * - 🏮 屋台タブ：景品グレード・棚補充＆陳列数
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
    this.onClose = onClose;

    this.activeTab = 'weapons'; // 'weapons' | 'press' | 'stall'
    this.activeRouteFilter = 'all'; // 'all' | 'firearm' | 'bow' | 'exotic'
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
      // ルート切替ピル
      const routePill = e.target.closest('button[data-route-filter]');
      if (routePill) {
        this.activeRouteFilter = routePill.dataset.routeFilter || 'all';
        this.render();
        return;
      }

      // 武器装備切替
      const equipBtn = e.target.closest('button[data-equip-weapon]');
      if (equipBtn && !equipBtn.disabled) {
        this.onEquipWeapon(equipBtn.dataset.equipWeapon);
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

      // プレス機・屋台強化購入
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
    const { points, upgrades, tuning, unlockedWeapons, equippedWeaponId } = this.getState();
    this.pointsDisplayEl.textContent = `${formatPoints(points)} Pt`;

    if (this.activeTab === 'weapons') {
      this._renderWeaponArsenal(points, tuning, unlockedWeapons, equippedWeaponId);
    } else {
      this._renderUpgradeList(this.activeTab, points, upgrades, tuning);
    }
  }

  _renderWeaponArsenal(points, tuning, unlockedWeapons, equippedWeaponId) {
    const unlockedSet = new Set(unlockedWeapons || []);

    const filterPills = [
      { id: 'all', label: '全系統' },
      ...WEAPON_ROUTES.map((r) => ({ id: r.id, label: `${r.icon} ${r.shortName}` })),
    ];

    const pillsHtml = `
      <div class="route-filter-row">
        ${filterPills
          .map(
            (p) =>
              `<button type="button" class="route-pill${this.activeRouteFilter === p.id ? ' active' : ''}" data-route-filter="${p.id}">${p.label}</button>`
          )
          .join('')}
      </div>
    `;

    const routesToShow = WEAPON_ROUTES.filter(
      (r) => this.activeRouteFilter === 'all' || r.id === this.activeRouteFilter
    );

    const sectionsHtml = routesToShow
      .map((route) => {
        const list = getWeaponsByRoute(route.id);
        const cardsHtml = list
          .map((w) => {
            const isUnlocked = unlockedSet.has(w.id);
            const isEquipped = equippedWeaponId === w.id;
            const isNextUnlock = isWeaponAvailableToBuy(w, unlockedSet);
            const canBuy = isNextUnlock && points >= w.cost;

            if (isUnlocked) {
              const reloadSec = Math.max(0.25, tuning.reloadTime * w.reloadMul).toFixed(2);
              const capKg = (2.2 + w.launchCapBonus).toFixed(1);
              return `
                <div class="weapon-card unlocked${isEquipped ? ' equipped' : ''}">
                  <canvas class="weapon-thumb" width="88" height="54" data-weapon-id="${w.id}" data-silhouette="0"></canvas>
                  <div class="weapon-card-info">
                    <div class="weapon-card-head">
                      <span class="weapon-tier-tag route-${w.route}">T${w.tier}</span>
                      <span class="weapon-name">${w.name}</span>
                    </div>
                    <div class="weapon-stats-row">
                      <span>弾:${w.ammoName}</span>
                      <span>威力×${w.powerMul.toFixed(2)}</span>
                      <span>装填${reloadSec}s</span>
                      <span>適正${capKg}kg</span>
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
              // 1つ先の未解放武器：暗いシルエット＋「？？？」でワクワク感を演出
              return `
                <div class="weapon-card next-unlock${canBuy ? ' affordable' : ''}">
                  <canvas class="weapon-thumb" width="88" height="54" data-weapon-id="${w.id}" data-silhouette="1"></canvas>
                  <div class="weapon-card-info">
                    <div class="weapon-card-head">
                      <span class="weapon-tier-tag route-${w.route}">T${w.tier}</span>
                      <span class="weapon-name unknown">？？？</span>
                    </div>
                    <div class="weapon-stats-row">
                      <span>標準弾: ${w.ammoName}</span>
                      <span>威力×${w.powerMul.toFixed(2)}</span>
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

            // 2段階以上先のロック状態
            const reqWeapon = w.requires ? WEAPON_MAP[w.requires] : null;
            const reqLabel = reqWeapon && unlockedSet.has(reqWeapon.id)
              ? reqWeapon.name
              : `Tier ${w.tier - 1}`;
            return `
              <div class="weapon-card locked-far">
                <canvas class="weapon-thumb" width="88" height="54" data-weapon-id="${w.id}" data-silhouette="1"></canvas>
                <div class="weapon-card-info">
                  <div class="weapon-card-head">
                    <span class="weapon-tier-tag route-${w.route}">T${w.tier}</span>
                    <span class="weapon-name unknown">？？？</span>
                  </div>
                  <p class="weapon-trait">前の武器（${reqLabel}）解放で出現</p>
                </div>
                <button type="button" class="weapon-action-btn is-locked" disabled>🔒</button>
              </div>
            `;
          })
          .join('');

        return `
          <div class="weapon-route-section">
            <div class="weapon-route-header">
              <span class="route-title">${route.icon} ${route.name}</span>
              <span class="route-desc">${route.desc}</span>
            </div>
            <div class="weapon-route-cards">${cardsHtml}</div>
          </div>
        `;
      })
      .join('');

    this.listContainerEl.innerHTML = pillsHtml + sectionsHtml;

    // 各武器カードのCanvasサムネイルを一括描画
    const canvases = this.listContainerEl.querySelectorAll('canvas.weapon-thumb');
    canvases.forEach((cv) => {
      const wid = cv.dataset.weaponId;
      const silhouette = cv.dataset.silhouette === '1';
      const weapon = WEAPON_MAP[wid];
      if (weapon) {
        drawWeaponPreview(cv, weapon, { silhouette });
      }
    });
  }

  _renderUpgradeList(category, points, upgrades, tuning) {
    const items = UPGRADE_DEFS.filter((def) => def.category === category);
    const catLabelMap = {
      press: '🗜️ プレス機',
      stall: '🏮 屋台',
    };

    const html = items
      .map((def) => {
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
                <span class="shop-cat-tag cat-${def.category}">${catLabelMap[def.category] || ''}</span>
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
      })
      .join('');

    this.listContainerEl.innerHTML = html;
  }
}
