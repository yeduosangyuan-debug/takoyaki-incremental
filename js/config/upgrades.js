/**
 * Phase 1 アップグレード定義・コスト計算式・マイルストーン倍率
 * コスト式: floor(C0 * r^n)
 * マイルストーン: Lv10 / Lv25 / Lv50 で効果×2倍（累乗）
 */

export const MILESTONE_LEVELS = [10, 25, 50];

/**
 * マイルストーン倍率 (Lv10→×2, Lv25→×4, Lv50→×8)
 */
export function getMilestoneMultiplier(level) {
  let mult = 1;
  for (const m of MILESTONE_LEVELS) {
    if (level >= m) mult *= 2;
  }
  return mult;
}

/**
 * 次のマイルストーンレベルを返す (到達済みなら null)
 */
export function getNextMilestone(level) {
  for (const m of MILESTONE_LEVELS) {
    if (level < m) return m;
  }
  return null;
}

export const UPGRADES = [
  {
    id: 'gas_heat',
    name: 'ガス火力調整',
    icon: '🔥',
    c0: 120,
    r: 1.20,
    maxLevel: Infinity,
    hasMilestones: true,
    currency: 'money',
    isUnlocked: () => true,
    getEffectText: (lv) => {
      const m = getMilestoneMultiplier(lv);
      const pct = Math.round(lv * 15 * m);
      return `焼き速度 +15%/Lv (現在 +${pct}%)`;
    },
  },
  {
    id: 'batter_dashi',
    name: '生地と出汁の配合',
    icon: '🥣',
    c0: 180,
    r: 1.22,
    maxLevel: Infinity,
    hasMilestones: true,
    currency: 'money',
    isUnlocked: () => true,
    getEffectText: (lv) => {
      const m = getMilestoneMultiplier(lv);
      const bonus = lv * 10 * m;
      return `基本単価 +¥10/Lv (現在 +¥${bonus})`;
    },
  },
  {
    id: 'heat_coating',
    name: '保温鉄板コーティング',
    icon: '✨',
    c0: 350,
    r: 1.25,
    maxLevel: Infinity,
    hasMilestones: true,
    currency: 'money',
    isUnlocked: (state) => state.totalEarned >= 1000 || (state.upgrades.heat_coating || 0) > 0,
    getEffectText: (lv) => {
      const m = getMilestoneMultiplier(lv);
      const pct = Math.round(lv * 20 * m);
      return `熱々持続 +20%/Lv (現在 +${pct}%)`;
    },
  },
  {
    id: 'expand_12',
    name: '鉄板拡張：12穴',
    icon: '🍳',
    c0: 3000,
    r: 1.0,
    maxLevel: 1,
    hasMilestones: false,
    currency: 'money',
    isUnlocked: (state) => state.totalEarned >= 5000 || (state.upgrades.expand_12 || 0) > 0,
    getEffectText: (lv) => (lv >= 1 ? '4×3の12穴鉄板へ拡張済み' : '鉄板を 3×2 → 4×3 へ拡張'),
  },
  {
    id: 'auto_pick',
    name: '自動千枚通し',
    icon: '🥢',
    c0: 4500,
    r: 1.95,
    maxLevel: 6,
    hasMilestones: false,
    currency: 'money',
    isUnlocked: (state) => state.totalEarned >= 5000 || (state.upgrades.auto_pick || 0) > 0,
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
    currency: 'money',
    isUnlocked: (state) => state.totalEarned >= 5000 || (state.upgrades.char_furnace || 0) > 0,
    getEffectText: (lv) =>
      lv >= 1 ? '焦げ10個で極火モード発動可能' : '焦げ10個で12秒「極火×2.0」解放',
  },
  {
    id: 'furnace_insulation',
    name: '炉の断熱強化',
    icon: '🧱',
    c0: 2800,
    r: 1.35,
    maxLevel: Infinity,
    hasMilestones: true,
    currency: 'money',
    isUnlocked: (state) => (state.upgrades.char_furnace || 0) >= 1,
    getEffectText: (lv) => {
      const m = getMilestoneMultiplier(lv);
      const multBonus = (lv * 0.25 * m).toFixed(2);
      const durBonus = Math.round(lv * 2 * m);
      return `極火 +${multBonus}倍 / +${durBonus}秒`;
    },
  },
];

export const UPGRADES_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/**
 * 単発購入コスト floor(C0 * r^n)
 */
export function getSingleCost(upgrade, currentLevel) {
  if (currentLevel >= upgrade.maxLevel) return Infinity;
  return Math.floor(upgrade.c0 * Math.pow(upgrade.r, currentLevel));
}

/**
 * 購入モード ('1' | '10' | 'max') に応じた購入数と合計コストを計算
 */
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
 * ゲーム内派生パラメータ一括算出
 */
export function computeDerivedStats(state, loadoutBonus = { priceBonus: 0, priceMult: 1, cookSpeedMult: 1 }) {
  const u = state.upgrades;
  const gasLv = u.gas_heat || 0;
  const batterLv = u.batter_dashi || 0;
  const coatingLv = u.heat_coating || 0;
  const insulLv = u.furnace_insulation || 0;
  const autoPickCount = u.auto_pick || 0;
  const isExpanded = (u.expand_12 || 0) >= 1;
  const hasFurnace = (u.char_furnace || 0) >= 1;

  // ガス火力調整: +15%/Lv * マイルストーン倍率
  const gasBonus = gasLv * 0.15 * getMilestoneMultiplier(gasLv);
  const baseCookSpeed = (1 + gasBonus) * (loadoutBonus.cookSpeedMult || 1);

  // 生地と出汁の配合: 基本¥50 + ¥10/Lv * マイルストーン倍率
  const basePrice =
    (50 + batterLv * 10 * getMilestoneMultiplier(batterLv) + (loadoutBonus.priceBonus || 0)) *
    (loadoutBonus.priceMult || 1);

  // 保温鉄板コーティング: 鮮度減衰時間（基本12秒）+20%/Lv * マイルストーン倍率
  const freshnessDecaySec = 12 * (1 + coatingLv * 0.2 * getMilestoneMultiplier(coatingLv));

  // 炭化炉（極火モード）: 基本2.0倍・12秒、断熱強化で+0.25/Lv・+2秒/Lv（マイルストーン対象）
  const insulMult = getMilestoneMultiplier(insulLv);
  const gokukaSpeedMult = 2.0 + insulLv * 0.25 * insulMult;
  const gokukaDurationSec = 12 + insulLv * 2 * insulMult;

  // アクティブバフ倍率
  const gokukaActive = state.buffs.gokukaRemaining > 0;
  const makanaiActive = state.buffs.makanaiRemaining > 0;
  const activeSpeedMult =
    baseCookSpeed *
    (gokukaActive ? gokukaSpeedMult : 1) *
    (makanaiActive ? 1.4 : 1);

  return {
    basePrice,
    baseCookSpeed,
    activeSpeedMult,
    freshnessDecaySec,
    gokukaSpeedMult,
    gokukaDurationSec,
    gokukaActive,
    makanaiActive,
    autoPickCount,
    gridCols: isExpanded ? 4 : 3,
    gridRows: isExpanded ? 3 : 2,
    holeCount: isExpanded ? 12 : 6,
    hasFurnace,
  };
}
