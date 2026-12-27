/**
 * 鉄板スロット状態遷移・熱分布ヒートマップ・穴別具材・Phase 3タコ在庫枯渇フォールバック・オフライン収益計算
 */

import { ITEMS_BY_ID } from '../config/items.js';

export const SLOT_STATE = {
  EMPTY: 'EMPTY',
  COOKING: 'COOKING',
  READY: 'READY',
  BURNT: 'BURNT',
};

export const HALF_COOK_TIME = 4.0;
export const FLIP_ZONE_START = 0.50;
export const FLIP_ZONE_END = 1.00;
export const FLIP_GRACE_END = 1.18;
export const JUST_ZONE_START = 0.70;
export const JUST_ZONE_END = 0.80;
export const OVERCOOK_BURN_RATIO = 1.65;
export const READY_BURN_EXTRA_SEC = 10.0;

export const FRESHNESS_MAX = 2.0;
export const FRESHNESS_MIN = 0.8;
export const JUST_QUALITY_MULT = 1.2;
export const HEAT_MATCH_BONUS = 1.35;
export const TAKO_SHORTAGE_REV_MULT = 0.1; // タコ枯渇フォールバック: 売上1/10
export const TAKO_SHORTAGE_BURN_PENALTY = 0.36; // タコ枯渇フォールバック: 焦げ率UP

export const HEAT_ZONES = {
  mid: { id: 'mid', label: '中温', speedMult: 1.0 },
  high: { id: 'high', label: '高温', speedMult: 1.5 },
  ultra: { id: 'ultra', label: '超高温', speedMult: 2.2 },
};

export function getHeatZoneForIndex(index, cols, rows) {
  if (cols * rows < 24) return 'mid';
  const r = Math.floor(index / cols);
  const c = index % cols;
  if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) return 'mid';

  const midRowMin = Math.floor(rows / 2) - 1;
  const midRowMax = Math.floor(rows / 2);
  const midColMin = Math.floor(cols / 2) - 1;
  const midColMax = Math.floor(cols / 2);
  if (r >= midRowMin && r <= midRowMax && c >= midColMin && c <= midColMax) {
    return 'ultra';
  }
  return 'high';
}

export function createSlot(index, defaultFilling = 'fil_madako') {
  return {
    index,
    state: SLOT_STATE.EMPTY,
    fillingId: defaultFilling,
    heatZone: 'mid',
    flips: 0,
    cookTime: 0,
    progress: 0,
    qualityMult: 1.0,
    justCount: 0,
    heatMatched: false,
    isSpicy: false,
    takoShortage: false, // タコ在庫0%時にタコ具材を焼いた場合のフォールバックフラグ
    readyAge: 0,
    freshness: FRESHNESS_MAX,
    // 描画アニメーション値
    wobble: 0,
    flipAnim: 0,
    pourAnim: 0,
    justFlash: 0,
    burnFlash: 0,
    autoPickAnim: 0,
    paintFlash: 0,
    seed: (index * 1.6180339 + 0.37) % 1,
  };
}

export function isFlipReady(slot) {
  return (
    slot.state === SLOT_STATE.COOKING &&
    slot.progress >= FLIP_ZONE_START &&
    slot.progress <= FLIP_GRACE_END
  );
}

export function isJustWindow(slot) {
  return (
    slot.state === SLOT_STATE.COOKING &&
    slot.progress >= JUST_ZONE_START &&
    slot.progress <= JUST_ZONE_END
  );
}

export class TakoyakiPlate {
  constructor(initialCount = 6, defaultFilling = 'fil_madako') {
    this.slots = [];
    this.defaultFilling = defaultFilling;
    this.autoPickAccum = 0;
    this.vibeAccum = 0;
    this.parallelAccum = 0;
    this.ensureGrid(3, 2, defaultFilling);
  }

  ensureGrid(cols, rows, defaultFilling = this.defaultFilling) {
    this.defaultFilling = defaultFilling;
    const targetCount = cols * rows;
    while (this.slots.length < targetCount) {
      this.slots.push(createSlot(this.slots.length, defaultFilling));
    }
    if (this.slots.length > targetCount) {
      this.slots.length = targetCount;
    }
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].index = i;
      this.slots[i].heatZone = getHeatZoneForIndex(i, cols, rows);
    }
  }

  reset(cols = 3, rows = 2, defaultFilling = 'fil_madako') {
    this.slots = [];
    this.autoPickAccum = 0;
    this.vibeAccum = 0;
    this.parallelAccum = 0;
    this.ensureGrid(cols, rows, defaultFilling);
  }

  paintSlotFilling(slotIndex, fillingId) {
    const slot = this.slots[slotIndex];
    if (!slot || !ITEMS_BY_ID[fillingId]) return false;
    if (slot.fillingId === fillingId) {
      slot.paintFlash = 0.65;
      return false;
    }
    slot.fillingId = fillingId;
    slot.paintFlash = 1.0;
    return true;
  }

  paintAllFillings(fillingId) {
    if (!ITEMS_BY_ID[fillingId]) return;
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].fillingId = fillingId;
      this.slots[i].paintFlash = 1.0;
    }
  }

  getSlotFillingIds() {
    return this.slots.map((s) => s.fillingId);
  }

  /**
   * 現在の鉄板の具材構成からタコ消費統計を算出
   */
  getPlateTakoProfile() {
    let totalTakoCost = 0;
    let takoHoleCount = 0;
    let charDummyCount = 0;
    const n = Math.max(1, this.slots.length);
    for (let i = 0; i < this.slots.length; i++) {
      const fid = this.slots[i].fillingId;
      if (fid === 'fil_char_dummy') charDummyCount++;
      const it = ITEMS_BY_ID[fid];
      const tc = it ? it.stats.takoCost || 0 : 0;
      if (tc > 0) {
        totalTakoCost += tc;
        takoHoleCount++;
      }
    }
    return {
      avgTakoCost: totalTakoCost / n,
      takoRatio: takoHoleCount / n,
      charDummyRatio: charDummyCount / n,
    };
  }

  update(dt, stats, heatPaused = false) {
    const events = [];
    const baseSpeed = stats.activeSpeedMult;
    const decaySec = stats.freshnessDecaySec;

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];

      if (s.wobble > 0) s.wobble = Math.max(0, s.wobble - dt * 3.8);
      if (s.flipAnim > 0) s.flipAnim = Math.max(0, s.flipAnim - dt * 4.4);
      if (s.pourAnim > 0) s.pourAnim = Math.max(0, s.pourAnim - dt * 4.6);
      if (s.justFlash > 0) s.justFlash = Math.max(0, s.justFlash - dt * 2.2);
      if (s.burnFlash > 0) s.burnFlash = Math.max(0, s.burnFlash - dt * 2.0);
      if (s.autoPickAnim > 0) s.autoPickAnim = Math.max(0, s.autoPickAnim - dt * 3.4);
      if (s.paintFlash > 0) s.paintFlash = Math.max(0, s.paintFlash - dt * 3.2);

      if (heatPaused) continue;

      const filling = ITEMS_BY_ID[s.fillingId];
      const fillingSpeed = filling ? filling.stats.cookSpeedMult || 1 : 1;
      const zoneMult = stats.hasHeatMap
        ? (HEAT_ZONES[s.heatZone] ? HEAT_ZONES[s.heatZone].speedMult : 1.0)
        : 1.0;
      const holeSpeed = baseSpeed * zoneMult * fillingSpeed;

      let burnRatio = OVERCOOK_BURN_RATIO;
      if (filling && filling.stats.charChanceBonus > 0) {
        burnRatio -= filling.stats.charChanceBonus;
      }
      if (s.takoShortage) {
        // タコなし焼きは焦げやすい！
        burnRatio = Math.max(1.06, burnRatio - TAKO_SHORTAGE_BURN_PENALTY);
      }

      if (s.state === SLOT_STATE.COOKING) {
        s.cookTime += dt * holeSpeed;
        s.progress = s.cookTime / HALF_COOK_TIME;
        if (s.progress >= burnRatio) {
          this._burnSlot(s);
          events.push({ type: 'burn', slotIndex: i });
        }
      } else if (s.state === SLOT_STATE.READY) {
        s.readyAge += dt;
        const ratio = Math.min(1, s.readyAge / decaySec);
        s.freshness = FRESHNESS_MAX - (FRESHNESS_MAX - FRESHNESS_MIN) * ratio;

        const readyBurnLimit = s.takoShortage
          ? decaySec * 0.5 + 3.5
          : decaySec + READY_BURN_EXTRA_SEC;
        if (s.readyAge >= readyBurnLimit) {
          this._burnSlot(s);
          events.push({ type: 'burn', slotIndex: i });
        }
      }
    }

    // 1. 自動千枚通し（Phase 1）
    if (!heatPaused && stats.autoPickCount > 0) {
      this.autoPickAccum += dt * stats.autoPickCount * stats.buzzCustomerMult;
      let safety = 0;
      while (this.autoPickAccum >= 1.2 && safety < 12) {
        this.autoPickAccum -= 1.2;
        safety++;
        const evt = this._runAutoPick(stats, false);
        if (evt) {
          events.push(evt);
        } else {
          this.autoPickAccum = Math.min(this.autoPickAccum, 0.9);
          break;
        }
      }
    }

    // 2. 高速振動オートターン（Phase 2）
    if (!heatPaused && stats.vibeLv > 0) {
      const actionsPerSec = (2.6 + stats.vibeLv * 2.8) * stats.buzzCustomerMult;
      this.vibeAccum += dt * actionsPerSec;
      let safety = 0;
      while (this.vibeAccum >= 1.0 && safety < 18) {
        this.vibeAccum -= 1.0;
        safety++;
        const evt = this._runAutoPick(stats, true);
        if (evt) {
          events.push(evt);
        } else {
          this.vibeAccum = Math.min(this.vibeAccum, 0.6);
          break;
        }
      }
    }

    // 3. 並列鉄板ライン（バックヤード増設ライン × 巨大小麦プラント）
    if (!heatPaused && stats.parallelLines > 0) {
      const perLinePps =
        stats.holeCount *
        Math.min(34, stats.activeSpeedMult) *
        0.16 *
        stats.buzzCustomerMult *
        (stats.wheatFactoryMult || 1);
      const totalParallelPps = stats.parallelLines * perLinePps;
      this.parallelAccum += dt * totalParallelPps;
      const count = Math.floor(this.parallelAccum);
      if (count > 0) {
        this.parallelAccum -= count;
        const profile = this.getPlateTakoProfile();
        const sampleSlot = this.slots[Math.floor(Math.random() * this.slots.length)];
        const baseUnitRev = this._computeSlotRevenue(sampleSlot, stats, 1.85, 1.1, false);

        // タコ枯渇時はタコ具材比率分だけ売上1/10フォールバック（非タコ具材へ塗り替えれば満額維持！）
        const shortageFrac = stats.takoDepleted ? profile.takoRatio : 0;
        const effectiveMult = (1 - shortageFrac) + shortageFrac * TAKO_SHORTAGE_REV_MULT;
        const takoUsed = stats.phase3Unlocked ? count * profile.avgTakoCost : 0;

        const spicyChance = stats.hasRussian ? 0.05 : 0;
        const hasSpicy = spicyChance > 0 && Math.random() < 1 - Math.pow(1 - spicyChance, count);
        events.push({
          type: 'parallel_serve',
          count,
          revenue: Math.round(baseUnitRev * effectiveMult * count),
          freshness: 1.85,
          isSpicy: hasSpicy,
          takoUsed,
          takoShortage: shortageFrac > 0.5,
        });
      }
    }

    return events;
  }

  _burnSlot(slot) {
    slot.state = SLOT_STATE.BURNT;
    slot.progress = 0;
    slot.cookTime = 0;
    slot.readyAge = 0;
    slot.takoShortage = false;
    slot.burnFlash = 1.0;
  }

  _runAutoPick(stats, allowAutoPour) {
    let bestFlip = null;
    let bestFlipScore = -1;

    for (const s of this.slots) {
      if (s.fillingId === 'fil_char_dummy') continue;
      if (isFlipReady(s)) {
        const score = s.progress >= JUST_ZONE_START ? s.progress + 1.0 : s.progress;
        if (score > bestFlipScore) {
          bestFlipScore = score;
          bestFlip = s;
        }
      }
    }
    if (bestFlip) {
      const evt = this.interactSlot(bestFlip.index, stats, { isAuto: true });
      if (evt) {
        bestFlip.autoPickAnim = 1.0;
        return evt;
      }
    }

    let bestReady = null;
    let bestReadyAge = -1;
    for (const s of this.slots) {
      if (s.state === SLOT_STATE.READY && s.readyAge > bestReadyAge) {
        bestReadyAge = s.readyAge;
        bestReady = s;
      }
    }
    if (bestReady) {
      const evt = this.interactSlot(bestReady.index, stats, { isAuto: true });
      if (evt) {
        bestReady.autoPickAnim = 1.0;
        return evt;
      }
    }

    if (allowAutoPour) {
      for (const s of this.slots) {
        if (s.state === SLOT_STATE.EMPTY) {
          const evt = this.interactSlot(s.index, stats, { isAuto: true });
          if (evt) return evt;
        }
      }
      for (const s of this.slots) {
        if (s.state === SLOT_STATE.BURNT) {
          const evt = this.interactSlot(s.index, stats, { isAuto: true });
          if (evt) return evt;
        }
      }
    }

    return null;
  }

  _computeSlotRevenue(slot, stats, freshness, qualityMult, takoShortage = false) {
    const filling = ITEMS_BY_ID[slot ? slot.fillingId : this.defaultFilling];
    const fBonus = filling ? filling.stats.priceBonus || 0 : 0;
    const fMult = filling ? filling.stats.priceMult || 1.0 : 1.0;
    const heatMatched =
      stats.hasHeatMap &&
      slot &&
      filling &&
      filling.stats.bestHeatZone !== 'any' &&
      filling.stats.bestHeatZone === slot.heatZone;
    const heatMult = heatMatched ? HEAT_MATCH_BONUS : 1.0;
    const shortageMult = takoShortage ? TAKO_SHORTAGE_REV_MULT : 1.0;
    return (
      (stats.basePrice + fBonus) *
      fMult *
      freshness *
      qualityMult *
      heatMult *
      stats.buzzPriceMult *
      shortageMult
    );
  }

  interactSlot(slotIndex, stats, options = {}) {
    const slot = this.slots[slotIndex];
    if (!slot) return null;
    const isAuto = Boolean(options.isAuto);

    // 1. EMPTY -> 生地＆具材投入
    if (slot.state === SLOT_STATE.EMPTY) {
      const filling = ITEMS_BY_ID[slot.fillingId];
      const takoCost = filling ? filling.stats.takoCost || 0 : 0;
      const isShortage = Boolean(stats.phase3Unlocked && takoCost > 0 && stats.takoDepleted);

      slot.state = SLOT_STATE.COOKING;
      slot.flips = 0;
      slot.cookTime = 0;
      slot.progress = 0;
      slot.qualityMult = 1.0;
      slot.justCount = 0;
      slot.heatMatched = Boolean(
        stats.hasHeatMap &&
          filling &&
          filling.stats.bestHeatZone !== 'any' &&
          filling.stats.bestHeatZone === slot.heatZone
      );
      slot.isSpicy = false;
      slot.takoShortage = isShortage;
      slot.readyAge = 0;
      slot.freshness = FRESHNESS_MAX;
      slot.pourAnim = 1.0;

      return {
        type: 'pour',
        slotIndex,
        takoUsed: stats.phase3Unlocked && !isShortage ? takoCost : 0,
        takoShortage: isShortage,
        isAuto,
      };
    }

    // 2. COOKING -> 返し可能ゾーンならクルッと返す / 生焼けならプルッと無反応
    if (slot.state === SLOT_STATE.COOKING) {
      if (!isFlipReady(slot)) {
        slot.wobble = 1.0;
        return { type: 'raw_jiggle', slotIndex, isAuto };
      }

      const just = isJustWindow(slot);
      if (just) {
        slot.qualityMult *= JUST_QUALITY_MULT;
        slot.justCount += 1;
        slot.justFlash = 1.0;
      }

      slot.flips += 1;
      slot.flipAnim = 1.0;

      if (slot.flips >= 2) {
        slot.state = SLOT_STATE.READY;
        slot.cookTime = 0;
        slot.progress = 1;
        slot.readyAge = 0;
        slot.freshness = FRESHNESS_MAX;

        const spicyProb =
          slot.fillingId === 'fil_habanero'
            ? 0.35
            : stats.hasRussian
              ? 0.05
              : 0;
        slot.isSpicy = spicyProb > 0 && Math.random() < spicyProb;

        return {
          type: 'flip',
          slotIndex,
          just,
          completed: true,
          flips: slot.flips,
          isSpicy: slot.isSpicy,
          isAuto,
        };
      }

      slot.cookTime = 0;
      slot.progress = 0;
      return {
        type: 'flip',
        slotIndex,
        just,
        completed: false,
        flips: slot.flips,
        isAuto,
      };
    }

    // 3. READY -> 回収して売上計上
    if (slot.state === SLOT_STATE.READY) {
      const freshness = slot.freshness;
      const qualityMult = slot.qualityMult;
      const justCount = slot.justCount;
      const isSpicy = slot.isSpicy;
      const heatMatched = slot.heatMatched;
      const takoShortage = slot.takoShortage;
      const fillingId = slot.fillingId;
      const revenue = Math.round(
        this._computeSlotRevenue(slot, stats, freshness, qualityMult, takoShortage)
      );

      slot.state = SLOT_STATE.EMPTY;
      slot.flips = 0;
      slot.cookTime = 0;
      slot.progress = 0;
      slot.qualityMult = 1.0;
      slot.justCount = 0;
      slot.isSpicy = false;
      slot.takoShortage = false;
      slot.readyAge = 0;
      slot.freshness = FRESHNESS_MAX;

      return {
        type: 'collect',
        slotIndex,
        revenue,
        freshness,
        qualityMult,
        justCount,
        isSpicy,
        heatMatched,
        takoShortage,
        fillingId,
        isAuto,
      };
    }

    // 4. BURNT -> こそぎ落として炭化燃料炉へ
    if (slot.state === SLOT_STATE.BURNT) {
      slot.state = SLOT_STATE.EMPTY;
      slot.flips = 0;
      slot.cookTime = 0;
      slot.progress = 0;
      slot.qualityMult = 1.0;
      slot.justCount = 0;
      slot.isSpicy = false;
      slot.takoShortage = false;
      slot.readyAge = 0;
      slot.freshness = FRESHNESS_MAX;
      slot.burnFlash = 0;

      return {
        type: 'scrape',
        slotIndex,
        charGained: 1,
        isAuto,
      };
    }

    return null;
  }

  /**
   * オフライン収益の一括定常出力計算（自動ピックまたは工場ライン稼働時）
   */
  computeOfflineReport(elapsedSec, stats, currentTakoStock) {
    const cappedSec = Math.min(86400, Math.max(0, elapsedSec));
    const hasAuto =
      stats.autoPickCount > 0 ||
      stats.vibeLv > 0 ||
      stats.parallelLines > 0 ||
      stats.takoSupplyPerSec > 0;
    if (!hasAuto || cappedSec < 10) return null;

    const profile = this.getPlateTakoProfile();

    // 自動稼働時の定常秒間提供個数（メイン鉄板＋並列ライン）
    let mainPps = 0;
    if (stats.vibeLv > 0) {
      const actionsPerSec = 2.6 + stats.vibeLv * 2.8;
      // 1個完成 = 投入+返し2回+回収 = 4アクション相当
      mainPps = Math.min(
        (stats.holeCount * stats.activeSpeedMult) / 8.0,
        actionsPerSec / 4.0
      );
    } else if (stats.autoPickCount > 0) {
      // 自動千枚通しのみの場合は放置時の定常補助出力
      mainPps = (stats.autoPickCount / 1.2) * 0.25;
    }

    const parallelPps =
      stats.parallelLines > 0
        ? stats.parallelLines *
          stats.holeCount *
          Math.min(34, stats.activeSpeedMult) *
          0.16 *
          (stats.wheatFactoryMult || 1)
        : 0;

    const totalPps = mainPps + parallelPps;
    const sampleSlot = this.slots[0];
    const avgUnitRev = this._computeSlotRevenue(sampleSlot, stats, 1.75, 1.05, false);

    // Phase 3 タコ収支計算（枯渇前後で時間帯を分割して正確算出）
    const demandPerSec = stats.phase3Unlocked ? totalPps * profile.avgTakoCost : 0;
    const supplyPerSec = stats.phase3Unlocked ? stats.takoSupplyPerSec : 0;
    const netTakoPerSec = supplyPerSec - demandPerSec;

    let normalSec = cappedSec;
    let depletedSec = 0;
    let endTakoStock = currentTakoStock;

    if (stats.phase3Unlocked) {
      if (netTakoPerSec < 0) {
        const timeToEmpty = currentTakoStock / Math.abs(netTakoPerSec);
        if (timeToEmpty < cappedSec) {
          normalSec = Math.max(0, timeToEmpty);
          depletedSec = cappedSec - normalSec;
          endTakoStock = 0;
        } else {
          endTakoStock = currentTakoStock + netTakoPerSec * cappedSec;
        }
      } else {
        endTakoStock = currentTakoStock + netTakoPerSec * cappedSec;
      }
    }

    const depletedRevMult =
      (1 - profile.takoRatio) + profile.takoRatio * TAKO_SHORTAGE_REV_MULT;

    const earnedMoney = Math.round(
      totalPps * avgUnitRev * (normalSec + depletedSec * depletedRevMult)
    );
    const totalPieces = Math.round(totalPps * cappedSec);
    const takoDelta = Math.round(endTakoStock - currentTakoStock);

    // 焦げ収支（ダミー芯配置 or 枯渇中の焦げ or 焦げ発電所の消費）
    const charGenPerSec =
      profile.charDummyRatio * (stats.vibeLv > 0 ? 0.6 : 0.15) +
      (depletedSec > 0 ? 0.25 * (depletedSec / cappedSec) : 0);
    const charDelta = Math.round(charGenPerSec * cappedSec);

    if (earnedMoney <= 0 && takoDelta === 0 && charDelta === 0) return null;

    return {
      elapsedSec: Math.round(cappedSec),
      earnedMoney,
      totalPieces,
      takoDelta,
      charDelta,
      ranOutOfTako: depletedSec > 0 && profile.takoRatio > 0,
    };
  }

  serialize() {
    return this.slots.map((s) => ({
      state: s.state,
      fillingId: s.fillingId,
      flips: s.flips,
      cookTime: Number(s.cookTime.toFixed(3)),
      progress: Number(s.progress.toFixed(3)),
      qualityMult: Number(s.qualityMult.toFixed(3)),
      justCount: s.justCount,
      isSpicy: Boolean(s.isSpicy),
      takoShortage: Boolean(s.takoShortage),
      readyAge: Number(s.readyAge.toFixed(3)),
      freshness: Number(s.freshness.toFixed(3)),
    }));
  }

  hydrate(savedSlots, cols, rows, defaultFilling = 'fil_madako') {
    this.reset(cols, rows, defaultFilling);
    if (!Array.isArray(savedSlots)) return;
    const len = Math.min(savedSlots.length, this.slots.length);
    for (let i = 0; i < len; i++) {
      const src = savedSlots[i];
      if (!src) continue;
      const dst = this.slots[i];
      if (SLOT_STATE[src.state]) dst.state = src.state;
      if (src.fillingId && ITEMS_BY_ID[src.fillingId]) dst.fillingId = src.fillingId;
      dst.flips = Number(src.flips) || 0;
      dst.cookTime = Number(src.cookTime) || 0;
      dst.progress = Number(src.progress) || 0;
      dst.qualityMult = Number(src.qualityMult) || 1.0;
      dst.justCount = Number(src.justCount) || 0;
      dst.isSpicy = Boolean(src.isSpicy);
      dst.takoShortage = Boolean(src.takoShortage);
      dst.readyAge = Number(src.readyAge) || 0;
      dst.freshness = Number(src.freshness) || FRESHNESS_MAX;
    }
  }
}
