import {
  getUpgradeCost,
  UPGRADE_CATEGORIES,
  UPGRADE_DEFS,
} from '../config/upgrades.js?v=2.2';
import { formatPoints } from './hud.js?v=2.2';

/**
 * 購入可能な強化項目数をカウントする（通知バッジ用）
 */
export function countAffordableUpgrades(points, upgrades) {
  let count = 0;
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
 * スマホ片手操作特化の強化ショップ（ボトムシート）UIコントローラ
 */
export class ShopController {
  constructor({
    overlayEl,
    closeBtnEl,
    pointsDisplayEl,
    tabsContainerEl,
    listContainerEl,
    getState,
    onBuy,
    onClose,
  }) {
    this.overlayEl = overlayEl;
    this.closeBtnEl = closeBtnEl;
    this.pointsDisplayEl = pointsDisplayEl;
    this.tabsContainerEl = tabsContainerEl;
    this.listContainerEl = listContainerEl;
    this.getState = getState;
    this.onBuy = onBuy;
    this.onClose = onClose;

    this.activeCategory = 'all';
    this.isOpen = false;

    this._renderTabs();
    this._bindEvents();
  }

  open() {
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
      const btn = e.target.closest('button[data-upgrade-id]');
      if (!btn || btn.disabled) return;
      const id = btn.dataset.upgradeId;
      if (id) {
        this.onBuy(id);
        this.render();
      }
    });
  }

  _renderTabs() {
    this.tabsContainerEl.innerHTML = '';
    for (const cat of UPGRADE_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-tab${cat.id === this.activeCategory ? ' active' : ''}`;
      btn.dataset.category = cat.id;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this._updateTabClasses();
        this.render();
      });
      this.tabsContainerEl.appendChild(btn);
    }
  }

  _updateTabClasses() {
    const buttons = this.tabsContainerEl.querySelectorAll('.shop-tab');
    buttons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.category === this.activeCategory);
    });
  }

  render() {
    const { points, upgrades, tuning } = this.getState();
    this.pointsDisplayEl.textContent = `${formatPoints(points)} Pt`;

    const items = UPGRADE_DEFS.filter(
      (def) => this.activeCategory === 'all' || def.category === this.activeCategory
    );

    const catLabelMap = {
      gun: '🔫 銃',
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
