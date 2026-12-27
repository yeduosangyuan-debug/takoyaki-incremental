/**
 * 鉄板スロット状態遷移・売上/熱々鮮度・自動千枚通しエンジン
 */

export const SLOT_STATE = {
  EMPTY: 'EMPTY',
  COOKING: 'COOKING',
  READY: 'READY',
  BURNT: 'BURNT',
};

// 焼き時間: 前半4秒 + 後半4秒 = 8秒
export const HALF_COOK_TIME = 4.0;
// 返し可能ゾーン (進行度 0.50〜1.18, 1.00付近がピーク)
export const FLIP_ZONE_START = 0.50;
export const FLIP_ZONE_END = 1.00;
export const FLIP_GRACE_END = 1.18;
// 返し可能ゾーン [0.50, 1.00] の中央20% = [0.70, 0.80] がジャスト返し
export const JUST_ZONE_START = 0.70;
export const JUST_ZONE_END = 0.80;
// 焦げ発生ライン（前半・後半ともに未返しで 1.65倍時間経過すると焦げ）
export const OVERCOOK_BURN_RATIO = 1.65;
// 完成後、鮮度が0.8まで落ち切った後の追加焦げ猶予（秒）
export const READY_BURN_EXTRA_SEC = 10.0;

// 鮮度倍率
export const FRESHNESS_MAX = 2.0;
export const FRESHNESS_MIN = 0.8;

// ジャスト返し品質倍率（1回につき1.2倍）
export const JUST_QUALITY_MULT = 1.2;

export function createSlot(index) {
  return {
    index,
    state: SLOT_STATE.EMPTY,
    flips: 0,           // 0: 前半焼き, 1: 後半焼き, 2: 完成済み
    cookTime: 0,        // 現在フェーズの経過焼き時間(秒換算)
    progress: 0,        // cookTime / HALF_COOK_TIME
    qualityMult: 1.0,   // ジャスト返しボーナス累積
    justCount: 0,       // このたこ焼きで決めたジャスト回数
    readyAge: 0,        // READY状態での待機時間(秒)
    freshness: FRESHNESS_MAX,
    // 描画用アニメーション値
    wobble: 0,
    flipAnim: 0,
    pourAnim: 0,
    justFlash: 0,
    burnFlash: 0,
    autoPickAnim: 0,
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
  constructor(initialCount = 6) {
    this.slots = [];
    this.autoPickAccum = 0;
    this.ensureSlotCount(initialCount);
  }

  ensureSlotCount(targetCount) {
    while (this.slots.length < targetCount) {
      this.slots.push(createSlot(this.slots.length));
    }
    if (this.slots.length > targetCount) {
      this.slots.length = targetCount;
    }
  }

  reset(count = 6) {
    this.slots = [];
    this.autoPickAccum = 0;
    this.ensureSlotCount(count);
  }

  /**
   * 毎フレーム更新
   * @param {number} dt 経過秒
   * @param {object} stats computeDerivedStats()の結果
   * @param {boolean} heatPaused タブ非表示等で火を止めているか
   * @returns {Array<object>} 発生したイベント一覧 (burn / auto_flip / auto_collect)
   */
  update(dt, stats, heatPaused = false) {
    const events = [];
    const speed = stats.activeSpeedMult;
    const decaySec = stats.freshnessDecaySec;

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];

      // アニメーション減衰は常に進める
      if (s.wobble > 0) s.wobble = Math.max(0, s.wobble - dt * 3.8);
      if (s.flipAnim > 0) s.flipAnim = Math.max(0, s.flipAnim - dt * 4.4);
      if (s.pourAnim > 0) s.pourAnim = Math.max(0, s.pourAnim - dt * 4.6);
      if (s.justFlash > 0) s.justFlash = Math.max(0, s.justFlash - dt * 2.2);
      if (s.burnFlash > 0) s.burnFlash = Math.max(0, s.burnFlash - dt * 2.0);
      if (s.autoPickAnim > 0) s.autoPickAnim = Math.max(0, s.autoPickAnim - dt * 3.4);

      if (heatPaused) continue;

      if (s.state === SLOT_STATE.COOKING) {
        s.cookTime += dt * speed;
        s.progress = s.cookTime / HALF_COOK_TIME;
        if (s.progress >= OVERCOOK_BURN_RATIO) {
          this._burnSlot(s);
          events.push({ type: 'burn', slotIndex: i });
        }
      } else if (s.state === SLOT_STATE.READY) {
        s.readyAge += dt;
        const ratio = Math.min(1, s.readyAge / decaySec);
        s.freshness = FRESHNESS_MAX - (FRESHNESS_MAX - FRESHNESS_MIN) * ratio;

        if (s.readyAge >= decaySec + READY_BURN_EXTRA_SEC) {
          this._burnSlot(s);
          events.push({ type: 'burn', slotIndex: i });
        }
      }
    }

    // 自動千枚通し: 1.2秒に1穴（基数に応じて頻度上昇）自動で返し・回収
    if (!heatPaused && stats.autoPickCount > 0) {
      this.autoPickAccum += dt * stats.autoPickCount;
      while (this.autoPickAccum >= 1.2) {
        this.autoPickAccum -= 1.2;
        const autoEvt = this._runAutoPick(stats);
        if (autoEvt) {
          events.push(autoEvt);
        } else {
          // 対象がなければ少し待機してCPU浪費や溜め込みを防ぐ
          this.autoPickAccum = Math.min(this.autoPickAccum, 0.9);
          break;
        }
      }
    }

    return events;
  }

  _burnSlot(slot) {
    slot.state = SLOT_STATE.BURNT;
    slot.progress = 0;
    slot.cookTime = 0;
    slot.readyAge = 0;
    slot.burnFlash = 1.0;
  }

  _runAutoPick(stats) {
    // 1) 焦げ寸前または返し可能ゾーンの穴を優先して返す
    let bestFlip = null;
    let bestFlipScore = -1;

    for (const s of this.slots) {
      if (isFlipReady(s)) {
        // ジャスト帯または焦げに近いほど高スコア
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

    // 2) READY状態の穴を回収（鮮度が高いうちに素早く回収、ただし焦げ寸前は最優先）
    let bestReady = null;
    let bestReadyUrgency = -1;
    for (const s of this.slots) {
      if (s.state === SLOT_STATE.READY) {
        const urgency = s.readyAge;
        if (urgency > bestReadyUrgency) {
          bestReadyUrgency = urgency;
          bestReady = s;
        }
      }
    }

    if (bestReady) {
      const evt = this.interactSlot(bestReady.index, stats, { isAuto: true });
      if (evt) {
        bestReady.autoPickAnim = 1.0;
        return evt;
      }
    }

    return null;
  }

  /**
   * 文脈自動判定アクション（1本指スワイプまたは自動千枚通しから呼び出し）
   */
  interactSlot(slotIndex, stats, options = {}) {
    const slot = this.slots[slotIndex];
    if (!slot) return null;
    const isAuto = Boolean(options.isAuto);

    // 1. EMPTY -> 生地＆具材投入
    if (slot.state === SLOT_STATE.EMPTY) {
      slot.state = SLOT_STATE.COOKING;
      slot.flips = 0;
      slot.cookTime = 0;
      slot.progress = 0;
      slot.qualityMult = 1.0;
      slot.justCount = 0;
      slot.readyAge = 0;
      slot.freshness = FRESHNESS_MAX;
      slot.pourAnim = 1.0;
      return { type: 'pour', slotIndex, isAuto };
    }

    // 2. COOKING -> 返し可能ゾーンならクルッと返す / 生焼けならプルッと無反応
    if (slot.state === SLOT_STATE.COOKING) {
      if (!isFlipReady(slot)) {
        // 生焼け状態: 誤操作防止で無反応（小さくプルッと揺れるのみ）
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
        // 2回返して完成！
        slot.state = SLOT_STATE.READY;
        slot.cookTime = 0;
        slot.progress = 1;
        slot.readyAge = 0;
        slot.freshness = FRESHNESS_MAX;
        return {
          type: 'flip',
          slotIndex,
          just,
          completed: true,
          flips: slot.flips,
          isAuto,
        };
      }

      // 1回目の返し -> 後半4秒へ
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
      const revenue = Math.round(stats.basePrice * freshness * qualityMult);

      slot.state = SLOT_STATE.EMPTY;
      slot.flips = 0;
      slot.cookTime = 0;
      slot.progress = 0;
      slot.qualityMult = 1.0;
      slot.justCount = 0;
      slot.readyAge = 0;
      slot.freshness = FRESHNESS_MAX;

      return {
        type: 'collect',
        slotIndex,
        revenue,
        freshness,
        qualityMult,
        justCount,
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
   * 状態のシリアライズ（LocalStorageセーブ用）
   */
  serialize() {
    return this.slots.map((s) => ({
      state: s.state,
      flips: s.flips,
      cookTime: Number(s.cookTime.toFixed(3)),
      progress: Number(s.progress.toFixed(3)),
      qualityMult: Number(s.qualityMult.toFixed(3)),
      justCount: s.justCount,
      readyAge: Number(s.readyAge.toFixed(3)),
      freshness: Number(s.freshness.toFixed(3)),
    }));
  }

  /**
   * セーブから復元
   */
  hydrate(savedSlots, expectedCount) {
    this.reset(expectedCount);
    if (!Array.isArray(savedSlots)) return;
    const len = Math.min(savedSlots.length, expectedCount);
    for (let i = 0; i < len; i++) {
      const src = savedSlots[i];
      if (!src || !SLOT_STATE[src.state]) continue;
      const dst = this.slots[i];
      dst.state = src.state;
      dst.flips = Number(src.flips) || 0;
      dst.cookTime = Number(src.cookTime) || 0;
      dst.progress = Number(src.progress) || 0;
      dst.qualityMult = Number(src.qualityMult) || 1.0;
      dst.justCount = Number(src.justCount) || 0;
      dst.readyAge = Number(src.readyAge) || 0;
      dst.freshness = Number(src.freshness) || FRESHNESS_MAX;
    }
  }
}
