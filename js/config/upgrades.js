/**
 * Phase 1〜3 アップグレード定義・3大流派（買収統合対応）・生態系/工場M&A・数値フォーマット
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
 * 巨大数値フォーマット（日本式: 万/億/兆/京 / 英語式: K/M/B/T/Qa）
 */
export function formatNum(amount, formatMode = 'jp', allowDecimalSmall = false) {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);

  if (!Number.isFinite(abs)) return `${sign}∞`;

  if (formatMode === 'en') {
    if (abs >= 1e18) return `${sign}${(abs / 1e18).toFixed(2)}Qi`;
    if (abs >= 1e15) return `${sign}${(abs / 1e15).toFixed(2)}Qa`;
    if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(2)}K`;
    if (allowDecimalSmall && abs > 0 && abs < 10) return `${sign}${abs.toFixed(1)}`;
    return `${sign}${Math.floor(abs).toLocaleString('en-US')}`;
  }

  // 日本式（万 / 億 / 兆 / 京 / 垓）
  if (abs >= 1e20) return `${sign}${(abs / 1e20).toFixed(2)}垓`;
  if (abs >= 1e16) return `${sign}${(abs / 1e16).toFixed(2)}京`;
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}兆`;
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}億`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(2)}万`;
  if (allowDecimalSmall && abs > 0 && abs < 10) return `${sign}${abs.toFixed(1)}`;
  return `${sign}${Math.floor(abs).toLocaleString('ja-JP')}`;
}

/**
 * 3大流派定義（累計¥500,000で1つ選択、Phase 3企業買収で全流派統合可能）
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

export function hasSchool(state, schoolId) {
  if (state.school === schoolId) return true;
  if (Array.isArray(state.absorbedSchools) && state.absorbedSchools.includes(schoolId)) {
    return true;
  }
  return false;
}

/**
 * 強化ドック用アップグレード（Phase 1〜2 + 流派専用）
 */
export const UPGRADES = [
  // --- Phase 1 ---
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
    getEffectText: (lv, fmt) => `基本単価 +¥10/Lv (現在 +¥${formatNum(lv * 10 * getMilestoneMultiplier(lv), fmt)})`,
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

  // --- Phase 2 ---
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
      lv >= 1 ? '5%激辛混入→配信者が引くと60秒バズ×4!' : '5%激辛混入＆配信者バズ(×4.0)解禁',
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

  // --- 3大流派 専用強化ツリー（初期選択または買収吸収で解放） ---
  {
    id: 'school_classic_copper',
    name: '特注銅板換装',
    icon: '🥉',
    c0: 600000,
    r: 1.55,
    maxLevel: Infinity,
    hasMilestones: true,
    isUnlocked: (s) => hasSchool(s, 'classic'),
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
    isUnlocked: (s) => hasSchool(s, 'classic'),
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
    isUnlocked: (s) => hasSchool(s, 'fried'),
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
    isUnlocked: (s) => hasSchool(s, 'fried'),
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
    isUnlocked: (s) => hasSchool(s, 'akashi'),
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
    isUnlocked: (s) => hasSchool(s, 'akashi'),
    getEffectText: (lv) => `【明石】熱々品質＆コンボ上限 +30%/Lv (+${Math.round(lv * 30 * getMilestoneMultiplier(lv))}%)`,
  },
];

/**
 * Phase 3「生態系・工場＆M&A」タブ専用設備（10種）
 */
export const ECO_UPGRADES = [
  {
    id: 'eco_ikesu',
    name: '小型いけす',
    icon: '🪣',
    c0: 1_500_000,
    r: 1.28,
    maxLevel: Infinity,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv, fmt) => `タコ供給 +60/s (現在 +${formatNum(lv * 60, fmt)}/s)`,
  },
  {
    id: 'eco_dome',
    name: '深海タコ養殖ドーム',
    icon: '🫧',
    c0: 25_000_000,
    r: 1.32,
    maxLevel: Infinity,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv, fmt) => `タコ供給 +800/s (現在 +${formatNum(lv * 800, fmt)}/s)`,
  },
  {
    id: 'eco_wheat_plant',
    name: '巨大小麦プラント',
    icon: '🏭',
    c0: 40_000_000,
    r: 1.30,
    maxLevel: Infinity,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv) => `工場＆並列生産 +35%/Lv (現在 ×${(1 + lv * 0.35).toFixed(2)})`,
  },
  {
    id: 'eco_char_power',
    name: '大規模焦げ火力発電所',
    icon: '⚡',
    c0: 75_000_000,
    r: 1.35,
    maxLevel: Infinity,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv) =>
      lv >= 1
        ? `極火常時稼働＋出力 ×${(1.5 + 0.3 * lv).toFixed(1)}`
        : '焦げ自動消費で極火常時稼働＋出力×1.8〜',
  },
  {
    id: 'ma_first',
    name: '第1企業買収（他流派吸収）',
    icon: '🏢',
    c0: 250_000_000,
    r: 1.0,
    maxLevel: 1,
    isMA: true,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv) =>
      lv >= 1
        ? '他流派1つを吸収済み（独立乗算 ×4.0＋特性解禁）'
        : '未選択流派1つを吸収・独立乗算 ×4.0＋特性解禁',
  },
  {
    id: 'eco_bio100',
    name: '遺伝子操作：100本足タコ',
    icon: '🧬',
    c0: 1_200_000_000,
    r: 1.36,
    maxLevel: Infinity,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv, fmt) =>
      `供給 +${formatNum(12000, fmt)}/s・単価×1.25/Lv (+${formatNum(lv * 12000, fmt)}/s, ×${Math.pow(1.25, lv).toFixed(2)})`,
  },
  {
    id: 'eco_coldchain',
    name: '冷凍流通＆全国配送網',
    icon: '🚚',
    c0: 2_500_000_000,
    r: 1.34,
    maxLevel: Infinity,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv) => `全売上 ×(1.0 + 0.5Lv) (現在 ×${(1 + 0.5 * lv).toFixed(1)})`,
  },
  {
    id: 'ma_second',
    name: '第2企業買収（全流派統合）',
    icon: '👑',
    c0: 18_000_000_000,
    r: 1.0,
    maxLevel: 1,
    isMA: true,
    isUnlocked: (s) => Boolean(s.phase3Unlocked) && (s.upgrades.ma_first || 0) >= 1,
    getEffectText: (lv) =>
      lv >= 1
        ? '全3流派統合完了！（3流派シナジー乗算 ×5.0）'
        : '最後の流派を吸収・3流派シナジー乗算 ×5.0',
  },
  {
    id: 'eco_orbital_ranch',
    name: '軌道タコ牧場',
    icon: '🛰️',
    c0: 45_000_000_000,
    r: 1.38,
    maxLevel: Infinity,
    isUnlocked: (s) => Boolean(s.phase3Unlocked),
    getEffectText: (lv, fmt) =>
      lv >= 1
        ? `供給 +${formatNum(lv * 150000, fmt)}/s・宇宙食 ×${(2.5 * (1 + (lv - 1) * 0.5)).toFixed(1)}`
        : '供給 +150,000/s・宇宙食 ×2.5',
  },
  {
    id: 'eco_earth_share',
    name: '地球胃袋シェア100%宣言',
    icon: '🌏',
    c0: 500_000_000_000,
    r: 1.0,
    maxLevel: 1,
    isPhaseTrigger: true,
    isUnlocked: (s) =>
      Boolean(s.phase3Unlocked) &&
      (s.totalEarned >= 1_000_000_000_000 || (s.upgrades.eco_earth_share || 0) >= 1),
    getEffectText: (lv) =>
      lv >= 1
        ? '宣言達成！Phase 4 宇宙進出トリガー起動（全売上×10）'
        : '累計¥1兆で解放・Phase 4トリガー（全売上×10）',
  },
];

export const ALL_UPGRADES = [...UPGRADES, ...ECO_UPGRADES];
export const UPGRADES_BY_ID = Object.fromEntries(ALL_UPGRADES.map((u) => [u.id, u]));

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
 * ゲーム全体の派生パラメータ一括算出（Phase 1〜3 + 買収統合流派 + 生態系供給）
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

  // Phase 3 生態系・工場レベル
  const ikesuLv = u.eco_ikesu || 0;
  const domeLv = u.eco_dome || 0;
  const wheatLv = u.eco_wheat_plant || 0;
  const charPowerLv = u.eco_char_power || 0;
  const maFirst = (u.ma_first || 0) >= 1;
  const bio100Lv = u.eco_bio100 || 0;
  const coldChainLv = u.eco_coldchain || 0;
  const maSecond = (u.ma_second || 0) >= 1;
  const orbitalLv = u.eco_orbital_ranch || 0;
  const earthShare = (u.eco_earth_share || 0) >= 1;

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

  // 3大流派補正（M&A吸収で複数流派が同時有効！）
  let schoolQualityMult = 1.0;
  let schoolSpeedMult = 1.0;
  let schoolPriceMult = 1.0;
  let schoolRecipeBoost = 1.0;
  let akashiComboEnabled = false;
  let akashiComboPower = 1.0;
  let akashiComboMax = 20;

  if (hasSchool(state, 'classic')) {
    const cLv = u.school_classic_copper || 0;
    const sLv = u.school_classic_sauce || 0;
    schoolQualityMult *= 2.0 * (1 + cLv * 0.3 * getMilestoneMultiplier(cLv));
    schoolRecipeBoost *= 1 + sLv * 0.25 * getMilestoneMultiplier(sLv);
  }
  if (hasSchool(state, 'fried')) {
    const lLv = u.school_fried_lard || 0;
    const fLv = u.school_fried_fryer || 0;
    schoolSpeedMult *= 1.5 * (1 + fLv * 0.25 * getMilestoneMultiplier(fLv));
    schoolPriceMult *= 1.35 * (1 + lLv * 0.3 * getMilestoneMultiplier(lLv));
  }
  if (hasSchool(state, 'akashi')) {
    const dLv = u.school_akashi_dashi || 0;
    const flLv = u.school_akashi_fluffy || 0;
    akashiComboEnabled = true;
    akashiComboPower = 1 + dLv * 0.25 * getMilestoneMultiplier(dLv);
    schoolQualityMult *= 1 + flLv * 0.2 * getMilestoneMultiplier(flLv);
    akashiComboMax = Math.round(20 * (1 + flLv * 0.3 * getMilestoneMultiplier(flLv)));
  }

  // Phase 3 工場・M&A乗算群
  const wheatFactoryMult = 1 + wheatLv * 0.35;
  const charPowerActive = charPowerLv >= 1;
  const charPowerOutputMult = charPowerActive ? 1.5 + 0.3 * charPowerLv : 1.0;
  const maMult = (maFirst ? 4.0 : 1.0) * (maSecond ? 5.0 : 1.0);
  const bio100PriceMult = Math.pow(1.25, bio100Lv);
  const coldChainMult = 1 + 0.5 * coldChainLv;
  const orbitalSpaceMult = orbitalLv >= 1 ? 2.5 * (1 + (orbitalLv - 1) * 0.5) : 1.0;
  const earthShareMult = earthShare ? 10.0 : 1.0;

  // タコ供給レート (/s)
  const takoSupplyPerSec =
    ikesuLv * 60 +
    domeLv * 800 +
    bio100Lv * 12_000 +
    orbitalLv * 150_000;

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

  // ガス火力調整
  const gasBonus = gasLv * 0.15 * getMilestoneMultiplier(gasLv);
  const baseCookSpeed =
    (1 + gasBonus) *
    (loadoutBonus.cookSpeedMult || 1) *
    schoolSpeedMult *
    (1 + vibeLv * 0.22);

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
    recipeMult *
    charPowerOutputMult *
    maMult *
    bio100PriceMult *
    coldChainMult *
    orbitalSpaceMult *
    earthShareMult;

  const freshnessDecaySec =
    12 *
    (1 + coatingLv * 0.2 * getMilestoneMultiplier(coatingLv)) *
    (loadoutBonus.freshnessMult || 1);

  const hasFurnace = (u.char_furnace || 0) >= 1;
  const insulMult = getMilestoneMultiplier(insulLv);
  const gokukaSpeedMult = 2.0 + insulLv * 0.25 * insulMult;
  const gokukaDurationSec = 12 + insulLv * 2 * insulMult;

  // 大規模焦げ火力発電所が稼働中なら極火常時稼働！
  const gokukaActive = state.buffs.gokukaRemaining > 0 || charPowerActive;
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
    charPowerActive,
    charPowerLv,
    makanaiActive,
    buzzActive,
    buzzPriceMult,
    buzzCustomerMult,
    autoPickCount,
    vibeLv,
    parallelLines,
    wheatFactoryMult,
    takoSupplyPerSec,
    takoDepleted: Boolean(state.phase3Unlocked) && (state.takoStock || 0) <= 0,
    phase3Unlocked: Boolean(state.phase3Unlocked),
    earthShare,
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
