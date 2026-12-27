/**
 * 隠れレシピ・称号メニュー定義（将来30種超へ拡張可能なタグ駆動基盤）
 */

export const RECIPES = [
  {
    id: 'yatai_classic',
    name: '元祖・屋台の王道たこ焼き',
    phase: 1,
    requiredTags: { classic: 5 },
    priceMult: 1.0,
    description: '昔ながらの出汁と甘辛ソースが香る、原点のひと舟。',
  },
  {
    id: 'osaka_soul',
    name: '浪速のふわとろ魂',
    phase: 2,
    requiredTags: { osaka: 2, fluffy: 1 },
    priceMult: 1.25,
    description: '山芋生地と紅生姜が奏でる本場の味。',
  },
  {
    id: 'kyoto_dashi',
    name: '京風だし香る雅たこ焼き',
    phase: 2,
    requiredTags: { kyoto: 2, umami: 2 },
    priceMult: 1.3,
    description: '昆布と柚子ぽん酢の上品な余韻。',
  },
  {
    id: 'neo_bistro',
    name: 'ビストロ燻製チーズたこ焼き',
    phase: 3,
    requiredTags: { western: 2, rich: 1 },
    priceMult: 1.5,
    description: '鉄板からフレンチの香りが立ち上る禁断の一皿。',
  },
];

/**
 * ロードアウトのタグ集計に一致する隠れレシピを抽出
 * @param {Map<string, number>} tagCounts
 * @param {number} currentPhase
 */
export function matchRecipes(tagCounts, currentPhase = 1) {
  const matched = [];
  for (const recipe of RECIPES) {
    if (recipe.phase > currentPhase) continue;
    let ok = true;
    for (const [tag, minCount] of Object.entries(recipe.requiredTags)) {
      if ((tagCounts.get(tag) || 0) < minCount) {
        ok = false;
        break;
      }
    }
    if (ok) matched.push(recipe);
  }
  return matched;
}
