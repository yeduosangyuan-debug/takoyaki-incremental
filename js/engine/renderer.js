/**
 * 高DPI Canvas 2D 描画エンジン（奥行き3Dたこ焼き台＋熱分布ヒートマップ＋舟皿トッピングレーン）
 * - devicePixelRatio 上限2、パーティクル上限100個 Object Pooling で60fps維持
 * - 6→12→24→36穴の滑らか補間、奥行き台形パース＋正面火口ガス炎
 * - 舟皿・ソース・マヨビーム・青のり・サイン波で踊る鰹節ブロワー
 * - 仕込みドロワー展開時は鉄板を上側へ自動スライドして塗り分け操作を快適化
 */

import { ITEMS_BY_ID } from '../config/items.js';
import {
  SLOT_STATE,
  FLIP_ZONE_START,
  FLIP_ZONE_END,
  FLIP_GRACE_END,
  JUST_ZONE_START,
  JUST_ZONE_END,
  OVERCOOK_BURN_RATIO,
  READY_BURN_EXTRA_SEC,
  FRESHNESS_MAX,
  FRESHNESS_MIN,
} from './takoyaki.js';

const MAX_PARTICLES = 100;
const MAX_FLYERS = 24;
const MAX_CHAR_FLYERS = 16;
const MAX_POPUPS = 22;
const MAX_LANE_BOATS = 18;

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });

    this.width = 360;
    this.height = 480;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.time = 0;

    // 鉄板ジオメトリ（補間あり）
    this.plateRect = { x: 16, y: 150, w: 328, h: 300 };
    this.targetPlateRect = { x: 16, y: 150, w: 328, h: 300 };
    this.holeGeoms = []; // [{ x, y, r, tx, ty, tr }]
    this.lastCols = 3;
    this.lastRows = 2;
    this.viewMode = 'normal'; // 'normal' | 'prep' | 'mini'
    this.paintModeActive = false;
    this.activeBrushFillingId = 'fil_madako';
    this.hasMixedFillings = false;
    this.streamerState = { active: false, remaining: 0, viewers: 0 };

    // Object Pool: パーティクル上限100個
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      type: 'steam',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      age: 0,
      life: 0.6,
      color: '#ffffff',
      gravity: 0,
    }));
    this.particleCursor = 0;

    // Object Pool: 放物線飛行たこ焼き
    this.flyers = Array.from({ length: MAX_FLYERS }, () => ({
      active: false,
      sx: 0,
      sy: 0,
      ex: 0,
      ey: 0,
      arcH: 60,
      r: 15,
      age: 0,
      life: 0.42,
      revenue: 0,
      freshness: 2.0,
      justCount: 0,
      isSpicy: false,
      toLane: false,
      rot: 0,
    }));
    this.flyerLane = 0;

    // Object Pool: 舟皿・トッピングレーン搬送中のたこ焼き
    this.laneBoats = Array.from({ length: MAX_LANE_BOATS }, () => ({
      active: false,
      progress: 0, // 0..1 (左端着地 → 右端提供)
      freshness: 2.0,
      revenue: 0,
      justCount: 0,
      isSpicy: false,
      sauceApplied: false,
      mayoApplied: false,
      aonoriApplied: false,
      katsuoApplied: false,
      seed: 0,
    }));
    this.mayoBeamFlash = 0;
    this.sauceDropFlash = 0;
    this.aonoriFlash = 0;
    this.katsuoFlash = 0;

    // Object Pool: 炭化炉へ吸い込まれる焦げ片
    this.charFlyers = Array.from({ length: MAX_CHAR_FLYERS }, () => ({
      active: false,
      sx: 0,
      sy: 0,
      ex: 0,
      ey: 0,
      age: 0,
      life: 0.45,
      size: 6,
    }));

    // Object Pool: フローティングテキスト
    this.popups = Array.from({ length: MAX_POPUPS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -32,
      text: '',
      subText: '',
      color: '#fde047',
      scale: 1,
      age: 0,
      life: 0.85,
    }));

    // コンボ演出
    this.combo = {
      count: 0,
      timer: 0,
      popAnim: 0,
      x: 0,
      y: 0,
    };

    // 売上ポップアップ合算コールバック（main側で0.3秒集約するため）
    this.onVisualServeArrive = null;

    this.resize();
  }

  setViewMode(mode, paintMode = false, brushFillingId = null) {
    const changed = this.viewMode !== mode;
    this.viewMode = mode;
    this.paintModeActive = Boolean(mode === 'prep' && paintMode);
    if (brushFillingId) this.activeBrushFillingId = brushFillingId;
    if (changed) {
      this._computeTargetLayout(this.lastCols, this.lastRows, false);
    }
  }

  setDrawerState(drawerOpen, paintMode, brushFillingId) {
    this.setViewMode(drawerOpen ? 'prep' : 'normal', paintMode, brushFillingId);
  }

  setStreamerState(active, remaining, viewers) {
    this.streamerState.active = active;
    this.streamerState.remaining = remaining;
    this.streamerState.viewers = viewers;
  }

  clearTransientEffects() {
    for (let i = 0; i < MAX_PARTICLES; i++) this.particles[i].active = false;
    for (let i = 0; i < MAX_FLYERS; i++) this.flyers[i].active = false;
    for (let i = 0; i < MAX_LANE_BOATS; i++) this.laneBoats[i].active = false;
    for (let i = 0; i < MAX_CHAR_FLYERS; i++) this.charFlyers[i].active = false;
    for (let i = 0; i < MAX_POPUPS; i++) this.popups[i].active = false;
    this.combo.count = 0;
    this.combo.timer = 0;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this._computeTargetLayout(this.lastCols, this.lastRows, true);
  }

  syncGrid(cols, rows) {
    const changed = cols !== this.lastCols || rows !== this.lastRows;
    this.lastCols = cols;
    this.lastRows = rows;
    this._computeTargetLayout(cols, rows, this.holeGeoms.length === 0);
    if (changed) {
      const cx = this.plateRect.x + this.plateRect.w * 0.5;
      const cy = this.plateRect.y + this.plateRect.h * 0.5;
      for (let i = 0; i < this.holeGeoms.length; i++) {
        if (this.holeGeoms[i].justSpawned) {
          this.holeGeoms[i].x = cx;
          this.holeGeoms[i].y = cy;
          this.holeGeoms[i].r = 5;
          this.holeGeoms[i].justSpawned = false;
        }
      }
    }
  }

  _computeTargetLayout(cols, rows, snapImmediate = false) {
    // normal: 上部30%が舟皿演出エリア、下部70%が鉄板操作核
    // prep: 仕込みドロワー展開中に上部可視ウィンドウへ大きくシフト（塗り分け可能）
    // mini: 生態系・工場タブ閲覧中に極小の鉄板ミニモニターを上中部にライブ表示
    let plateW;
    let plateH;
    let plateX;
    let plateY;

    if (this.viewMode === 'mini') {
      // 上部34%の可視帯（約150〜180px）の中央に収まる極小ライブモニター
      const availH = Math.max(82, this.height * 0.30);
      const targetAspect = cols / rows;
      plateH = Math.min(availH - 28, 118);
      plateW = Math.min(this.width * 0.56, Math.max(132, plateH * Math.max(1.15, targetAspect * 1.05)));
      plateX = (this.width - plateW) * 0.5;
      plateY = 14 + (availH - 22 - plateH) * 0.5;
    } else {
      const topMargin = this.viewMode === 'prep' ? 8 : this.height * 0.30 + 6;
      const bottomReserve = this.viewMode === 'prep' ? this.height * 0.34 : 24;
      const plateZoneH = Math.max(110, this.height - topMargin - bottomReserve);

      const padX = Math.max(12, this.width * 0.042);
      const maxPlateW = this.width - padX * 2;
      const targetAspect = cols / rows;

      plateW = maxPlateW;
      plateH = plateW / Math.max(1.0, targetAspect * 0.94);

      if (plateH > plateZoneH) {
        plateH = plateZoneH;
        plateW = Math.min(maxPlateW, plateH * Math.max(1.05, targetAspect * 1.08));
      } else {
        plateH = Math.min(plateZoneH, plateH * 1.04);
      }

      plateX = (this.width - plateW) * 0.5;
      plateY =
        this.viewMode === 'prep'
          ? topMargin + (plateZoneH - plateH) * 0.42
          : topMargin + (plateZoneH - plateH) * 0.52;
    }

    this.targetPlateRect = { x: plateX, y: plateY, w: plateW, h: plateH };
    if (snapImmediate) {
      this.plateRect = { ...this.targetPlateRect };
    }

    const innerPadX = plateW * 0.068;
    const innerPadY = plateH * 0.075;
    const usableW = plateW - innerPadX * 2;
    const usableH = plateH - innerPadY * 2;
    const cellH = usableH / rows;
    const baseCellW = usableW / cols;
    const baseRadius = Math.min(baseCellW, cellH) * (cols >= 6 ? 0.42 : 0.40);

    const count = cols * rows;
    while (this.holeGeoms.length < count) {
      this.holeGeoms.push({
        x: plateX + plateW * 0.5,
        y: plateY + plateH * 0.5,
        r: baseRadius,
        tx: 0,
        ty: 0,
        tr: baseRadius,
        justSpawned: true,
      });
    }
    if (this.holeGeoms.length > count) {
      this.holeGeoms.length = count;
    }

    const cxPlate = plateX + plateW * 0.5;

    for (let r = 0; r < rows; r++) {
      // 奥（r=0）ほどわずかに狭く小さく、手前（r=rows-1）ほど広く大きくパース配置
      const depthT = rows > 1 ? r / (rows - 1) : 0.5;
      const rowPersp = 0.935 + depthT * 0.085; // 0.935 .. 1.02
      const rowUsableW = usableW * rowPersp;
      const cellW = rowUsableW / cols;
      const rowLeft = cxPlate - rowUsableW * 0.5;
      const ty = plateY + innerPadY + cellH * (r + 0.5);
      const tr = baseRadius * (0.94 + depthT * 0.08);

      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const tx = rowLeft + cellW * (c + 0.5);
        const g = this.holeGeoms[idx];
        g.tx = tx;
        g.ty = ty;
        g.tr = tr;
        if (snapImmediate) {
          g.x = tx;
          g.y = ty;
          g.r = tr;
          g.justSpawned = false;
        }
      }
    }
  }

  getHoles() {
    return this.holeGeoms;
  }

  // --- Object Pool スポナー ---
  _allocParticle() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const idx = (this.particleCursor + i) % MAX_PARTICLES;
      if (!this.particles[idx].active) {
        this.particleCursor = (idx + 1) % MAX_PARTICLES;
        return this.particles[idx];
      }
    }
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    return p;
  }

  spawnBurst(type, x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      const p = this._allocParticle();
      p.active = true;
      p.type = type;
      p.age = 0;

      const angle = Math.random() * Math.PI * 2;
      if (type === 'steam') {
        p.x = x + (Math.random() - 0.5) * 16;
        p.y = y + (Math.random() - 0.5) * 8;
        p.vx = (Math.random() - 0.5) * 22;
        p.vy = -24 - Math.random() * 32;
        p.size = 4.5 + Math.random() * 6;
        p.life = 0.42 + Math.random() * 0.32;
        p.color = 'rgba(255, 248, 238, 0.68)';
        p.gravity = -16;
      } else if (type === 'spark') {
        const spd = 60 + Math.random() * 105;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 18;
        p.size = 2.2 + Math.random() * 2.6;
        p.life = 0.3 + Math.random() * 0.24;
        p.color = Math.random() > 0.35 ? '#fde047' : '#fffbeb';
        p.gravity = 190;
      } else if (type === 'splash') {
        const spd = 32 + Math.random() * 60;
        p.x = x + Math.cos(angle) * 5;
        p.y = y + Math.sin(angle) * 5;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 10;
        p.size = 2.6 + Math.random() * 3;
        p.life = 0.26 + Math.random() * 0.18;
        p.color = '#f7e6c4';
        p.gravity = 150;
      } else if (type === 'ember') {
        const spd = 38 + Math.random() * 72;
        p.x = x + (Math.random() - 0.5) * 10;
        p.y = y + (Math.random() - 0.5) * 10;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 24;
        p.size = 2.4 + Math.random() * 2.8;
        p.life = 0.38 + Math.random() * 0.24;
        p.color = Math.random() > 0.4 ? '#ff5722' : '#fbbf24';
        p.gravity = 140;
      } else if (type === 'aonori') {
        p.x = x + (Math.random() - 0.5) * 20;
        p.y = y;
        p.vx = (Math.random() - 0.5) * 26;
        p.vy = 28 + Math.random() * 30;
        p.size = 2.0 + Math.random() * 1.5;
        p.life = 0.32;
        p.color = '#34d399';
        p.gravity = 80;
      } else {
        p.x = x + (Math.random() - 0.5) * 12;
        p.y = y;
        p.vx = (Math.random() - 0.5) * 18;
        p.vy = -22 - Math.random() * 24;
        p.size = 5.5 + Math.random() * 6;
        p.life = 0.5 + Math.random() * 0.3;
        p.color = 'rgba(42, 34, 30, 0.72)';
        p.gravity = -12;
      }
    }
  }

  spawnTakoyakiFlight(slotIndex, revenue, freshness, justCount, isSpicy = false, laneActive = false) {
    const hole = this.holeGeoms[slotIndex];
    if (!hole) return;
    let f = null;
    for (let i = 0; i < MAX_FLYERS; i++) {
      if (!this.flyers[i].active) {
        f = this.flyers[i];
        break;
      }
    }
    if (!f) f = this.flyers[0];

    const stageH = this.height * 0.30;
    f.active = true;
    f.sx = hole.x;
    f.sy = hole.y;

    if (laneActive && this.viewMode === 'normal') {
      // 舟皿レーン左端の着地ポイントへ放物線飛行
      f.ex = this.width * 0.13 + (Math.random() - 0.5) * 10;
      f.ey = stageH * 0.62;
      f.arcH = 38 + Math.random() * 22;
      f.toLane = true;
      f.life = 0.34;
    } else {
      const lane = this.flyerLane % 6;
      this.flyerLane += 1;
      const col = lane % 3;
      const row = Math.floor(lane / 3);
      f.ex = this.width * (0.20 + col * 0.30) + (Math.random() - 0.5) * 12;
      f.ey = this.height * (0.10 + row * 0.10) + (Math.random() - 0.5) * 6;
      f.arcH = 40 + Math.random() * 24;
      f.toLane = false;
      f.life = 0.42 + col * 0.025;
    }

    f.r = Math.min(15, Math.max(9, hole.r * 0.56));
    f.age = 0;
    f.revenue = revenue;
    f.freshness = freshness;
    f.justCount = justCount;
    f.isSpicy = isSpicy;
    f.rot = (Math.random() - 0.5) * 6;
  }

  spawnLaneBoat(revenue, freshness, justCount, isSpicy = false) {
    let b = null;
    for (let i = 0; i < MAX_LANE_BOATS; i++) {
      if (!this.laneBoats[i].active) {
        b = this.laneBoats[i];
        break;
      }
    }
    if (!b) return;
    b.active = true;
    b.progress = 0;
    b.freshness = freshness;
    b.revenue = revenue;
    b.justCount = justCount;
    b.isSpicy = isSpicy;
    b.sauceApplied = false;
    b.mayoApplied = false;
    b.aonoriApplied = false;
    b.katsuoApplied = false;
    b.seed = Math.random() * 10;
  }

  spawnCharFlight(slotIndex) {
    const hole = this.holeGeoms[slotIndex];
    if (!hole) return;
    for (let k = 0; k < 3; k++) {
      let c = null;
      for (let i = 0; i < MAX_CHAR_FLYERS; i++) {
        if (!this.charFlyers[i].active) {
          c = this.charFlyers[i];
          break;
        }
      }
      if (!c) c = this.charFlyers[k];
      c.active = true;
      c.sx = hole.x + (Math.random() - 0.5) * 14;
      c.sy = hole.y + (Math.random() - 0.5) * 14;
      c.ex = this.width * 0.32 + (Math.random() - 0.5) * 24;
      c.ey = this.height + 8;
      c.age = -k * 0.04;
      c.life = 0.4;
      c.size = 4.2 + Math.random() * 2.5;
    }
  }

  spawnPopup(x, y, text, color = '#fde047', subText = '', scale = 1) {
    let p = null;
    for (let i = 0; i < MAX_POPUPS; i++) {
      if (!this.popups[i].active) {
        p = this.popups[i];
        break;
      }
    }
    if (!p) p = this.popups[0];

    p.active = true;
    p.x = Math.max(52, Math.min(this.width - 52, x));
    p.y = Math.max(22, y);
    p.vy = -30;
    p.text = text;
    p.subText = subText;
    p.color = color;
    p.scale = scale;
    p.age = 0;
    p.life = 0.82;
  }

  setCombo(count, slotIndex) {
    if (count < 2) return;
    this.combo.count = count;
    this.combo.timer = 1.45;
    this.combo.popAnim = 1.0;
    const h = this.holeGeoms[slotIndex];
    if (h) {
      this.combo.x = Math.max(76, Math.min(this.width - 76, h.x));
      this.combo.y = Math.max(this.plateRect.y - 16, this.height * 0.27);
    }
  }

  update(dt, plate, stats) {
    this.time += dt;

    // プレート＆穴の滑らかな補間
    const lerpRate = Math.min(1, dt * 11);
    this.plateRect.x += (this.targetPlateRect.x - this.plateRect.x) * lerpRate;
    this.plateRect.y += (this.targetPlateRect.y - this.plateRect.y) * lerpRate;
    this.plateRect.w += (this.targetPlateRect.w - this.plateRect.w) * lerpRate;
    this.plateRect.h += (this.targetPlateRect.h - this.plateRect.h) * lerpRate;

    for (let i = 0; i < this.holeGeoms.length; i++) {
      const g = this.holeGeoms[i];
      g.x += (g.tx - g.x) * lerpRate;
      g.y += (g.ty - g.y) * lerpRate;
      g.r += (g.tr - g.r) * lerpRate;
    }

    // 鉄板内の混在具材チェック
    if (plate && plate.slots.length > 0) {
      const firstId = plate.slots[0].fillingId;
      let mixed = false;
      for (let i = 1; i < plate.slots.length; i++) {
        if (plate.slots[i].fillingId !== firstId) {
          mixed = true;
          break;
        }
      }
      this.hasMixedFillings = mixed;
    }

    // 環境湯気・煙
    if (plate && plate.slots) {
      const rateScale = plate.slots.length > 12 ? 0.55 : 1.0;
      for (let i = 0; i < plate.slots.length; i++) {
        const s = plate.slots[i];
        const g = this.holeGeoms[i];
        if (!g) continue;
        if (s.state === SLOT_STATE.READY && s.freshness > 1.25 && Math.random() < dt * 1.9 * rateScale) {
          this.spawnBurst('steam', g.x, g.y - g.r * 0.25, 1);
        } else if (
          (s.state === SLOT_STATE.BURNT ||
            (s.state === SLOT_STATE.COOKING && s.progress > 1.15) ||
            (s.state === SLOT_STATE.READY && s.readyAge > stats.freshnessDecaySec + 3)) &&
          Math.random() < dt * 2.5 * rateScale
        ) {
          this.spawnBurst('smoke', g.x, g.y - g.r * 0.2, 1);
        }
      }
    }

    // ノズルフラッシュ減衰
    if (this.sauceDropFlash > 0) this.sauceDropFlash = Math.max(0, this.sauceDropFlash - dt * 5);
    if (this.mayoBeamFlash > 0) this.mayoBeamFlash = Math.max(0, this.mayoBeamFlash - dt * 5);
    if (this.aonoriFlash > 0) this.aonoriFlash = Math.max(0, this.aonoriFlash - dt * 5);
    if (this.katsuoFlash > 0) this.katsuoFlash = Math.max(0, this.katsuoFlash - dt * 5);

    // パーティクル更新
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // 飛来たこ焼き更新
    for (let i = 0; i < MAX_FLYERS; i++) {
      const f = this.flyers[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.life) {
        f.active = false;
        if (f.toLane) {
          this.spawnLaneBoat(f.revenue, f.freshness, f.justCount, f.isSpicy);
        } else if (this.onVisualServeArrive) {
          this.onVisualServeArrive(f.ex, f.ey, f.revenue, f.freshness, f.justCount, f.isSpicy);
        }
      }
    }

    // 舟皿レーン搬送更新
    const stageH = this.height * 0.30;
    const laneSpeed = (stats.hasLaneMayo ? 0.68 : 0.44) * (stats.buzzActive ? 1.5 : 1.0);
    for (let i = 0; i < MAX_LANE_BOATS; i++) {
      const b = this.laneBoats[i];
      if (!b.active) continue;
      b.progress += dt * laneSpeed;

      const bx = this.width * (0.12 + b.progress * 0.78);
      const by = stageH * 0.66;

      if (stats.hasLaneSauce && !b.sauceApplied && b.progress >= 0.16) {
        b.sauceApplied = true;
        this.sauceDropFlash = 1.0;
      }
      if (stats.hasLaneMayo && !b.mayoApplied && b.progress >= 0.40) {
        b.mayoApplied = true;
        this.mayoBeamFlash = 1.0;
      }
      if (stats.hasLaneAonori && !b.aonoriApplied && b.progress >= 0.62) {
        b.aonoriApplied = true;
        this.aonoriFlash = 1.0;
        this.spawnBurst('aonori', bx, by - 12, 3);
      }
      if (stats.hasLaneKatsuo && !b.katsuoApplied && b.progress >= 0.82) {
        b.katsuoApplied = true;
        this.katsuoFlash = 1.0;
      }

      if (b.progress >= 1.0) {
        b.active = false;
        if (this.onVisualServeArrive) {
          this.onVisualServeArrive(
            this.width * 0.82,
            stageH * 0.38,
            b.revenue,
            b.freshness,
            b.justCount,
            b.isSpicy
          );
        }
      }
    }

    // 焦げ片更新
    for (let i = 0; i < MAX_CHAR_FLYERS; i++) {
      const c = this.charFlyers[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) c.active = false;
    }

    // ポップアップ更新
    for (let i = 0; i < MAX_POPUPS; i++) {
      const p = this.popups[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.y += p.vy * dt;
      p.vy *= Math.pow(0.25, dt);
    }

    // コンボ更新
    if (this.combo.timer > 0) {
      this.combo.timer = Math.max(0, this.combo.timer - dt);
      if (this.combo.timer === 0) this.combo.count = 0;
    }
    if (this.combo.popAnim > 0) {
      this.combo.popAnim = Math.max(0, this.combo.popAnim - dt * 4.5);
    }
  }

  render(plate, stats, trails, trailLifetime) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 0. 上中部18% 舟皿・トッピングレーン（通常時のみ）
    if (this.viewMode === 'normal') {
      this._drawStageOrLane(ctx, stats);
    } else if (this.viewMode === 'mini') {
      this._drawMiniMonitorFrame(ctx, stats);
    }

    // 1. 鉄板下の熱気グロー
    this._drawUnderGlow(ctx, stats);

    // 2. 奥行き3Dたこ焼き台（ステンレス屋台枠＋正面火口炎＋鋳鉄プレート）
    this._draw3DTakoyakiStand(ctx, stats);

    // 3. 各穴とたこ焼き描画
    const slots = plate.slots;
    for (let i = 0; i < slots.length && i < this.holeGeoms.length; i++) {
      this._drawHole(ctx, slots[i], this.holeGeoms[i], stats);
    }

    // 4. 24穴以降の中央「超高温」陽炎エフェクト
    if (stats.hasHeatMap && this.viewMode !== 'mini') {
      this._drawHeatShimmer(ctx);
    }

    // 5. 千枚通しスワイプトレイル
    this._drawTrails(ctx, trails, trailLifetime, stats);

    // 6. 飛行中のたこ焼き＆炭化片
    if (this.viewMode !== 'mini') {
      this._drawFlyers(ctx);
      this._drawCharFlyers(ctx);
    }

    // 7. パーティクル（上限100）
    this._drawParticles(ctx);

    // 8. フローティング売上テキスト & コンボ
    if (this.viewMode !== 'mini') {
      this._drawPopups(ctx);
    }
    if (this.viewMode === 'normal') {
      this._drawCombo(ctx);
    }
  }

  _drawMiniMonitorFrame(ctx, stats) {
    const { x, y, w, h } = this.plateRect;
    const padX = 14;
    const padTop = 16;
    const padBot = 16;
    const bx = x - padX;
    const by = Math.max(3, y - padTop);
    const bw = w + padX * 2;
    const bh = h + padTop + padBot;

    ctx.save();
    this._roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = 'rgba(18, 14, 12, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = stats.takoDepleted
      ? 'rgba(239, 68, 68, 0.72)'
      : 'rgba(52, 211, 153, 0.45)';
    ctx.stroke();

    // LIVE ランプ＆ラベル
    const blink = 0.5 + Math.abs(Math.sin(this.time * 4)) * 0.5;
    ctx.beginPath();
    ctx.arc(bx + 11, by + 9, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = stats.takoDepleted
      ? `rgba(239, 68, 68, ${blink})`
      : `rgba(52, 211, 153, ${blink})`;
    ctx.fill();

    ctx.fillStyle = '#e7d8c7';
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      stats.takoDepleted ? 'LIVE 鉄板（タコ枯渇中！）' : 'LIVE 鉄板モニター稼働中',
      bx + 18,
      by + 9
    );
    ctx.restore();
  }

  _drawStageOrLane(ctx, stats) {
    const stageH = this.height * 0.30;

    if (!stats.laneActive) {
      // Phase 1: 控えめな経木舟皿シルエット
      const cx = this.width * 0.5;
      const cy = stageH * 0.62;
      const boatW = Math.min(220, this.width * 0.58);
      const boatH = Math.min(34, stageH * 0.28);

      ctx.save();
      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, boatW * 0.85);
      glow.addColorStop(
        0,
        stats.gokukaActive ? 'rgba(249, 115, 22, 0.14)' : 'rgba(245, 180, 90, 0.08)'
      );
      glow.addColorStop(1, 'rgba(245, 180, 90, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.width, stageH);

      ctx.beginPath();
      ctx.moveTo(cx - boatW * 0.5, cy - boatH * 0.2);
      ctx.quadraticCurveTo(cx, cy - boatH * 0.72, cx + boatW * 0.5, cy - boatH * 0.2);
      ctx.quadraticCurveTo(cx + boatW * 0.38, cy + boatH * 0.55, cx, cy + boatH * 0.58);
      ctx.quadraticCurveTo(cx - boatW * 0.38, cy + boatH * 0.55, cx - boatW * 0.5, cy - boatH * 0.2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(180, 128, 72, 0.09)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 214, 165, 0.14)';
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Phase 2: 舟皿・トッピングコンベアレーン
    const railY = stageH * 0.72;
    const railLeft = 14;
    const railRight = this.width - 14;
    const railW = railRight - railLeft;

    ctx.save();
    // コンベアベルト本体
    const railGrad = ctx.createLinearGradient(0, railY - 10, 0, railY + 12);
    railGrad.addColorStop(0, '#3a2d24');
    railGrad.addColorStop(0.5, '#251c16');
    railGrad.addColorStop(1, '#140f0c');
    this._roundRect(ctx, railLeft, railY - 8, railW, 18, 8);
    ctx.fillStyle = railGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 168, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 流れるコンベアスラット
    const beltSpeed = (stats.hasLaneMayo ? 58 : 34) * (stats.buzzActive ? 1.5 : 1);
    const offset = (this.time * beltSpeed) % 24;
    ctx.strokeStyle = 'rgba(255, 224, 185, 0.12)';
    ctx.lineWidth = 1.5;
    for (let x = railLeft + 10 + offset; x < railRight - 8; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, railY - 5);
      ctx.lineTo(x - 4, railY + 7);
      ctx.stroke();
    }

    // 4つのトッピングノズルステーション
    const nozzles = [
      { active: stats.hasLaneSauce, x: this.width * 0.24, label: 'ソース', color: '#7c2d12', flash: this.sauceDropFlash },
      { active: stats.hasLaneMayo, x: this.width * 0.43, label: 'マヨ砲', color: '#fef08a', flash: this.mayoBeamFlash },
      { active: stats.hasLaneAonori, x: this.width * 0.61, label: '青のり', color: '#34d399', flash: this.aonoriFlash },
      { active: stats.hasLaneKatsuo, x: this.width * 0.78, label: '鰹節', color: '#f59e0b', flash: this.katsuoFlash },
    ];

    const nozzleY = stageH * 0.28;
    for (const nz of nozzles) {
      if (!nz.active) continue;
      // ノズル筐体
      ctx.fillStyle = '#2b231e';
      ctx.strokeStyle = nz.flash > 0.1 ? nz.color : 'rgba(255, 224, 185, 0.22)';
      ctx.lineWidth = nz.flash > 0.1 ? 1.8 : 1;
      this._roundRect(ctx, nz.x - 18, nozzleY - 8, 36, 16, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8ead8';
      ctx.font = '800 8.5px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nz.label, nz.x, nozzleY);

      // エフェクト噴射（ソース垂れ／マヨビーム／鰹節風）
      if (nz.flash > 0.05) {
        ctx.save();
        ctx.globalAlpha = nz.flash;
        if (nz.label === 'マヨ砲') {
          ctx.strokeStyle = '#fef9c3';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(nz.x, nozzleY + 8);
          for (let k = 1; k <= 5; k++) {
            const yy = nozzleY + 8 + ((railY - nozzleY - 12) * k) / 5;
            const xx = nz.x + (k % 2 === 0 ? -5 : 5);
            ctx.lineTo(xx, yy);
          }
          ctx.stroke();
        } else {
          ctx.strokeStyle = nz.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(nz.x, nozzleY + 8);
          ctx.lineTo(nz.x, railY - 10);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 搬送中の舟皿たこ焼き描画
    for (let i = 0; i < MAX_LANE_BOATS; i++) {
      const b = this.laneBoats[i];
      if (!b.active) continue;
      const bx = this.width * (0.12 + b.progress * 0.78);
      const by = railY - 7;
      this._drawLaneBoat(ctx, b, bx, by);
    }

    // 配信者来店アイコン（右端カウンター）
    if (this.streamerState.active) {
      const sx = this.width - 36;
      const sy = stageH * 0.44;
      const bob = Math.sin(this.time * 6) * 2;
      ctx.save();
      ctx.translate(sx, sy + bob);
      this._roundRect(ctx, -26, -15, 52, 28, 8);
      ctx.fillStyle = stats.buzzActive ? 'rgba(220, 38, 38, 0.92)' : 'rgba(28, 22, 34, 0.9)';
      ctx.fill();
      ctx.strokeStyle = stats.buzzActive ? '#fde047' : '#f43f5e';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 8.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(stats.buzzActive ? '🔥BUZZ!' : '📱配信者', 0, -3);
      ctx.fillStyle = '#fda4af';
      ctx.font = '700 8px system-ui, sans-serif';
      ctx.fillText(stats.buzzActive ? '×4.0' : '激辛待ち', 0, 8);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawLaneBoat(ctx, boat, x, y) {
    ctx.save();
    ctx.translate(x, y);

    // 経木舟皿
    ctx.beginPath();
    ctx.moveTo(-16, 1);
    ctx.lineTo(-11, 7);
    ctx.lineTo(11, 7);
    ctx.lineTo(16, 1);
    ctx.closePath();
    ctx.fillStyle = '#d9b07a';
    ctx.fill();
    ctx.strokeStyle = '#9a6f3f';
    ctx.lineWidth = 1;
    ctx.stroke();

    // たこ焼き本体
    const r = 8.5;
    const grad = ctx.createRadialGradient(-2.5, -5, 1, 0, -2, r);
    grad.addColorStop(0, boat.isSpicy ? '#fca5a5' : '#f7be65');
    grad.addColorStop(0.6, boat.isSpicy ? '#dc2626' : '#c9681b');
    grad.addColorStop(1, '#712c0a');
    ctx.beginPath();
    ctx.arc(0, -2, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // ソース自動塗付済み
    if (boat.sauceApplied) {
      ctx.beginPath();
      ctx.ellipse(0, -4.5, 6.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(72, 24, 8, 0.85)';
      ctx.fill();
    }

    // マヨビーム済み（ジグザグ線）
    if (boat.mayoApplied) {
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-5, -5.5);
      ctx.lineTo(-2, -3.5);
      ctx.lineTo(1, -5.8);
      ctx.lineTo(4.5, -3.5);
      ctx.stroke();
    }

    // 青のり済み
    if (boat.aonoriApplied) {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(-3.5, -6, 2, 1.8);
      ctx.fillRect(1.5, -5, 2, 1.8);
      ctx.fillRect(-0.5, -3, 1.8, 1.8);
    }

    // 鰹節ブロワー済み（熱々度に応じてサイン波で踊る！）
    if (boat.katsuoApplied) {
      const heatAmp = Math.max(0.25, (boat.freshness - 0.7) / 1.3);
      const freq = 9 + heatAmp * 8;
      ctx.strokeStyle = '#f3d0a8';
      ctx.lineWidth = 1.3;
      for (let k = -1; k <= 1; k++) {
        const sway = Math.sin(this.time * freq + boat.seed + k * 1.7) * 3.8 * heatAmp;
        ctx.beginPath();
        ctx.moveTo(k * 3.2, -7);
        ctx.quadraticCurveTo(k * 3.2 + sway * 0.6, -12, k * 3.2 + sway, -15);
        ctx.stroke();
      }
    }

    // 激辛ロシアン発光マーク
    if (boat.isSpicy) {
      ctx.beginPath();
      ctx.arc(0, -2, r + 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawUnderGlow(ctx, stats) {
    const { x, y, w, h } = this.plateRect;
    const cx = x + w * 0.5;
    const cy = y + h * 0.65;
    const pulse = 0.86 + Math.sin(this.time * (stats.gokukaActive ? 14 : 4.5)) * 0.14;

    const grad = ctx.createRadialGradient(cx, cy, w * 0.16, cx, cy, w * 0.72);
    if (stats.gokukaActive) {
      grad.addColorStop(0, `rgba(255, 84, 24, ${0.52 * pulse})`);
      grad.addColorStop(0.65, `rgba(239, 68, 68, ${0.24 * pulse})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else if (stats.buzzActive) {
      grad.addColorStop(0, `rgba(244, 63, 94, ${0.34 * pulse})`);
      grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    } else if (stats.makanaiActive) {
      grad.addColorStop(0, `rgba(52, 211, 153, ${0.28 * pulse})`);
      grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    } else {
      grad.addColorStop(0, `rgba(245, 130, 32, ${0.22 * pulse})`);
      grad.addColorStop(1, 'rgba(245, 130, 32, 0)');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, y - 28, this.width, h + 74);
  }

  /**
   * 奥行きのある3D屋台たこ焼き台（ステンレス台座＋正面ガス火口＋立体鋳鉄プレート）
   */
  _draw3DTakoyakiStand(ctx, stats) {
    const { x, y, w, h } = this.plateRect;
    const isMini = this.viewMode === 'mini';
    const topInset = Math.min(isMini ? 7 : 18, w * 0.048);
    const framePad = isMini ? 4 : 8;
    const apronH = isMini ? 8 : 18;
    const slabH = isMini ? 3 : 7;

    // 外枠ステンレス台座の頂点
    const oxTL = x - framePad + topInset;
    const oxTR = x + w + framePad - topInset;
    const oyT = y - framePad * 0.85;
    const oxBL = x - framePad;
    const oxBR = x + w + framePad;
    const oyB = y + h + slabH + 2;

    ctx.save();
    // 台座全体の接地シャドウ
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 12;

    // 1. 正面垂直パネル（ステンレス屋台本体のフロントスカート）
    const frontGrad = ctx.createLinearGradient(0, oyB - 2, 0, oyB + apronH);
    frontGrad.addColorStop(0, '#5a5049');
    frontGrad.addColorStop(0.25, '#3b332e');
    frontGrad.addColorStop(1, '#1d1815');

    ctx.beginPath();
    ctx.moveTo(oxBL, oyB - 2);
    ctx.lineTo(oxBR, oyB - 2);
    ctx.lineTo(oxBR - 4, oyB + apronH);
    ctx.lineTo(oxBL + 4, oyB + apronH);
    ctx.closePath();
    ctx.fillStyle = frontGrad;
    ctx.fill();
    ctx.restore();

    // 正面パネルのガス火口スリット＆揺らぐガス炎！
    const ventCount = 3;
    const ventSpan = (oxBR - oxBL) * 0.72;
    const ventStart = (oxBL + oxBR) * 0.5 - ventSpan * 0.5;
    const ventW = ventSpan / ventCount - 12;
    const ventY = oyB + 4;
    const ventH = 8;

    for (let v = 0; v < ventCount; v++) {
      const vx = ventStart + v * (ventW + 12);
      ctx.save();
      this._roundRect(ctx, vx, ventY, ventW, ventH, 3);
      ctx.fillStyle = '#0d0908';
      ctx.fill();

      // 火口の中で揺らぐ青いガス炎〜極火の紅蓮炎
      const flamePhase = this.time * (stats.gokukaActive ? 18 : 9) + v * 2.1;
      const flicker = 0.7 + Math.sin(flamePhase) * 0.3;
      const flameGrad = ctx.createLinearGradient(vx, ventY + ventH, vx, ventY);
      if (stats.gokukaActive) {
        flameGrad.addColorStop(0, `rgba(255, 240, 130, ${0.95 * flicker})`);
        flameGrad.addColorStop(0.5, `rgba(249, 115, 22, ${0.9 * flicker})`);
        flameGrad.addColorStop(1, 'rgba(220, 38, 38, 0.35)');
      } else {
        flameGrad.addColorStop(0, `rgba(96, 165, 250, ${0.75 * flicker})`);
        flameGrad.addColorStop(0.55, `rgba(249, 115, 22, ${0.72 * flicker})`);
        flameGrad.addColorStop(1, 'rgba(249, 115, 22, 0.12)');
      }
      this._roundRect(ctx, vx + 2, ventY + 1.5, ventW - 4, ventH - 2.5, 2);
      ctx.fillStyle = flameGrad;
      ctx.fill();
      ctx.restore();
    }

    // 2. ステンレス台座の上面フレーム（奥行き台形）
    const frameGrad = ctx.createLinearGradient(0, oyT, 0, oyB);
    frameGrad.addColorStop(0, '#4f4640');
    frameGrad.addColorStop(0.18, '#6a5e56');
    frameGrad.addColorStop(0.7, '#3f3732');
    frameGrad.addColorStop(1, '#2b2522');

    ctx.beginPath();
    ctx.moveTo(oxTL, oyT);
    ctx.lineTo(oxTR, oyT);
    ctx.lineTo(oxBR, oyB);
    ctx.lineTo(oxBL, oyB);
    ctx.closePath();
    ctx.fillStyle = frameGrad;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 232, 205, 0.25)';
    ctx.stroke();

    // 3. 鋳鉄プレートの正面厚みリップ（立体感の要！）
    const pxTL = x + topInset * 0.9;
    const pxTR = x + w - topInset * 0.9;
    const pyT = y;
    const pxBL = x;
    const pxBR = x + w;
    const pyB = y + h;

    ctx.beginPath();
    ctx.moveTo(pxBL, pyB);
    ctx.lineTo(pxBR, pyB);
    ctx.lineTo(pxBR - 1, pyB + slabH);
    ctx.lineTo(pxBL + 1, pyB + slabH);
    ctx.closePath();
    ctx.fillStyle = '#0f0d0c';
    ctx.fill();

    // 4. 鋳鉄プレート上面（重厚な黒鉄グラデーション・台形パース）
    const ironGrad = ctx.createLinearGradient(0, pyT, 0, pyB);
    ironGrad.addColorStop(0, '#363230');
    ironGrad.addColorStop(0.15, '#262321');
    ironGrad.addColorStop(0.85, '#1a1716');
    ironGrad.addColorStop(1, '#121010');

    ctx.beginPath();
    ctx.moveTo(pxTL, pyT);
    ctx.lineTo(pxTR, pyT);
    ctx.lineTo(pxBR, pyB);
    ctx.lineTo(pxBL, pyB);
    ctx.closePath();
    ctx.fillStyle = ironGrad;
    ctx.fill();

    // 極火／王道銅板／通常プレートの枠ハイライト
    ctx.lineWidth = stats.gokukaActive ? 2.4 : 1.4;
    if (stats.gokukaActive) {
      ctx.strokeStyle = `rgba(255, 138, 61, ${0.72 + Math.sin(this.time * 14) * 0.24})`;
    } else if (stats.school === 'classic') {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.48)'; // 王道・銅板の輝き
    } else {
      ctx.strokeStyle = 'rgba(255, 224, 185, 0.16)';
    }
    ctx.stroke();

    // 鉄板手前エッジの微かな金属スペキュラ線
    ctx.beginPath();
    ctx.moveTo(pxBL + 6, pyB - 0.5);
    ctx.lineTo(pxBR - 6, pyB - 0.5);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 232, 200, 0.16)';
    ctx.stroke();
  }

  _drawHeatShimmer(ctx) {
    const { x, y, w, h } = this.plateRect;
    const cx = x + w * 0.5;
    const cy = y + h * 0.48;
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const waveY = cy - 18 + i * 16;
      const shift = Math.sin(this.time * 5.2 + i * 1.9) * 8;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.16 + shift, waveY);
      ctx.quadraticCurveTo(cx + shift * 0.5, waveY - 7, cx + w * 0.16 + shift, waveY);
      ctx.strokeStyle = 'rgba(255, 170, 90, 0.16)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHole(ctx, slot, geom, stats) {
    const { x, y, r } = geom;
    const rx = r;
    const ry = r * 0.90; // わずかに楕円にして見下ろし3D奥行き感を出す

    // 1. 24穴以降の熱分布ヒートマップ下地発光（中央＝超高温×2.2 / 中周＝高温×1.5 / 外周＝中温×1.0）
    if (stats.hasHeatMap && slot.heatZone !== 'mid') {
      const pulse = 0.72 + Math.sin(this.time * (slot.heatZone === 'ultra' ? 7 : 4) + slot.seed * 8) * 0.28;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x, y, rx * 1.07, ry * 1.07, 0, 0, Math.PI * 2);
      if (slot.heatZone === 'ultra') {
        ctx.fillStyle = `rgba(239, 68, 68, ${0.32 * pulse})`;
        ctx.strokeStyle = `rgba(253, 186, 116, ${0.72 * pulse})`;
        ctx.lineWidth = 1.6;
      } else {
        ctx.fillStyle = `rgba(249, 115, 22, ${0.18 * pulse})`;
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.42 * pulse})`;
        ctx.lineWidth = 1.1;
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. くぼみ（深い鋳鉄ボウル表現：上壁が深く暗く、下リムに反射光）
    const wellGrad = ctx.createRadialGradient(
      x,
      y + ry * 0.22,
      r * 0.1,
      x,
      y - ry * 0.12,
      r * 1.05
    );
    wellGrad.addColorStop(0, '#221e1c');
    wellGrad.addColorStop(0.55, '#13100f');
    wellGrad.addColorStop(1, '#080707');

    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = wellGrad;
    ctx.fill();

    // 下縁の金属キャッチライト（立体凹みのハイライト）
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0.25, Math.PI - 0.25);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(255, 230, 198, 0.18)';
    ctx.stroke();

    // 上縁の影リム
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, Math.PI + 0.2, Math.PI * 2 - 0.2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.stroke();

    // EMPTY時の油ツヤ
    if (slot.state === SLOT_STATE.EMPTY) {
      ctx.beginPath();
      ctx.ellipse(x - rx * 0.24, y + ry * 0.18, rx * 0.18, ry * 0.11, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 232, 195, 0.05)';
      ctx.fill();
    } else {
      // たこ焼き本体の接地シャドウ
      ctx.beginPath();
      ctx.ellipse(x, y + ry * 0.22, rx * 0.74, ry * 0.56, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fill();

      ctx.save();
      ctx.translate(x, y - ry * 0.07); // 穴からふっくら少し浮かせて立体感を演出

      let scaleX = 1;
      let scaleY = 1;
      if (slot.pourAnim > 0) {
        const p = 1 - slot.pourAnim;
        const bounce = 0.65 + 0.35 * p + Math.sin(p * Math.PI) * 0.12;
        scaleX *= bounce;
        scaleY *= bounce;
      }
      if (slot.wobble > 0) {
        const w = Math.sin(slot.wobble * Math.PI * 4) * slot.wobble * 0.11;
        scaleX *= 1 + w;
        scaleY *= 1 - w;
      }
      if (slot.flipAnim > 0) {
        const flipSquash = Math.abs(Math.cos(slot.flipAnim * Math.PI));
        scaleY *= 0.32 + 0.68 * flipSquash;
        scaleX *= 1 + Math.sin(slot.flipAnim * Math.PI) * 0.14;
      }
      if (slot.state === SLOT_STATE.READY) {
        const freshNorm =
          (slot.freshness - FRESHNESS_MIN) / (FRESHNESS_MAX - FRESHNESS_MIN);
        const spd = 3.5 + freshNorm * 4.5;
        const amp = 0.025 + freshNorm * 0.04;
        const s = Math.sin(this.time * spd + slot.seed * 20);
        scaleX *= 1 + s * amp;
        scaleY *= 1 - s * amp;
      }

      ctx.scale(scaleX, scaleY);

      if (slot.state === SLOT_STATE.COOKING) {
        this._drawCookingBall(ctx, slot, r);
      } else if (slot.state === SLOT_STATE.READY) {
        this._drawReadyBall(ctx, slot, r, stats);
      } else if (slot.state === SLOT_STATE.BURNT) {
        this._drawBurntBall(ctx, slot, r);
      }

      ctx.restore();
    }

    // 返し可能ゾーンの緑リング／ジャスト黄金リング
    if (slot.state === SLOT_STATE.COOKING) {
      this._drawCookingRing(ctx, slot, x, y, rx, ry);
    }

    // ジャスト返し成功フラッシュ
    if (slot.justFlash > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        rx * (1.02 + (1 - slot.justFlash) * 0.24),
        ry * (1.02 + (1 - slot.justFlash) * 0.24),
        0,
        0,
        Math.PI * 2
      );
      ctx.lineWidth = 3 * slot.justFlash;
      ctx.strokeStyle = `rgba(253, 224, 71, ${slot.justFlash})`;
      ctx.stroke();
      ctx.restore();
    }

    // 自動千枚通しエフェクト
    if (slot.autoPickAnim > 0) {
      this._drawAutoPickStick(ctx, x, y, r, slot.autoPickAnim);
    }

    // 具材ペイントオーバーレイ（ペイントモード中 or 混在具材配置時）
    if (this.paintModeActive || this.hasMixedFillings || slot.paintFlash > 0) {
      this._drawFillingIndicator(ctx, slot, x, y, rx, ry, stats);
    }
  }

  _drawFillingIndicator(ctx, slot, x, y, rx, ry, stats) {
    const item = ITEMS_BY_ID[slot.fillingId];
    if (!item) return;
    const isMatched =
      stats.hasHeatMap &&
      item.stats.bestHeatZone !== 'any' &&
      item.stats.bestHeatZone === slot.heatZone;

    ctx.save();
    if (slot.paintFlash > 0) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx * (1 + (1 - slot.paintFlash) * 0.2), ry * (1 + (1 - slot.paintFlash) * 0.2), 0, 0, Math.PI * 2);
      ctx.strokeStyle = item.visual.color;
      ctx.globalAlpha = slot.paintFlash;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const dotR = this.paintModeActive ? Math.max(4.5, rx * 0.24) : Math.max(3, rx * 0.16);
    const dx = this.paintModeActive ? x : x + rx * 0.56;
    const dy = this.paintModeActive ? y : y + ry * 0.54;

    ctx.beginPath();
    ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
    ctx.fillStyle = item.visual.color;
    ctx.fill();
    ctx.lineWidth = isMatched ? 1.8 : 1.1;
    ctx.strokeStyle = isMatched ? '#fde047' : 'rgba(15, 10, 8, 0.85)';
    ctx.stroke();

    if (this.paintModeActive && isMatched) {
      ctx.fillStyle = '#fde047';
      ctx.font = '900 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', dx, dy - dotR - 5);
    }
    ctx.restore();
  }

  _drawCookingBall(ctx, slot, r) {
    const p = Math.min(1.5, slot.progress);
    const ballR = r * (slot.flips === 0 ? 0.84 : 0.88);
    const filling = ITEMS_BY_ID[slot.fillingId];
    const fillColor = filling ? filling.visual.color : '#d9534f';

    const brown = Math.min(1, Math.max(0, (p - 0.15) / 0.85));
    const scorch = Math.min(1, Math.max(0, (p - 1.05) / 0.55));

    if (slot.flips === 0) {
      const rimColor = this._mixColor('#f1d8aa', '#b8621c', brown);
      const finalRim = scorch > 0 ? this._mixColor(rimColor, '#3b1e10', scorch) : rimColor;

      const grad = ctx.createRadialGradient(-ballR * 0.18, -ballR * 0.22, ballR * 0.1, 0, 0, ballR);
      grad.addColorStop(0, this._mixColor('#fbf0d6', '#f2cf94', brown * 0.55));
      grad.addColorStop(0.68, this._mixColor('#f4e0b8', '#de9f52', brown * 0.78));
      grad.addColorStop(1, finalRim);

      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // 穴に塗られた具材の色がチラ見え！
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.ellipse(-ballR * 0.1, ballR * 0.04, ballR * 0.22, ballR * 0.16, 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(74, 200, 108, 0.85)';
      ctx.beginPath();
      ctx.arc(ballR * 0.24, -ballR * 0.16, ballR * 0.08, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const topCol = this._mixColor('#e5a553', '#c66c21', 0.35 + brown * 0.65);
      const edgeCol = this._mixColor('#b55c18', '#6b2d0d', brown * 0.8);
      const scorchTop = scorch > 0 ? this._mixColor(topCol, '#361a0e', scorch) : topCol;
      const scorchEdge = scorch > 0 ? this._mixColor(edgeCol, '#1d0d08', scorch) : edgeCol;

      const grad = ctx.createRadialGradient(-ballR * 0.28, -ballR * 0.28, ballR * 0.08, 0, 0, ballR);
      grad.addColorStop(0, this._mixColor('#f8d294', scorchTop, 0.5));
      grad.addColorStop(0.55, scorchTop);
      grad.addColorStop(1, scorchEdge);

      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, ballR * 0.72, -0.5, 1.35);
      ctx.strokeStyle = `rgba(255, 232, 185, ${0.38 * (1 - brown * 0.7)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }

  _drawCookingRing(ctx, slot, x, y, rx, ry) {
    const p = slot.progress;
    const rrx = rx * 0.96;
    const rry = ry * 0.96;

    if (p >= FLIP_ZONE_START && p <= FLIP_GRACE_END) {
      const isJust = p >= JUST_ZONE_START && p <= JUST_ZONE_END;
      const isLate = p > FLIP_ZONE_END;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x, y, rrx, rry, 0, 0, Math.PI * 2);

      if (isJust) {
        ctx.lineWidth = 3.0;
        ctx.strokeStyle = '#fde047';
        ctx.shadowColor = 'rgba(253, 224, 71, 0.95)';
        ctx.shadowBlur = 10;
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(x, y, rrx - 2.4, rry - 2.2, 0, 0, Math.PI * 2);
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = '#34d399';
        ctx.shadowBlur = 0;
        ctx.stroke();
      } else if (isLate) {
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#fb923c';
        ctx.shadowColor = 'rgba(251, 146, 60, 0.7)';
        ctx.shadowBlur = 6;
        ctx.stroke();
      } else {
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#34d399';
        ctx.shadowColor = 'rgba(52, 211, 153, 0.75)';
        ctx.shadowBlur = 7;
        ctx.stroke();
      }
      ctx.restore();
    } else if (p > FLIP_GRACE_END) {
      const danger = Math.min(1, (p - FLIP_GRACE_END) / (OVERCOOK_BURN_RATIO - FLIP_GRACE_END));
      const blink = 0.45 + Math.abs(Math.sin(this.time * 16)) * 0.55;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x, y, rrx, rry, 0, 0, Math.PI * 2);
      ctx.lineWidth = 2.3;
      ctx.strokeStyle = `rgba(239, 68, 68, ${danger * blink})`;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawReadyBall(ctx, slot, r, stats) {
    const ballR = r * 0.90;
    const freshNorm = (slot.freshness - FRESHNESS_MIN) / (FRESHNESS_MAX - FRESHNESS_MIN);

    if (freshNorm > 0.15) {
      ctx.beginPath();
      ctx.arc(0, 0, ballR * 1.07, 0, Math.PI * 2);
      ctx.fillStyle = slot.isSpicy
        ? 'rgba(239, 68, 68, 0.35)'
        : `rgba(251, 191, 36, ${0.14 + freshNorm * 0.18})`;
      ctx.fill();
    }

    const grad = ctx.createRadialGradient(-ballR * 0.3, -ballR * 0.32, ballR * 0.08, 0, 0, ballR);
    grad.addColorStop(0, slot.isSpicy ? '#fca5a5' : '#f7be65');
    grad.addColorStop(0.5, slot.isSpicy ? '#dc2626' : '#cd6c1d');
    grad.addColorStop(1, '#7a330d');

    ctx.beginPath();
    ctx.arc(0, 0, ballR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // ソースツヤ掛け
    ctx.beginPath();
    ctx.ellipse(0, -ballR * 0.14, ballR * 0.65, ballR * 0.44, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(72, 26, 10, 0.78)';
    ctx.fill();

    // ハイライト
    ctx.beginPath();
    ctx.ellipse(-ballR * 0.24, -ballR * 0.32, ballR * 0.25, ballR * 0.12, -0.45, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 245, 224, ${0.42 + freshNorm * 0.32})`;
    ctx.fill();

    // 青海苔
    ctx.fillStyle = '#34d399';
    ctx.fillRect(-ballR * 0.2, -ballR * 0.18, 2.6, 2);
    ctx.fillRect(ballR * 0.14, -ballR * 0.24, 2.5, 2);

    if (slot.justCount > 0) {
      ctx.beginPath();
      ctx.arc(ballR * 0.36, -ballR * 0.36, Math.max(2.2, ballR * 0.13), 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();
    }

    const burnTime = stats.freshnessDecaySec + READY_BURN_EXTRA_SEC;
    if (slot.readyAge > burnTime - 4) {
      const blink = 0.35 + Math.abs(Math.sin(this.time * 14)) * 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = `rgba(239, 68, 68, ${blink})`;
      ctx.stroke();
    }
  }

  _drawBurntBall(ctx, slot, r) {
    const ballR = r * 0.86;
    const emberPulse = 0.62 + Math.sin(this.time * 6 + slot.seed * 12) * 0.38;

    const grad = ctx.createRadialGradient(-ballR * 0.22, -ballR * 0.25, ballR * 0.1, 0, 0, ballR);
    grad.addColorStop(0, '#3a302d');
    grad.addColorStop(0.55, '#1e1918');
    grad.addColorStop(1, '#0d0b0a');

    ctx.beginPath();
    ctx.arc(0, 0, ballR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.rotate(slot.seed * Math.PI * 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = `rgba(255, 68, 24, ${emberPulse})`;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = `rgba(255, 102, 36, ${0.75 + emberPulse * 0.25})`;
    ctx.lineWidth = Math.max(1.5, ballR * 0.085);

    ctx.beginPath();
    ctx.moveTo(-ballR * 0.48, -ballR * 0.12);
    ctx.lineTo(-ballR * 0.1, 0.05 * ballR);
    ctx.lineTo(ballR * 0.22, -ballR * 0.28);
    ctx.lineTo(ballR * 0.5, -ballR * 0.05);
    ctx.moveTo(-ballR * 0.1, 0.05 * ballR);
    ctx.lineTo(ballR * 0.06, ballR * 0.46);
    ctx.stroke();

    ctx.strokeStyle = `rgba(254, 215, 130, ${0.55 * emberPulse})`;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  _drawAutoPickStick(ctx, x, y, r, anim) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6 + (1 - anim) * 0.9);
    ctx.globalAlpha = anim;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 1.15, -r * 0.65);
    ctx.stroke();
    ctx.restore();
  }

  _drawTrails(ctx, trails, trailLifetime, stats) {
    if (!trails || trails.length === 0) return;
    const brushItem = this.paintModeActive ? ITEMS_BY_ID[this.activeBrushFillingId] : null;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let t = 0; t < trails.length; t++) {
      const pts = trails[t];
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const alpha = Math.max(0, 1 - p1.age / trailLifetime);
        if (alpha <= 0) continue;

        const progress = i / pts.length;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineWidth = 1.5 + progress * 6.0;
        if (brushItem) {
          ctx.strokeStyle = brushItem.visual.color;
          ctx.globalAlpha = alpha * 0.85;
        } else {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = stats.gokukaActive
            ? `rgba(253, 186, 116, ${alpha * 0.85})`
            : `rgba(255, 244, 214, ${alpha * 0.72})`;
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawFlyers(ctx) {
    for (let i = 0; i < MAX_FLYERS; i++) {
      const f = this.flyers[i];
      if (!f.active) continue;
      const t = Math.min(1, f.age / f.life);
      const x = f.sx + (f.ex - f.sx) * t;
      const y = f.sy + (f.ey - f.sy) * t - Math.sin(t * Math.PI) * f.arcH;
      const scale = 1 - t * 0.28;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(f.rot * t);
      ctx.scale(scale, scale);

      const grad = ctx.createRadialGradient(-f.r * 0.3, -f.r * 0.3, 2, 0, 0, f.r);
      grad.addColorStop(0, f.isSpicy ? '#fca5a5' : '#f9c873');
      grad.addColorStop(0.55, f.isSpicy ? '#dc2626' : '#c9681b');
      grad.addColorStop(1, '#712c0a');

      ctx.beginPath();
      ctx.arc(0, 0, f.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(-f.r * 0.26, -f.r * 0.28, f.r * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.55)';
      ctx.fill();
      ctx.restore();
    }
  }

  _drawCharFlyers(ctx) {
    for (let i = 0; i < MAX_CHAR_FLYERS; i++) {
      const c = this.charFlyers[i];
      if (!c.active || c.age < 0) continue;
      const t = Math.min(1, c.age / c.life);
      const ease = t * t;
      const x = c.sx + (c.ex - c.sx) * t;
      const y = c.sy + (c.ey - c.sy) * ease;

      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#241b18';
      ctx.strokeStyle = '#ff6b2b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, c.size * (1 - t * 0.35), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawParticles(ctx) {
    ctx.save();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, 1 - p.age / p.life);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      const radius =
        p.type === 'steam' || p.type === 'smoke'
          ? p.size * (0.7 + (1 - alpha) * 0.8)
          : p.size * alpha;
      ctx.arc(p.x, p.y, Math.max(0.8, radius), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawPopups(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < MAX_POPUPS; i++) {
      const p = this.popups[i];
      if (!p.active) continue;
      const t = p.age / p.life;
      const alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
      const popScale = t < 0.14 ? 0.75 + (t / 0.14) * 0.35 : 1.0;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(p.scale * popScale, p.scale * popScale);
      ctx.globalAlpha = alpha;

      ctx.font = '900 15px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(18, 12, 8, 0.88)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);

      if (p.subText) {
        ctx.font = '800 9.5px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
        ctx.lineWidth = 2.5;
        ctx.strokeText(p.subText, 0, 14);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(p.subText, 0, 14);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawCombo(ctx) {
    if (this.combo.count < 2 || this.combo.timer <= 0) return;

    const alpha = Math.min(1, this.combo.timer * 2);
    const scale = 1 + this.combo.popAnim * 0.26;

    ctx.save();
    ctx.translate(this.combo.x, this.combo.y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '900 17px system-ui, sans-serif';
    const label = `${this.combo.count} CHAIN!`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.9)';
    ctx.strokeText(label, 0, 0);

    const grad = ctx.createLinearGradient(0, -10, 0, 10);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(1, '#f97316');
    ctx.fillStyle = grad;
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  _mixColor(hexA, hexB, t) {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    const rr = Math.round(ar + (br - ar) * t);
    const rg = Math.round(ag + (bg - ag) * t);
    const rb = Math.round(ab + (bb - ab) * t);
    return `rgb(${rr}, ${rg}, ${rb})`;
  }
}
