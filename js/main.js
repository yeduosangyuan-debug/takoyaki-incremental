/**
 * たこ焼き屋インクリメンタル（Step 3: Phase 1〜3 + タコ資源枯渇 + 生態系/工場M&A + オフライン収益）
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
  ECO_UPGRADES,
  UPGRADES_BY_ID,
  hasSchool,
  formatNum,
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
const INITIAL_TAKO_STOCK = 100_000;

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
    version: 3,
    phase: 2,
    phase3Unlocked: false,
    money: 0,
    totalEarned: 0,
    charStock: 0,
    takoStock: INITIAL_TAKO_STOCK,
    totalBurnt: 0,
    totalCooked: 0,
    totalJustFlips: 0,
    maxChain: 0,
    makanaiUnlocked: false,
    buyMode: '1',
    school: null, // null | 'classic' | 'fried' | 'akashi'
    absorbedSchools: [],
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
      eco_ikesu: 0,
      eco_dome: 0,
      eco_wheat_plant: 0,
      eco_char_power: 0,
      ma_first: 0,
      eco_bio100: 0,
      eco_coldchain: 0,
      ma_second: 0,
      eco_orbital_ranch: 0,
      eco_earth_share: 0,
    },
    buffs: {
      makanaiRemaining: 0,
      gokukaRemaining: 0,
      buzzRemaining: 0,
    },
    settings: {
      sound: true,
      haptics: true,
      numberFormat: 'jp', // 'jp' | 'en'
    },
    announced: {
      firstBurn: false,
      tier1000: false,
      tier5000: false,
      tier50000: false,
      tier500000: false,
      tier1T: false,
      furnace: false,
      takoDepleted: false,
    },
    lastSavedAt: Date.now(),
    slots: null,
  };
}

function loadState() {
  const def = createDefaultState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);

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
      version: 3,
      takoStock:
        typeof parsed.takoStock === 'number' && Number.isFinite(parsed.takoStock)
          ? Math.max(0, parsed.takoStock)
          : INITIAL_TAKO_STOCK,
      absorbedSchools: Array.isArray(parsed.absorbedSchools)
        ? parsed.absorbedSchools.filter((s) => Boolean(SCHOOLS[s]))
        : [],
      unlockedItems: Array.from(unlockedSet),
      discoveredRecipes: Array.isArray(parsed.discoveredRecipes)
        ? parsed.discoveredRecipes
        : [],
      loadout,
      presets:
        Array.isArray(parsed.presets) && parsed.presets.length === 3
          ? parsed.presets
          : [null, null, null],
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      buffs: { ...def.buffs, ...(parsed.buffs || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) },
      announced: { ...def.announced, ...(parsed.announced || {}) },
      lastSavedAt: Number(parsed.lastSavedAt) || Date.now(),
    };
  } catch (_) {
    return def;
  }
}

// --- アプリ初期化 ---
const state = loadState();
const sound = new SoundEngine();
sound.setEnabled(state.settings.sound);

function fmt(amount, allowDecimalSmall = false) {
  return formatNum(amount, state.settings.numberFormat || 'jp', allowDecimalSmall);
}

let unlockedItemsSet = new Set(state.unlockedItems);
let discoveredSet = new Set(state.discoveredRecipes);

// UIステート
let prepDrawerOpen = false;
let ecoDrawerOpen = false;
let activeLayerTab = 'batter';
let activeBrushFilling = state.loadout.filling || 'fil_madako';
let presetSaveMode = false;
let activeCodexCategory = 'all';
let pendingMAMode = null; // null | 'ma_first'
let pendingOfflineReport = null;

// 明石派おかわりコンボ
let okawariCombo = 0;
let okawariTimer = 0;

// ロシアン配信者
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

// コンボ＆レート追跡
let comboCount = 0;
let lastComboTime = 0;
const recentEarnings = []; // [{ t, amount, pieces, takoUsed }]
let currentPiecesPerSec = 0;
let currentTakoDemandPerSec = 0;
let charPowerDrainAccum = 0;
let moneyPopTimer = 0;
let heatPaused = false;
let pauseBannerTimer = 0;
let autosaveTimer = 0;
let uiSyncTimer = 0;
let tickerTimer = 0;
let tickerPriorityTimer = 0;
let tickerEmergencyTimer = 0;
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
  takoGaugeBar: document.getElementById('tako-gauge-bar'),
  takoGaugeFill: document.getElementById('tako-gauge-fill'),
  takoGaugeLabel: document.getElementById('tako-gauge-label'),
  takoGaugeNet: document.getElementById('tako-gauge-net'),
  tickerBar: document.getElementById('ticker-bar'),
  tickerTag: document.getElementById('ticker-tag'),
  tickerText: document.getElementById('ticker-text'),
  offlineBanner: document.getElementById('offline-banner'),
  offlineTitle: document.getElementById('offline-title'),
  offlineDetail: document.getElementById('offline-detail'),
  btnClaimOffline: document.getElementById('btn-claim-offline'),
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
  btnOpenEco: document.getElementById('btn-open-eco'),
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
  // Eco / Factory Drawer
  ecoDrawer: document.getElementById('eco-drawer'),
  btnCloseEco: document.getElementById('btn-close-eco'),
  btnSwitchNonTako: document.getElementById('btn-switch-nontako'),
  ecoSupplyVal: document.getElementById('eco-supply-val'),
  ecoDemandVal: document.getElementById('eco-demand-val'),
  ecoNetVal: document.getElementById('eco-net-val'),
  ecoStockVal: document.getElementById('eco-stock-val'),
  ecoUpgradeList: document.getElementById('eco-upgrade-list'),
  // Codex Modal
  codexModal: document.getElementById('codex-modal'),
  codexBonusLine: document.getElementById('codex-bonus-line'),
  codexCatTabs: document.getElementById('codex-cat-tabs'),
  codexList: document.getElementById('codex-list'),
  btnCloseCodex: document.getElementById('btn-close-codex'),
  // School / M&A Modal
  schoolModal: document.getElementById('school-modal'),
  schoolTitle: document.getElementById('school-title'),
  schoolIntro: document.getElementById('school-intro'),
  schoolCards: document.getElementById('school-cards'),
  btnCloseSchool: document.getElementById('btn-close-school'),
  // Settings Modal
  btnSettings: document.getElementById('btn-settings'),
  settingsModal: document.getElementById('settings-modal'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  btnToggleSound: document.getElementById('btn-toggle-sound'),
  btnToggleHaptics: document.getElementById('btn-toggle-haptics'),
  btnToggleNumfmt: document.getElementById('btn-toggle-numfmt'),
  statEarned: document.getElementById('stat-earned'),
  statCooked: document.getElementById('stat-cooked'),
  statRecipes: document.getElementById('stat-recipes'),
  statItems: document.getElementById('stat-items'),
  btnDebug10x: document.getElementById('btn-debug-10x'),
  btnDebugDeplete: document.getElementById('btn-debug-deplete'),
  btnDebugOffline: document.getElementById('btn-debug-offline'),
  btnResetSave: document.getElementById('btn-reset-save'),
  resetConfirmRow: document.getElementById('reset-confirm-row'),
  btnResetCancel: document.getElementById('btn-reset-cancel'),
  btnResetConfirm: document.getElementById('btn-reset-confirm'),
};

const plate = new TakoyakiPlate(6, state.loadout.filling);
let activeRecipes = [];
let derivedStats = null;

function getCurrentResearchMaxPhase() {
  if ((state.upgrades.eco_earth_share || 0) >= 1) return 4;
  if (state.phase3Unlocked) return 3;
  return 2;
}

function recalcAllStats(triggerDiscovery = true) {
  const slotFillings = plate.slots.length > 0 ? plate.getSlotFillingIds() : [state.loadout.filling];
  const evalLoad = evaluateLoadout(state.loadout, slotFillings);
  activeRecipes = matchActiveRecipes(evalLoad.equippedIds);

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

// 初期グリッドとスロット復元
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

// オフライン収益チェック（起動時）
function showOfflineBanner(report) {
  if (!report) return;
  pendingOfflineReport = report;
  const mins = Math.floor(report.elapsedSec / 60);
  const secs = report.elapsedSec % 60;
  const timeStr = mins >= 60 ? `${(mins / 60).toFixed(1)}時間` : mins > 0 ? `${mins}分${secs}秒` : `${secs}秒`;

  dom.offlineTitle.textContent = `おかえり！ ${timeStr}の自動稼働成果`;
  const parts = [`+¥${fmt(report.earnedMoney)}`];
  if (report.totalPieces > 0) parts.push(`${fmt(report.totalPieces)}個`);
  if (report.charDelta > 0) parts.push(`焦げ +${fmt(report.charDelta)}`);
  if (state.phase3Unlocked && report.takoDelta !== 0) {
    parts.push(`タコ ${report.takoDelta > 0 ? '+' : ''}${fmt(report.takoDelta)}`);
  }
  if (report.ranOutOfTako) parts.push('(途中枯渇)');
  dom.offlineDetail.textContent = parts.join(' ・ ');
  dom.offlineBanner.classList.remove('hidden');
}

{
  const elapsedSec = (Date.now() - state.lastSavedAt) / 1000;
  const report = plate.computeOfflineReport(elapsedSec, derivedStats, state.takoStock);
  if (report) showOfflineBanner(report);
}

dom.btnClaimOffline.addEventListener('click', () => {
  sound.unlock();
  if (!pendingOfflineReport) {
    dom.offlineBanner.classList.add('hidden');
    return;
  }
  const rep = pendingOfflineReport;
  pendingOfflineReport = null;
  dom.offlineBanner.classList.add('hidden');

  state.money += rep.earnedMoney;
  state.totalEarned += rep.earnedMoney;
  state.totalCooked += rep.totalPieces;
  state.charStock = Math.max(0, state.charStock + rep.charDelta);
  if (state.phase3Unlocked) {
    state.takoStock = Math.max(0, state.takoStock + rep.takoDelta);
  }
  sound.playFanfare();
  vibrate([15, 20, 25]);
  recalcAllStats(false);
  checkProgressionUnlocks();
  updateAllUI();
  saveState();
});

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
    `+¥${fmt(revenue)}`,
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

function setTicker(message, prioritySec = 0, isEmergency = false) {
  dom.tickerText.textContent = message;
  if (prioritySec > 0) tickerPriorityTimer = prioritySec;
  if (isEmergency) {
    tickerEmergencyTimer = Math.max(prioritySec, 10);
    dom.tickerBar.classList.add('emergency');
    dom.tickerTag.textContent = '緊急速報';
  }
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
    state.lastSavedAt = Date.now();
    state.slots = plate.serialize();
    state.unlockedItems = Array.from(unlockedItemsSet);
    state.discoveredRecipes = Array.from(discoveredSet);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (_) {}
}

function triggerPhase3Crisis() {
  if (state.phase3Unlocked) return;
  state.phase3Unlocked = true;
  state.phase = Math.max(state.phase, 3);
  state.takoStock = INITIAL_TAKO_STOCK;
  recalcAllStats(false);

  sound.playFanfare();
  vibrate([30, 30, 50]);
  setTicker('【緊急】近海のタコ漁獲量が激減、仕入れ値高騰', 14, true);
  renderer.spawnPopup(
    renderer.width * 0.5,
    renderer.height * 0.16,
    '⚠️ Phase 3 突入！',
    '#f87171',
    '海洋タコ在庫＆生態系・工場タブ解禁',
    1.16
  );

  rebuildEcoCards();
  updateAllUI();
  saveState();
}

function consumeOceanTako(amount) {
  if (!state.phase3Unlocked || amount <= 0) return;
  const prev = state.takoStock;
  state.takoStock = Math.max(0, state.takoStock - amount);
  if (prev > 0 && state.takoStock <= 0) {
    recalcAllStats(false);
    if (!state.announced.takoDepleted) {
      state.announced.takoDepleted = true;
      setTicker('【タコ枯渇】売上1/10＆焦げ率UP！非タコ具材へ塗り替えろ！', 12, true);
    }
  }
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

function addRevenue(amount, pieces = 1, isSpicy = false, takoUsed = 0) {
  let finalAmount = amount;

  if (derivedStats.akashiComboEnabled) {
    okawariCombo = Math.min(derivedStats.akashiComboMax, okawariCombo + pieces);
    okawariTimer = 3.8;
    const akashiMult = 1 + okawariCombo * 0.08 * derivedStats.akashiComboPower;
    finalAmount = Math.round(finalAmount * akashiMult);
  }

  state.money += finalAmount;
  state.totalEarned += finalAmount;
  recentEarnings.push({ t: performance.now(), amount: finalAmount, pieces, takoUsed });
  moneyPopTimer = 0.11;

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
    setTicker('【流派解禁】累計¥50万達成！下の「🏯 流派」へ！', 9);
    changed = true;
  }
  if (!state.announced.tier1T && state.totalEarned >= 1_000_000_000_000) {
    state.announced.tier1T = true;
    setTicker('【累計¥1兆】生態系タブに「地球胃袋シェア100%宣言」解禁！', 10);
    changed = true;
  }
  if (changed) {
    rebuildUpgradeCards();
    if (ecoDrawerOpen) rebuildEcoCards();
    updateNavBadges();
  }
}

function handleSlotEvent(evt) {
  if (!evt) return;
  const now = performance.now();

  if (evt.type === 'parallel_serve') {
    state.totalCooked += evt.count;
    if (evt.takoUsed > 0) consumeOceanTako(evt.takoUsed);
    const rev = addRevenue(evt.revenue, evt.count, evt.isSpicy, evt.takoUsed || 0);
    if (derivedStats.laneActive && renderer.viewMode === 'normal' && Math.random() < 0.45) {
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
    if (evt.takoUsed > 0) {
      consumeOceanTako(evt.takoUsed);
      recentEarnings.push({ t: now, amount: 0, pieces: 0, takoUsed: evt.takoUsed });
    }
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
    const rev = addRevenue(evt.revenue, 1, evt.isSpicy, 0);
    if (evt.takoShortage && currentPiecesPerSec <= 10) {
      renderer.spawnPopup(hx, hy - 18, `タコなし +¥${fmt(rev)}`, '#f87171', '売上1/10！非タコへ切替', 0.96);
    } else {
      renderer.spawnTakoyakiFlight(
        evt.slotIndex,
        rev,
        evt.freshness,
        evt.justCount,
        evt.isSpicy,
        derivedStats.laneActive
      );
    }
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

// スワイプ入力
const swipeInput = new SwipeInput(dom.canvas, {
  getHoles: () => renderer.getHoles(),
  onFirstGesture: () => sound.unlock(),
  onHoleTrigger: (slotIndex) => {
    if (ecoDrawerOpen) return; // ミニモニター閲覧時は誤操作防止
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
// 強化ドック（Phase 1〜2 + 流派専用）
// =========================================================================
const cardElements = new Map();

function buyUpgrade(upgradeId) {
  const upg = UPGRADES_BY_ID[upgradeId];
  if (!upg) return false;
  const lv = state.upgrades[upgradeId] || 0;
  const info = getBulkPurchaseInfo(upg, lv, state.money, state.buyMode);
  if (info.maxed || !info.canAfford || info.count <= 0) return false;

  // M&A 買収処理
  if (upgradeId === 'ma_first') {
    if (!state.school) {
      setTicker('先に「🏯 流派」で最初の流派を選択してください！', 5);
      openSchoolModal(null);
      return false;
    }
    openSchoolModal('ma_first');
    return false;
  }

  if (upgradeId === 'ma_second') {
    const remaining = Object.keys(SCHOOLS).filter((id) => !hasSchool(state, id));
    state.money -= info.totalCost;
    state.upgrades.ma_second = 1;
    for (const sid of remaining) {
      if (!state.absorbedSchools.includes(sid)) state.absorbedSchools.push(sid);
    }
    sound.playFanfare();
    vibrate([25, 25, 45]);
    recalcAllStats(false);
    rebuildUpgradeCards();
    rebuildEcoCards();
    updateAllUI();
    setTicker('👑 第2企業買収完了！全3流派統合シナジー ×5.0 発動！', 9);
    saveState();
    return true;
  }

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

  if (upgradeId === 'eco_char_power' && lv === 0) {
    setTicker('⚡ 大規模焦げ火力発電所が稼働！極火モード常時発動！', 7);
  }

  if (upgradeId === 'eco_earth_share') {
    state.phase = 4;
    sound.playFanfare();
    vibrate([30, 30, 60]);
    setTicker('🌏 地球胃袋シェア100%達成！Phase 4 宇宙素材が新食材開発で解禁！', 12);
    renderer.spawnPopup(
      renderer.width * 0.5,
      renderer.height * 0.16,
      '🌏 地球シェア100%！',
      '#fde047',
      '全売上×10 ／ Phase 4 宇宙進出トリガー起動',
      1.2
    );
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
  const numFmt = state.settings.numberFormat || 'jp';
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

    refs.descEl.textContent = upg.getEffectText(lv, numFmt);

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
      refs.costEl.textContent = `¥${fmt(info.totalCost)}`;
      refs.qtyEl.textContent = info.count > 1 ? `+${info.count}` : '';
      refs.el.classList.remove('maxed');
      refs.el.classList.toggle('affordable', info.canAfford);
    }
  }
}

// =========================================================================
// Phase 3: 生態系・工場＆M&A ドロワー（上中部ミニモニター連動）
// =========================================================================
const ecoCardElements = new Map();

function setEcoDrawerOpen(open) {
  ecoDrawerOpen = open;
  if (open && prepDrawerOpen) setPrepDrawerOpen(false);
  dom.ecoDrawer.classList.toggle('hidden', !open);
  dom.btnOpenEco.classList.toggle('active', open);

  if (open) {
    renderer.setViewMode('mini');
    rebuildEcoCards();
    updateEcoDrawer();
  } else if (!prepDrawerOpen) {
    renderer.setViewMode('normal');
  }
}

dom.btnOpenEco.addEventListener('click', () => {
  sound.unlock();
  setEcoDrawerOpen(!ecoDrawerOpen);
});

dom.btnCloseEco.addEventListener('click', () => setEcoDrawerOpen(false));

// タコ枯渇時の「🧀 非タコへ切替」ショートカット（仕込みドロワーの具材タブへ即遷移）
dom.btnSwitchNonTako.addEventListener('click', () => {
  sound.unlock();
  setEcoDrawerOpen(false);
  activeLayerTab = 'filling';
  // 解放済みの非タコ具材があれば自動選択して即塗り分けできるようにする
  const nonTako = ITEMS_BY_LAYER.filling.find(
    (it) => unlockedItemsSet.has(it.id) && (it.stats.takoCost || 0) === 0 && it.id !== 'fil_char_dummy'
  );
  if (nonTako) activeBrushFilling = nonTako.id;
  setPrepDrawerOpen(true);
});

function rebuildEcoCards() {
  const unlockedIds = ECO_UPGRADES.filter((u) => u.isUnlocked(state)).map((u) => u.id);
  if (
    unlockedIds.length === ecoCardElements.size &&
    unlockedIds.every((id) => ecoCardElements.has(id))
  ) {
    return;
  }

  dom.ecoUpgradeList.innerHTML = '';
  ecoCardElements.clear();

  for (const id of unlockedIds) {
    const upg = UPGRADES_BY_ID[id];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `eco-card${upg.isMA || upg.isPhaseTrigger ? ' ma-card' : ''}`;
    card.dataset.upgradeId = id;
    card.innerHTML = `
      <div class="eco-card-left">
        <span class="eco-card-title">${upg.icon} ${upg.name}</span>
        <span class="eco-card-desc"></span>
      </div>
      <div class="eco-card-right">
        <span class="eco-card-lv">Lv.0</span>
        <span class="eco-card-cost">¥0</span>
      </div>
    `;

    card.addEventListener('click', () => {
      sound.unlock();
      buyUpgrade(id);
      updateEcoDrawer();
    });

    dom.ecoUpgradeList.appendChild(card);
    ecoCardElements.set(id, {
      el: card,
      descEl: card.querySelector('.eco-card-desc'),
      lvEl: card.querySelector('.eco-card-lv'),
      costEl: card.querySelector('.eco-card-cost'),
    });
  }

  updateEcoDrawer();
}

function updateEcoDrawer() {
  if (!state.phase3Unlocked) return;
  const numFmt = state.settings.numberFormat || 'jp';
  const supply = derivedStats.takoSupplyPerSec;
  const demand = currentTakoDemandPerSec;
  const net = supply - demand;
  const pct = Math.min(999.9, (state.takoStock / INITIAL_TAKO_STOCK) * 100);

  dom.ecoSupplyVal.textContent = `+${fmt(supply)}/s`;
  dom.ecoDemandVal.textContent = `-${fmt(demand)}/s`;
  dom.ecoNetVal.textContent = `${net >= 0 ? '+' : ''}${fmt(net)}/s`;
  dom.ecoNetVal.classList.toggle('neg', net < 0);
  dom.ecoNetVal.classList.toggle('pos', net > 0);
  dom.ecoStockVal.textContent = `${pct.toFixed(1)}%`;
  dom.ecoStockVal.classList.toggle('neg', state.takoStock <= 0);

  const showNonTakoBtn = state.takoStock < INITIAL_TAKO_STOCK * 0.25 || net < 0;
  dom.btnSwitchNonTako.classList.toggle('hidden', !showNonTakoBtn);

  for (const [id, refs] of ecoCardElements.entries()) {
    const upg = UPGRADES_BY_ID[id];
    const lv = state.upgrades[id] || 0;
    const info = getBulkPurchaseInfo(upg, lv, state.money, upg.maxLevel === 1 ? '1' : state.buyMode);

    refs.descEl.textContent = upg.getEffectText(lv, numFmt);
    refs.lvEl.textContent = upg.maxLevel === 1 ? (lv >= 1 ? '済' : 'M&A') : `Lv.${lv}`;

    if (info.maxed) {
      refs.costEl.textContent = '完了';
      refs.el.classList.add('maxed');
      refs.el.classList.remove('affordable');
    } else {
      refs.costEl.textContent =
        info.count > 1 ? `¥${fmt(info.totalCost)} (+${info.count})` : `¥${fmt(info.totalCost)}`;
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
  dom.charCount.textContent = fmt(state.charStock);

  const showMakanai = state.totalBurnt > 0 || state.makanaiUnlocked || state.charStock > 0;
  const showGokuka = derivedStats.hasFurnace || derivedStats.charPowerActive;

  dom.btnGokuka.classList.toggle('hidden', !showGokuka);
  dom.btnMakanai.classList.toggle('hidden', !showMakanai);
  dom.dockHint.classList.toggle('hidden', showMakanai || showGokuka);

  if (showGokuka) {
    if (derivedStats.charPowerActive) {
      dom.gokukaFill.style.width = '100%';
      dom.btnGokuka.classList.add('active');
      dom.btnGokuka.classList.remove('ready');
      dom.btnGokuka.disabled = true;
      dom.gokukaTitle.textContent = `⚡ 極火常時 ×${derivedStats.gokukaSpeedMult.toFixed(1)}`;
      dom.gokukaMeta.textContent = `焦げ発電所稼働中`;
    } else {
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
  if (!derivedStats.hasFurnace || derivedStats.charPowerActive) return;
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
    if (ecoDrawerOpen) updateEcoDrawer();
    saveState();
  });
}

// =========================================================================
// 7層仕込みドロワーUI
// =========================================================================
function setPrepDrawerOpen(open) {
  prepDrawerOpen = open;
  if (open && ecoDrawerOpen) setEcoDrawerOpen(false);
  dom.prepDrawer.classList.toggle('hidden', !open);
  dom.btnOpenPrep.classList.toggle('active', open);
  presetSaveMode = false;
  dom.btnPresetSaveMode.classList.remove('active');

  if (open) {
    renderer.setViewMode('prep', activeLayerTab === 'filling', activeBrushFilling);
    renderPrepDrawer();
  } else if (!ecoDrawerOpen) {
    renderer.setViewMode('normal');
  }
}

dom.btnOpenPrep.addEventListener('click', () => {
  sound.unlock();
  setPrepDrawerOpen(!prepDrawerOpen);
});

dom.btnClosePrep.addEventListener('click', () => setPrepDrawerOpen(false));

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
  const maxPhase = getCurrentResearchMaxPhase();
  const nextItem = getNextResearchCandidate(unlockedItemsSet, maxPhase, false);
  const cost = getResearchCost(unlockedItemsSet.size);
  if (!nextItem) {
    dom.btnResearchMoney.textContent = `🔬 P1-${maxPhase}全解放済`;
    dom.btnResearchMoney.disabled = true;
  } else {
    dom.btnResearchMoney.textContent = `🔬 新食材 ¥${fmt(cost)}`;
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
      renderer.setViewMode('prep', activeLayerTab === 'filling', activeBrushFilling);
      renderPrepDrawer();
    });
    dom.layerTabs.appendChild(btn);
  }
}

function renderLayerItems() {
  const layer = activeLayerTab;
  const meta = LAYER_META[layer];
  const maxPhase = getCurrentResearchMaxPhase();
  const allLayerItems = ITEMS_BY_LAYER[layer] || [];
  const unlockedLayerItems = allLayerItems.filter((it) => unlockedItemsSet.has(it.id));
  const lockedCurCount = allLayerItems.filter(
    (it) => it.phase <= maxPhase && !unlockedItemsSet.has(it.id)
  ).length;
  const lockedFutureCount = allLayerItems.filter((it) => it.phase > maxPhase).length;

  const isFillingTab = layer === 'filling';
  dom.paintBanner.classList.toggle('hidden', !isFillingTab);
  if (isFillingTab) {
    const brush = ITEMS_BY_ID[activeBrushFilling] || ITEMS_BY_ID.fil_madako;
    const zoneTxt = HEAT_ZONE_LABELS[brush.stats.bestHeatZone] || '全帯域';
    const takoTxt = (brush.stats.takoCost || 0) > 0 ? `タコ消費:${brush.stats.takoCost}` : '非タコ(消費0)';
    dom.paintBannerText.textContent = `🎨 ${brush.name}（${zoneTxt}・${takoTxt}）`;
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
    const bonusStr = item.stats.priceBonus > 0 ? `+¥${fmt(item.stats.priceBonus)}` : '';
    const extraStr = isFillingTab
      ? `${(item.stats.takoCost || 0) > 0 ? `🐙${item.stats.takoCost}` : '非タコ'} ${HEAT_ZONE_LABELS[item.stats.bestHeatZone]}`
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
        renderer.setViewMode('prep', true, activeBrushFilling);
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

  if (lockedCurCount > 0 || lockedFutureCount > 0) {
    const note = document.createElement('div');
    note.className = 'item-locked-note';
    const parts = [];
    if (lockedCurCount > 0) parts.push(`未開発(P1〜${maxPhase}): 残り${lockedCurCount}種`);
    if (lockedFutureCount > 0) parts.push(`次フェーズ限定: ${lockedFutureCount}種ロック中`);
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

function performResearch(useChar) {
  sound.unlock();
  const maxPhase = getCurrentResearchMaxPhase();
  const cand = getNextResearchCandidate(unlockedItemsSet, maxPhase, useChar);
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
  if (cand.layer === 'filling') activeBrushFilling = cand.id;
  renderer.setViewMode('prep', activeLayerTab === 'filling', activeBrushFilling);

  sound.playFanfare();
  vibrate([14, 18, 14]);
  setTicker(`【新食材】${LAYER_META[cand.layer].label}「${cand.name}」を開発！`, 6);

  renderPrepDrawer();
  updateAllUI();
  saveState();
}

dom.btnResearchMoney.addEventListener('click', () => performResearch(false));
dom.btnResearchChar.addEventListener('click', () => performResearch(true));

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

// ワンタップ「最適シナジー自動編成」（タコ枯渇時は自動的に非タコ具材を優先！）
dom.btnAutoSynergy.addEventListener('click', () => {
  sound.unlock();
  const avoidTako = derivedStats.takoDepleted;

  const craftable = RECIPES.filter((r) =>
    r.requiredItems.every((id) => {
      if (!unlockedItemsSet.has(id)) return false;
      if (avoidTako && (ITEMS_BY_ID[id]?.stats.takoCost || 0) > 0) return false;
      return true;
    })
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

  let unlockedFillings = ITEMS_BY_LAYER.filling.filter(
    (it) => unlockedItemsSet.has(it.id) && it.id !== 'fil_char_dummy'
  );
  if (avoidTako) {
    const nonTakoPool = unlockedFillings.filter((it) => (it.stats.takoCost || 0) === 0);
    if (nonTakoPool.length > 0) unlockedFillings = nonTakoPool;
  }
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
      slot.fillingId = forcedFillings[0] || unlockedFillings[0]?.id || 'fil_madako';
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
    avoidTako
      ? '✨ タコ枯渇回避！非タコ最適シナジーへ自動編成！'
      : activeRecipes.length > 0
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
  setEcoDrawerOpen(false);
  renderCodexModal();
  dom.codexModal.classList.remove('hidden');
});

dom.btnCloseCodex.addEventListener('click', () => dom.codexModal.classList.add('hidden'));
dom.codexModal.addEventListener('click', (e) => {
  if (e.target === dom.codexModal) dom.codexModal.classList.add('hidden');
});

// =========================================================================
// 3大流派選択 ＆ M&A流派吸収モーダル
// =========================================================================
function openSchoolModal(maMode = null) {
  pendingMAMode = maMode;
  renderSchoolModal();
  dom.schoolModal.classList.remove('hidden');
}

function renderSchoolModal() {
  const isMA = pendingMAMode === 'ma_first';
  dom.schoolTitle.textContent = isMA ? '🏢 第1企業買収（他流派吸収）' : '🏯 3大流派選択';

  if (isMA) {
    dom.schoolIntro.textContent =
      '¥2.5億（250M）で未選択の他流派を1つ買収・吸収します！独立乗算 ×4.0＋吸収流派の特性＆専用強化2種が解放されます。';
  } else if (state.school) {
    const ownedNames = Object.values(SCHOOLS)
      .filter((s) => hasSchool(state, s.id))
      .map((s) => s.shortName)
      .join('・');
    dom.schoolIntro.textContent = `現在の保有流派：${ownedNames}（専用強化ツリーが強化ドックに解放されています）`;
  } else {
    dom.schoolIntro.textContent =
      '累計売上 ¥50万 達成！極める流派を1つ選ぶと、固有パッシブと専用強化ツリー2種が解放されます。';
  }

  dom.schoolCards.innerHTML = '';
  for (const sc of Object.values(SCHOOLS)) {
    const owned = hasSchool(state, sc.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `school-card${owned ? ' selected' : ''}`;

    if (isMA) {
      btn.disabled = owned;
    } else {
      btn.disabled = Boolean(state.school) && !owned;
    }

    btn.innerHTML = `
      <div class="school-card-head">
        <span class="school-card-title">${sc.icon} ${sc.name}</span>
        <span class="school-card-tag">${owned ? '保有中' : isMA ? '買収対象' : sc.tagline}</span>
      </div>
      <div class="school-card-desc">${sc.desc}</div>
    `;

    btn.addEventListener('click', () => {
      sound.unlock();
      if (isMA) {
        if (owned) return;
        const maCost = UPGRADES_BY_ID.ma_first.c0;
        if (state.money < maCost) return;
        state.money -= maCost;
        state.upgrades.ma_first = 1;
        state.absorbedSchools.push(sc.id);
        pendingMAMode = null;
        sound.playFanfare();
        vibrate([25, 25, 45]);
        recalcAllStats(false);
        rebuildUpgradeCards();
        rebuildEcoCards();
        updateAllUI();
        setTicker(`🏢 企業買収成功！「${sc.name}」吸収＋独立乗算 ×4.0！`, 8);
        saveState();
        dom.schoolModal.classList.add('hidden');
        return;
      }

      if (state.school) return;
      state.school = sc.id;
      sound.playFanfare();
      vibrate([20, 20, 35]);
      recalcAllStats(false);
      rebuildUpgradeCards();
      updateAllUI();
      renderSchoolModal();
      setTicker(`【流派決定】${sc.name}に入門！専用強化2種が解放！`, 7);
      saveState();
      setTimeout(() => dom.schoolModal.classList.add('hidden'), 420);
    });

    dom.schoolCards.appendChild(btn);
  }
}

dom.btnOpenSchool.addEventListener('click', () => {
  sound.unlock();
  setPrepDrawerOpen(false);
  setEcoDrawerOpen(false);
  openSchoolModal(null);
});

dom.btnCloseSchool.addEventListener('click', () => {
  pendingMAMode = null;
  dom.schoolModal.classList.add('hidden');
});
dom.schoolModal.addEventListener('click', (e) => {
  if (e.target === dom.schoolModal) {
    pendingMAMode = null;
    dom.schoolModal.classList.add('hidden');
  }
});

// =========================================================================
// HUD・海洋タコ在庫ゲージ・ナビ・バフ更新
// =========================================================================
function updateTakoGauge() {
  const show = Boolean(state.phase3Unlocked);
  dom.takoGaugeBar.classList.toggle('hidden', !show);
  if (!show) return;

  const pct = (state.takoStock / INITIAL_TAKO_STOCK) * 100;
  const clampedPct = Math.max(0, Math.min(100, pct));
  const net = derivedStats.takoSupplyPerSec - currentTakoDemandPerSec;

  dom.takoGaugeFill.style.width = `${clampedPct}%`;
  dom.takoGaugeBar.classList.toggle('depleted', state.takoStock <= 0);
  dom.takoGaugeBar.classList.toggle('warn', state.takoStock > 0 && pct < 25);

  if (state.takoStock <= 0) {
    dom.takoGaugeLabel.textContent = '🐙 0.0% タコ枯渇！(タコ具材1/10)';
    dom.takoGaugeNet.textContent = '非タコ具材へ切替!';
  } else {
    dom.takoGaugeLabel.textContent = `🐙 海洋タコ ${pct > 100 ? '100%+' : `${pct.toFixed(1)}%`}`;
    dom.takoGaugeNet.textContent = `${fmt(state.takoStock)} (${net >= 0 ? '+' : ''}${fmt(net)}/s)`;
  }

  dom.btnOpenEco.classList.toggle('alert', state.takoStock <= 0 || (pct < 20 && net < 0));
}

function updateNavBadges() {
  dom.navPrepBadge.textContent = `${unlockedItemsSet.size}/${ITEMS.length}`;
  dom.navCodexBadge.textContent = `${discoveredSet.size}/${RECIPES.length}`;

  const schoolUnlocked = state.totalEarned >= 500000 || Boolean(state.school);
  dom.btnOpenSchool.classList.toggle('hidden', !schoolUnlocked);
  if (schoolUnlocked) {
    const ownedCount = (state.school ? 1 : 0) + state.absorbedSchools.length;
    dom.navSchoolLabel.textContent =
      ownedCount >= 3
        ? '👑 3流派統合'
        : state.school
          ? `${SCHOOLS[state.school].icon} ${SCHOOLS[state.school].shortName}${ownedCount > 1 ? '+1' : ''}`
          : '🏯 流派';
  }

  dom.btnOpenEco.classList.toggle('hidden', !state.phase3Unlocked);
}

function updateBuffBar() {
  const hideBar = ecoDrawerOpen || Boolean(pendingOfflineReport);
  dom.buffBar.classList.toggle('hidden', hideBar);
  if (hideBar) return;

  const pills = [];
  if (state.buffs.buzzRemaining > 0) {
    pills.push(
      `<span class="buff-pill buzz">📱 SNSバズ ×4.0 (${state.buffs.buzzRemaining.toFixed(0)}s)</span>`
    );
  }
  if (derivedStats.charPowerActive) {
    pills.push(
      `<span class="buff-pill gokuka">⚡ 極火常時 ×${derivedStats.gokukaSpeedMult.toFixed(1)}</span>`
    );
  } else if (state.buffs.gokukaRemaining > 0) {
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
  if (derivedStats.autoPickCount > 0 && state.buffs.buzzRemaining <= 0 && !derivedStats.charPowerActive) {
    pills.push(`<span class="buff-pill autopick">🥢 自動×${derivedStats.autoPickCount}</span>`);
  }

  const html = pills.join('');
  if (dom.buffBar.innerHTML !== html) dom.buffBar.innerHTML = html;
}

function updateHud() {
  dom.moneyValue.textContent = fmt(state.money);
  dom.moneyValue.classList.toggle('pop', moneyPopTimer > 0);

  const now = performance.now();
  while (recentEarnings.length > 0 && now - recentEarnings[0].t > RATE_WINDOW_MS) {
    recentEarnings.shift();
  }
  let sumMoney = 0;
  let sumPieces = 0;
  let sumTako = 0;
  for (let i = 0; i < recentEarnings.length; i++) {
    sumMoney += recentEarnings[i].amount;
    sumPieces += recentEarnings[i].pieces;
    sumTako += recentEarnings[i].takoUsed || 0;
  }
  const winSec = RATE_WINDOW_MS / 1000;
  const perSec = sumMoney / winSec;
  currentPiecesPerSec = sumPieces / winSec;
  currentTakoDemandPerSec = sumTako / winSec;

  // Phase 3 トリガー：秒間生産100個突破！
  if (!state.phase3Unlocked && currentPiecesPerSec >= 100) {
    triggerPhase3Crisis();
  }

  dom.rateValue.textContent = `¥${fmt(perSec, true)}/s`;
  const showPps =
    currentPiecesPerSec >= 3 ||
    derivedStats.parallelLines > 0 ||
    derivedStats.vibeLv > 0 ||
    state.phase3Unlocked;
  dom.ppsValue.classList.toggle('hidden', !showPps);
  if (showPps) {
    dom.ppsValue.textContent = `${
      currentPiecesPerSec >= 10 ? fmt(currentPiecesPerSec) : currentPiecesPerSec.toFixed(1)
    }個/s`;
  }

  updateTakoGauge();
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
  if (ecoDrawerOpen) updateEcoDrawer();
}

// =========================================================================
// 設定モーダル（数値表記切替・デバッグ機能・セーブ初期化）
// =========================================================================
function syncSettingsModal() {
  dom.btnToggleSound.textContent = state.settings.sound ? 'ON' : 'OFF';
  dom.btnToggleSound.classList.toggle('on', state.settings.sound);
  dom.btnToggleHaptics.textContent = state.settings.haptics ? 'ON' : 'OFF';
  dom.btnToggleHaptics.classList.toggle('on', state.settings.haptics);
  const isEn = state.settings.numberFormat === 'en';
  dom.btnToggleNumfmt.textContent = isEn ? '英語 K/M/B' : '和式 万/億/兆';
  dom.btnToggleNumfmt.classList.toggle('on', !isEn);

  dom.statEarned.textContent = `¥${fmt(state.totalEarned)}`;
  dom.statCooked.textContent = `${fmt(state.totalCooked)}個`;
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

dom.btnToggleNumfmt.addEventListener('click', () => {
  state.settings.numberFormat = state.settings.numberFormat === 'en' ? 'jp' : 'en';
  syncSettingsModal();
  updateAllUI();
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
  setTicker(`【テスト】資金を10倍（¥${fmt(state.money)}）にしました`, 4);
});

dom.btnDebugDeplete.addEventListener('click', () => {
  sound.unlock();
  if (!state.phase3Unlocked) {
    triggerPhase3Crisis();
  }
  state.takoStock = 0;
  recalcAllStats(false);
  setTicker('【テスト】タコ在庫を0%にしました（タコなし焼き発動）', 8, true);
  dom.settingsModal.classList.add('hidden');
  updateAllUI();
  saveState();
});

dom.btnDebugOffline.addEventListener('click', () => {
  sound.unlock();
  const report = plate.computeOfflineReport(600, derivedStats, state.takoStock);
  dom.settingsModal.classList.add('hidden');
  if (report) {
    showOfflineBanner(report);
  } else {
    setTicker('【テスト】自動ピックまたは並列ラインを導入するとオフライン収益が発生します', 5);
  }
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
  pendingOfflineReport = null;
  dom.offlineBanner.classList.add('hidden');
  popAggRevenue = 0;
  popAggCount = 0;
  norenQueue.length = 0;
  norenTimer = 0;
  tickerEmergencyTimer = 0;
  dom.tickerBar.classList.remove('emergency');
  dom.tickerTag.textContent = '屋台便り';
  dom.norenCutin.classList.add('hidden');
  renderer.clearTransientEffects();
  setPrepDrawerOpen(false);
  setEcoDrawerOpen(false);
  recalcAllStats(false);
  plate.reset(derivedStats.gridCols, derivedStats.gridRows, state.loadout.filling);
  renderer.syncGrid(derivedStats.gridCols, derivedStats.gridRows);
  dom.settingsModal.classList.add('hidden');
  dom.resetConfirmRow.classList.add('hidden');
  setTicker('セーブデータを初期化しました。ゼロから屋台を始めよう！', 5);
  updateAllUI();
  saveState();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveState();
    if (
      (state.upgrades.auto_pick || 0) === 0 &&
      (state.upgrades.vibe_autoturn || 0) === 0 &&
      (state.upgrades.parallel_lines || 0) === 0
    ) {
      heatPaused = true;
    }
  } else {
    const awaySec = (Date.now() - state.lastSavedAt) / 1000;
    lastTimestamp = performance.now();
    if (heatPaused) {
      heatPaused = false;
      pauseBannerTimer = 2.6;
      dom.pauseBanner.classList.remove('hidden');
    } else if (awaySec >= 10) {
      const report = plate.computeOfflineReport(awaySec, derivedStats, state.takoStock);
      if (report) showOfflineBanner(report);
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

    // Phase 3: タコ養殖・牧場からの自動供給
    if (state.phase3Unlocked && derivedStats.takoSupplyPerSec > 0) {
      const wasEmpty = state.takoStock <= 0;
      state.takoStock += derivedStats.takoSupplyPerSec * dt;
      if (wasEmpty && state.takoStock > 0) {
        buffChanged = true;
      }
    }

    // Phase 3: 大規模焦げ火力発電所（焦げを緩やかに自動消費し極火を常時稼働）
    if (derivedStats.charPowerActive && state.charStock > 0) {
      charPowerDrainAccum += dt * 0.5;
      if (charPowerDrainAccum >= 1) {
        const drain = Math.floor(charPowerDrainAccum);
        charPowerDrainAccum -= drain;
        state.charStock = Math.max(0, state.charStock - drain);
      }
    }

    if (buffChanged) recalcAllStats(false);

    if (okawariTimer > 0) {
      okawariTimer = Math.max(0, okawariTimer - dt);
      if (okawariTimer === 0) okawariCombo = 0;
    }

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

  // 鉄板＆工場ライン更新
  const plateEvents = plate.update(dt, derivedStats, heatPaused);
  for (let i = 0; i < plateEvents.length; i++) {
    handleSlotEvent(plateEvents[i]);
  }

  // 0.3秒単位 売上ポップアップ合算出力
  popAggTimer += dt;
  if (popAggTimer >= AGGREGATE_WINDOW_SEC) {
    popAggTimer = 0;
    if (popAggCount > 0) {
      renderer.spawnPopup(
        popAggLastX,
        popAggLastY,
        `+¥${fmt(popAggRevenue)}`,
        derivedStats.takoDepleted ? '#fca5a5' : '#fde047',
        popAggCount > 1 ? `×${fmt(popAggCount)}個 まとめて提供` : '',
        popAggCount >= 5 ? 1.16 : 1.04
      );
      popAggRevenue = 0;
      popAggCount = 0;
    }
  }

  // のれんカットイン
  if (norenTimer > 0) {
    norenTimer = Math.max(0, norenTimer - dt);
    if (norenTimer === 0) dom.norenCutin.classList.add('hidden');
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

  if (tickerEmergencyTimer > 0) {
    tickerEmergencyTimer = Math.max(0, tickerEmergencyTimer - dt);
    if (tickerEmergencyTimer === 0 && !derivedStats.takoDepleted) {
      dom.tickerBar.classList.remove('emergency');
      dom.tickerTag.textContent = '屋台便り';
    }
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
    if (ecoDrawerOpen) updateEcoDrawer();
  }

  autosaveTimer += dt;
  if (autosaveTimer >= AUTOSAVE_INTERVAL_SEC) {
    autosaveTimer = 0;
    saveState();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
