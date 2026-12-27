/**
 * Phase 1 + Phase 2 アップグレード定義・3大流派・派生ステータス算出
 * コスト式: floor(C0 * r^n)
 * マイルストーン: Lv10 / Lv25 / Lv50 で効果×2倍（累乗）
 */

export const MILESTONE_LEVELS = [10, 25, 50];

export function getMilestoneMultiplier(level) {
  let mult = 1;
  for (const m of MILESTONE_LEVELS) {
    if (level >= m) mult *= 2;
  }
  return mult;
}

export function getNextMilestone(level) {
  for (const m of MILESTONE_LEVELS) {
    if (level < m) return m;
  }
  return null;
}

/**
 * 3大流派定義（累計¥500,000で解禁）
 */
export const SCHOOLS = {
  classic: {
    id: 'classic',
    name: '王道・外カリ中トロ派',
    shortName: '王道派',
    icon: '🔥',
    tagline: '焼き品質 ×2.0',
    desc: '基本焼き品質が常時2倍。特注銅板と熟成ソースで一粒の単価を極限まで高める王道ルート。',
    color: '#f59e0b',
  },
  fried: {
    id: 'fried',
    name: '揚げ焼き・背徳派',
    shortName: '背徳派',
    icon: '🍤',
    tagline: '焼き速度 ×1.5・単価 ×1.35',
    desc: '高温油で爆速焼き上げ＋単価増強。背徳ラードと高温油槽で怒涛の回転率を叩き出す。',
    color: '#ef4444',
  },
  akashi: {
    id: 'akashi',
    name: '明石焼き・出汁派',
    shortName: '明石派',
    icon: '🍵',
    tagline: '1客の連続おかわりコンボ解禁',
    desc: '提供ごとに「おかわりコンボ」が積み上がり売上倍率が急上昇。出汁とふわとろ技術で常連を虜にする。',
    color: '#34d399',
  },
};

export const UPGRADES = [
  // =========================================================================
  // Phase 1 アップグレード (Step 1維持)
  // =========================================================================
  {
    id: 'gas_heat',
    name: 'ガス火力調整',
    icon: '🔥',
    c0: 120,
    r: 1.20,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: () => true,
    getEffectText: (lv) => `焼き速度 +15%/Lv (現在 +${Math.round(lv * 15 * getMilestoneMultiplier(lv))}%)`,
  },
  {
    id: 'batter_dashi',
    name: '生地と出汁の配合',
    icon: '🥣',
    c0: 180,
    r: 1.22,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: () => true,
    getEffectText: (lv) => `基本単価 +¥10/Lv (現在 +¥${(lv * 10 * getMilestoneMultiplier(lv)).toLocaleString()})`,
  },
  {
    id: 'heat_coating',
    name: '保温鉄板コーティング',
    icon: '✨',
    c0: 350,
    r: 1.25,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => s.totalEarned >= 1000 || (s.upgrades.heat_coating || 0) > 0,
    getEffectText: (lv) => `熱々持続 +20%/Lv (現在 +${Math.round(lv * 20 * getMilestoneMultiplier(lv))}%)`,
  },
  {
    id: 'expand_12',
    name: '鉄板拡張：12穴',
    icon: '🍳',
    c0: 3000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) => s.totalEarned >= 5000 || (s.upgrades.expand_12 || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '4×3（12穴）拡張済み' : '鉄板を 3×2 → 4×3 へ拡張'),
  },
  {
    id: 'auto_pick',
    name: '自動千枚通し',
    icon: '🥢',
    c0: 4500,
    r: 1.95,
    maxLevel: 6,
    hasMilestones: false,
    isUnlocked: (s) => s.totalEarned >= 5000 || (s.upgrades.auto_pick || 0) > 0,
    getEffectText: (lv) => `1.2秒毎に自動返し・回収 (${lv}/6基)`,
  },
  {
    id: 'char_furnace',
    name: '炭化燃料炉',
    icon: '🌋',
    c0: 5000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) => s.totalEarned >= 5000 || (s.upgrades.char_furnace || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '焦げ10個で極火モード発動可能' : '焦げ10個で12秒「極火×2.0」'),
  },
  {
    id: 'furnace_insulation',
    name: '炉の断熱強化',
    icon: '🧱',
    c0: 2800,
    r: 1.35,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => (s.upgrades.char_furnace || 0) >= 1,
    getEffectText: (lv) => {
      const m = getMilestoneMultiplier(lv);
      return `極火 +${(lv * 0.25 * m).toFixed(2)}倍 / +${Math.round(lv * 2 * m)}秒`;
    },
  },

  // =========================================================================
  // Phase 2: 舟皿・トッピングレーン（累計¥50,000〜）
  // =========================================================================
  {
    id: 'lane_sauce',
    name: 'ソース自動塗付',
    icon: '🍶',
    c0: 50000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) => s.totalEarned >= 50000 || (s.upgrades.lane_sauce || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '舟皿レーンでソース自動塗付 (×1.30)' : '舟皿レーン解禁・売上 ×1.30'),
  },
  {
    id: 'expand_24',
    name: '鉄板拡張：24穴',
    icon: '🔥',
    c0: 120000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) =>
      ((s.upgrades.expand_12 || 0) >= 1 && s.totalEarned >= 50000) || (s.upgrades.expand_24 || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '6×4（24穴）＋熱分布マップ稼働中' : '6×4へ拡張＋熱分布ヒートマップ解放'),
  },
  {
    id: 'lane_mayo',
    name: '自動マヨビーム砲',
    icon: '🧴',
    c0: 120000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) => (s.upgrades.lane_sauce || 0) >= 1 || (s.upgrades.lane_mayo || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? 'マヨビーム稼働 (×1.40＆詰まり解消)' : 'レーン売上 ×1.40＆搬送詰まり解消'),
  },
  {
    id: 'russian_machine',
    name: 'ロシアンたこ焼き機',
    icon: '🌶️',
    c0: 180000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) => s.totalEarned >= 80000 || (s.upgrades.russian_machine || 0) > 0,
    getEffectText: (lv) =>
      lv >= 1
        ? '5%激辛混入→配信者が引くと60秒バズ×4!'
        : '5%激辛混入＆配信者バズ(×4.0)解禁',
  },
  {
    id: 'parallel_lines',
    name: '並列鉄板ライン',
    icon: '🏪',
    c0: 250000,
    r: 2.10,
    maxLevel: Infinity,
    hasMilestones: false,
    isUnlocked: (s) => s.totalEarned >= 120000 || (s.upgrades.parallel_lines || 0) > 0,
    getEffectText: (lv) => `店舗拡張: バックヤード並列鉄板 +${lv}台 (生産×${(1 + lv * 0.85).toFixed(2)})`,
  },
  {
    id: 'lane_aonori',
    name: '青のりスプリンクラー',
    icon: '🌿',
    c0: 260000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) => (s.upgrades.lane_mayo || 0) >= 1 || (s.upgrades.lane_aonori || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '青のり散布稼働 (×1.20)' : 'レーン売上 ×1.20'),
  },
  {
    id: 'vibe_autoturn',
    name: '高速振動オートターン',
    icon: '⚡',
    c0: 320000,
    r: 1.75,
    maxLevel: 10,
    hasMilestones: false,
    isUnlocked: (s) => s.totalEarned >= 180000 || (s.upgrades.vibe_autoturn || 0) > 0,
    getEffectText: (lv) =>
      lv >= 1
        ? `自動投入＆超高速返し (${lv}/10・速度×${(1 + lv * 0.65).toFixed(2)})`
        : '自動生地投入＋振動オート返し解禁',
  },
  {
    id: 'lane_katsuo',
    name: '鰹節ブロワー',
    icon: '🌬️',
    c0: 550000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) => (s.upgrades.lane_aonori || 0) >= 1 || (s.upgrades.lane_katsuo || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '踊る鰹節ブロワー稼働 (×1.50)' : 'レーン売上 ×1.50＆熱々で鰹節が踊る'),
  },
  {
    id: 'expand_36',
    name: '鉄板拡張：36穴',
    icon: '🌋',
    c0: 800000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    isUnlocked: (s) =>
      ((s.upgrades.expand_24 || 0) >= 1 && s.totalEarned >= 300000) || (s.upgrades.expand_36 || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '6×6（36穴）プロ仕様鉄板稼働中' : '6×6の36穴プロ仕様鉄板へ拡張'),
  },

  // =========================================================================
  // 3大流派 専用強化ツリー（各2種）
  // =========================================================================
  {
    id: 'school_classic_copper',
    name: '特注銅板換装',
    icon: '🥉',
    c0: 600000,
    r: 1.55,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => s.school === 'classic',
    getEffectText: (lv) => `【王道】焼き品質 +30%/Lv (現在 +${Math.round(lv * 30 * getMilestoneMultiplier(lv))}%)`,
  },
  {
    id: 'school_classic_sauce',
    name: '芳醇ソース熟成',
    icon: '🍷',
    c0: 750000,
    r: 1.60,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => s.school === 'classic',
    getEffectText: (lv) => `【王道】タレ＆レシピ倍率 +25%/Lv (+${Math.round(lv * 25 * getMilestoneMultiplier(lv))}%)`,
  },
  {
    id: 'school_fried_lard',
    name: '背徳ラード投入',
    icon: '🥓',
    c0: 600000,
    r: 1.55,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => s.school === 'fried',
    getEffectText: (lv) => `【背徳】単価倍率 +30%/Lv (現在 +${Math.round(lv * 30 * getMilestoneMultiplier(lv))}%)`,
  },
  {
    id: 'school_fried_fryer',
    name: 'カリカリ高温油槽',
    icon: '🍟',
    c0: 750000,
    r: 1.60,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => s.school === 'fried',
    getEffectText: (lv) => `【背徳】焼き速度 +25%/Lv (現在 +${Math.round(lv * 25 * getMilestoneMultiplier(lv))}%)`,
  },
  {
    id: 'school_akashi_dashi',
    name: '一番出汁ブレンド',
    icon: '🍵',
    c0: 600000,
    r: 1.55,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => s.school === 'akashi',
    getEffectText: (lv) => `【明石】おかわりコンボ倍率 +25%/Lv (+${Math.round(lv * 25 * getMilestoneMultiplier(lv))}%)`,
  },
  {
    id: 'school_akashi_fluffy',
    name: 'とろふわ生地技術',
    icon: '☁️',
    c0: 750000,
    r: 1.60,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => s.school === 'akashi',
    getEffectText: (lv) => `【明石】熱々品質＆コンボ上限 +30%/Lv (+${Math.round(lv * 30 * getMilestoneMultiplier(lv))}%)`,
  },
];

export const UPGRADES_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

export function getSingleCost(upgrade, currentLevel) {
  if (currentLevel >= upgrade.maxLevel) return Infinity;
  return Math.floor(upgrade.c0 * Math.pow(upgrade.r, currentLevel));
}

export function getBulkPurchaseInfo(upgrade, currentLevel, money, mode = '1') {
  const remaining = upgrade.maxLevel - currentLevel;
  if (remaining <= 0) {
    return { count: 0, totalCost: Infinity, canAfford: false, maxed: true };
  }

  if (mode === 'max') {
    let count = 0;
    let totalCost = 0;
    const cap = Math.min(remaining, 100);
    while (count < cap) {
      const nextCost = getSingleCost(upgrade, currentLevel + count);
      if (totalCost + nextCost <= money) {
        totalCost += nextCost;
        count++;
      } else {
        break;
      }
    }
    if (count === 0) {
      const singleCost = getSingleCost(upgrade, currentLevel);
      return { count: 1, totalCost: singleCost, canAfford: false, maxed: false };
    }
    return { count, totalCost, canAfford: true, maxed: false };
  }

  const targetCount = Math.min(remaining, mode === '10' ? 10 : 1);
  let totalCost = 0;
  for (let i = 0; i < targetCount; i++) {
    totalCost += getSingleCost(upgrade, currentLevel + i);
  }
  return {
    count: targetCount,
    totalCost,
    canAfford: money >= totalCost,
    maxed: false,
  };
}

/**
 * ゲーム全体の派生パラメータ一括算出
 */
export function computeDerivedStats(state, loadoutBonus, recipeBonus) {
  const u = state.upgrades;
  const gasLv = u.gas_heat || 0;
  const batterLv = u.batter_dashi || 0;
  const coatingLv = u.heat_coating || 0;
  const insulLv = u.furnace_insulation || 0;
  const autoPickCount = u.auto_pick || 0;
  const vibeLv = u.vibe_autoturn || 0;
  const parallelLines = u.parallel_lines || 0;

  // グリッドサイズ: 6 -> 12 -> 24 -> 36
  let gridCols = 3;
  let gridRows = 2;
  if ((u.expand_36 || 0) >= 1) {
    gridCols = 6;
    gridRows = 6;
  } else if ((u.expand_24 || 0) >= 1) {
    gridCols = 6;
    gridRows = 4;
  } else if ((u.expand_12 || 0) >= 1) {
    gridCols = 4;
    gridRows = 3;
  }
  const holeCount = gridCols * gridRows;
  const hasHeatMap = holeCount >= 24;

  // 3大流派補正
  let schoolQualityMult = 1.0;
  let schoolSpeedMult = 1.0;
  let schoolPriceMult = 1.0;
  let schoolRecipeBoost = 1.0;
  let akashiComboEnabled = false;
  let akashiComboPower = 1.0;
  let akashiComboMax = 20;

  if (state.school === 'classic') {
    const cLv = u.school_classic_copper || 0;
    const sLv = u.school_classic_sauce || 0;
    schoolQualityMult = 2.0 * (1 + cLv * 0.3 * getMilestoneMultiplier(cLv));
    schoolRecipeBoost = 1 + sLv * 0.25 * getMilestoneMultiplier(sLv);
  } else if (state.school === 'fried') {
    const lLv = u.school_fried_lard || 0;
    const fLv = u.school_fried_fryer || 0;
    schoolSpeedMult = 1.5 * (1 + fLv * 0.25 * getMilestoneMultiplier(fLv));
    schoolPriceMult = 1.35 * (1 + lLv * 0.3 * getMilestoneMultiplier(lLv));
  } else if (state.school === 'akashi') {
    const dLv = u.school_akashi_dashi || 0;
    const flLv = u.school_akashi_fluffy || 0;
    akashiComboEnabled = true;
    akashiComboPower = 1 + dLv * 0.25 * getMilestoneMultiplier(dLv);
    schoolQualityMult = 1 + flLv * 0.2 * getMilestoneMultiplier(flLv);
    akashiComboMax = Math.round(20 * (1 + flLv * 0.3 * getMilestoneMultiplier(flLv)));
  }

  // 舟皿トッピングレーン倍率
  const hasLaneSauce = (u.lane_sauce || 0) >= 1;
  const hasLaneMayo = (u.lane_mayo || 0) >= 1;
  const hasLaneAonori = (u.lane_aonori || 0) >= 1;
  const hasLaneKatsuo = (u.lane_katsuo || 0) >= 1;
  const laneMult =
    (hasLaneSauce ? 1.3 : 1.0) *
    (hasLaneMayo ? 1.4 : 1.0) *
    (hasLaneAonori ? 1.2 : 1.0) *
    (hasLaneKatsuo ? 1.5 : 1.0);

  // ガス火力調整: +15%/Lv * マイルストーン
  const gasBonus = gasLv * 0.15 * getMilestoneMultiplier(gasLv);
  const baseCookSpeed =
    (1 + gasBonus) *
    (loadoutBonus.cookSpeedMult || 1) *
    schoolSpeedMult *
    (1 + vibeLv * 0.22);

  // 生地と出汁の配合 + 7層ロードアウト + レシピ + 永続図鑑 + レーン + 流派
  const recipeMult =
    (recipeBonus.activeMult || 1) *
    (recipeBonus.codexMult || 1) *
    schoolRecipeBoost;

  const basePrice =
    (50 + batterLv * 10 * getMilestoneMultiplier(batterLv) + (loadoutBonus.priceBonus || 0)) *
    (loadoutBonus.priceMult || 1) *
    schoolPriceMult *
    schoolQualityMult *
    laneMult *
    recipeMult;

  // 保温鉄板コーティング: 鮮度減衰時間
  const freshnessDecaySec =
    12 *
    (1 + coatingLv * 0.2 * getMilestoneMultiplier(coatingLv)) *
    (loadoutBonus.freshnessMult || 1);

  // 炭化炉（極火モード）
  const hasFurnace = (u.char_furnace || 0) >= 1;
  const insulMult = getMilestoneMultiplier(insulLv);
  const gokukaSpeedMult = 2.0 + insulLv * 0.25 * insulMult;
  const gokukaDurationSec = 12 + insulLv * 2 * insulMult;

  // アクティブバフ
  const gokukaActive = state.buffs.gokukaRemaining > 0;
  const makanaiActive = state.buffs.makanaiRemaining > 0;
  const buzzActive = state.buffs.buzzRemaining > 0;

  const activeSpeedMult =
    baseCookSpeed *
    (gokukaActive ? gokukaSpeedMult : 1) *
    (makanaiActive ? 1.4 : 1) *
    (buzzActive ? 1.5 : 1);

  const buzzPriceMult = buzzActive ? 4.0 : 1.0;
  const buzzCustomerMult = buzzActive ? 3.0 : 1.0;

  return {
    basePrice,
    baseCookSpeed,
    activeSpeedMult,
    freshnessDecaySec,
    gokukaSpeedMult,
    gokukaDurationSec,
    gokukaActive,
    makanaiActive,
    buzzActive,
    buzzPriceMult,
    buzzCustomerMult,
    autoPickCount,
    vibeLv,
    parallelLines,
    gridCols,
    gridRows,
    holeCount,
    hasHeatMap,
    hasFurnace,
    hasRussian: (u.russian_machine || 0) >= 1,
    hasLaneSauce,
    hasLaneMayo,
    hasLaneAonori,
    hasLaneKatsuo,
    laneActive: hasLaneSauce,
    laneMult,
    school: state.school,
    akashiComboEnabled,
    akashiComboPower,
    akashiComboMax,
  };
}
