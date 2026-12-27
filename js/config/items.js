/**
 * 7層レイヤー・タグ駆動素材マスタ（合計108種：Phase 1〜4対応）
 * 統一スキーマ: { id, layer, name, phase, cost, charCost, stats, tags, visual }
 * Phase 3〜4素材はロック状態で定義し、将来のフェーズ拡張へシームレスに対応。
 */

export const LAYER_ORDER = [
  'batter',     // 1. 生地 (14種)
  'mixin',      // 2. 混ぜ込み (12種・最大3枠)
  'oil',        // 3. 鉄板オイル (10種)
  'filling',    // 4. メイン具材 (28種・穴ごと個別塗り分け可能)
  'baseSauce',  // 5. ベースタレ (14種)
  'extraSauce', // 6. 追いソース (12種)
  'topping',    // 7. 仕上げトッピング (18種・最大3枠)
];

export const LAYER_META = {
  batter: { label: '生地', maxSlots: 1, icon: '🥣' },
  mixin: { label: '混ぜ込み', maxSlots: 3, icon: '🥬' },
  oil: { label: 'オイル', maxSlots: 1, icon: '🫗' },
  filling: { label: '具材', maxSlots: 1, icon: '🐙', paintable: true },
  baseSauce: { label: 'ベースタレ', maxSlots: 1, icon: '🍶' },
  extraSauce: { label: '追いソース', maxSlots: 1, icon: '🧴' },
  topping: { label: '仕上げ', maxSlots: 3, icon: '✨' },
};

export const HEAT_ZONE_LABELS = {
  mid: '中温(外周)',
  high: '高温(中周)',
  ultra: '超高温(中央)',
  any: '全帯域',
};

function makeItem(
  id,
  layer,
  name,
  phase,
  cost,
  stats,
  tags,
  visual,
  charCost = 0
) {
  return {
    id,
    layer,
    name,
    phase,
    cost,
    charCost,
    stats: {
      priceBonus: 0,
      priceMult: 1.0,
      cookSpeedMult: 1.0,
      freshnessMult: 1.0,
      takoCost: 0,
      bestHeatZone: 'any',
      charChanceBonus: 0,
      buzzBonus: 0,
      ...stats,
    },
    tags,
    visual: {
      color: '#f5d7a1',
      accent: '#c86419',
      ...visual,
    },
  };
}

export const ITEMS = [
  // =========================================================================
  // 1. 生地 (batter) - 14種
  // =========================================================================
  makeItem('bat_wheat', 'batter', '薄力粉', 1, 0, { priceMult: 1.0 }, ['classic', 'wheat', 'yatai'], { color: '#f7e7c6' }),
  makeItem('bat_katsuo', 'batter', 'かつお出汁生地', 1, 400, { priceBonus: 12, priceMult: 1.08 }, ['classic', 'dashi', 'umami', 'osaka'], { color: '#f3d9a8' }),
  makeItem('bat_kombu', 'batter', '昆布出汁生地', 1, 900, { priceBonus: 18, priceMult: 1.12 }, ['dashi', 'umami', 'kyoto', 'akashi'], { color: '#f5e1b8' }),
  makeItem('bat_egg', 'batter', '卵増し生地', 1, 2400, { priceBonus: 26, priceMult: 1.15 }, ['rich', 'egg', 'fluffy'], { color: '#fce38a' }),
  makeItem('bat_yam', 'batter', '山芋ブレンド', 2, 12000, { priceBonus: 45, priceMult: 1.24, freshnessMult: 1.1 }, ['osaka', 'fluffy', 'yam', 'classic'], { color: '#fbf1dc' }),
  makeItem('bat_rice', 'batter', '米粉クリスピー', 2, 24000, { priceBonus: 55, priceMult: 1.22, cookSpeedMult: 1.08 }, ['crispy', 'gluten_free', 'light'], { color: '#fff8eb' }),
  makeItem('bat_wholewheat', 'batter', '全粒粉香ばし', 2, 38000, { priceBonus: 65, priceMult: 1.25 }, ['crispy', 'artisan', 'plain'], { color: '#d9b584' }),
  makeItem('bat_squidink', 'batter', 'イカ墨ブラック', 2, 75000, { priceBonus: 120, priceMult: 1.38, buzzBonus: 0.25 }, ['black', 'seafood', 'flashy', 'creative'], { color: '#2b2830', accent: '#121015' }),
  makeItem('bat_akashi', 'batter', '明石風玉子生地', 2, 95000, { priceBonus: 110, priceMult: 1.35, freshnessMult: 1.2 }, ['akashi', 'egg', 'fluffy', 'dashi'], { color: '#fde68a' }),
  makeItem('bat_soy', 'batter', '濃厚豆乳生地', 2, 140000, { priceBonus: 130, priceMult: 1.32 }, ['kyoto', 'creamy', 'healthy', 'light'], { color: '#fdf8ec' }),
  makeItem('bat_gluten', 'batter', '高密度グルテン', 2, 260000, { priceBonus: 190, priceMult: 1.45, cookSpeedMult: 1.12 }, ['chewy', 'sinful', 'heavy'], { color: '#ecd2a2' }),
  makeItem('bat_ln2', 'batter', '液体窒素熟成生地', 3, 2500000, { priceBonus: 600, priceMult: 1.85, freshnessMult: 1.5 }, ['science', 'madness', 'flashy'], { color: '#dbeafe' }),
  makeItem('bat_hyperwheat', 'batter', '超弾力小麦', 3, 8000000, { priceBonus: 1200, priceMult: 2.1, cookSpeedMult: 1.2 }, ['science', 'wheat', 'artisan'], { color: '#fef08a' }),
  makeItem('bat_darkmatter', 'batter', '暗黒物質／太陽プラズマ生地', 4, 90000000, { priceBonus: 9999, priceMult: 4.0, cookSpeedMult: 1.5 }, ['cosmic', 'black', 'madness'], { color: '#1e1b4b', accent: '#f97316' }),

  // =========================================================================
  // 2. 混ぜ込み (mixin) - 12種（最大3枠）
  // =========================================================================
  makeItem('mix_tenkasu', 'mixin', '天かす', 1, 0, { priceBonus: 4, priceMult: 1.03 }, ['classic', 'osaka', 'crispy', 'yatai'], { color: '#f3d28e' }),
  makeItem('mix_aonegi', 'mixin', '青ネギ', 1, 0, { priceBonus: 4, priceMult: 1.03 }, ['classic', 'negi', 'yatai', 'osaka'], { color: '#4ade80' }),
  makeItem('mix_benishoga', 'mixin', '紅しょうが', 1, 600, { priceBonus: 10, priceMult: 1.08 }, ['classic', 'osaka', 'yatai', 'tangy'], { color: '#f43f5e' }),
  makeItem('mix_sakuraebi', 'mixin', '桜えび', 1, 1800, { priceBonus: 18, priceMult: 1.12 }, ['seafood', 'monja', 'umami', 'aroma'], { color: '#fb7185' }),
  makeItem('mix_kiriika', 'mixin', '切りイカ', 2, 11000, { priceBonus: 32, priceMult: 1.16 }, ['seafood', 'monja', 'chewy'], { color: '#e5c9a8' }),
  makeItem('mix_sesame', 'mixin', '白ごま', 2, 18000, { priceBonus: 28, priceMult: 1.14 }, ['aroma', 'kyoto', 'plain'], { color: '#f5ead6' }),
  makeItem('mix_truffle_age', 'mixin', 'トリュフ揚げ玉', 2, 68000, { priceBonus: 95, priceMult: 1.28 }, ['luxury', 'truffle', 'sinful', 'crispy'], { color: '#785a3a' }),
  makeItem('mix_garlic', 'mixin', 'フライドガーリック', 2, 42000, { priceBonus: 60, priceMult: 1.22 }, ['sinful', 'garlic', 'junk', 'aroma'], { color: '#eab308' }),
  makeItem('mix_takuan', 'mixin', '刻みたくあん', 2, 30000, { priceBonus: 42, priceMult: 1.16 }, ['crunchy', 'creative', 'nostalgic'], { color: '#facc15' }),
  makeItem('mix_ichimi', 'mixin', '一味唐辛子', 2, 52000, { priceBonus: 55, priceMult: 1.2, buzzBonus: 0.2 }, ['spicy', 'madness', 'russian'], { color: '#dc2626' }, 4),
  makeItem('mix_nanobubble', 'mixin', 'ナノ気泡パウダー', 3, 3000000, { priceBonus: 420, priceMult: 1.55 }, ['science', 'fluffy', 'madness'], { color: '#bae6fd' }),
  makeItem('mix_stardust', 'mixin', '星屑クランチ', 4, 45000000, { priceBonus: 3200, priceMult: 2.5 }, ['cosmic', 'flashy', 'crunchy'], { color: '#c084fc' }),

  // =========================================================================
  // 3. 鉄板オイル (oil) - 10種
  // =========================================================================
  makeItem('oil_salad', 'oil', 'サラダ油', 1, 0, { priceMult: 1.0 }, ['classic', 'yatai'], { color: '#fef08a' }),
  makeItem('oil_sesame', 'oil', 'ごま油', 1, 1400, { priceBonus: 14, priceMult: 1.1, cookSpeedMult: 1.04 }, ['aroma', 'crispy', 'classic'], { color: '#d97706' }),
  makeItem('oil_rice', 'oil', 'こめ油', 2, 16000, { priceBonus: 34, priceMult: 1.16, cookSpeedMult: 1.06 }, ['light', 'crispy', 'artisan'], { color: '#fde68a' }),
  makeItem('oil_lard', 'oil', '背徳ラード', 2, 36000, { priceBonus: 62, priceMult: 1.28, cookSpeedMult: 1.12 }, ['sinful', 'fried', 'heavy', 'junk'], { color: '#fffbeb' }),
  makeItem('oil_butter', 'oil', '発酵バター', 2, 58000, { priceBonus: 82, priceMult: 1.3, freshnessMult: 1.1 }, ['rich', 'western', 'sinful', 'butter'], { color: '#fde047' }),
  makeItem('oil_olive', 'oil', 'オリーブオイル', 2, 72000, { priceBonus: 88, priceMult: 1.28 }, ['western', 'italian', 'creative'], { color: '#84cc16' }),
  makeItem('oil_rayu', 'oil', '激辛ラー油', 2, 96000, { priceBonus: 105, priceMult: 1.32, cookSpeedMult: 1.1, buzzBonus: 0.25 }, ['spicy', 'russian', 'madness'], { color: '#b91c1c' }, 6),
  makeItem('oil_truffle', 'oil', 'トリュフオイル', 2, 220000, { priceBonus: 210, priceMult: 1.48 }, ['luxury', 'truffle', 'aroma'], { color: '#a16207' }),
  makeItem('oil_tallow', 'oil', '熟成牛脂', 2, 165000, { priceBonus: 165, priceMult: 1.4, cookSpeedMult: 1.15 }, ['sinful', 'meat', 'fried', 'heavy'], { color: '#fef3c7' }),
  makeItem('oil_charbio', 'oil', '焦げバイオオイル／反物質潤滑', 3, 1800000, { priceBonus: 550, priceMult: 1.9, cookSpeedMult: 1.35 }, ['char', 'madness', 'cosmic'], { color: '#3b0764', accent: '#ef4444' }, 18),

  // =========================================================================
  // 4. メイン具材 (filling) - 28種（穴ごとに個別ペイント可能・takoCost / bestHeatZone）
  // =========================================================================
  // --- タコ系 9種 ---
  makeItem('fil_madako', 'filling', '真だこ', 1, 0, { priceBonus: 0, priceMult: 1.0, takoCost: 1, bestHeatZone: 'high' }, ['octopus', 'classic', 'yatai', 'osaka'], { color: '#e05a54' }),
  makeItem('fil_akashi_tako', 'filling', '明石だこ', 2, 28000, { priceBonus: 65, priceMult: 1.28, takoCost: 2, bestHeatZone: 'mid' }, ['octopus', 'akashi', 'umami', 'classic'], { color: '#d94848' }),
  makeItem('fil_mizudako', 'filling', '北海道水だこ', 2, 22000, { priceBonus: 52, priceMult: 1.22, takoCost: 1, bestHeatZone: 'mid' }, ['octopus', 'seafood', 'fluffy'], { color: '#f08a84' }),
  makeItem('fil_iidako', 'filling', 'いいだこ丸ごと', 2, 85000, { priceBonus: 140, priceMult: 1.42, takoCost: 3, bestHeatZone: 'ultra' }, ['octopus', 'flashy', 'osaka', 'rich'], { color: '#b91c1c' }),
  makeItem('fil_kyuban', 'filling', '炙りたこ吸盤', 2, 54000, { priceBonus: 92, priceMult: 1.3, takoCost: 2, bestHeatZone: 'ultra' }, ['octopus', 'crispy', 'artisan'], { color: '#c2410c' }),
  makeItem('fil_shiodako', 'filling', '熟成塩だこ', 2, 115000, { priceBonus: 155, priceMult: 1.45, takoCost: 2, bestHeatZone: 'high' }, ['octopus', 'plain', 'artisan', 'umami'], { color: '#f472b6' }),
  makeItem('fil_giant_squid_tako', 'filling', '大王イカ交配タコ', 3, 1800000, { priceBonus: 580, priceMult: 1.85, takoCost: 4, bestHeatZone: 'ultra' }, ['octopus', 'seafood', 'madness'], { color: '#9f1239' }),
  makeItem('fil_bio100_tako', 'filling', '100本足バイオタコ', 3, 6500000, { priceBonus: 1200, priceMult: 2.3, takoCost: 8, bestHeatZone: 'ultra' }, ['octopus', 'bio', 'madness', 'science'], { color: '#a855f7' }),
  makeItem('fil_kraken', 'filling', '深淵クラーケン触手', 4, 60000000, { priceBonus: 6500, priceMult: 3.6, takoCost: 16, bestHeatZone: 'ultra' }, ['octopus', 'cosmic', 'madness', 'seafood'], { color: '#312e81' }),

  // --- 非タコ海鮮・代替 9種 ---
  makeItem('fil_konnyaku', 'filling', '味しみこんにゃく', 1, 700, { priceBonus: 14, priceMult: 1.08, takoCost: 0, bestHeatZone: 'mid' }, ['non_tako', 'classic', 'chewy', 'nostalgic'], { color: '#94a3b8' }),
  makeItem('fil_chikuwa', 'filling', '焼きちくわ', 1, 1500, { priceBonus: 20, priceMult: 1.12, takoCost: 0, bestHeatZone: 'mid' }, ['non_tako', 'nostalgic', 'seafood'], { color: '#e2c08d' }),
  makeItem('fil_kanikama', 'filling', '極上カニカマ', 2, 14000, { priceBonus: 36, priceMult: 1.18, takoCost: 0, bestHeatZone: 'mid' }, ['non_tako', 'kanikama', 'creative', 'fake'], { color: '#fb7185' }),
  makeItem('fil_ebi', 'filling', 'ぷりぷりむき海老', 2, 34000, { priceBonus: 72, priceMult: 1.28, takoCost: 0, bestHeatZone: 'high' }, ['non_tako', 'seafood', 'creative'], { color: '#fb923c' }),
  makeItem('fil_hotate', 'filling', '北海道ほたて貝柱', 2, 62000, { priceBonus: 112, priceMult: 1.36, takoCost: 0, bestHeatZone: 'high' }, ['non_tako', 'seafood', 'umami', 'luxury'], { color: '#fef3c7' }),
  makeItem('fil_zuwai', 'filling', '本ズワイガニ脚', 2, 160000, { priceBonus: 210, priceMult: 1.52, takoCost: 0, bestHeatZone: 'mid' }, ['non_tako', 'seafood', 'luxury', 'crab'], { color: '#f87171' }),
  makeItem('fil_kaki', 'filling', '広島産ぷり牡蠣', 2, 195000, { priceBonus: 235, priceMult: 1.55, takoCost: 0, bestHeatZone: 'high' }, ['non_tako', 'seafood', 'rich', 'umami'], { color: '#d6d3d1' }),
  makeItem('fil_tsubugai', 'filling', 'コリコリつぶ貝', 2, 92000, { priceBonus: 135, priceMult: 1.38, takoCost: 0, bestHeatZone: 'ultra' }, ['non_tako', 'seafood', 'crunchy'], { color: '#cbd5e1' }),
  makeItem('fil_caviar', 'filling', '養殖キャビア珠', 3, 4500000, { priceBonus: 980, priceMult: 2.2, takoCost: 0, bestHeatZone: 'mid' }, ['non_tako', 'seafood', 'luxury', 'black'], { color: '#18181b' }),

  // --- 肉・チーズ・炭水化物系 7種 ---
  makeItem('fil_wiener', 'filling', 'パリッとウィンナー', 1, 2200, { priceBonus: 24, priceMult: 1.15, takoCost: 0, bestHeatZone: 'high' }, ['non_tako', 'meat', 'junk', 'nostalgic'], { color: '#ea580c' }),
  makeItem('fil_cheddar', 'filling', '濃厚チェダーチーズ', 2, 26000, { priceBonus: 64, priceMult: 1.28, takoCost: 0, bestHeatZone: 'high' }, ['non_tako', 'cheese', 'sinful', 'western'], { color: '#f59e0b' }),
  makeItem('fil_mozzarella', 'filling', '伸びるモッツァレラ', 2, 48000, { priceBonus: 88, priceMult: 1.32, takoCost: 0, bestHeatZone: 'mid' }, ['non_tako', 'cheese', 'italian', 'flashy'], { color: '#fffbeb' }),
  makeItem('fil_mochi', 'filling', '角切りおもち', 2, 32000, { priceBonus: 66, priceMult: 1.26, takoCost: 0, bestHeatZone: 'high' }, ['non_tako', 'mochi', 'monja', 'chewy'], { color: '#f8fafc' }),
  makeItem('fil_gyusuji', 'filling', 'とろとろ牛すじ煮込み', 2, 130000, { priceBonus: 185, priceMult: 1.48, takoCost: 0, bestHeatZone: 'ultra' }, ['non_tako', 'meat', 'osaka', 'rich'], { color: '#78350f' }),
  makeItem('fil_mentaiko', 'filling', '博多辛子明太子', 2, 78000, { priceBonus: 125, priceMult: 1.38, takoCost: 0, bestHeatZone: 'mid' }, ['non_tako', 'mentai', 'monja', 'spicy'], { color: '#f43f5e' }),
  makeItem('fil_bacon', 'filling', '厚切りベーコン', 2, 108000, { priceBonus: 155, priceMult: 1.44, takoCost: 0, bestHeatZone: 'ultra' }, ['non_tako', 'meat', 'sinful', 'junk'], { color: '#dc2626' }),

  // --- 特殊・狂気・宇宙 3種 ---
  makeItem('fil_habanero', 'filling', 'ハバネロ丸ごと', 2, 150000, { priceBonus: 220, priceMult: 1.55, takoCost: 0, bestHeatZone: 'ultra', buzzBonus: 0.5 }, ['non_tako', 'spicy', 'russian', 'madness'], { color: '#ef4444' }, 8),
  makeItem('fil_char_dummy', 'filling', '焦げ専用ダミー芯', 2, 45000, { priceBonus: 10, priceMult: 0.9, cookSpeedMult: 1.65, takoCost: 0, bestHeatZone: 'ultra', charChanceBonus: 0.4 }, ['char', 'madness', 'furnace'], { color: '#292524', accent: '#f97316' }, 5),
  makeItem('fil_blackhole', 'filling', 'マイクロブラックホール核', 4, 120000000, { priceBonus: 15000, priceMult: 5.0, takoCost: 0, bestHeatZone: 'ultra' }, ['cosmic', 'black', 'madness', 'blackhole'], { color: '#09090b', accent: '#a855f7' }),

  // =========================================================================
  // 5. ベースタレ (baseSauce) - 14種
  // =========================================================================
  makeItem('base_yatai', 'baseSauce', '屋台ソース', 1, 0, { priceMult: 1.0 }, ['classic', 'sauce', 'yatai', 'osaka'], { color: '#5c2410' }),
  makeItem('base_doro', 'baseSauce', '大阪どろソース', 1, 1600, { priceBonus: 18, priceMult: 1.12 }, ['osaka', 'sauce', 'spicy', 'classic'], { color: '#3f1508' }),
  makeItem('base_shoyu', 'baseSauce', '焦がししょうゆ', 1, 900, { priceBonus: 12, priceMult: 1.08 }, ['classic', 'plain', 'artisan', 'aroma'], { color: '#6b3410' }),
  makeItem('base_salt', 'baseSauce', '岩塩ペッパー', 2, 15000, { priceBonus: 36, priceMult: 1.18 }, ['plain', 'artisan', 'crispy'], { color: '#e2e8f0' }),
  makeItem('base_ponzu', 'baseSauce', '柚子ポン酢', 2, 24000, { priceBonus: 48, priceMult: 1.22 }, ['ponzu', 'akashi', 'kyoto', 'light'], { color: '#78350f' }),
  makeItem('base_dashi', 'baseSauce', '特製一番出汁', 2, 45000, { priceBonus: 78, priceMult: 1.32 }, ['akashi', 'dashi', 'umami', 'kyoto'], { color: '#f59e0b' }),
  makeItem('base_gochujang', 'baseSauce', '旨辛コチュジャン', 2, 56000, { priceBonus: 82, priceMult: 1.28 }, ['spicy', 'sinful', 'russian'], { color: '#b91c1c' }),
  makeItem('base_teriyaki', 'baseSauce', '照り焼き甘ダレ', 2, 38000, { priceBonus: 62, priceMult: 1.24 }, ['sweet', 'junk', 'sinful'], { color: '#7c2d12' }),
  makeItem('base_garbutter', 'baseSauce', 'ガーリックバター醤油', 2, 88000, { priceBonus: 120, priceMult: 1.38 }, ['sinful', 'garlic', 'butter', 'junk'], { color: '#ca8a04' }),
  makeItem('base_genovese', 'baseSauce', 'バジルジェノベーゼ', 2, 110000, { priceBonus: 138, priceMult: 1.4 }, ['italian', 'western', 'creative'], { color: '#15803d' }),
  makeItem('base_tomato', 'baseSauce', '完熟トマトバジル', 2, 98000, { priceBonus: 126, priceMult: 1.36 }, ['italian', 'western', 'creative'], { color: '#dc2626' }),
  makeItem('base_curry', 'baseSauce', 'スパイス屋台カレー', 2, 125000, { priceBonus: 152, priceMult: 1.44 }, ['curry', 'spicy', 'creative', 'junk'], { color: '#a16207' }),
  makeItem('base_ankake', 'baseSauce', '京風とろみあんかけ', 2, 148000, { priceBonus: 175, priceMult: 1.48, freshnessMult: 1.25 }, ['kyoto', 'akashi', 'ankake', 'dashi'], { color: '#d97706' }),
  makeItem('base_concept', 'baseSauce', '超濃縮／概念ソース', 4, 85000000, { priceBonus: 8000, priceMult: 3.8 }, ['cosmic', 'madness', 'sauce'], { color: '#4c1d95' }),

  // =========================================================================
  // 6. 追いソース (extraSauce) - 12種
  // =========================================================================
  makeItem('ext_mayo', 'extraSauce', '定番マヨ', 1, 0, { priceMult: 1.0 }, ['classic', 'mayo', 'yatai', 'osaka'], { color: '#fef9c3' }),
  makeItem('ext_karashi', 'extraSauce', 'からしマヨ', 1, 1800, { priceBonus: 18, priceMult: 1.12 }, ['osaka', 'mayo', 'spicy'], { color: '#fde047' }),
  makeItem('ext_mentai', 'extraSauce', '明太マヨ', 2, 22000, { priceBonus: 48, priceMult: 1.22 }, ['mayo', 'mentai', 'monja', 'rich'], { color: '#fda4af' }),
  makeItem('ext_wasabi', 'extraSauce', 'わさびマヨ', 2, 32000, { priceBonus: 58, priceMult: 1.24 }, ['mayo', 'artisan', 'kyoto'], { color: '#bef264' }),
  makeItem('ext_garlic', 'extraSauce', 'ガーリックマヨ', 2, 48000, { priceBonus: 78, priceMult: 1.3 }, ['mayo', 'garlic', 'sinful', 'junk'], { color: '#fef08a' }),
  makeItem('ext_smoked', 'extraSauce', '燻製マヨ', 2, 82000, { priceBonus: 112, priceMult: 1.36 }, ['mayo', 'aroma', 'artisan'], { color: '#e7cba9' }),
  makeItem('ext_tartar', 'extraSauce', '濃厚タルタル', 2, 66000, { priceBonus: 98, priceMult: 1.34 }, ['mayo', 'tartar', 'sinful', 'egg'], { color: '#fffbeb' }),
  makeItem('ext_cheese', 'extraSauce', '溺れチェダーチーズ', 2, 92000, { priceBonus: 132, priceMult: 1.42 }, ['cheese', 'sinful', 'western', 'junk'], { color: '#f59e0b' }),
  makeItem('ext_sweetchili', 'extraSauce', 'スイートチリ', 2, 54000, { priceBonus: 80, priceMult: 1.28 }, ['spicy', 'sweet', 'creative'], { color: '#f97316' }),
  makeItem('ext_ponzujelly', 'extraSauce', 'おろしポン酢ジュレ', 2, 118000, { priceBonus: 145, priceMult: 1.42 }, ['ponzu', 'akashi', 'kyoto', 'light'], { color: '#d97706' }),
  makeItem('ext_truffle_cream', 'extraSauce', 'トリュフクリーム', 2, 240000, { priceBonus: 260, priceMult: 1.58 }, ['luxury', 'truffle', 'sinful', 'creamy'], { color: '#f5f5f4' }),
  makeItem('ext_microfoam', 'extraSauce', '高圧マイクロフォームマヨ', 3, 3500000, { priceBonus: 720, priceMult: 2.0 }, ['science', 'mayo', 'fluffy'], { color: '#ffffff' }),

  // =========================================================================
  // 7. 仕上げトッピング (topping) - 18種（最大3枠）
  // =========================================================================
  makeItem('top_katsuo', 'topping', '花かつお', 1, 0, { priceBonus: 4, priceMult: 1.03 }, ['classic', 'yatai', 'osaka', 'umami'], { color: '#d6a47c' }),
  makeItem('top_aonori', 'topping', '青のり', 1, 0, { priceBonus: 4, priceMult: 1.03 }, ['classic', 'yatai', 'osaka', 'aonori'], { color: '#22c55e' }),
  makeItem('top_kezuriko', 'topping', '魚粉・削り粉', 1, 1200, { priceBonus: 12, priceMult: 1.08 }, ['umami', 'classic', 'aroma'], { color: '#a8896c' }),
  makeItem('top_kujonegi', 'topping', 'どっさり九条ネギ', 2, 18000, { priceBonus: 36, priceMult: 1.18 }, ['negi', 'kyoto', 'akashi', 'light'], { color: '#16a34a' }),
  makeItem('top_shiraga', 'topping', '白髪ネギ', 2, 26000, { priceBonus: 44, priceMult: 1.18 }, ['negi', 'artisan', 'aroma'], { color: '#f8fafc' }),
  makeItem('top_oroshi', 'topping', '大根おろし', 2, 32000, { priceBonus: 52, priceMult: 1.2 }, ['ponzu', 'akashi', 'light'], { color: '#f1f5f9' }),
  makeItem('top_ontama', 'topping', 'とろ〜り温泉卵', 2, 74000, { priceBonus: 98, priceMult: 1.3 }, ['egg', 'sinful', 'rich', 'flashy'], { color: '#fbbf24' }),
  makeItem('top_tororo', 'topping', 'とろろ昆布', 2, 46000, { priceBonus: 66, priceMult: 1.24 }, ['akashi', 'kyoto', 'umami', 'dashi'], { color: '#d6d3d1' }),
  makeItem('top_kizaminori', 'topping', '刻み海苔', 2, 22000, { priceBonus: 38, priceMult: 1.16 }, ['classic', 'plain', 'mentai'], { color: '#1e293b' }),
  makeItem('top_friedonion', 'topping', 'フライドオニオン', 2, 58000, { priceBonus: 82, priceMult: 1.26 }, ['crispy', 'sinful', 'junk', 'curry'], { color: '#b45309' }),
  makeItem('top_parmesan', 'topping', '削り粉チーズ', 2, 64000, { priceBonus: 88, priceMult: 1.28 }, ['cheese', 'italian', 'western'], { color: '#fef3c7' }),
  makeItem('top_itotogarashi', 'topping', '糸唐辛子', 2, 50000, { priceBonus: 72, priceMult: 1.22, buzzBonus: 0.15 }, ['spicy', 'russian', 'flashy'], { color: '#ef4444' }),
  makeItem('top_aburimayo', 'topping', '焦がしマヨ炙り', 2, 105000, { priceBonus: 132, priceMult: 1.36 }, ['mayo', 'sinful', 'aroma', 'char'], { color: '#d97706' }),
  makeItem('top_oba', 'topping', '刻み大葉', 2, 38000, { priceBonus: 58, priceMult: 1.2 }, ['light', 'ponzu', 'kyoto'], { color: '#15803d' }),
  makeItem('top_snack', 'topping', '砕きスナック', 2, 42000, { priceBonus: 64, priceMult: 1.22 }, ['junk', 'crunchy', 'monja', 'creative'], { color: '#f59e0b' }),
  makeItem('top_goldleaf', 'topping', '食用金箔', 3, 2200000, { priceBonus: 650, priceMult: 1.8, buzzBonus: 0.4 }, ['gold', 'luxury', 'flashy'], { color: '#fde047' }),
  makeItem('top_glownori', 'topping', '発光プランクトン海苔', 3, 5500000, { priceBonus: 1100, priceMult: 2.1 }, ['science', 'bio', 'flashy'], { color: '#2dd4bf' }),
  makeItem('top_aurorakatsuo', 'topping', 'オーロラ鰹節', 4, 70000000, { priceBonus: 7200, priceMult: 3.4 }, ['cosmic', 'flashy', 'umami'], { color: '#38bdf8', accent: '#e879f9' }),
];

export const ITEMS_BY_ID = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

export const ITEMS_BY_LAYER = Object.fromEntries(
  LAYER_ORDER.map((layer) => [layer, ITEMS.filter((it) => it.layer === layer)])
);

export const STARTER_UNLOCKED_ITEMS = [
  'bat_wheat',
  'mix_tenkasu',
  'mix_aonegi',
  'oil_salad',
  'fil_madako',
  'base_yatai',
  'ext_mayo',
  'top_katsuo',
  'top_aonori',
];

export const DEFAULT_LOADOUT = {
  batter: 'bat_wheat',
  mixin: ['mix_tenkasu', 'mix_aonegi'],
  oil: 'oil_salad',
  filling: 'fil_madako',
  baseSauce: 'base_yatai',
  extraSauce: 'ext_mayo',
  topping: ['top_katsuo', 'top_aonori'],
};

/**
 * 7層ロードアウト + 鉄板上の全ペイント具材から合算パラメータ＆タグを算出
 */
export function evaluateLoadout(loadout = DEFAULT_LOADOUT, slotFillingIds = []) {
  let priceBonus = 0;
  let priceMult = 1.0;
  let cookSpeedMult = 1.0;
  let freshnessMult = 1.0;
  let buzzBonus = 0;
  const tagCounts = new Map();
  const equippedIds = new Set();

  const addItem = (id, weight = 1) => {
    const item = ITEMS_BY_ID[id];
    if (!item) return;
    equippedIds.add(id);
    if (weight > 0) {
      priceBonus += (item.stats.priceBonus || 0) * weight;
      priceMult *= 1 + ((item.stats.priceMult || 1) - 1) * weight;
      cookSpeedMult *= 1 + ((item.stats.cookSpeedMult || 1) - 1) * weight;
      freshnessMult *= 1 + ((item.stats.freshnessMult || 1) - 1) * weight;
      buzzBonus += (item.stats.buzzBonus || 0) * weight;
    }
    for (const tag of item.tags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  };

  addItem(loadout.batter);
  addItem(loadout.oil);
  addItem(loadout.baseSauce);
  addItem(loadout.extraSauce);

  const mixins = Array.isArray(loadout.mixin) ? loadout.mixin : [];
  for (const id of mixins.slice(0, 3)) addItem(id);

  const toppings = Array.isArray(loadout.topping) ? loadout.topping : [];
  for (const id of toppings.slice(0, 3)) addItem(id);

  // 具材は穴ごとに個別評価されるため、共通ロードアウトではタグ集約用に混在具材をすべて収集
  const uniqueFillings = new Set(
    slotFillingIds.length > 0 ? slotFillingIds : [loadout.filling || 'fil_madako']
  );
  for (const fid of uniqueFillings) {
    const item = ITEMS_BY_ID[fid];
    if (!item) continue;
    equippedIds.add(fid);
    for (const tag of item.tags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }

  return {
    priceBonus,
    priceMult,
    cookSpeedMult,
    freshnessMult,
    buzzBonus,
    tagCounts,
    equippedIds,
  };
}

/**
 * 新食材開発（フェーズ対応の段階アンロック）で次に出現する候補を取得
 */
export function getNextResearchCandidate(unlockedSet, currentPhase = 2, preferChar = false) {
  const locked = ITEMS.filter(
    (it) => it.phase <= currentPhase && !unlockedSet.has(it.id)
  );
  if (locked.length === 0) return null;

  if (preferChar) {
    const charPool = locked.filter(
      (it) => it.charCost > 0 || it.tags.includes('spicy') || it.tags.includes('char') || it.tags.includes('madness')
    );
    if (charPool.length > 0) {
      charPool.sort((a, b) => a.cost - b.cost);
      return charPool[0];
    }
  }

  // 安い順の上位5件からランダムに選び、進行感とガチャのワクワク感を両立
  locked.sort((a, b) => a.phase - b.phase || a.cost - b.cost);
  const windowSize = Math.min(4, locked.length);
  return locked[Math.floor(Math.random() * windowSize)];
}

/**
 * 次の新食材開発コスト（アンロック数に応じて段階上昇）
 */
export function getResearchCost(unlockedCount) {
  const extra = Math.max(0, unlockedCount - STARTER_UNLOCKED_ITEMS.length);
  return Math.floor(350 * Math.pow(1.24, extra));
}
