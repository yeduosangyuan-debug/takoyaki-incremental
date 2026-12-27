/**
 * たこ焼き屋インクリメンタル（Step 2: Phase 1〜2 + 7層108素材 + 隠れレシピ30種 + 3大流派）
 */

import {
  LAYER_ORDER,
  LAYER_META,
  HEAT_ZONE_LABELS,
  ITEMS,
  ITEMS_BY_ID,
  ITEMS_BY_LAYER,
  STARTER_UNLOCKED_ITEMS,
  DEFAULT_LOADOUT,
  evaluateLoadout,
  getNextResearchCandidate,
  getResearchCost,
} from './config/items.js';
import {
  RECIPE_CATEGORIES,
  RECIPES,
  matchActiveRecipes,
  isRecipeHintUnlocked,
  getRecipeRequiredNames,
  getCodexPermanentMult,
} from './config/recipes.js';
import {
  SCHOOLS,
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
const RATE_WINDOW_MS = 6000;
const COMBO_WINDOW_MS = 1450;
const AGGREGATE_WINDOW_SEC = 0.3;

const DANMAKU_COMMENTS = [
  '草草草草草',
  '辛そうwww 顔真っ赤やんけ',
  'ここどこ！？今すぐ行く！！',
  '神回きたあああああ！！',
  'たこ焼き飯テロやめてくれw',
  '手さばき職人すぎてワロタ',
  'ロシアン的中おめwww',
  '行列できてるじゃん！',
  'うわあああ熱々うまそう！',
  'トレンド1位きてるぞ！！',
];

function createDefaultState() {
  return {
    version: 2,
    phase: 2,
    money: 0,
    totalEarned: 0,
    charStock: 0,
    totalBurnt: 0,
    totalCooked: 0,
    totalJustFlips: 0,
    maxChain: 0,
    makanaiUnlocked: false,
    buyMode: '1',
    school: null, // null | 'classic' | 'fried' | 'akashi'
    unlockedItems: [...STARTER_UNLOCKED_ITEMS],
    discoveredRecipes: [],
    loadout: {
      batter: DEFAULT_LOADOUT.batter,
      mixin: [...DEFAULT_LOADOUT.mixin],
      oil: DEFAULT_LOADOUT.oil,
      filling: DEFAULT_LOADOUT.filling,
      baseSauce: DEFAULT_LOADOUT.baseSauce,
      extraSauce: DEFAULT_LOADOUT.extraSauce,
      topping: [...DEFAULT_LOADOUT.topping],
    },
    presets: [null, null, null],
    upgrades: {
      gas_heat: 0,
      batter_dashi: 0,
      heat_coating: 0,
      expand_12: 0,
      expand_24: 0,
      expand_36: 0,
      auto_pick: 0,
      char_furnace: 0,
      furnace_insulation: 0,
      lane_sauce: 0,
      lane_mayo: 0,
      lane_aonori: 0,
      lane_katsuo: 0,
      russian_machine: 0,
      parallel_lines: 0,
      vibe_autoturn: 0,
      school_classic_copper: 0,
      school_classic_sauce: 0,
      school_fried_lard: 0,
      school_fried_fryer: 0,
      school_akashi_dashi: 0,
      school_akashi_fluffy: 0,
    },
    buffs: {
      makanaiRemaining: 0,
      gokukaRemaining: 0,
      buzzRemaining: 0,
    },
    settings: {
      sound: true,
      haptics: true,
    },
    announced: {
      firstBurn: false,
      tier1000: false,
      tier5000: false,
      tier50000: false,
      tier500000: false,
      furnace: false,
    },
    slots: null,
  };
}

function loadState() {
  const def = createDefaultState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);

    // Step 1 → Step 2 セーブ互換マイグレーション
    const unlockedSet = new Set(STARTER_UNLOCKED_ITEMS);
    if (Array.isArray(parsed.unlockedItems)) {
      for (const id of parsed.unlockedItems) {
        if (ITEMS_BY_ID[id]) unlockedSet.add(id);
      }
    }

    const oldLoadout = parsed.loadout || {};
    const loadout = {
      batter: ITEMS_BY_ID[oldLoadout.batter] ? oldLoadout.batter : def.loadout.batter,
      mixin: Array.isArray(oldLoadout.mixin)
        ? oldLoadout.mixin.filter((id) => ITEMS_BY_ID[id]).slice(0, 3)
        : [...def.loadout.mixin],
      oil: ITEMS_BY_ID[oldLoadout.oil] ? oldLoadout.oil : def.loadout.oil,
      filling: ITEMS_BY_ID[oldLoadout.filling] ? oldLoadout.filling : def.loadout.filling,
      baseSauce: ITEMS_BY_ID[oldLoadout.baseSauce] ? oldLoadout.baseSauce : def.loadout.baseSauce,
      extraSauce: ITEMS_BY_ID[oldLoadout.extraSauce] ? oldLoadout.extraSauce : def.loadout.extraSauce,
      topping: Array.isArray(oldLoadout.topping)
        ? oldLoadout.topping.filter((id) => ITEMS_BY_ID[id]).slice(0, 3)
        : [...def.loadout.topping],
    };

    return {
      ...def,
      ...parsed,
      version: 2,
      unlockedItems: Array.from(unlockedSet),
      discoveredRecipes: Array.isArray(parsed.discoveredRecipes)
        ? parsed.discoveredRecipes
        : [],
      loadout,
      presets: Array.isArray(parsed.presets) && parsed.presets.length === 3
        ? parsed.presets
        : [null, null, null],
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      buffs: { ...def.buffs, ...(parsed.buffs || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) },
      announced: { ...def.announced, ...(parsed.announced || {}) },
    };
  } catch (_) {
    return def;
  }
}

function formatYen(amount) {
  const n = Math.floor(amount);
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}兆`;
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)}億`;
  if (n >= 1e5) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('ja-JP');
}

function formatRate(amount) {
  if (amount >= 1e8) return `${(amount / 1e8).toFixed(2)}億`;
  if (amount >= 1e5) return `${(amount / 1e4).toFixed(1)}万`;
  if (amount >= 100) return Math.round(amount).toLocaleString('ja-JP');
  if (amount > 0 && amount < 10) return amount.toFixed(1);
  return Math.round(amount).toLocaleString('ja-JP');
}

// --- アプリ初期化 ---
const state = loadState();
const sound = new SoundEngine();
sound.setEnabled(state.settings.sound);

let unlockedItemsSet = new Set(state.unlockedItems);
let discoveredSet = new Set(state.discoveredRecipes);

// ドロワー・図鑑UI状態
let prepDrawerOpen = false;
let activeLayerTab = 'batter';
let activeBrushFilling = state.loadout.filling || 'fil_madako';
let presetSaveMode = false;
let activeCodexCategory = 'all';

// 明石派おかわりコンボ
let okawariCombo = 0;
let okawariTimer = 0;

// ロシアン配信者イベント
let streamerActive = false;
let streamerTimer = 0;
let streamerCooldown = 14;
let danmakuTimer = 0;

// のれんカットイン
let norenTimer = 0;
const norenQueue = [];

// 0.3秒単位 売上ポップアップ合算バッファ
let popAggTimer = 0;
let popAggRevenue = 0;
let popAggCount = 0;
let popAggLastX = 180;
let popAggLastY = 80;

// コンボ＆売上/提供レート追跡
let comboCount = 0;
let lastComboTime = 0;
const recentEarnings = []; // [{ t, amount, pieces }]
let currentPiecesPerSec = 0;
let moneyPopTimer = 0;
let heatPaused = false;
let pauseBannerTimer = 0;
let autosaveTimer = 0;
let uiSyncTimer = 0;
let tickerTimer = 0;
let tickerPriorityTimer = 0;
let tickerIndex = 0;

// DOM 参照
const dom = {
  canvas: document.getElementById('game-canvas'),
  playfield: document.getElementById('playfield'),
  danmakuLayer: document.getElementById('danmaku-layer'),
  norenCutin: document.getElementById('noren-cutin'),
  norenRecipeName: document.getElementById('noren-recipe-name'),
  norenRecipeBonus: document.getElementById('noren-recipe-bonus'),
  moneyValue: document.getElementById('money-value'),
  rateValue: document.getElementById('rate-value'),
  ppsValue: document.getElementById('pps-value'),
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
  // Bottom Nav
  btnOpenPrep: document.getElementById('btn-open-prep'),
  navPrepBadge: document.getElementById('nav-prep-badge'),
  btnOpenCodex: document.getElementById('btn-open-codex'),
  navCodexBadge: document.getElementById('nav-codex-badge'),
  btnOpenSchool: document.getElementById('btn-open-school'),
  navSchoolLabel: document.getElementById('nav-school-label'),
  // Prep Drawer
  prepDrawer: document.getElementById('prep-drawer'),
  activeRecipesStrip: document.getElementById('active-recipes-strip'),
  btnAutoSynergy: document.getElementById('btn-auto-synergy'),
  btnClosePrep: document.getElementById('btn-close-prep'),
  presetBtns: Array.from(document.querySelectorAll('.preset-btn')),
  btnPresetSaveMode: document.getElementById('btn-preset-save-mode'),
  btnResearchMoney: document.getElementById('btn-research-money'),
  btnResearchChar: document.getElementById('btn-research-char'),
  layerTabs: document.getElementById('layer-tabs'),
  paintBanner: document.getElementById('paint-banner'),
  paintBannerText: document.getElementById('paint-banner-text'),
  btnPaintAll: document.getElementById('btn-paint-all'),
  layerItemsGrid: document.getElementById('layer-items-grid'),
  // Codex Modal
  codexModal: document.getElementById('codex-modal'),
  codexBonusLine: document.getElementById('codex-bonus-line'),
  codexCatTabs: document.getElementById('codex-cat-tabs'),
  codexList: document.getElementById('codex-list'),
  btnCloseCodex: document.getElementById('btn-close-codex'),
  // School Modal
  schoolModal: document.getElementById('school-modal'),
  schoolIntro: document.getElementById('school-intro'),
  schoolCards: document.getElementById('school-cards'),
  btnCloseSchool: document.getElementById('btn-close-school'),
  // Settings Modal
  btnSettings: document.getElementById('btn-settings'),
  settingsModal: document.getElementById('settings-modal'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  btnToggleSound: document.getElementById('btn-toggle-sound'),
  btnToggleHaptics: document.getElementById('btn-toggle-haptics'),
  statEarned: document.getElementById('stat-earned'),
  statCooked: document.getElementById('stat-cooked'),
  statRecipes: document.getElementById('stat-recipes'),
  statItems: document.getElementById('stat-items'),
  btnDebug10x: document.getElementById('btn-debug-10x'),
  btnResetSave: document.getElementById('btn-reset-save'),
  resetConfirmRow: document.getElementById('reset-confirm-row'),
  btnResetCancel: document.getElementById('btn-reset-cancel'),
  btnResetConfirm: document.getElementById('btn-reset-confirm'),
};

const plate = new TakoyakiPlate(6, state.loadout.filling);
let activeRecipes = [];
let derivedStats = null;

function recalcAllStats(triggerDiscovery = true) {
  const slotFillings = plate.slots.length > 0 ? plate.getSlotFillingIds() : [state.loadout.filling];
  const evalLoad = evaluateLoadout(state.loadout, slotFillings);
  activeRecipes = matchActiveRecipes(evalLoad.equippedIds);

  // 新レシピ発見チェック（永続ボーナス×1.05＆赤い和風のれんカットイン）
  if (triggerDiscovery) {
    let newlyFound = false;
    for (const rec of activeRecipes) {
      if (!discoveredSet.has(rec.id)) {
        discoveredSet.add(rec.id);
        state.discoveredRecipes = Array.from(discoveredSet);
        norenQueue.push(rec);
        newlyFound = true;
      }
    }
    if (newlyFound) {
      sound.playFanfare();
      vibrate([18, 22, 30]);
      saveState();
    }
  }

  const activeMult = activeRecipes.reduce((acc, r) => acc * r.priceMult, 1.0);
  const codexMult = getCodexPermanentMult(discoveredSet.size);

  derivedStats = computeDerivedStats(state, evalLoad, {
    activeMult,
    codexMult,
  });
}

// 初期グリッドとスロット復元（初回ロード時は鳴動・のれんを抑止し、初提供または仕込み変更で発見演出）
recalcAllStats(false);
plate.ensureGrid(derivedStats.gridCols, derivedStats.gridRows, state.loadout.filling);
if (state.slots) {
  plate.hydrate(state.slots, derivedStats.gridCols, derivedStats.gridRows, state.loadout.filling);
}
recalcAllStats(false);

let hasUserGesture = false;
document.addEventListener(
  'pointerdown',
  () => {
    hasUserGesture = true;
  },
  { once: true, capture: true }
);

const renderer = new GameRenderer(dom.canvas);
renderer.syncGrid(derivedStats.gridCols, derivedStats.gridRows);

// 着地・提供時の売上ポップアップ（秒間10個超は0.3秒合算で画面崩壊防止）
renderer.onVisualServeArrive = (x, y, revenue, freshness, justCount, isSpicy) => {
  if (currentPiecesPerSec > 10) {
    popAggRevenue += revenue;
    popAggCount += 1;
    popAggLastX = x;
    popAggLastY = y;
    return;
  }

  const freshLabel =
    freshness >= 1.75 ? `アツアツ ×${freshness.toFixed(1)}` : `×${freshness.toFixed(1)}`;
  const prefix = isSpicy ? '🌶️激辛 ' : justCount > 0 ? 'JUST! ' : '';
  renderer.spawnPopup(
    x,
    y,
    `+¥${formatYen(revenue)}`,
    isSpicy ? '#fda4af' : justCount > 0 ? '#fde047' : '#fff3d1',
    `${prefix}${freshLabel}`,
    justCount > 0 || isSpicy ? 1.1 : 1.0
  );
  renderer.spawnBurst(justCount > 0 ? 'spark' : 'steam', x, y, justCount > 0 ? 5 : 2);
};

const resizeObserver = new ResizeObserver(() => renderer.resize());
resizeObserver.observe(dom.playfield);

const AMBIENT_TICKERS = [
  '1本指でなぞるだけで投入・返し・回収！',
  '緑リングの黄金タイミングで「ジャスト×1.2」！',
  '下の「🥣 仕込み」から新食材開発＆7層カスタム！',
  '強化カードは長押し連続購入・Lv10/25/50で×2',
  '24穴以降は中央が超高温！具材を塗り分けて適温狙い',
];

function setTicker(message, prioritySec = 0) {
  dom.tickerText.textContent = message;
  if (prioritySec > 0) tickerPriorityTimer = prioritySec;
}

function vibrate(pattern) {
  if (!state.settings.haptics || !hasUserGesture) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch (_) {}
  }
}

function saveState() {
  try {
    state.slots = plate.serialize();
    state.unlockedItems = Array.from(unlockedItemsSet);
    state.discoveredRecipes = Array.from(discoveredSet);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (_) {}
}

function triggerBuzzFever() {
  state.buffs.buzzRemaining = 60.0;
  recalcAllStats(false);
  sound.playFanfare();
  vibrate([25, 25, 45]);
  setTicker('🔥 配信者が激辛を的中！60秒SNSバズ(売上×4・客×3)！', 8);
  renderer.spawnPopup(
    renderer.width * 0.5,
    renderer.height * 0.16,
    '📱 SNS大バズ!!',
    '#fde047',
    '60秒 売上×4.0 / 客湧き×3.0',
    1.22
  );
  spawnDanmakuBurst(4);
  saveState();
}

function spawnDanmakuBurst(count = 1) {
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    el.className = 'danmaku-item';
    el.textContent = DANMAKU_COMMENTS[Math.floor(Math.random() * DANMAKU_COMMENTS.length)];
    el.style.top = `${8 + Math.random() * 68}%`;
    el.style.animationDuration = `${3.2 + Math.random() * 2.2}s`;
    dom.danmakuLayer.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }
}

function addRevenue(amount, pieces = 1, isSpicy = false) {
  let finalAmount = amount;

  // 明石派: 連続おかわりコンボ倍率
  if (derivedStats.akashiComboEnabled) {
    okawariCombo = Math.min(derivedStats.akashiComboMax, okawariCombo + pieces);
    okawariTimer = 3.8;
    const akashiMult = 1 + okawariCombo * 0.08 * derivedStats.akashiComboPower;
    finalAmount = Math.round(finalAmount * akashiMult);
  }

  state.money += finalAmount;
  state.totalEarned += finalAmount;
  recentEarnings.push({ t: performance.now(), amount: finalAmount, pieces });
  moneyPopTimer = 0.11;

  // 配信者が来店中に激辛ロシアンたこ焼きを提供 → SNSバズ・フィーバー！
  if (isSpicy && streamerActive && state.buffs.buzzRemaining <= 0) {
    triggerBuzzFever();
  }

  checkProgressionUnlocks();
  return finalAmount;
}

function checkProgressionUnlocks() {
  let changed = false;
  if (!state.announced.tier1000 && state.totalEarned >= 1000) {
    state.announced.tier1000 = true;
    setTicker('【解放】保温鉄板コーティングが登場！', 6);
    changed = true;
  }
  if (!state.announced.tier5000 && state.totalEarned >= 5000) {
    state.announced.tier5000 = true;
    setTicker('【解放】12穴鉄板・自動千枚通し・炭化炉解禁！', 7);
    changed = true;
  }
  if (!state.announced.tier50000 && state.totalEarned >= 50000) {
    state.announced.tier50000 = true;
    setTicker('【Phase 2】舟皿レーン・24穴熱分布マップ解禁！', 8);
    changed = true;
  }
  if (!state.announced.tier500000 && state.totalEarned >= 500000) {
    state.announced.tier500000 = true;
    setTicker('【流派解禁】累計¥50万達成！下の「🏯 流派選択」へ！', 9);
    changed = true;
  }
  if (changed) {
    rebuildUpgradeCards();
    updateNavBadges();
  }
}

function handleSlotEvent(evt) {
  if (!evt) return;
  const now = performance.now();

  if (evt.type === 'parallel_serve') {
    state.totalCooked += evt.count;
    const rev = addRevenue(evt.revenue, evt.count, evt.isSpicy);
    if (derivedStats.laneActive && Math.random() < 0.45) {
      renderer.spawnLaneBoat(rev, evt.freshness, 0, evt.isSpicy);
    } else {
      popAggRevenue += rev;
      popAggCount += evt.count;
      popAggLastX = renderer.width * (0.3 + Math.random() * 0.4);
      popAggLastY = renderer.height * 0.16;
    }
    return;
  }

  const holes = renderer.getHoles();
  const hole = holes[evt.slotIndex];
  const hx = hole ? hole.x : renderer.width * 0.5;
  const hy = hole ? hole.y : renderer.height * 0.6;

  if (evt.type === 'pour') {
    if (!evt.isAuto || currentPiecesPerSec < 25) {
      renderer.spawnBurst('splash', hx, hy, evt.isAuto ? 2 : 5);
      renderer.spawnBurst('steam', hx, hy - 5, evt.isAuto ? 1 : 3);
    }
    sound.playPour(evt.isAuto);
    if (!evt.isAuto) vibrate(7);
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
      renderer.spawnBurst('spark', hx, hy, evt.isAuto ? 5 : 11);
      if (!evt.isAuto) {
        renderer.spawnPopup(hx, hy - 20, 'JUST!', '#fde047', '品質 ×1.2', 1.04);
        vibrate([10, 16, 10]);
      }
      sound.playJustFlip(Math.max(1, comboCount), evt.isAuto);
    } else {
      if (!evt.isAuto || currentPiecesPerSec < 20) {
        renderer.spawnBurst('steam', hx, hy - 4, evt.isAuto ? 2 : 4);
      }
      sound.playFlip(Math.max(1, comboCount), evt.isAuto);
      if (!evt.isAuto) vibrate(8);
    }
    return;
  }

  if (evt.type === 'collect') {
    state.totalCooked += 1;
    if (discoveredSet.size === 0) recalcAllStats(true);
    const rev = addRevenue(evt.revenue, 1, evt.isSpicy);
    renderer.spawnTakoyakiFlight(
      evt.slotIndex,
      rev,
      evt.freshness,
      evt.justCount,
      evt.isSpicy,
      derivedStats.laneActive
    );
    if (!evt.isAuto || currentPiecesPerSec < 20) {
      renderer.spawnBurst('steam', hx, hy - 5, evt.isAuto ? 1 : 3);
    }
    sound.playCollect(evt.freshness, evt.isAuto);
    if (!evt.isAuto) vibrate(10);
    return;
  }

  if (evt.type === 'burn') {
    state.totalBurnt += 1;
    renderer.spawnBurst('smoke', hx, hy - 4, 5);
    if (!state.announced.firstBurn) {
      state.announced.firstBurn = true;
      setTicker('焦げ発生！なぞってこそぎ落とすと「まかない変換」へ！', 7);
    }
    updateSpecialActionButtons();
    return;
  }

  if (evt.type === 'scrape') {
    state.charStock += evt.charGained;
    renderer.spawnBurst('ember', hx, hy, 7);
    renderer.spawnCharFlight(evt.slotIndex);
    if (!evt.isAuto) {
      renderer.spawnPopup(hx, hy - 14, '焦げ +1', '#fb923c', '', 0.88);
      vibrate(12);
    }
    sound.playScrape();
    updateSpecialActionButtons();
    saveState();
  }
}

// スワイプ入力（通常時は調理、仕込みドロワーのメイン具材タブ展開時は一筆書き具材ペイント！）
const swipeInput = new SwipeInput(dom.canvas, {
  getHoles: () => renderer.getHoles(),
  onFirstGesture: () => sound.unlock(),
  onHoleTrigger: (slotIndex) => {
    if (prepDrawerOpen && activeLayerTab === 'filling') {
      const changed = plate.paintSlotFilling(slotIndex, activeBrushFilling);
      sound.playPaint();
      vibrate(6);
      if (changed) {
        recalcAllStats(true);
        renderPrepDrawerHeader();
        updateNavBadges();
        saveState();
      }
      return;
    }
    const evt = plate.interactSlot(slotIndex, derivedStats, { isAuto: false });
    handleSlotEvent(evt);
  },
});

// =========================================================================
// アップグレードカード生成・長押し連続購入
// =========================================================================
const cardElements = new Map();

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

  recalcAllStats(false);

  if (upgradeId === 'expand_12' || upgradeId === 'expand_24' || upgradeId === 'expand_36') {
    plate.ensureGrid(derivedStats.gridCols, derivedStats.gridRows, state.loadout.filling);
    renderer.syncGrid(derivedStats.gridCols, derivedStats.gridRows);
    const label = `${derivedStats.gridCols}×${derivedStats.gridRows}（${derivedStats.holeCount}穴）`;
    setTicker(
      derivedStats.hasHeatMap
        ? `【鉄板拡張】${label}＋熱分布ヒートマップ稼働！`
        : `【鉄板拡張】${label}へ進化！`,
      6
    );
    rebuildUpgradeCards();
  }

  if (upgradeId === 'char_furnace') {
    state.announced.furnace = true;
    setTicker('【炭化燃料炉】焦げ10個で「極火モード」＆断熱強化解禁！', 7);
    rebuildUpgradeCards();
  }

  if (upgradeId.startsWith('lane_')) {
    setTicker(`【舟皿レーン】${upg.name}が稼働開始！`, 5);
    rebuildUpgradeCards();
  }

  if (upgradeId === 'russian_machine') {
    setTicker('【ロシアン機】5%激辛混入！配信者が引くと60秒大バズ！', 7);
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
        if (!buyUpgrade(upgradeId)) stopHold();
      }, 95);
    }, 360);
  });

  cardEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
      cancelled = true;
      stopHold();
    }
  });

  const onEnd = (e) => {
    if (e.pointerId !== activePointerId) return;
    const shouldTapBuy = !cancelled && !didHoldBuy;
    stopHold();
    if (shouldTapBuy) buyUpgrade(upgradeId);
  };

  cardEl.addEventListener('pointerup', onEnd);
  cardEl.addEventListener('pointercancel', stopHold);
  cardEl.addEventListener('pointerleave', (e) => {
    if (e.pointerId === activePointerId && didHoldBuy) stopHold();
  });
}

function rebuildUpgradeCards() {
  const unlockedIds = UPGRADES.filter((u) => u.isUnlocked(state)).map((u) => u.id);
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

// =========================================================================
// 極火ブースト & まかない変換ボタン
// =========================================================================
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
        : '焦げ1消費 (+40%/5秒)';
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
    setTicker('【解禁】まかない変換が使えるようになった！', 6);
  } else {
    if (state.charStock < 1) return;
    state.charStock -= 1;
    state.buffs.makanaiRemaining = Math.min(15, state.buffs.makanaiRemaining + 5.0);
    sound.playMakanai();
    vibrate(14);
    renderer.spawnPopup(
      renderer.width * 0.5,
      renderer.height * 0.22,
      'まかない +40%!',
      '#34d399',
      '作業速度アップ',
      1.05
    );
  }
  recalcAllStats(false);
  updateAllUI();
  saveState();
});

dom.btnGokuka.addEventListener('click', () => {
  sound.unlock();
  if (!derivedStats.hasFurnace) return;
  if (state.buffs.gokukaRemaining > 0 || state.charStock < 10) return;

  state.charStock -= 10;
  state.buffs.gokukaRemaining = derivedStats.gokukaDurationSec;
  recalcAllStats(false);

  sound.playGokuka();
  vibrate([25, 20, 40]);
  renderer.spawnBurst('ember', renderer.width * 0.5, renderer.height * 0.58, 18);
  renderer.spawnPopup(
    renderer.width * 0.5,
    renderer.height * 0.18,
    `極火モード ×${derivedStats.gokukaSpeedMult.toFixed(2)}!`,
    '#fb923c',
    `${derivedStats.gokukaDurationSec.toFixed(0)}秒間 全穴超加速`,
    1.16
  );
  setTicker('🔥 極火モード発動！炭化燃料が鉄板を赤熱！', 5);

  updateAllUI();
  saveState();
});

// 購入数量トグル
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

// =========================================================================
// スマホ片手用「7層仕込みドロワーUI」＋ 具材ペイント ＋ 最適シナジー ＋ マイメニュー
// =========================================================================
function setPrepDrawerOpen(open) {
  prepDrawerOpen = open;
  dom.prepDrawer.classList.toggle('hidden', !open);
  dom.btnOpenPrep.classList.toggle('active', open);
  presetSaveMode = false;
  dom.btnPresetSaveMode.classList.remove('active');
  renderer.setDrawerState(open, activeLayerTab === 'filling', activeBrushFilling);
  if (open) {
    renderPrepDrawer();
  }
}

dom.btnOpenPrep.addEventListener('click', () => {
  sound.unlock();
  setPrepDrawerOpen(!prepDrawerOpen);
});

dom.btnClosePrep.addEventListener('click', () => {
  setPrepDrawerOpen(false);
});

function renderPrepDrawerHeader() {
  if (activeRecipes.length === 0) {
    dom.activeRecipesStrip.innerHTML = '';
  } else {
    dom.activeRecipesStrip.innerHTML = activeRecipes
      .map((r) => `<span class="recipe-chip">🏷️${r.name} ×${r.priceMult.toFixed(2)}</span>`)
      .join('');
  }
}

function renderResearchButtons() {
  const nextItem = getNextResearchCandidate(unlockedItemsSet, 2, false);
  const cost = getResearchCost(unlockedItemsSet.size);
  if (!nextItem) {
    dom.btnResearchMoney.textContent = '🔬 P1-2全解放済';
    dom.btnResearchMoney.disabled = true;
  } else {
    dom.btnResearchMoney.textContent = `🔬 新食材 ¥${formatYen(cost)}`;
    dom.btnResearchMoney.disabled = state.money < cost;
  }

  const showCharResearch = state.totalBurnt > 0 || state.charStock > 0;
  dom.btnResearchChar.classList.toggle('hidden', !showCharResearch || !nextItem);
  dom.btnResearchChar.disabled = state.charStock < 5 || !nextItem;
}

function renderPresetButtons() {
  dom.btnPresetSaveMode.classList.toggle('active', presetSaveMode);
  dom.btnPresetSaveMode.textContent = presetSaveMode ? '枠を選択' : '保存';
  dom.presetBtns.forEach((btn, idx) => {
    const has = Boolean(state.presets[idx]);
    btn.classList.toggle('has-data', has);
    btn.classList.toggle('save-armed', presetSaveMode);
  });
}

function renderLayerTabs() {
  dom.layerTabs.innerHTML = '';
  for (const layer of LAYER_ORDER) {
    const meta = LAYER_META[layer];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `layer-tab${layer === activeLayerTab ? ' active' : ''}`;
    btn.textContent = `${meta.icon}${meta.label}`;
    btn.addEventListener('click', () => {
      sound.unlock();
      activeLayerTab = layer;
      renderer.setDrawerState(prepDrawerOpen, activeLayerTab === 'filling', activeBrushFilling);
      renderPrepDrawer();
    });
    dom.layerTabs.appendChild(btn);
  }
}

function renderLayerItems() {
  const layer = activeLayerTab;
  const meta = LAYER_META[layer];
  const allLayerItems = ITEMS_BY_LAYER[layer] || [];
  const unlockedLayerItems = allLayerItems.filter((it) => unlockedItemsSet.has(it.id));
  const lockedP12Count = allLayerItems.filter((it) => it.phase <= 2 && !unlockedItemsSet.has(it.id)).length;
  const lockedP34Count = allLayerItems.filter((it) => it.phase >= 3).length;

  const isFillingTab = layer === 'filling';
  dom.paintBanner.classList.toggle('hidden', !isFillingTab);
  if (isFillingTab) {
    const brush = ITEMS_BY_ID[activeBrushFilling] || ITEMS_BY_ID.fil_madako;
    const zoneTxt = HEAT_ZONE_LABELS[brush.stats.bestHeatZone] || '全帯域';
    dom.paintBannerText.textContent = `🎨 筆:${brush.name}（適温:${zoneTxt}）上の鉄板をなぞって塗り分け！`;
  }

  dom.layerItemsGrid.innerHTML = '';

  for (const item of unlockedLayerItems) {
    const btn = document.createElement('button');
    btn.type = 'button';

    let equipped = false;
    if (meta.maxSlots > 1) {
      equipped = Array.isArray(state.loadout[layer]) && state.loadout[layer].includes(item.id);
    } else if (isFillingTab) {
      equipped = activeBrushFilling === item.id;
    } else {
      equipped = state.loadout[layer] === item.id;
    }

    btn.className = `item-chip${
      isFillingTab && equipped ? ' brush-active' : equipped ? ' equipped' : ''
    }`;

    const multStr = item.stats.priceMult !== 1 ? `×${item.stats.priceMult.toFixed(2)}` : '';
    const bonusStr = item.stats.priceBonus > 0 ? `+¥${item.stats.priceBonus}` : '';
    const extraStr = isFillingTab
      ? `適温:${HEAT_ZONE_LABELS[item.stats.bestHeatZone]}`
      : item.stats.cookSpeedMult !== 1
        ? `速度×${item.stats.cookSpeedMult.toFixed(2)}`
        : '';

    btn.innerHTML = `
      <div class="item-chip-head">
        <span class="item-swatch" style="background:${item.visual.color}"></span>
        <span class="item-chip-name">${item.name}</span>
      </div>
      <div class="item-chip-meta">${[bonusStr, multStr, extraStr].filter(Boolean).join(' ') || '標準'}</div>
    `;

    btn.addEventListener('click', () => {
      sound.unlock();
      if (isFillingTab) {
        activeBrushFilling = item.id;
        state.loadout.filling = item.id;
        renderer.setDrawerState(prepDrawerOpen, true, activeBrushFilling);
        sound.playPaint();
        renderLayerItems();
        return;
      }

      if (meta.maxSlots > 1) {
        const list = Array.isArray(state.loadout[layer]) ? [...state.loadout[layer]] : [];
        const idx = list.indexOf(item.id);
        if (idx >= 0) {
          list.splice(idx, 1);
        } else {
          if (list.length >= meta.maxSlots) list.shift();
          list.push(item.id);
        }
        state.loadout[layer] = list;
      } else {
        state.loadout[layer] = item.id;
      }

      sound.playUpgrade();
      recalcAllStats(true);
      renderPrepDrawerHeader();
      renderLayerItems();
      updateAllUI();
      saveState();
    });

    dom.layerItemsGrid.appendChild(btn);
  }

  if (lockedP12Count > 0 || lockedP34Count > 0) {
    const note = document.createElement('div');
    note.className = 'item-locked-note';
    const parts = [];
    if (lockedP12Count > 0) parts.push(`未開発(P1〜2): 残り${lockedP12Count}種`);
    if (lockedP34Count > 0) parts.push(`Phase 3〜4限定: ${lockedP34Count}種ロック中`);
    note.textContent = parts.join(' ／ ');
    dom.layerItemsGrid.appendChild(note);
  }
}

function renderPrepDrawer() {
  renderPrepDrawerHeader();
  renderPresetButtons();
  renderResearchButtons();
  renderLayerTabs();
  renderLayerItems();
}

// 全穴に現在ブラシの具材を一括ペイント
dom.btnPaintAll.addEventListener('click', () => {
  sound.unlock();
  plate.paintAllFillings(activeBrushFilling);
  state.loadout.filling = activeBrushFilling;
  sound.playPaint();
  recalcAllStats(true);
  renderPrepDrawerHeader();
  updateAllUI();
  saveState();
});

// 新食材開発（資金 or 焦げ）
function performResearch(useChar) {
  sound.unlock();
  const cand = getNextResearchCandidate(unlockedItemsSet, 2, useChar);
  if (!cand) return;

  if (useChar) {
    if (state.charStock < 5) return;
    state.charStock -= 5;
  } else {
    const cost = getResearchCost(unlockedItemsSet.size);
    if (state.money < cost) return;
    state.money -= cost;
  }

  unlockedItemsSet.add(cand.id);
  state.unlockedItems = Array.from(unlockedItemsSet);
  activeLayerTab = cand.layer;
  if (cand.layer === 'filling') {
    activeBrushFilling = cand.id;
  }
  renderer.setDrawerState(prepDrawerOpen, activeLayerTab === 'filling', activeBrushFilling);

  sound.playFanfare();
  vibrate([14, 18, 14]);
  setTicker(`【新食材】${LAYER_META[cand.layer].label}「${cand.name}」を開発！`, 6);

  renderPrepDrawer();
  updateAllUI();
  saveState();
}

dom.btnResearchMoney.addEventListener('click', () => performResearch(false));
dom.btnResearchChar.addEventListener('click', () => performResearch(true));

// マイメニュー（プリセット3枠）
dom.btnPresetSaveMode.addEventListener('click', () => {
  sound.unlock();
  presetSaveMode = !presetSaveMode;
  renderPresetButtons();
});

dom.presetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlock();
    const idx = Number(btn.dataset.preset);
    if (presetSaveMode) {
      state.presets[idx] = {
        loadout: {
          ...state.loadout,
          mixin: [...state.loadout.mixin],
          topping: [...state.loadout.topping],
        },
        slotFillings: plate.getSlotFillingIds(),
      };
      presetSaveMode = false;
      sound.playUpgrade();
      setTicker(`マイメニュー ${idx + 1} に現在の仕込みを保存しました`, 4);
      renderPresetButtons();
      saveState();
    } else {
      const preset = state.presets[idx];
      if (!preset) {
        setTicker(`マイメニュー ${idx + 1} は未保存です（「保存」を押して登録）`, 4);
        return;
      }
      state.loadout = {
        ...preset.loadout,
        mixin: [...(preset.loadout.mixin || [])],
        topping: [...(preset.loadout.topping || [])],
      };
      if (Array.isArray(preset.slotFillings)) {
        for (let i = 0; i < plate.slots.length; i++) {
          const fid = preset.slotFillings[i] || state.loadout.filling;
          if (unlockedItemsSet.has(fid)) plate.slots[i].fillingId = fid;
        }
      }
      activeBrushFilling = state.loadout.filling;
      sound.playUpgrade();
      recalcAllStats(true);
      renderPrepDrawer();
      updateAllUI();
      setTicker(`マイメニュー ${idx + 1} を呼び出しました`, 4);
      saveState();
    }
  });
});

// ワンタップ「最適シナジー自動編成」
dom.btnAutoSynergy.addEventListener('click', () => {
  sound.unlock();

  // 1) 解放済み素材で発動可能な最も高倍率の隠れレシピを探す
  const craftable = RECIPES.filter((r) =>
    r.requiredItems.every((id) => unlockedItemsSet.has(id))
  ).sort((a, b) => b.priceMult - a.priceMult);

  const scoreItem = (it) =>
    (it.stats.priceMult || 1) * (1 + (it.stats.priceBonus || 0) / 180) * (it.stats.cookSpeedMult || 1);

  const pickBest = (layer, count = 1, forcedIds = []) => {
    const unlocked = (ITEMS_BY_LAYER[layer] || []).filter((it) => unlockedItemsSet.has(it.id));
    unlocked.sort((a, b) => scoreItem(b) - scoreItem(a));
    const chosen = [];
    for (const fid of forcedIds) {
      if (ITEMS_BY_ID[fid] && ITEMS_BY_ID[fid].layer === layer && !chosen.includes(fid)) {
        chosen.push(fid);
      }
    }
    for (const it of unlocked) {
      if (chosen.length >= count) break;
      if (!chosen.includes(it.id)) chosen.push(it.id);
    }
    return count === 1 ? chosen[0] : chosen.slice(0, count);
  };

  const forced = craftable.length > 0 ? [...craftable[0].requiredItems] : [];
  const forcedFillings = forced.filter((id) => ITEMS_BY_ID[id]?.layer === 'filling');

  state.loadout.batter = pickBest('batter', 1, forced);
  state.loadout.mixin = pickBest('mixin', 3, forced);
  state.loadout.oil = pickBest('oil', 1, forced);
  state.loadout.baseSauce = pickBest('baseSauce', 1, forced);
  state.loadout.extraSauce = pickBest('extraSauce', 1, forced);
  state.loadout.topping = pickBest('topping', 3, forced);

  // 具材: 必須具材を割り当てつつ、24/36穴では熱分布適温ベスト具材を各穴に自動ペイント！
  const unlockedFillings = ITEMS_BY_LAYER.filling.filter(
    (it) => unlockedItemsSet.has(it.id) && it.id !== 'fil_char_dummy'
  );
  unlockedFillings.sort((a, b) => scoreItem(b) - scoreItem(a));

  for (let i = 0; i < plate.slots.length; i++) {
    const slot = plate.slots[i];
    if (i < forcedFillings.length) {
      slot.fillingId = forcedFillings[i];
      slot.paintFlash = 1.0;
      continue;
    }
    if (derivedStats.hasHeatMap) {
      const zoneBest = unlockedFillings.find((it) => it.stats.bestHeatZone === slot.heatZone);
      slot.fillingId = (zoneBest || unlockedFillings[0]).id;
    } else {
      slot.fillingId = (forcedFillings[0] || unlockedFillings[0]?.id || 'fil_madako');
    }
    slot.paintFlash = 1.0;
  }

  state.loadout.filling = plate.slots[0]?.fillingId || 'fil_madako';
  activeBrushFilling = state.loadout.filling;

  sound.playFanfare();
  vibrate([12, 16, 12]);
  recalcAllStats(true);
  renderPrepDrawer();
  updateAllUI();
  setTicker(
    activeRecipes.length > 0
      ? `✨ 最適編成完了！「${activeRecipes[0].name}」発動中！`
      : '✨ 解放済み素材から最適シナジーを自動編成！',
    5
  );
  saveState();
});

// =========================================================================
// 隠れレシピ図鑑モーダル (30種)
// =========================================================================
function renderCodexModal() {
  const permMult = getCodexPermanentMult(discoveredSet.size);
  dom.codexBonusLine.textContent = `発見 ${discoveredSet.size}/${RECIPES.length} ・ 永続ボーナス 全売上 ×${permMult.toFixed(2)}`;

  const cats = [['all', 'すべて'], ...Object.entries(RECIPE_CATEGORIES)];
  dom.codexCatTabs.innerHTML = '';
  for (const [key, label] of cats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `codex-cat-btn${key === activeCodexCategory ? ' active' : ''}`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      activeCodexCategory = key;
      renderCodexModal();
    });
    dom.codexCatTabs.appendChild(btn);
  }

  const activeIds = new Set(activeRecipes.map((r) => r.id));
  const list =
    activeCodexCategory === 'all'
      ? RECIPES
      : RECIPES.filter((r) => r.category === activeCodexCategory);

  dom.codexList.innerHTML = '';
  for (const rec of list) {
    const discovered = discoveredSet.has(rec.id);
    const activeNow = activeIds.has(rec.id);
    const hintOpen = discovered || isRecipeHintUnlocked(rec, unlockedItemsSet);

    const row = document.createElement('div');
    row.className = `codex-row${discovered ? ' discovered' : ''}${activeNow ? ' active-now' : ''}`;

    const reqText = getRecipeRequiredNames(rec, unlockedItemsSet).join(' × ');
    row.innerHTML = `
      <div class="codex-row-head">
        <span class="codex-name">${discovered ? `${activeNow ? '🟢 ' : '🏷️ '}${rec.name}` : '？？？'}</span>
        <span class="codex-mult">${discovered ? `発動時 ×${rec.priceMult.toFixed(2)}` : RECIPE_CATEGORIES[rec.category]}</span>
      </div>
      <div class="codex-hint">${
        discovered
          ? `${reqText}`
          : hintOpen
            ? `💡 ヒント: ${rec.hint}`
            : '条件素材の過半数を開発するとヒント解放'
      }</div>
    `;
    dom.codexList.appendChild(row);
  }
}

dom.btnOpenCodex.addEventListener('click', () => {
  sound.unlock();
  setPrepDrawerOpen(false);
  renderCodexModal();
  dom.codexModal.classList.remove('hidden');
});

dom.btnCloseCodex.addEventListener('click', () => dom.codexModal.classList.add('hidden'));
dom.codexModal.addEventListener('click', (e) => {
  if (e.target === dom.codexModal) dom.codexModal.classList.add('hidden');
});

// =========================================================================
// 3大流派選択モーダル（累計¥500,000解禁）
// =========================================================================
function renderSchoolModal() {
  dom.schoolIntro.textContent = state.school
    ? `現在「${SCHOOLS[state.school].name}」を極めています。専用強化ツリー2種が強化ドックに解放されています！`
    : '累計売上 ¥500,000 達成！極める流派を1つ選ぶと、固有パッシブと専用強化ツリー2種が解放されます。';

  dom.schoolCards.innerHTML = '';
  for (const sc of Object.values(SCHOOLS)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected = state.school === sc.id;
    btn.className = `school-card${isSelected ? ' selected' : ''}`;
    btn.disabled = Boolean(state.school) && !isSelected;
    btn.innerHTML = `
      <div class="school-card-head">
        <span class="school-card-title">${sc.icon} ${sc.name}</span>
        <span class="school-card-tag">${isSelected ? '選択中' : sc.tagline}</span>
      </div>
      <div class="school-card-desc">${sc.desc}</div>
    `;

    btn.addEventListener('click', () => {
      if (state.school) return;
      sound.unlock();
      state.school = sc.id;
      sound.playFanfare();
      vibrate([20, 20, 35]);
      recalcAllStats(false);
      rebuildUpgradeCards();
      updateAllUI();
      renderSchoolModal();
      setTicker(`【流派決定】${sc.name}に入門！専用強化2種が解放！`, 7);
      saveState();
      setTimeout(() => dom.schoolModal.classList.add('hidden'), 450);
    });

    dom.schoolCards.appendChild(btn);
  }
}

dom.btnOpenSchool.addEventListener('click', () => {
  sound.unlock();
  setPrepDrawerOpen(false);
  renderSchoolModal();
  dom.schoolModal.classList.remove('hidden');
});

dom.btnCloseSchool.addEventListener('click', () => dom.schoolModal.classList.add('hidden'));
dom.schoolModal.addEventListener('click', (e) => {
  if (e.target === dom.schoolModal) dom.schoolModal.classList.add('hidden');
});

// =========================================================================
// HUD・ナビ・バフ更新
// =========================================================================
function updateNavBadges() {
  dom.navPrepBadge.textContent = `${unlockedItemsSet.size}/${ITEMS.length}`;
  dom.navCodexBadge.textContent = `${discoveredSet.size}/${RECIPES.length}`;

  const schoolUnlocked = state.totalEarned >= 500000 || Boolean(state.school);
  dom.btnOpenSchool.classList.toggle('hidden', !schoolUnlocked);
  if (schoolUnlocked) {
    dom.navSchoolLabel.textContent = state.school
      ? `${SCHOOLS[state.school].icon} ${SCHOOLS[state.school].shortName}`
      : '🏯 流派選択！';
  }
}

function updateBuffBar() {
  const pills = [];
  if (state.buffs.buzzRemaining > 0) {
    pills.push(
      `<span class="buff-pill buzz">📱 SNSバズ ×4.0 (${state.buffs.buzzRemaining.toFixed(0)}s)</span>`
    );
  }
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
  if (derivedStats.akashiComboEnabled && okawariCombo > 0) {
    const mult = (1 + okawariCombo * 0.08 * derivedStats.akashiComboPower).toFixed(2);
    pills.push(`<span class="buff-pill akashi">🍵 おかわり ${okawariCombo}連 (×${mult})</span>`);
  }
  if (derivedStats.autoPickCount > 0 && state.buffs.buzzRemaining <= 0) {
    pills.push(`<span class="buff-pill autopick">🥢 自動×${derivedStats.autoPickCount}</span>`);
  }

  const html = pills.join('');
  if (dom.buffBar.innerHTML !== html) dom.buffBar.innerHTML = html;
}

function updateHud() {
  dom.moneyValue.textContent = formatYen(state.money);
  dom.moneyValue.classList.toggle('pop', moneyPopTimer > 0);

  const now = performance.now();
  while (recentEarnings.length > 0 && now - recentEarnings[0].t > RATE_WINDOW_MS) {
    recentEarnings.shift();
  }
  let sumMoney = 0;
  let sumPieces = 0;
  for (let i = 0; i < recentEarnings.length; i++) {
    sumMoney += recentEarnings[i].amount;
    sumPieces += recentEarnings[i].pieces;
  }
  const winSec = RATE_WINDOW_MS / 1000;
  const perSec = sumMoney / winSec;
  currentPiecesPerSec = sumPieces / winSec;

  dom.rateValue.textContent = `¥${formatRate(perSec)}/s`;
  const showPps = currentPiecesPerSec >= 3 || derivedStats.parallelLines > 0 || derivedStats.vibeLv > 0;
  dom.ppsValue.classList.toggle('hidden', !showPps);
  if (showPps) {
    dom.ppsValue.textContent = `${currentPiecesPerSec >= 10 ? Math.round(currentPiecesPerSec) : currentPiecesPerSec.toFixed(1)}個/s`;
  }
}

function updateAllUI() {
  rebuildUpgradeCards();
  updateHud();
  updateUpgradeCards();
  updateSpecialActionButtons();
  updateBuffBar();
  updateNavBadges();
  syncBuyModeButtons();
  if (prepDrawerOpen) renderResearchButtons();
}

// =========================================================================
// 設定モーダル（デバッグ資金10倍・セーブ初期化）
// =========================================================================
function syncSettingsModal() {
  dom.btnToggleSound.textContent = state.settings.sound ? 'ON' : 'OFF';
  dom.btnToggleSound.classList.toggle('on', state.settings.sound);
  dom.btnToggleHaptics.textContent = state.settings.haptics ? 'ON' : 'OFF';
  dom.btnToggleHaptics.classList.toggle('on', state.settings.haptics);

  dom.statEarned.textContent = `¥${formatYen(state.totalEarned)}`;
  dom.statCooked.textContent = `${state.totalCooked.toLocaleString()}個`;
  dom.statRecipes.textContent = `${discoveredSet.size} / ${RECIPES.length}`;
  dom.statItems.textContent = `${unlockedItemsSet.size} / ${ITEMS.length}`;
}

dom.btnSettings.addEventListener('click', () => {
  sound.unlock();
  dom.resetConfirmRow.classList.add('hidden');
  syncSettingsModal();
  dom.settingsModal.classList.remove('hidden');
});

dom.btnCloseSettings.addEventListener('click', () => dom.settingsModal.classList.add('hidden'));
dom.settingsModal.addEventListener('click', (e) => {
  if (e.target === dom.settingsModal) dom.settingsModal.classList.add('hidden');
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

dom.btnResetSave.addEventListener('click', () => dom.resetConfirmRow.classList.toggle('hidden'));
dom.btnResetCancel.addEventListener('click', () => dom.resetConfirmRow.classList.add('hidden'));

dom.btnResetConfirm.addEventListener('click', () => {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (_) {}
  const fresh = createDefaultState();
  Object.assign(state, fresh);
  unlockedItemsSet = new Set(state.unlockedItems);
  discoveredSet = new Set();
  recentEarnings.length = 0;
  comboCount = 0;
  okawariCombo = 0;
  streamerActive = false;
  popAggRevenue = 0;
  popAggCount = 0;
  norenQueue.length = 0;
  norenTimer = 0;
  dom.norenCutin.classList.add('hidden');
  renderer.clearTransientEffects();
  setPrepDrawerOpen(false);
  recalcAllStats(false);
  plate.reset(derivedStats.gridCols, derivedStats.gridRows, state.loadout.filling);
  renderer.syncGrid(derivedStats.gridCols, derivedStats.gridRows);
  dom.settingsModal.classList.add('hidden');
  dom.resetConfirmRow.classList.add('hidden');
  setTicker('セーブデータを初期化しました。ゼロから屋台を始めよう！', 5);
  updateAllUI();
  saveState();
});

// タブ非表示時の自動一時停止（自動ピック・振動オート未導入時）
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveState();
    if ((state.upgrades.auto_pick || 0) === 0 && (state.upgrades.vibe_autoturn || 0) === 0) {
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
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

// =========================================================================
// メイン 60fps ゲームループ
// =========================================================================
let lastTimestamp = performance.now();
updateAllUI();

function frame(now) {
  const rawDt = (now - lastTimestamp) / 1000;
  lastTimestamp = now;
  const dt = Math.min(0.1, Math.max(0, rawDt));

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
    if (state.buffs.buzzRemaining > 0) {
      state.buffs.buzzRemaining = Math.max(0, state.buffs.buzzRemaining - dt);
      buffChanged = true;
      danmakuTimer += dt;
      if (danmakuTimer >= 0.65) {
        danmakuTimer = 0;
        spawnDanmakuBurst(1);
      }
    }
    if (buffChanged) recalcAllStats(false);

    // 明石派おかわりコンボ減衰
    if (okawariTimer > 0) {
      okawariTimer = Math.max(0, okawariTimer - dt);
      if (okawariTimer === 0) okawariCombo = 0;
    }

    // ロシアンたこ焼き機：稀に来店する「配信者」スケジュール
    if (derivedStats.hasRussian) {
      if (streamerActive) {
        streamerTimer -= dt;
        if (streamerTimer <= 0 && state.buffs.buzzRemaining <= 0) {
          streamerActive = false;
          streamerCooldown = 16 + Math.random() * 12;
        }
      } else {
        streamerCooldown -= dt * derivedStats.buzzCustomerMult;
        if (streamerCooldown <= 0) {
          streamerActive = true;
          streamerTimer = 16;
          setTicker('📱 配信者が来店！激辛ロシアン玉を引かせれば大バズ！', 5);
        }
      }
      renderer.setStreamerState(streamerActive, streamerTimer, 1200);
    } else {
      renderer.setStreamerState(false, 0, 0);
    }
  }

  // 鉄板・自動千枚通し・振動オート・並列ライン更新
  const plateEvents = plate.update(dt, derivedStats, heatPaused);
  for (let i = 0; i < plateEvents.length; i++) {
    handleSlotEvent(plateEvents[i]);
  }

  // 0.3秒単位 売上ポップアップ合算出力（秒間10個超でも画面スッキリ）
  popAggTimer += dt;
  if (popAggTimer >= AGGREGATE_WINDOW_SEC) {
    popAggTimer = 0;
    if (popAggCount > 0) {
      renderer.spawnPopup(
        popAggLastX,
        popAggLastY,
        `+¥${formatYen(popAggRevenue)}`,
        '#fde047',
        popAggCount > 1 ? `×${popAggCount}個 まとめて提供` : '',
        popAggCount >= 5 ? 1.16 : 1.04
      );
      popAggRevenue = 0;
      popAggCount = 0;
    }
  }

  // 新メニュー開発！赤い和風のれんカットイン制御
  if (norenTimer > 0) {
    norenTimer = Math.max(0, norenTimer - dt);
    if (norenTimer === 0) {
      dom.norenCutin.classList.add('hidden');
    }
  } else if (norenQueue.length > 0) {
    const rec = norenQueue.shift();
    dom.norenRecipeName.textContent = `「${rec.name}」`;
    dom.norenRecipeBonus.textContent = `発動時 ×${rec.priceMult.toFixed(2)} ／ 永続 全売上 ×1.05`;
    dom.norenCutin.classList.remove('hidden');
    norenTimer = 3.2;
  }

  // スワイプ＆描画
  swipeInput.update(dt);
  renderer.update(dt, plate, derivedStats);
  renderer.render(plate, derivedStats, swipeInput.getTrails(), swipeInput.getTrailLifetime());

  if (moneyPopTimer > 0) moneyPopTimer = Math.max(0, moneyPopTimer - dt);
  if (pauseBannerTimer > 0) {
    pauseBannerTimer = Math.max(0, pauseBannerTimer - dt);
    if (pauseBannerTimer === 0) dom.pauseBanner.classList.add('hidden');
  }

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

  uiSyncTimer += dt;
  if (uiSyncTimer >= 0.1) {
    uiSyncTimer = 0;
    updateHud();
    updateUpgradeCards();
    updateSpecialActionButtons();
    updateBuffBar();
    updateNavBadges();
    if (prepDrawerOpen) renderResearchButtons();
  }

  autosaveTimer += dt;
  if (autosaveTimer >= AUTOSAVE_INTERVAL_SEC) {
    autosaveTimer = 0;
    saveState();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
