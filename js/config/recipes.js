/**
 * 隠れレシピ（称号メニュー）図鑑 30種
 * - 王道系6種 / 背徳系6種 / 明石風6種 / 創作・脱タコ系6種 / 焦げ・狂気・宇宙系6種
 * - 最大2レシピ同時発動（鉄板内の具材混在に対応）
 * - 1発見ごとに永続ボーナス（全売上×1.05乗算）
 * - 未発見レシピは条件素材の過半数解放後にヒントを表示
 */

import { ITEMS_BY_ID } from './items.js';

export const RECIPE_CATEGORIES = {
  classic: '王道系',
  sinful: '背徳系',
  akashi: '明石風',
  creative: '創作・脱タコ系',
  madness: '焦げ・狂気・宇宙系',
};

/**
 * 各レシピ定義:
 * - requiredItems: 必須素材ID配列（すべて装備または鉄板上に存在）
 * - requiredTags: 必須タグマップ（任意）
 * - priceMult: 発動中の追加売上倍率
 */
export const RECIPES = [
  // =========================================================================
  // 王道系 (6種)
  // =========================================================================
  {
    id: 'rec_ennichi',
    category: 'classic',
    name: '縁日の原風景',
    requiredItems: ['bat_wheat', 'fil_madako', 'base_yatai', 'top_aonori'],
    priceMult: 1.15,
    hint: '薄力粉・真だこ・屋台ソース・青のりで夏の縁日を再現',
  },
  {
    id: 'rec_osaka_center',
    category: 'classic',
    name: '大阪・王道ど真ん中',
    requiredItems: ['bat_katsuo', 'mix_benishoga', 'fil_madako', 'base_doro', 'ext_mayo'],
    priceMult: 1.32,
    hint: 'かつお出汁・紅しょうが・真だこ・どろソース・定番マヨ',
  },
  {
    id: 'rec_suyaki',
    category: 'classic',
    name: '素焼き職人の矜持',
    requiredItems: ['bat_wholewheat', 'fil_shiodako', 'base_salt'],
    priceMult: 1.42,
    hint: '全粒粉生地×熟成塩だこ×岩塩ペッパーでソースに頼らず勝負',
  },
  {
    id: 'rec_yatai_aroma',
    category: 'classic',
    name: '屋台の香り三昧',
    requiredItems: ['oil_sesame', 'mix_aonegi', 'base_shoyu', 'top_kezuriko'],
    priceMult: 1.25,
    hint: 'ごま油・青ネギ・焦がししょうゆ・削り粉の香ばし四重奏',
  },
  {
    id: 'rec_naniwa_fuwatoro',
    category: 'classic',
    name: '浪速のふわとろ魂',
    requiredItems: ['bat_yam', 'mix_tenkasu', 'fil_gyusuji', 'base_doro'],
    priceMult: 1.45,
    hint: '山芋ブレンド・天かす・牛すじ煮込み・大阪どろソース',
  },
  {
    id: 'rec_karashi_master',
    category: 'classic',
    name: '通のからしマヨ仕立て',
    requiredItems: ['fil_iidako', 'base_yatai', 'ext_karashi', 'top_katsuo'],
    priceMult: 1.38,
    hint: 'いいだこ丸ごと×屋台ソース×からしマヨ×花かつお',
  },

  // =========================================================================
  // 背徳系 (6種)
  // =========================================================================
  {
    id: 'rec_midnight_bomb',
    category: 'sinful',
    name: '深夜の背徳ボム',
    requiredItems: ['oil_lard', 'mix_garlic', 'fil_bacon', 'ext_garlic'],
    priceMult: 1.5,
    hint: '背徳ラード・フライドガーリック・厚切りベーコン・ガーリックマヨ',
  },
  {
    id: 'rec_cheese_drown',
    category: 'sinful',
    name: '悪魔のチーズ溺れ',
    requiredItems: ['fil_cheddar', 'ext_cheese', 'top_parmesan'],
    priceMult: 1.48,
    hint: 'チェダーチーズ具材×溺れチェダーソース×削り粉チーズの三重奏',
  },
  {
    id: 'rec_abura_garbutter',
    category: 'sinful',
    name: '背脂ガーバタ暴走玉',
    requiredItems: ['oil_tallow', 'base_garbutter', 'top_friedonion'],
    priceMult: 1.46,
    hint: '熟成牛脂×ガーリックバター醤油×フライドオニオン',
  },
  {
    id: 'rec_aburi_mayo_fest',
    category: 'sinful',
    name: '炙りマヨの背徳祭',
    requiredItems: ['bat_gluten', 'base_teriyaki', 'top_aburimayo', 'top_ontama'],
    priceMult: 1.52,
    hint: '高密度グルテン×照り焼き甘ダレ×焦がしマヨ炙り×温泉卵',
  },
  {
    id: 'rec_tartar_bomb',
    category: 'sinful',
    name: '濃厚タルタル爆弾',
    requiredItems: ['bat_egg', 'oil_butter', 'fil_wiener', 'ext_tartar'],
    priceMult: 1.36,
    hint: '卵増し生地×発酵バター×ウィンナー×濃厚タルタル',
  },
  {
    id: 'rec_truffle_sin',
    category: 'sinful',
    name: '禁断のトリュフ背徳玉',
    requiredItems: ['mix_truffle_age', 'oil_truffle', 'ext_truffle_cream'],
    priceMult: 1.65,
    hint: 'トリュフ揚げ玉×トリュフオイル×トリュフクリームの贅沢極み',
  },

  // =========================================================================
  // 明石風 (6種)
  // =========================================================================
  {
    id: 'rec_akashi_supreme',
    category: 'akashi',
    name: '極上・明石スタイル',
    requiredItems: ['bat_akashi', 'fil_akashi_tako', 'base_dashi'],
    priceMult: 1.5,
    hint: '明石風玉子生地×明石だこ×特製一番出汁',
  },
  {
    id: 'rec_kyoto_ankake',
    category: 'akashi',
    name: '京風とろみあんかけ玉',
    requiredItems: ['bat_kombu', 'base_ankake', 'top_kujonegi'],
    priceMult: 1.46,
    hint: '昆布出汁生地×京風とろみあんかけ×どっさり九条ネギ',
  },
  {
    id: 'rec_ryotei_dashi',
    category: 'akashi',
    name: '料亭の一番出汁玉',
    requiredItems: ['bat_soy', 'base_dashi', 'top_tororo'],
    priceMult: 1.44,
    hint: '濃厚豆乳生地×特製一番出汁×とろろ昆布',
  },
  {
    id: 'rec_ponzu_breeze',
    category: 'akashi',
    name: 'おろしポン酢の涼風玉',
    requiredItems: ['base_ponzu', 'ext_ponzujelly', 'top_oroshi', 'top_oba'],
    priceMult: 1.48,
    hint: '柚子ポン酢×おろしポン酢ジュレ×大根おろし×刻み大葉',
  },
  {
    id: 'rec_wasabi_miyabi',
    category: 'akashi',
    name: '京わさびの雅たこ焼き',
    requiredItems: ['bat_kombu', 'ext_wasabi', 'top_shiraga'],
    priceMult: 1.38,
    hint: '昆布出汁生地×わさびマヨ×白髪ネギ',
  },
  {
    id: 'rec_yam_cloud',
    category: 'akashi',
    name: '雲のような山芋出汁玉',
    requiredItems: ['bat_yam', 'fil_mizudako', 'base_dashi'],
    priceMult: 1.42,
    hint: '山芋ブレンド×北海道水だこ×特製一番出汁',
  },

  // =========================================================================
  // 創作・脱タコ系 (6種)
  // =========================================================================
  {
    id: 'rec_no_tako_seafood',
    category: 'creative',
    name: '完全脱タコ・海鮮三昧',
    requiredItems: ['fil_ebi', 'fil_hotate', 'fil_zuwai'],
    priceMult: 1.6,
    hint: '鉄板にむき海老・ほたて貝柱・本ズワイガニを同時塗り分け！',
  },
  {
    id: 'rec_monja_trinity',
    category: 'creative',
    name: 'もんじゃ界の三種の神器',
    requiredItems: ['fil_mochi', 'fil_mentaiko', 'fil_cheddar', 'top_snack'],
    priceMult: 1.55,
    hint: 'おもち・明太子・チェダーチーズを混在させ砕きスナック仕上げ',
  },
  {
    id: 'rec_jetblack_gold',
    category: 'creative',
    name: '映えの暴力・漆黒ゴールド',
    requiredItems: ['bat_squidink', 'top_goldleaf'],
    priceMult: 1.85,
    hint: 'イカ墨ブラック生地に食用金箔（Phase 3）を纏わせる',
  },
  {
    id: 'rec_kanikama_fake',
    category: 'creative',
    name: 'カニカマ偽装',
    requiredItems: ['fil_kanikama', 'ext_mayo', 'top_kizaminori'],
    priceMult: 1.3,
    hint: '極上カニカマ×定番マヨ×刻み海苔で本物顔',
  },
  {
    id: 'rec_italian_tako',
    category: 'creative',
    name: '鉄板イタリアン・バジル玉',
    requiredItems: ['oil_olive', 'fil_mozzarella', 'base_genovese'],
    priceMult: 1.48,
    hint: 'オリーブオイル×モッツァレラ×バジルジェノベーゼ',
  },
  {
    id: 'rec_yatai_curry',
    category: 'creative',
    name: '屋台カレーの誘惑',
    requiredItems: ['bat_rice', 'fil_kaki', 'base_curry', 'top_friedonion'],
    priceMult: 1.52,
    hint: '米粉クリスピー×広島産牡蠣×スパイス屋台カレー×フライドオニオン',
  },

  // =========================================================================
  // 焦げ・狂気・宇宙系 (6種)
  // =========================================================================
  {
    id: 'rec_char_diamond',
    category: 'madness',
    name: '炭化炉の黒いダイヤ',
    requiredItems: ['bat_squidink', 'fil_char_dummy', 'top_aburimayo'],
    priceMult: 1.58,
    hint: 'イカ墨ブラック×焦げ専用ダミー芯×焦がしマヨ炙り',
  },
  {
    id: 'rec_russian_death',
    category: 'madness',
    name: '炎上必至・ロシアンデス',
    requiredItems: ['mix_ichimi', 'oil_rayu', 'fil_habanero', 'top_itotogarashi'],
    priceMult: 1.72,
    hint: '一味唐辛子×激辛ラー油×ハバネロ丸ごと×糸唐辛子の地獄辛',
  },
  {
    id: 'rec_bio100',
    category: 'madness',
    name: '100本足バイオ玉',
    requiredItems: ['bat_ln2', 'fil_bio100_tako', 'top_glownori'],
    priceMult: 2.1,
    hint: '液体窒素熟成×100本足バイオタコ×発光プランクトン海苔（Phase 3）',
  },
  {
    id: 'rec_event_horizon',
    category: 'madness',
    name: '事象の地平面',
    requiredItems: ['bat_darkmatter', 'fil_blackhole', 'base_concept'],
    priceMult: 3.0,
    hint: '暗黒物質生地×マイクロブラックホール核×概念ソース（Phase 4）',
  },
  {
    id: 'rec_kraken_descent',
    category: 'madness',
    name: '深淵クラーケン降臨',
    requiredItems: ['oil_charbio', 'fil_kraken'],
    priceMult: 2.4,
    hint: '焦げバイオオイル×深淵クラーケン触手（Phase 3〜4）',
  },
  {
    id: 'rec_aurora_galaxy',
    category: 'madness',
    name: 'オーロラ星屑ギャラクシー',
    requiredItems: ['mix_stardust', 'top_aurorakatsuo'],
    priceMult: 2.6,
    hint: '星屑クランチ×オーロラ鰹節（Phase 4）',
  },
];

export const RECIPES_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

/**
 * 現在装備中の素材IDセット（鉄板上の混在具材含む）に一致する隠れレシピを最大2件返す
 * 倍率の高い上位2件を同時発動させる。
 */
export function matchActiveRecipes(equippedIds) {
  const matched = [];
  for (const recipe of RECIPES) {
    let ok = true;
    for (const reqId of recipe.requiredItems) {
      if (!equippedIds.has(reqId)) {
        ok = false;
        break;
      }
    }
    if (ok) matched.push(recipe);
  }
  matched.sort((a, b) => b.priceMult - a.priceMult);
  return matched.slice(0, 2);
}

/**
 * 未発見レシピのヒント開示判定（条件素材の過半数解放でtrue）
 */
export function isRecipeHintUnlocked(recipe, unlockedItemsSet) {
  let owned = 0;
  for (const id of recipe.requiredItems) {
    if (unlockedItemsSet.has(id)) owned++;
  }
  return owned > recipe.requiredItems.length / 2;
}

/**
 * レシピの必要素材名一覧を返す（図鑑表示用）
 */
export function getRecipeRequiredNames(recipe, unlockedItemsSet) {
  return recipe.requiredItems.map((id) => {
    const it = ITEMS_BY_ID[id];
    if (!it) return '???';
    return unlockedItemsSet.has(id) ? it.name : '???';
  });
}

/**
 * 発見済みレシピ数による永続乗算ボーナス (1.05^n)
 */
export function getCodexPermanentMult(discoveredCount) {
  return Math.pow(1.05, Math.max(0, discoveredCount));
}
