/**
 * Pointer Events ベースの線分補間一筆書きスワイプ入力エンジン
 * - 最大2本指同時スワイプ対応
 * - 前フレーム〜現フレーム線分と穴（見た目半径×1.15）の交差判定で高速スワイプ取りこぼしを防止
 * - 千枚通しトレイル履歴を保持
 */

const MAX_POINTERS = 2;
const HIT_RADIUS_MULT = 1.15;
const SAME_HOLE_COOLDOWN_MS = 220;
const TRAIL_LIFETIME_SEC = 0.17;
const MAX_TRAIL_POINTS = 18;

/**
 * 線分 (x1, y1)-(x2, y2) と円 (cx, cy, r) の交差判定
 */
export function segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const r2 = r * r;

  if (dx === 0 && dy === 0) {
    const ox = cx - x1;
    const oy = cy - y1;
    return ox * ox + oy * oy <= r2;
  }

  const lenSq = dx * dx + dy * dy;
  let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;

  const closestX = x1 + t * dx;
  const closestY = y1 + t * dy;
  const distX = cx - closestX;
  const distY = cy - closestY;
  return distX * distX + distY * distY <= r2;
}

/**
 * 線分上の投影パラメータ t (0..1) を返し、通過順に穴をソートする
 */
function segmentProjectionT(x1, y1, x2, y2, cx, cy) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return 0;
  const t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
  return Math.max(0, Math.min(1, t));
}

export class SwipeInput {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} callbacks { getHoles, onHoleTrigger, onFirstGesture }
   */
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.getHoles = callbacks.getHoles;
    this.onHoleTrigger = callbacks.onHoleTrigger;
    this.onFirstGesture = callbacks.onFirstGesture;

    /** @type {Map<number, object>} */
    this.activePointers = new Map();
    /** @type {Array<Array<{x:number,y:number,age:number}>>} 離した後もフェードする残像トレイル */
    this.fadingTrails = [];

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    canvas.addEventListener('pointerdown', this._onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', this._onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', this._onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', this._onPointerUp, { passive: false });
    canvas.addEventListener('lostpointercapture', this._onPointerUp, { passive: false });
  }

  _toCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  _onPointerDown(e) {
    e.preventDefault();
    if (this.onFirstGesture) this.onFirstGesture();

    if (this.activePointers.size >= MAX_POINTERS && !this.activePointers.has(e.pointerId)) {
      return;
    }

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch (_) {
      // 一部環境でのキャプチャ失敗は無視
    }

    const pos = this._toCanvasCoords(e);
    const track = {
      id: e.pointerId,
      x: pos.x,
      y: pos.y,
      prevX: pos.x,
      prevY: pos.y,
      trail: [{ x: pos.x, y: pos.y, age: 0 }],
      insideHoles: new Set(),
      lastTriggeredAt: new Map(),
    };
    this.activePointers.set(e.pointerId, track);

    // タップ・着地時点の当たり判定
    this._testSegment(track, pos.x, pos.y, pos.x, pos.y);
  }

  _onPointerMove(e) {
    const track = this.activePointers.get(e.pointerId);
    if (!track) return;
    e.preventDefault();

    // 高リフレッシュ端末での取りこぼし対策として coalescedEvents を利用
    const samples =
      typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const list = samples.length > 0 ? samples : [e];

    for (let i = 0; i < list.length; i++) {
      const pos = this._toCanvasCoords(list[i]);
      const x1 = track.x;
      const y1 = track.y;
      const x2 = pos.x;
      const y2 = pos.y;

      const moveDistSq = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
      if (moveDistSq < 1) continue;

      track.prevX = x1;
      track.prevY = y1;
      track.x = x2;
      track.y = y2;

      track.trail.push({ x: x2, y: y2, age: 0 });
      if (track.trail.length > MAX_TRAIL_POINTS) {
        track.trail.shift();
      }

      this._testSegment(track, x1, y1, x2, y2);
    }
  }

  _onPointerUp(e) {
    const track = this.activePointers.get(e.pointerId);
    if (!track) return;
    if (track.trail.length > 1) {
      this.fadingTrails.push(track.trail);
      if (this.fadingTrails.length > 4) this.fadingTrails.shift();
    }
    this.activePointers.delete(e.pointerId);
  }

  _testSegment(track, x1, y1, x2, y2) {
    const holes = this.getHoles();
    if (!holes || holes.length === 0) return;

    const now = performance.now();
    const hits = [];

    for (let i = 0; i < holes.length; i++) {
      const h = holes[i];
      const hitR = h.r * HIT_RADIUS_MULT;
      const intersects = segmentIntersectsCircle(x1, y1, x2, y2, h.x, h.y, hitR);

      if (intersects) {
        if (!track.insideHoles.has(i)) {
          const lastAt = track.lastTriggeredAt.get(i) || 0;
          if (now - lastAt >= SAME_HOLE_COOLDOWN_MS) {
            hits.push({
              index: i,
              t: segmentProjectionT(x1, y1, x2, y2, h.x, h.y),
            });
          }
          track.insideHoles.add(i);
        }
      } else {
        // 線分終点が穴外に出ていれば再突入可能にする
        track.insideHoles.delete(i);
      }
    }

    if (hits.length > 1) {
      hits.sort((a, b) => a.t - b.t);
    }

    for (let i = 0; i < hits.length; i++) {
      const idx = hits[i].index;
      track.lastTriggeredAt.set(idx, now);
      this.onHoleTrigger(idx, track);
    }
  }

  update(dt) {
    for (const track of this.activePointers.values()) {
      for (let i = track.trail.length - 1; i >= 0; i--) {
        track.trail[i].age += dt;
        if (track.trail[i].age > TRAIL_LIFETIME_SEC && track.trail.length > 1) {
          track.trail.splice(i, 1);
        }
      }
    }

    for (let j = this.fadingTrails.length - 1; j >= 0; j--) {
      const trail = this.fadingTrails[j];
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].age += dt;
        if (trail[i].age > TRAIL_LIFETIME_SEC) {
          trail.splice(i, 1);
        }
      }
      if (trail.length <= 1) {
        this.fadingTrails.splice(j, 1);
      }
    }
  }

  /**
   * 描画用の全トレイル配列を返す
   */
  getTrails() {
    const trails = [];
    for (const track of this.activePointers.values()) {
      if (track.trail.length >= 2) trails.push(track.trail);
    }
    for (let i = 0; i < this.fadingTrails.length; i++) {
      if (this.fadingTrails[i].length >= 2) trails.push(this.fadingTrails[i]);
    }
    return trails;
  }

  getTrailLifetime() {
    return TRAIL_LIFETIME_SEC;
  }
}
