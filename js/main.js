/**
 * たこ焼き屋インクリメンタル（Phase 1）メインエントリ
 * - requestAnimationFrame ゲームループ
 * - 状態管理・LocalStorage自動セーブ／復元
 * - プログレッシブ・ディスクロージャーUI・長押し連続購入
 * - タブ非表示時の自動火止め（自動千枚通し未導入時）
 */

import { DEFAULT_LOADOUT, evaluateLoadout } from './config/items.js';
import { matchRecipes } from './config/recipes.js';
import {
  UPGRADES,
  UPGRADES_BY_ID,
  getBulkPurchaseInfo,
  getNextMilestone,
  computeDerivedStats,
} from './config/upgrades.js';
import { TakoyakiPlate } from './engine/takoyaki.js';
import { SwipeInput } from './engine/input.js';
import { GameRenderer } from './engine/renderer.js';
import { SoundEngine } from './engine/audio.js';

const SAVE_KEY = 'takoyaki_incremental_save_v1';
const AUTOSAVE_INTERVAL_SEC = 5.0;
const RATE_WINDOW_MS = 8000;
const COMBO_WINDOW_MS = 1450;

function createDefaultState() {
  return {
    version: 1,
    phase: 1,
    money: 0,
    totalEarned: 0,
    charStock: 0,
    totalBurnt: 0,
    totalCooked: 0,
    totalJustFlips: 0,
    maxChain: 0,
    makanaiUnlocked: false,
    buyMode: '1', // '1' | '10' | 'max'
    loadout: { ...DEFAULT_LOADOUT },
    upgrades: {
      gas_heat: 0,
      batter_dashi: 0,
      heat_coating: 0,
      expand_12: 0,
      auto_pick: 0,
      char_furnace: 0,
      furnace_insulation: 0,
    },
    buffs: {
      makanaiRemaining: 0,
      gokukaRemaining: 0,
    },
    settings: {
      sound: true,
      haptics: true,
    },
    announced: {
      firstBurn: false,
      tier1000: false,
      tier5000: false,
      furnace: false,
    },
    slots: null,
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const def = createDefaultState();
    return {
      ...def,
      ...parsed,
      loadout: { ...def.loadout, ...(parsed.loadout || {}) },
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      buffs: { ...def.buffs, ...(parsed.buffs || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) },
      announced: { ...def.announced, ...(parsed.announced || {}) },
    };
  } catch (_) {
    return createDefaultState();
  }
}

function formatYen(amount) {
  const n = Math.floor(amount);
  if (n >= 1e9) return `${(n / 1e8).toFixed(2)}億`;
  if (n >= 1e7) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('ja-JP');
}

function formatRate(amount) {
  if (amount >= 1e6) return `${(amount / 1e4).toFixed(1)}万`;
  if (amount >= 100) return Math.round(amount).toLocaleString('ja-JP');
  if (amount > 0 && amount < 10) return amount.toFixed(1);
  return Math.round(amount).toLocaleString('ja-JP');
}

// --- アプリ本体初期化 ---
const state = loadState();
const sound = new SoundEngine();
sound.setEnabled(state.settings.sound);

const loadoutEval = evaluateLoadout(state.loadout);
const activeRecipes = matchRecipes(loadoutEval.tagCounts, state.phase);
const recipePriceMult = activeRecipes.reduce((acc, r) => acc * (r.priceMult || 1), 1);

function getLoadoutBonus() {
  return {
    priceBonus: loadoutEval.priceBonus,
    priceMult: loadoutEval.priceMult * recipePriceMult,
    cookSpeedMult: loadoutEval.cookSpeedMult,
  };
}

let derivedStats = computeDerivedStats(state, getLoadoutBonus());
const plate = new TakoyakiPlate(derivedStats.holeCount);
if (state.slots) {
  plate.hydrate(state.slots, derivedStats.holeCount);
}

// DOM 参照
const dom = {
  canvas: document.getElementById('game-canvas'),
  playfield: document.getElementById('playfield'),
  moneyValue: document.getElementById('money-value'),
  rateValue: document.getElementById('rate-value'),
  charPill: document.getElementById('char-pill'),
  charCount: document.getElementById('char-count'),
  tickerText: document.getElementById('ticker-text'),
  buffBar: document.getElementById('buff-bar'),
  pauseBanner: document.getElementById('pause-banner'),
  btnGokuka: document.getElementById('btn-gokuka'),
  gokukaFill: document.getElementById('gokuka-fill'),
  gokukaTitle: document.getElementById('gokuka-title'),
  gokukaMeta: document.getElementById('gokuka-meta'),
  btnMakanai: document.getElementById('btn-makanai'),
  makanaiFill: document.getElementById('makanai-fill'),
  makanaiTitle: document.getElementById('makanai-title'),
  makanaiMeta: document.getElementById('makanai-meta'),
  dockHint: document.getElementById('dock-hint'),
  upgradeRail: document.getElementById('upgrade-rail'),
  modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
  // Settings Modal
  btnSettings: document.getElementById('btn-settings'),
  settingsModal: document.getElementById('settings-modal'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  btnToggleSound: document.getElementById('btn-toggle-sound'),
  btnToggleHaptics: document.getElementById('btn-toggle-haptics'),
  statEarned: document.getElementById('stat-earned'),
  statCooked: document.getElementById('stat-cooked'),
  statJust: document.getElementById('stat-just'),
  statChain: document.getElementById('stat-chain'),
  btnDebug10x: document.getElementById('btn-debug-10x'),
  btnResetSave: document.getElementById('btn-reset-save'),
  resetConfirmRow: document.getElementById('reset-confirm-row'),
  btnResetCancel: document.getElementById('btn-reset-cancel'),
  btnResetConfirm: document.getElementById('btn-reset-confirm'),
};

const renderer = new GameRenderer(dom.canvas);
renderer.syncGrid(derivedStats.gridCols, derivedStats.gridRows);

// リサイズ監視
const resizeObserver = new ResizeObserver(() => {
  renderer.resize();
});
resizeObserver.observe(dom.playfield);

// コンボ＆売上履歴
let comboCount = 0;
let lastComboTime = 0;
const recentEarnings = []; // [{ t, amount }]
let moneyPopTimer = 0;
let heatPaused = false;
let pauseBannerTimer = 0;
let autosaveTimer = 0;
let uiSyncTimer = 0;
let tickerTimer = 0;
let tickerPriorityTimer = 0;
let tickerIndex = 0;

const AMBIENT_TICKERS = [
  '1本指でなぞるだけで投入・返し・回収！',
  '緑リングの黄金タイミングで「ジャスト×1.2」！',
  '焼き上がり直後は熱々×2.0倍！すぐ回収しよう',
  '強化カードは長押し連続購入・Lv10/25/50で×2',
  '2本指同時スワイプ対応！一気にさばこう',
];

function setTicker(message, prioritySec = 0) {
  dom.tickerText.textContent = message;
  if (prioritySec > 0) {
    tickerPriorityTimer = prioritySec;
  }
}

function vibrate(pattern) {
  if (!state.settings.haptics) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch (_) {
      // 非対応端末は無視
    }
  }
}

function saveState() {
  try {
    state.slots = plate.serialize();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (_) {
    // ストレージ上限やプライベートモード時は無視
  }
}

function addRevenue(amount) {
  state.money += amount;
  state.totalEarned += amount;
  recentEarnings.push({ t: performance.now(), amount });
  moneyPopTimer = 0.12;
  checkProgressionUnlocks();
}

function checkProgressionUnlocks() {
  if (!state.announced.tier1000 && state.totalEarned >= 1000) {
    state.announced.tier1000 = true;
    setTicker('【解放】保温鉄板コーティングが登場！', 6);
    rebuildUpgradeCards();
  }
  if (!state.announced.tier5000 && state.totalEarned >= 5000) {
    state.announced.tier5000 = true;
    setTicker('【解放】12穴鉄板・自動千枚通し・炭化炉解禁！', 7);
    rebuildUpgradeCards();
  }
}

function handleSlotEvent(evt) {
  if (!evt) return;
  const holes = renderer.getHoles();
  const hole = holes[evt.slotIndex];
  const hx = hole ? hole.x : renderer.width * 0.5;
  const hy = hole ? hole.y : renderer.height * 0.6;
  const now = performance.now();

  if (evt.type === 'pour') {
    renderer.spawnBurst('splash', hx, hy, 5);
    renderer.spawnBurst('steam', hx, hy - 6, 4);
    sound.playPour();
    vibrate(8);
    return;
  }

  if (evt.type === 'raw_jiggle') {
    if (!evt.isAuto) sound.playRawJiggle();
    return;
  }

  if (evt.type === 'flip') {
    if (!evt.isAuto) {
      if (now - lastComboTime <= COMBO_WINDOW_MS) {
        comboCount += 1;
      } else {
        comboCount = 1;
      }
      lastComboTime = now;
      if (comboCount > state.maxChain) state.maxChain = comboCount;
      renderer.setCombo(comboCount, evt.slotIndex);
    }

    if (evt.just) {
      state.totalJustFlips += 1;
      renderer.spawnBurst('spark', hx, hy, 12);
      renderer.spawnPopup(hx, hy - 22, 'JUST!', '#fde047', '品質 ×1.2', 1.05);
      sound.playJustFlip(Math.max(1, comboCount));
      if (!evt.isAuto) vibrate([12, 18, 12]);
    } else {
      renderer.spawnBurst('steam', hx, hy - 4, 4);
      sound.playFlip(Math.max(1, comboCount));
      if (!evt.isAuto) vibrate(10);
    }
    return;
  }

  if (evt.type === 'collect') {
    state.totalCooked += 1;
    addRevenue(evt.revenue);
    renderer.spawnTakoyakiFlight(evt.slotIndex, evt.revenue, evt.freshness, evt.justCount);
    renderer.spawnBurst('steam', hx, hy - 6, 4);
    sound.playCollect(evt.freshness);
    if (!evt.isAuto) vibrate(12);
    return;
  }

  if (evt.type === 'burn') {
    state.totalBurnt += 1;
    renderer.spawnBurst('smoke', hx, hy - 4, 6);
    if (!state.announced.firstBurn) {
      state.announced.firstBurn = true;
      setTicker('焦げが発生！なぞってこそぎ落とすと「まかない変換」の材料に！', 7);
    }
    updateSpecialActionButtons();
    return;
  }

  if (evt.type === 'scrape') {
    state.charStock += evt.charGained;
    renderer.spawnBurst('ember', hx, hy, 8);
    renderer.spawnCharFlight(evt.slotIndex);
    renderer.spawnPopup(hx, hy - 14, '焦げ +1', '#fb923c', '', 0.9);
    sound.playScrape();
    vibrate(14);
    updateSpecialActionButtons();
    saveState();
  }
}

// スワイプ入力接続
const swipeInput = new SwipeInput(dom.canvas, {
  getHoles: () => renderer.getHoles(),
  onFirstGesture: () => sound.unlock(),
  onHoleTrigger: (slotIndex) => {
    const evt = plate.interactSlot(slotIndex, derivedStats, { isAuto: false });
    handleSlotEvent(evt);
  },
});

// --- アップグレードカード生成・長押し連続購入 ---
const cardElements = new Map(); // id -> { el, lvEl, descEl, costEl, qtyEl, msEl }

function buyUpgrade(upgradeId) {
  const upg = UPGRADES_BY_ID[upgradeId];
  if (!upg) return false;
  const lv = state.upgrades[upgradeId] || 0;
  const info = getBulkPurchaseInfo(upg, lv, state.money, state.buyMode);
  if (info.maxed || !info.canAfford || info.count <= 0) return false;

  state.money -= info.totalCost;
  state.upgrades[upgradeId] = lv + info.count;
  sound.playUpgrade();
  vibrate(10);

  derivedStats = computeDerivedStats(state, getLoadoutBonus());

  // 12穴拡張時
  if (upgradeId === 'expand_12') {
    plate.ensureSlotCount(derivedStats.holeCount);
    renderer.syncGrid(derivedStats.gridCols, derivedStats.gridRows);
    setTicker('【鉄板拡張】4×3の12穴鉄板に進化！一気に焼き上げよう！', 6);
  }

  // 炭化燃料炉解放時
  if (upgradeId === 'char_furnace') {
    state.announced.furnace = true;
    setTicker('【炭化燃料炉】焦げ10個で「極火モード」発動可能！断熱強化も解禁！', 7);
    rebuildUpgradeCards();
  }

  updateAllUI();
  saveState();
  return true;
}

function attachHoldToBuy(cardEl, upgradeId) {
  let holdDelayId = null;
  let repeatId = null;
  let startX = 0;
  let startY = 0;
  let cancelled = false;
  let didHoldBuy = false;
  let activePointerId = null;

  const stopHold = () => {
    if (holdDelayId !== null) {
      clearTimeout(holdDelayId);
      holdDelayId = null;
    }
    if (repeatId !== null) {
      clearInterval(repeatId);
      repeatId = null;
    }
    cardEl.classList.remove('holding');
    activePointerId = null;
  };

  cardEl.addEventListener('pointerdown', (e) => {
    sound.unlock();
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    cancelled = false;
    didHoldBuy = false;
    cardEl.classList.add('holding');

    holdDelayId = setTimeout(() => {
      if (cancelled) return;
      didHoldBuy = true;
      buyUpgrade(upgradeId);
      repeatId = setInterval(() => {
        if (cancelled) {
          stopHold();
          return;
        }
        const ok = buyUpgrade(upgradeId);
        if (!ok) stopHold();
      }, 95);
    }, 360);
  });

  cardEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    const dx = Math.abs(e.clientX - startX);
    const dy = Math.abs(e.clientY - startY);
    if (dx > 10 || dy > 10) {
      cancelled = true;
      stopHold();
    }
  });

  const onEnd = (e) => {
    if (e.pointerId !== activePointerId) return;
    const shouldTapBuy = !cancelled && !didHoldBuy;
    stopHold();
    if (shouldTapBuy) {
      buyUpgrade(upgradeId);
    }
  };

  cardEl.addEventListener('pointerup', onEnd);
  cardEl.addEventListener('pointercancel', stopHold);
  cardEl.addEventListener('pointerleave', (e) => {
    if (e.pointerId === activePointerId && didHoldBuy) {
      stopHold();
    }
  });
}

function rebuildUpgradeCards() {
  const unlockedIds = UPGRADES.filter((u) => u.isUnlocked(state)).map((u) => u.id);

  // 既に同構成ならスキップ
  if (
    unlockedIds.length === cardElements.size &&
    unlockedIds.every((id) => cardElements.has(id))
  ) {
    return;
  }

  dom.upgradeRail.innerHTML = '';
  cardElements.clear();

  for (const id of unlockedIds) {
    const upg = UPGRADES_BY_ID[id];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'upgrade-card';
    card.dataset.upgradeId = id;
    card.innerHTML = `
      <div class="upg-head">
        <span class="upg-name">${upg.icon} ${upg.name}</span>
        <span class="upg-lv">Lv.0</span>
      </div>
      <div class="upg-desc"></div>
      <div class="upg-milestone"></div>
      <div class="upg-foot">
        <span class="upg-cost">¥0</span>
        <span class="upg-qty"></span>
      </div>
    `;

    attachHoldToBuy(card, id);
    dom.upgradeRail.appendChild(card);

    cardElements.set(id, {
      el: card,
      lvEl: card.querySelector('.upg-lv'),
      descEl: card.querySelector('.upg-desc'),
      msEl: card.querySelector('.upg-milestone'),
      costEl: card.querySelector('.upg-cost'),
      qtyEl: card.querySelector('.upg-qty'),
    });
  }

  updateUpgradeCards();
}

function updateUpgradeCards() {
  for (const [id, refs] of cardElements.entries()) {
    const upg = UPGRADES_BY_ID[id];
    const lv = state.upgrades[id] || 0;
    const info = getBulkPurchaseInfo(upg, lv, state.money, state.buyMode);

    refs.lvEl.textContent =
      upg.maxLevel === 1
        ? lv >= 1
          ? '済'
          : '未'
        : upg.maxLevel < Infinity
          ? `Lv.${lv}/${upg.maxLevel}`
          : `Lv.${lv}`;

    refs.descEl.textContent = upg.getEffectText(lv);

    if (upg.hasMilestones) {
      const nextMs = getNextMilestone(lv);
      refs.msEl.textContent = nextMs ? `Lv${nextMs}で効果×2` : '全マイルストーン達成！';
      refs.msEl.classList.remove('hidden');
    } else {
      refs.msEl.classList.add('hidden');
    }

    if (info.maxed) {
      refs.costEl.textContent = 'MAX';
      refs.qtyEl.textContent = '';
      refs.el.classList.add('maxed');
      refs.el.classList.remove('affordable');
    } else {
      refs.costEl.textContent = `¥${formatYen(info.totalCost)}`;
      refs.qtyEl.textContent = info.count > 1 ? `+${info.count}` : '';
      refs.el.classList.remove('maxed');
      refs.el.classList.toggle('affordable', info.canAfford);
    }
  }
}

// --- 極火ブースト & まかない変換ボタン ---
function updateSpecialActionButtons() {
  const showChar = state.totalBurnt > 0 || state.charStock > 0 || derivedStats.hasFurnace;
  dom.charPill.classList.toggle('hidden', !showChar);
  dom.charCount.textContent = String(state.charStock);

  const showMakanai = state.totalBurnt > 0 || state.makanaiUnlocked || state.charStock > 0;
  const showGokuka = derivedStats.hasFurnace;

  dom.btnGokuka.classList.toggle('hidden', !showGokuka);
  dom.btnMakanai.classList.toggle('hidden', !showMakanai);
  dom.dockHint.classList.toggle('hidden', showMakanai || showGokuka);

  if (showGokuka) {
    const active = state.buffs.gokukaRemaining > 0;
    const pct = active
      ? Math.min(100, (state.buffs.gokukaRemaining / derivedStats.gokukaDurationSec) * 100)
      : Math.min(100, (state.charStock / 10) * 100);
    dom.gokukaFill.style.width = `${pct}%`;
    dom.btnGokuka.classList.toggle('active', active);
    dom.btnGokuka.classList.toggle('ready', !active && state.charStock >= 10);
    dom.btnGokuka.disabled = !active && state.charStock < 10;

    if (active) {
      dom.gokukaTitle.textContent = `🔥 極火 ×${derivedStats.gokukaSpeedMult.toFixed(2)}`;
      dom.gokukaMeta.textContent = `残り ${state.buffs.gokukaRemaining.toFixed(1)}秒`;
    } else {
      dom.gokukaTitle.textContent =
        state.charStock >= 10 ? '🔥 極火モード発動！' : '🔥 極火ブースト';
      dom.gokukaMeta.textContent = `焦げ ${Math.min(state.charStock, 10)}/10`;
    }
  }

  if (showMakanai) {
    if (!state.makanaiUnlocked) {
      const pct = Math.min(100, (state.charStock / 3) * 100);
      dom.makanaiFill.style.width = `${pct}%`;
      const canUnlock = state.charStock >= 3;
      dom.btnMakanai.classList.toggle('ready', canUnlock);
      dom.btnMakanai.disabled = !canUnlock;
      dom.makanaiTitle.textContent = canUnlock ? '🍡 まかない解禁！' : '🍡 まかない変換';
      dom.makanaiMeta.textContent = `焦げ ${Math.min(state.charStock, 3)}/3で解禁`;
    } else {
      const active = state.buffs.makanaiRemaining > 0;
      const pct = active
        ? Math.min(100, (state.buffs.makanaiRemaining / 5) * 100)
        : state.charStock >= 1
          ? 100
          : 0;
      dom.makanaiFill.style.width = `${pct}%`;
      dom.btnMakanai.classList.toggle('ready', state.charStock >= 1);
      dom.btnMakanai.disabled = state.charStock < 1;
      dom.makanaiTitle.textContent = active ? '🍡 まかない +40%' : '🍡 まかない変換';
      dom.makanaiMeta.textContent = active
        ? `残り ${state.buffs.makanaiRemaining.toFixed(1)}秒`
        : `焦げ1消費 (+40% / 5秒)`;
    }
  }
}

dom.btnMakanai.addEventListener('click', () => {
  sound.unlock();
  if (!state.makanaiUnlocked) {
    if (state.charStock < 3) return;
    state.charStock -= 3;
    state.makanaiUnlocked = true;
    sound.playMakanai();
    vibrate([15, 25, 15]);
    setTicker('【解禁】まかない変換が使えるようになった！焦げ1個で5秒間速度+40%！', 6);
  } else {
    if (state.charStock < 1) return;
    state.charStock -= 1;
    state.buffs.makanaiRemaining = Math.min(15, state.buffs.makanaiRemaining + 5.0);
    sound.playMakanai();
    vibrate(14);
    renderer.spawnPopup(
      renderer.width * 0.5,
      renderer.height * 0.24,
      'まかない +40%!',
      '#34d399',
      '作業速度アップ',
      1.05
    );
  }
  derivedStats = computeDerivedStats(state, getLoadoutBonus());
  updateAllUI();
  saveState();
});

dom.btnGokuka.addEventListener('click', () => {
  sound.unlock();
  if (!derivedStats.hasFurnace) return;
  if (state.buffs.gokukaRemaining > 0 || state.charStock < 10) return;

  state.charStock -= 10;
  state.buffs.gokukaRemaining = derivedStats.gokukaDurationSec;
  derivedStats = computeDerivedStats(state, getLoadoutBonus());

  sound.playGokuka();
  vibrate([25, 20, 40]);
  renderer.spawnBurst('ember', renderer.width * 0.5, renderer.height * 0.58, 18);
  renderer.spawnPopup(
    renderer.width * 0.5,
    renderer.height * 0.2,
    `極火モード ×${derivedStats.gokukaSpeedMult.toFixed(2)}!`,
    '#fb923c',
    `${derivedStats.gokukaDurationSec.toFixed(0)}秒間 全穴超加速`,
    1.18
  );
  setTicker('🔥 極火モード発動！炭化燃料が鉄板を赤熱させる！', 5);

  updateAllUI();
  saveState();
});

// 購入数量トグル (×1 / ×10 / MAX)
function syncBuyModeButtons() {
  for (const btn of dom.modeBtns) {
    btn.classList.toggle('active', btn.dataset.mode === state.buyMode);
  }
}

for (const btn of dom.modeBtns) {
  btn.addEventListener('click', () => {
    sound.unlock();
    state.buyMode = btn.dataset.mode;
    syncBuyModeButtons();
    updateUpgradeCards();
    saveState();
  });
}

// --- バフ表示ピル（演出エリア上部） ---
function updateBuffBar() {
  const pills = [];
  if (state.buffs.gokukaRemaining > 0) {
    pills.push(
      `<span class="buff-pill gokuka">🔥 極火 ×${derivedStats.gokukaSpeedMult.toFixed(2)} (${state.buffs.gokukaRemaining.toFixed(1)}s)</span>`
    );
  }
  if (state.buffs.makanaiRemaining > 0) {
    pills.push(
      `<span class="buff-pill makanai">🍡 まかない +40% (${state.buffs.makanaiRemaining.toFixed(1)}s)</span>`
    );
  }
  if (derivedStats.autoPickCount > 0) {
    pills.push(
      `<span class="buff-pill autopick">🥢 自動千枚通し ×${derivedStats.autoPickCount}</span>`
    );
  }
  const html = pills.join('');
  if (dom.buffBar.innerHTML !== html) {
    dom.buffBar.innerHTML = html;
  }
}

function updateHud() {
  dom.moneyValue.textContent = formatYen(state.money);
  dom.moneyValue.classList.toggle('pop', moneyPopTimer > 0);

  const now = performance.now();
  while (recentEarnings.length > 0 && now - recentEarnings[0].t > RATE_WINDOW_MS) {
    recentEarnings.shift();
  }
  let sum = 0;
  for (let i = 0; i < recentEarnings.length; i++) sum += recentEarnings[i].amount;
  const perSec = sum / (RATE_WINDOW_MS / 1000);
  dom.rateValue.textContent = `¥${formatRate(perSec)}/s`;
}

function updateAllUI() {
  rebuildUpgradeCards();
  updateHud();
  updateUpgradeCards();
  updateSpecialActionButtons();
  updateBuffBar();
  syncBuyModeButtons();
}

// --- 設定モーダル（セーブ初期化・デバッグ資金10倍） ---
function syncSettingsModal() {
  dom.btnToggleSound.textContent = state.settings.sound ? 'ON' : 'OFF';
  dom.btnToggleSound.classList.toggle('on', state.settings.sound);
  dom.btnToggleHaptics.textContent = state.settings.haptics ? 'ON' : 'OFF';
  dom.btnToggleHaptics.classList.toggle('on', state.settings.haptics);

  dom.statEarned.textContent = `¥${formatYen(state.totalEarned)}`;
  dom.statCooked.textContent = `${state.totalCooked.toLocaleString()}個`;
  dom.statJust.textContent = `${state.totalJustFlips.toLocaleString()}回`;
  dom.statChain.textContent = `${state.maxChain} CHAIN`;
}

dom.btnSettings.addEventListener('click', () => {
  sound.unlock();
  dom.resetConfirmRow.classList.add('hidden');
  syncSettingsModal();
  dom.settingsModal.classList.remove('hidden');
});

dom.btnCloseSettings.addEventListener('click', () => {
  dom.settingsModal.classList.add('hidden');
});

dom.settingsModal.addEventListener('click', (e) => {
  if (e.target === dom.settingsModal) {
    dom.settingsModal.classList.add('hidden');
  }
});

dom.btnToggleSound.addEventListener('click', () => {
  state.settings.sound = !state.settings.sound;
  sound.setEnabled(state.settings.sound);
  if (state.settings.sound) sound.unlock();
  syncSettingsModal();
  saveState();
});

dom.btnToggleHaptics.addEventListener('click', () => {
  state.settings.haptics = !state.settings.haptics;
  syncSettingsModal();
  saveState();
});

dom.btnDebug10x.addEventListener('click', () => {
  sound.unlock();
  const base = state.money < 100 ? 100 : state.money;
  const target = base * 10;
  const delta = Math.max(1000, target - state.money);
  state.money += delta;
  state.totalEarned += delta;
  sound.playUpgrade();
  checkProgressionUnlocks();
  syncSettingsModal();
  updateAllUI();
  saveState();
  setTicker(`【テスト】資金を10倍（¥${formatYen(state.money)}）にしました`, 4);
});

dom.btnResetSave.addEventListener('click', () => {
  dom.resetConfirmRow.classList.toggle('hidden');
});

dom.btnResetCancel.addEventListener('click', () => {
  dom.resetConfirmRow.classList.add('hidden');
});

dom.btnResetConfirm.addEventListener('click', () => {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (_) {}
  const fresh = createDefaultState();
  Object.assign(state, fresh);
  recentEarnings.length = 0;
  comboCount = 0;
  derivedStats = computeDerivedStats(state, getLoadoutBonus());
  plate.reset(derivedStats.holeCount);
  renderer.syncGrid(derivedStats.gridCols, derivedStats.gridRows);
  dom.settingsModal.classList.add('hidden');
  dom.resetConfirmRow.classList.add('hidden');
  setTicker('セーブデータを初期化しました。ゼロから屋台を始めよう！', 5);
  updateAllUI();
  saveState();
});

// --- タブ非表示時の自動一時停止（自動ピック未導入時） ---
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveState();
    if ((state.upgrades.auto_pick || 0) === 0) {
      heatPaused = true;
    }
  } else {
    lastTimestamp = performance.now();
    if (heatPaused) {
      heatPaused = false;
      pauseBannerTimer = 2.6;
      dom.pauseBanner.classList.remove('hidden');
    }
  }
});

window.addEventListener('pagehide', saveState);

// ピンチズーム・ダブルタップズーム抑止の保険
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

// --- メインゲームループ (60fps) ---
let lastTimestamp = performance.now();
updateAllUI();

function frame(now) {
  const rawDt = (now - lastTimestamp) / 1000;
  lastTimestamp = now;
  const dt = Math.min(0.1, Math.max(0, rawDt));

  // バフタイマー更新（火停止中は減らさない）
  if (!heatPaused) {
    let buffChanged = false;
    if (state.buffs.makanaiRemaining > 0) {
      state.buffs.makanaiRemaining = Math.max(0, state.buffs.makanaiRemaining - dt);
      buffChanged = true;
    }
    if (state.buffs.gokukaRemaining > 0) {
      state.buffs.gokukaRemaining = Math.max(0, state.buffs.gokukaRemaining - dt);
      buffChanged = true;
    }
    if (buffChanged) {
      derivedStats = computeDerivedStats(state, getLoadoutBonus());
    }
  }

  // 鉄板＆自動千枚通し更新
  const plateEvents = plate.update(dt, derivedStats, heatPaused);
  for (let i = 0; i < plateEvents.length; i++) {
    handleSlotEvent(plateEvents[i]);
  }

  // スワイプトレイル＆描画更新
  swipeInput.update(dt);
  renderer.update(dt, plate, derivedStats);
  renderer.render(plate, derivedStats, swipeInput.getTrails(), swipeInput.getTrailLifetime());

  // 細かなUIタイマー
  if (moneyPopTimer > 0) {
    moneyPopTimer = Math.max(0, moneyPopTimer - dt);
  }
  if (pauseBannerTimer > 0) {
    pauseBannerTimer = Math.max(0, pauseBannerTimer - dt);
    if (pauseBannerTimer === 0) {
      dom.pauseBanner.classList.add('hidden');
    }
  }

  // ニュースティッカー巡回
  if (tickerPriorityTimer > 0) {
    tickerPriorityTimer = Math.max(0, tickerPriorityTimer - dt);
  } else {
    tickerTimer += dt;
    if (tickerTimer >= 8.5) {
      tickerTimer = 0;
      tickerIndex = (tickerIndex + 1) % AMBIENT_TICKERS.length;
      dom.tickerText.textContent = AMBIENT_TICKERS[tickerIndex];
    }
  }

  // DOM更新は10fpsで十分軽快（Canvasは60fps）
  uiSyncTimer += dt;
  if (uiSyncTimer >= 0.1) {
    uiSyncTimer = 0;
    updateHud();
    updateUpgradeCards();
    updateSpecialActionButtons();
    updateBuffBar();
  }

  // 自動セーブ
  autosaveTimer += dt;
  if (autosaveTimer >= AUTOSAVE_INTERVAL_SEC) {
    autosaveTimer = 0;
    saveState();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
