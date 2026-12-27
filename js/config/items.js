/**
 * 7層レイヤー・タグ駆動素材マスタ（Phase 1〜4 拡張基盤）
 * 将来的に100種超へ拡張可能なスキーマで定義。
 */

export const LAYER_ORDER = [
  'batter',     // 1. 生地
  'dashi',      // 2. 出汁
  'filling',    // 3. 具材
  'aroma',      // 4. 薬味・食感
  'sauce',      // 5. ソース・タレ
  'topping',    // 6. トッピング
  'finishing',  // 7. 仕上げ・香り
];

export const LAYER_LABELS = {
  batter: '生地',
  dashi: '出汁',
  filling: '具材',
  aroma: '薬味',
  sauce: 'ソース',
  topping: 'トッピング',
  finishing: '仕上げ',
};

/**
 * 各素材エントリ仕様:
 * - id: 一意ID
 * - layer: LAYER_ORDERのいずれか
 * - phase: 解放フェーズ (1〜4)
 * - name: 表示名
 * - tags: 隠れレシピ判定用タグ配列
 * - priceBonus: 単価加算 (¥)
 * - priceMult: 単価倍率 (1.0基準)
 * - cookSpeedMult: 焼き速度倍率 (1.0基準)
 * - color: Canvas描画アクセント色
 */
export const ITEMS = [
  // --- Layer 1: 生地 (batter) ---
  {
    id: 'batter_wheat',
    layer: 'batter',
    phase: 1,
    name: '屋台の薄力粉',
    tags: ['classic', 'wheat', 'light'],
    priceBonus: 0,
    priceMult: 1.0,
    cookSpeedMult: 1.0,
    color: '#f7e7c6',
  },
  {
    id: 'batter_yam',
    layer: 'batter',
    phase: 2,
    name: 'すりおろし山芋ブレンド',
    tags: ['fluffy', 'osaka', 'rich'],
    priceBonus: 25,
    priceMult: 1.15,
    cookSpeedMult: 0.96,
    color: '#fbf0d9',
  },

  // --- Layer 2: 出汁 (dashi) ---
  {
    id: 'dashi_katsuo',
    layer: 'dashi',
    phase: 1,
    name: '一番鰹出汁',
    tags: ['classic', 'umami', 'seafood'],
    priceBonus: 0,
    priceMult: 1.0,
    cookSpeedMult: 1.0,
    color: '#e8c488',
  },
  {
    id: 'dashi_kombu',
    layer: 'dashi',
    phase: 2,
    name: '利尻昆布だし',
    tags: ['umami', 'kyoto', 'delicate'],
    priceBonus: 20,
    priceMult: 1.12,
    cookSpeedMult: 1.0,
    color: '#ebd5a3',
  },

  // --- Layer 3: 具材 (filling) ---
  {
    id: 'filling_madako',
    layer: 'filling',
    phase: 1,
    name: 'ぷりぷり真だこ',
    tags: ['classic', 'octopus', 'seafood'],
    priceBonus: 0,
    priceMult: 1.0,
    cookSpeedMult: 1.0,
    color: '#d9534f',
  },
  {
    id: 'filling_cheese',
    layer: 'filling',
    phase: 2,
    name: 'とろけるチェダー',
    tags: ['cheese', 'rich', 'western'],
    priceBonus: 35,
    priceMult: 1.2,
    cookSpeedMult: 1.02,
    color: '#fbbf24',
  },

  // --- Layer 4: 薬味・食感 (aroma) ---
  {
    id: 'aroma_negi_tenkasu',
    layer: 'aroma',
    phase: 1,
    name: '青ねぎ＆天かす',
    tags: ['classic', 'crispy', 'negi'],
    priceBonus: 0,
    priceMult: 1.0,
    cookSpeedMult: 1.0,
    color: '#4ade80',
  },
  {
    id: 'aroma_benishoga',
    layer: 'aroma',
    phase: 2,
    name: '刻み紅生姜',
    tags: ['osaka', 'spicy', 'tangy'],
    priceBonus: 15,
    priceMult: 1.1,
    cookSpeedMult: 1.0,
    color: '#f43f5e',
  },

  // --- Layer 5: ソース・タレ (sauce) ---
  {
    id: 'sauce_yatai',
    layer: 'sauce',
    phase: 1,
    name: '秘伝甘辛ソース',
    tags: ['classic', 'sauce', 'sweet_savory'],
    priceBonus: 0,
    priceMult: 1.0,
    cookSpeedMult: 1.0,
    color: '#5c2410',
  },
  {
    id: 'sauce_ponzu',
    layer: 'sauce',
    phase: 2,
    name: '柚子ぽん酢',
    tags: ['citrus', 'light', 'kyoto'],
    priceBonus: 20,
    priceMult: 1.12,
    cookSpeedMult: 1.0,
    color: '#7c4a1d',
  },

  // --- Layer 6: トッピング (topping) ---
  {
    id: 'topping_katsuo_aonori',
    layer: 'topping',
    phase: 1,
    name: '花かつお＆青海苔',
    tags: ['classic', 'umami', 'aonori'],
    priceBonus: 0,
    priceMult: 1.0,
    cookSpeedMult: 1.0,
    color: '#22c55e',
  },
  {
    id: 'topping_mayo',
    layer: 'topping',
    phase: 2,
    name: 'からしマヨネーズ',
    tags: ['rich', 'creamy', 'osaka'],
    priceBonus: 25,
    priceMult: 1.15,
    cookSpeedMult: 1.0,
    color: '#fef3c7',
  },

  // --- Layer 7: 仕上げ・香り (finishing) ---
  {
    id: 'finishing_none',
    layer: 'finishing',
    phase: 1,
    name: '焼きたてそのまま',
    tags: ['classic', 'pure'],
    priceBonus: 0,
    priceMult: 1.0,
    cookSpeedMult: 1.0,
    color: '#f59e0b',
  },
  {
    id: 'finishing_truffle_oil',
    layer: 'finishing',
    phase: 3,
    name: '燻製トリュフオイル',
    tags: ['luxury', 'aroma', 'western'],
    priceBonus: 180,
    priceMult: 1.4,
    cookSpeedMult: 1.0,
    color: '#d97706',
  },
];

export const ITEMS_BY_ID = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

export const DEFAULT_LOADOUT = {
  batter: 'batter_wheat',
  dashi: 'dashi_katsuo',
  filling: 'filling_madako',
  aroma: 'aroma_negi_tenkasu',
  sauce: 'sauce_yatai',
  topping: 'topping_katsuo_aonori',
  finishing: 'finishing_none',
};

/**
 * 現在の7層ロードアウトから合算タグと補正値を算出
 */
export function evaluateLoadout(loadout = DEFAULT_LOADOUT) {
  let priceBonus = 0;
  let priceMult = 1.0;
  let cookSpeedMult = 1.0;
  const tagCounts = new Map();

  for (const layer of LAYER_ORDER) {
    const item = ITEMS_BY_ID[loadout[layer]];
    if (!item) continue;
    priceBonus += item.priceBonus || 0;
    priceMult *= item.priceMult || 1.0;
    cookSpeedMult *= item.cookSpeedMult || 1.0;
    for (const tag of item.tags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }

  return { priceBonus, priceMult, cookSpeedMult, tagCounts };
}
