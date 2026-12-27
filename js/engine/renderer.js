/**
 * 高DPI Canvas 2D 描画エンジン + 上限100個 Object Pooling パーティクル
 * - devicePixelRatio 上限2で高精細かつ省電力60fps維持
 * - 3×2 → 4×3 鉄板拡張を滑らかに補間
 * - 文字ゲージに頼らない焼き色・縁のきつね色・緑リング・ツヤ＆ぷるん・焦げマグマひび割れ表現
 */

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
const MAX_POPUPS = 20;

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });

    this.width = 360;
    this.height = 480;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.time = 0;

    // 鉄板の現在ジオメトリ（補間用）
    this.plateRect = { x: 16, y: 150, w: 328, h: 300 };
    this.holeGeoms = []; // [{ x, y, r, tx, ty, tr }]
    this.lastCols = 3;
    this.lastRows = 2;

    // Object Pool: パーティクル上限100個（GCゼロ）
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

    // Object Pool: 焼き上がり放物線飛行たこ焼き
    this.flyers = Array.from({ length: MAX_FLYERS }, () => ({
      active: false,
      sx: 0,
      sy: 0,
      ex: 0,
      ey: 0,
      arcH: 70,
      r: 18,
      age: 0,
      life: 0.55,
      revenue: 0,
      freshness: 2.0,
      justCount: 0,
      rot: 0,
    }));

    this.flyerLane = 0;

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

    // コンボ演出ステート
    this.combo = {
      count: 0,
      timer: 0,
      popAnim: 0,
      x: 0,
      y: 0,
    };

    this.resize();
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

  /**
   * 3×2 または 4×3 の鉄板レイアウト計算（拡張時は滑らかに補間）
   */
  syncGrid(cols, rows) {
    const changed = cols !== this.lastCols || rows !== this.lastRows;
    this.lastCols = cols;
    this.lastRows = rows;
    this._computeTargetLayout(cols, rows, this.holeGeoms.length === 0);
    if (changed) {
      // 新規追加された穴は鉄板中央からふわっと現れる
      const cx = this.plateRect.x + this.plateRect.w * 0.5;
      const cy = this.plateRect.y + this.plateRect.h * 0.5;
      for (let i = 0; i < this.holeGeoms.length; i++) {
        if (this.holeGeoms[i].justSpawned) {
          this.holeGeoms[i].x = cx;
          this.holeGeoms[i].y = cy;
          this.holeGeoms[i].r = 6;
          this.holeGeoms[i].justSpawned = false;
        }
      }
    }
  }

  _computeTargetLayout(cols, rows, snapImmediate = false) {
    // プレイフィールド全体 = 上部30%(演出エリア18%) + 下部70%(鉄板操作核42%)
    const stageH = this.height * 0.30;
    const plateZoneTop = stageH + 6;
    const plateZoneH = this.height - plateZoneTop - 10;

    const padX = Math.max(12, this.width * 0.045);
    const maxPlateW = this.width - padX * 2;
    const maxPlateH = Math.max(120, plateZoneH);

    // 縦横比が破綻しないように鉄板サイズを決定
    const targetAspect = cols / rows;
    let plateW = maxPlateW;
    let plateH = plateW / targetAspect;

    if (plateH > maxPlateH) {
      plateH = maxPlateH;
      plateW = Math.min(maxPlateW, plateH * targetAspect * 1.12);
    } else {
      // 高さに余裕がある場合も親指が届きやすいよう少し下寄せ・ゆったり確保
      plateH = Math.min(maxPlateH, plateH * 1.06);
    }

    const plateX = (this.width - plateW) * 0.5;
    const plateY = plateZoneTop + (maxPlateH - plateH) * 0.58;

    this.plateRect = { x: plateX, y: plateY, w: plateW, h: plateH };

    const innerPadX = plateW * 0.075;
    const innerPadY = plateH * 0.085;
    const usableW = plateW - innerPadX * 2;
    const usableH = plateH - innerPadY * 2;
    const cellW = usableW / cols;
    const cellH = usableH / rows;
    const radius = Math.min(cellW, cellH) * 0.405;

    const count = cols * rows;
    while (this.holeGeoms.length < count) {
      this.holeGeoms.push({
        x: plateX + plateW * 0.5,
        y: plateY + plateH * 0.5,
        r: radius,
        tx: 0,
        ty: 0,
        tr: radius,
        justSpawned: true,
      });
    }
    if (this.holeGeoms.length > count) {
      this.holeGeoms.length = count;
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const tx = plateX + innerPadX + cellW * (c + 0.5);
        const ty = plateY + innerPadY + cellH * (r + 0.5);
        const g = this.holeGeoms[idx];
        g.tx = tx;
        g.ty = ty;
        g.tr = radius;
        if (snapImmediate) {
          g.x = tx;
          g.y = ty;
          g.r = radius;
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
    // 満杯時は最も古いスロットを上書き再利用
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
        p.x = x + (Math.random() - 0.5) * 18;
        p.y = y + (Math.random() - 0.5) * 10;
        p.vx = (Math.random() - 0.5) * 24;
        p.vy = -26 - Math.random() * 34;
        p.size = 5 + Math.random() * 7;
        p.life = 0.45 + Math.random() * 0.35;
        p.color = 'rgba(255, 248, 238, 0.72)';
        p.gravity = -18;
      } else if (type === 'spark') {
        const spd = 65 + Math.random() * 110;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 20;
        p.size = 2.4 + Math.random() * 2.8;
        p.life = 0.32 + Math.random() * 0.25;
        p.color = Math.random() > 0.35 ? '#fde047' : '#fffbeb';
        p.gravity = 190;
      } else if (type === 'splash') {
        const spd = 35 + Math.random() * 65;
        p.x = x + Math.cos(angle) * 6;
        p.y = y + Math.sin(angle) * 6;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 10;
        p.size = 3 + Math.random() * 3.5;
        p.life = 0.28 + Math.random() * 0.2;
        p.color = '#f7e6c4';
        p.gravity = 150;
      } else if (type === 'ember') {
        const spd = 40 + Math.random() * 75;
        p.x = x + (Math.random() - 0.5) * 12;
        p.y = y + (Math.random() - 0.5) * 12;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 25;
        p.size = 2.5 + Math.random() * 3;
        p.life = 0.4 + Math.random() * 0.25;
        p.color = Math.random() > 0.4 ? '#ff5722' : '#fbbf24';
        p.gravity = 140;
      } else {
        // dark smoke
        p.x = x + (Math.random() - 0.5) * 14;
        p.y = y;
        p.vx = (Math.random() - 0.5) * 18;
        p.vy = -22 - Math.random() * 26;
        p.size = 6 + Math.random() * 7;
        p.life = 0.55 + Math.random() * 0.35;
        p.color = 'rgba(42, 34, 30, 0.75)';
        p.gravity = -12;
      }
    }
  }

  spawnTakoyakiFlight(slotIndex, revenue, freshness, justCount) {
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

    f.active = true;
    f.sx = hole.x;
    f.sy = hole.y;
    // 上中部18%（キャンバスの上部30%領域）の中央付近へ放物線飛行
    f.ex = this.width * (0.24 + Math.random() * 0.52);
    f.ey = this.height * (0.12 + Math.random() * 0.11);
    f.arcH = 45 + Math.random() * 35;
    f.r = Math.min(18, hole.r * 0.56);
    f.age = 0;
    f.life = 0.48;
    f.revenue = revenue;
    f.freshness = freshness;
    f.justCount = justCount;
    f.rot = (Math.random() - 0.5) * 6;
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
      c.sx = hole.x + (Math.random() - 0.5) * 16;
      c.sy = hole.y + (Math.random() - 0.5) * 16;
      // 下部の炭化炉ボタン方向（キャンバス下端中央左寄り）へ吸い込む
      c.ex = this.width * 0.34 + (Math.random() - 0.5) * 28;
      c.ey = this.height + 8;
      c.age = -k * 0.04;
      c.life = 0.42;
      c.size = 4.5 + Math.random() * 3;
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
    p.x = Math.max(46, Math.min(this.width - 46, x));
    p.y = y;
    p.vy = -34;
    p.text = text;
    p.subText = subText;
    p.color = color;
    p.scale = scale;
    p.age = 0;
    p.life = 0.85;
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

    // 鉄板穴ジオメトリの滑らかな補間（6→12穴拡張）
    const lerpRate = Math.min(1, dt * 11);
    for (let i = 0; i < this.holeGeoms.length; i++) {
      const g = this.holeGeoms[i];
      g.x += (g.tx - g.x) * lerpRate;
      g.y += (g.ty - g.y) * lerpRate;
      g.r += (g.tr - g.r) * lerpRate;
    }

    // 焼きたて・焦げの環境湯気・煙（控えめ頻度で60fps維持）
    if (plate && plate.slots) {
      for (let i = 0; i < plate.slots.length; i++) {
        const s = plate.slots[i];
        const g = this.holeGeoms[i];
        if (!g) continue;
        if (s.state === SLOT_STATE.READY && s.freshness > 1.25 && Math.random() < dt * 2.2) {
          this.spawnBurst('steam', g.x, g.y - g.r * 0.25, 1);
        } else if (
          (s.state === SLOT_STATE.BURNT ||
            (s.state === SLOT_STATE.COOKING && s.progress > 1.15) ||
            (s.state === SLOT_STATE.READY && s.readyAge > stats.freshnessDecaySec + 3)) &&
          Math.random() < dt * 3.0
        ) {
          this.spawnBurst('smoke', g.x, g.y - g.r * 0.2, 1);
        }
      }
    }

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
        const freshLabel =
          f.freshness >= 1.75
            ? `アツアツ ×${f.freshness.toFixed(1)}`
            : `×${f.freshness.toFixed(1)}`;
        const sub = f.justCount > 0 ? `JUST! ${freshLabel}` : freshLabel;
        this.spawnPopup(
          f.ex,
          f.ey,
          `+¥${f.revenue.toLocaleString()}`,
          f.justCount > 0 ? '#fde047' : '#fff3d1',
          sub,
          f.justCount > 0 ? 1.12 : 1.0
        );
        this.spawnBurst(f.justCount > 0 ? 'spark' : 'steam', f.ex, f.ey, f.justCount > 0 ? 6 : 3);
      }
    }

    // 炭化炉行き焦げ片更新
    for (let i = 0; i < MAX_CHAR_FLYERS; i++) {
      const c = this.charFlyers[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
      }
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

    // 0. 上中部18% 演出エリアの控えめな舟皿シルエット
    this._drawStageBackdrop(ctx, stats);

    // 1. 鉄板下の炎グロー（極火／まかない対応）
    this._drawUnderGlow(ctx, stats);

    // 2. 鋳鉄プレート本体
    this._drawIronPlate(ctx, stats);

    // 3. 各穴とたこ焼き描画
    const slots = plate.slots;
    for (let i = 0; i < slots.length && i < this.holeGeoms.length; i++) {
      this._drawHole(ctx, slots[i], this.holeGeoms[i], stats);
    }

    // 4. 千枚通しスワイプトレイル
    this._drawTrails(ctx, trails, trailLifetime, stats);

    // 5. 飛行中のたこ焼き＆炭化片
    this._drawFlyers(ctx);
    this._drawCharFlyers(ctx);

    // 6. パーティクル（上限100）
    this._drawParticles(ctx);

    // 7. フローティング売上テキスト & コンボ
    this._drawPopups(ctx);
    this._drawCombo(ctx);
  }

  _drawStageBackdrop(ctx, stats) {
    const stageH = this.height * 0.30;
    const cx = this.width * 0.5;
    const cy = stageH * 0.62;
    const boatW = Math.min(220, this.width * 0.58);
    const boatH = Math.min(34, stageH * 0.28);

    ctx.save();
    // ほんのり温かい屋台の照明グロー
    const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, boatW * 0.85);
    glow.addColorStop(
      0,
      stats.gokukaActive ? 'rgba(249, 115, 22, 0.14)' : 'rgba(245, 180, 90, 0.08)'
    );
    glow.addColorStop(1, 'rgba(245, 180, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.width, stageH);

    // ミニマルな経木舟皿シルエット（焼き上がり飛来先）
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
  }

  _drawUnderGlow(ctx, stats) {
    const { x, y, w, h } = this.plateRect;
    const cx = x + w * 0.5;
    const cy = y + h * 0.52;
    const pulse = 0.85 + Math.sin(this.time * (stats.gokukaActive ? 12 : 4)) * 0.15;

    const grad = ctx.createRadialGradient(cx, cy, w * 0.18, cx, cy, w * 0.68);
    if (stats.gokukaActive) {
      grad.addColorStop(0, `rgba(255, 92, 24, ${0.46 * pulse})`);
      grad.addColorStop(0.65, `rgba(239, 68, 68, ${0.22 * pulse})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else if (stats.makanaiActive) {
      grad.addColorStop(0, `rgba(52, 211, 153, ${0.26 * pulse})`);
      grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    } else {
      grad.addColorStop(0, `rgba(245, 130, 32, ${0.18 * pulse})`);
      grad.addColorStop(1, 'rgba(245, 130, 32, 0)');
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, y - 36, this.width, h + 72);
  }

  _drawIronPlate(ctx, stats) {
    const { x, y, w, h } = this.plateRect;
    const radius = 20;

    ctx.save();
    // 鉄板の立体ドロップシャドウ
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;

    // 鋳鉄ベースグラデーション
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#363230');
    grad.addColorStop(0.12, '#252221');
    grad.addColorStop(0.88, '#1b1817');
    grad.addColorStop(1, '#121010');

    this._roundRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // 外枠ハイライト（極火時は赤熱縁取り）
    ctx.save();
    this._roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, radius);
    ctx.lineWidth = stats.gokukaActive ? 2.4 : 1.5;
    ctx.strokeStyle = stats.gokukaActive
      ? `rgba(255, 138, 61, ${0.7 + Math.sin(this.time * 14) * 0.25})`
      : 'rgba(255, 224, 185, 0.16)';
    ctx.stroke();

    // 内側溝ライン
    this._roundRect(ctx, x + 6, y + 6, w - 12, h - 12, radius - 5);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.stroke();
    ctx.restore();
  }

  _drawHole(ctx, slot, geom, stats) {
    const { x, y, r } = geom;

    // 1. くぼみ（鉄板の穴）
    const wellGrad = ctx.createRadialGradient(
      x - r * 0.22,
      y - r * 0.22,
      r * 0.1,
      x,
      y,
      r
    );
    wellGrad.addColorStop(0, '#100e0d');
    wellGrad.addColorStop(0.75, '#191615');
    wellGrad.addColorStop(1, '#2b2624');

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = wellGrad;
    ctx.fill();

    // 穴の金属リム
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(255, 230, 200, 0.1)';
    ctx.stroke();

    // EMPTY: 油の微かなツヤのみ
    if (slot.state === SLOT_STATE.EMPTY) {
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 232, 195, 0.05)';
      ctx.fill();
      return;
    }

    ctx.save();
    ctx.translate(x, y);

    // アニメーション変形計算
    let scaleX = 1;
    let scaleY = 1;

    // 投入時の広がり
    if (slot.pourAnim > 0) {
      const p = 1 - slot.pourAnim;
      const bounce = 0.65 + 0.35 * p + Math.sin(p * Math.PI) * 0.12;
      scaleX *= bounce;
      scaleY *= bounce;
    }

    // 生焼け誤タッチの「小さくプルッ」
    if (slot.wobble > 0) {
      const w = Math.sin(slot.wobble * Math.PI * 4) * slot.wobble * 0.11;
      scaleX *= 1 + w;
      scaleY *= 1 - w;
    }

    // クルッと返しアニメーション
    if (slot.flipAnim > 0) {
      const phase = slot.flipAnim; // 1 -> 0
      const flipSquash = Math.abs(Math.cos(phase * Math.PI));
      scaleY *= 0.32 + 0.68 * flipSquash;
      scaleX *= 1 + Math.sin(phase * Math.PI) * 0.14;
    }

    // READY時の「ぷるん」動き（熱々ほど元気）
    if (slot.state === SLOT_STATE.READY) {
      const freshNorm =
        (slot.freshness - FRESHNESS_MIN) / (FRESHNESS_MAX - FRESHNESS_MIN);
      const speed = 3.5 + freshNorm * 4.5;
      const amp = 0.025 + freshNorm * 0.04;
      const s = Math.sin(this.time * speed + slot.seed * 20);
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

    // 返し可能ゾーンの緑リング／ジャスト黄金ハイライト（変形を受けない外周リング）
    if (slot.state === SLOT_STATE.COOKING) {
      this._drawCookingRing(ctx, slot, x, y, r);
    }

    // ジャスト返し成功フラッシュ
    if (slot.justFlash > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r * (1.02 + (1 - slot.justFlash) * 0.25), 0, Math.PI * 2);
      ctx.lineWidth = 3 * slot.justFlash;
      ctx.strokeStyle = `rgba(253, 224, 71, ${slot.justFlash})`;
      ctx.stroke();
      ctx.restore();
    }

    // 自動千枚通しエフェクト
    if (slot.autoPickAnim > 0) {
      this._drawAutoPickStick(ctx, x, y, r, slot.autoPickAnim);
    }
  }

  _drawCookingBall(ctx, slot, r) {
    const p = Math.min(1.5, slot.progress);
    const ballR = r * (slot.flips === 0 ? 0.85 : 0.89);

    // 進行度に応じた焼き色補間（クリーム→きつね色→焦げかけ濃茶）
    const brown = Math.min(1, Math.max(0, (p - 0.15) / 0.85));
    const scorch = Math.min(1, Math.max(0, (p - 1.05) / 0.55));

    if (slot.flips === 0) {
      // 前半: 流し込んだ生地＋縁のきつね色
      const rimColor = this._mixColor('#f1d8aa', '#b8621c', brown);
      const finalRim = scorch > 0 ? this._mixColor(rimColor, '#3b1e10', scorch) : rimColor;

      const grad = ctx.createRadialGradient(
        -ballR * 0.15,
        -ballR * 0.18,
        ballR * 0.12,
        0,
        0,
        ballR
      );
      grad.addColorStop(0, this._mixColor('#fbf0d6', '#f2cf94', brown * 0.55));
      grad.addColorStop(0.68, this._mixColor('#f4e0b8', '#de9f52', brown * 0.78));
      grad.addColorStop(1, finalRim);

      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // 真だこ & 青ねぎの具材チラ見え
      ctx.fillStyle = 'rgba(210, 74, 70, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-ballR * 0.12, ballR * 0.04, ballR * 0.22, ballR * 0.16, 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(74, 200, 108, 0.85)';
      ctx.beginPath();
      ctx.arc(ballR * 0.24, -ballR * 0.16, ballR * 0.09, 0, Math.PI * 2);
      ctx.arc(-ballR * 0.28, -ballR * 0.2, ballR * 0.07, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 後半: 1回返して丸みを帯びた黄金たこ焼き（下半分が香ばしく焼ける）
      const topCol = this._mixColor('#e5a553', '#c66c21', 0.35 + brown * 0.65);
      const edgeCol = this._mixColor('#b55c18', '#6b2d0d', brown * 0.8);
      const scorchTop = scorch > 0 ? this._mixColor(topCol, '#361a0e', scorch) : topCol;
      const scorchEdge = scorch > 0 ? this._mixColor(edgeCol, '#1d0d08', scorch) : edgeCol;

      const grad = ctx.createRadialGradient(
        -ballR * 0.28,
        -ballR * 0.28,
        ballR * 0.08,
        0,
        0,
        ballR
      );
      grad.addColorStop(0, this._mixColor('#f8d294', scorchTop, 0.5));
      grad.addColorStop(0.55, scorchTop);
      grad.addColorStop(1, scorchEdge);

      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // 焼き目の合わせ目ライン（半分返した立体感）
      ctx.beginPath();
      ctx.arc(0, 0, ballR * 0.72, -0.5, 1.35);
      ctx.strokeStyle = `rgba(255, 232, 185, ${0.38 * (1 - brown * 0.7)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  _drawCookingRing(ctx, slot, x, y, r) {
    const p = slot.progress;
    const ringR = r * 0.96;

    // 返し可能ゾーン (0.50 〜 1.18)
    if (p >= FLIP_ZONE_START && p <= FLIP_GRACE_END) {
      const isJust = p >= JUST_ZONE_START && p <= JUST_ZONE_END;
      const isLate = p > FLIP_ZONE_END;

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, ringR, 0, Math.PI * 2);

      if (isJust) {
        // 中央20% ジャスト返しピーク（黄金＋エメラルドの発光）
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = '#fde047';
        ctx.shadowColor = 'rgba(253, 224, 71, 0.95)';
        ctx.shadowBlur = 12;
        ctx.stroke();

        // 内側の極細エメラルドリング
        ctx.beginPath();
        ctx.arc(x, y, ringR - 2.5, 0, Math.PI * 2);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#34d399';
        ctx.shadowBlur = 0;
        ctx.stroke();
      } else if (isLate) {
        // 返し猶予終盤（ややオレンジに傾く警告）
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#fb923c';
        ctx.shadowColor = 'rgba(251, 146, 60, 0.7)';
        ctx.shadowBlur = 7;
        ctx.stroke();
      } else {
        // 通常返し可能ゾーン（極細の緑リング）
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#34d399';
        ctx.shadowColor = 'rgba(52, 211, 153, 0.75)';
        ctx.shadowBlur = 8;
        ctx.stroke();
      }
      ctx.restore();
    } else if (p > FLIP_GRACE_END) {
      // 焦げ直前の赤点滅警告
      const danger = Math.min(
        1,
        (p - FLIP_GRACE_END) / (OVERCOOK_BURN_RATIO - FLIP_GRACE_END)
      );
      const blink = 0.45 + Math.abs(Math.sin(this.time * 16)) * 0.55;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, ringR, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(239, 68, 68, ${danger * blink})`;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawReadyBall(ctx, slot, r, stats) {
    const ballR = r * 0.92;
    const freshNorm =
      (slot.freshness - FRESHNESS_MIN) / (FRESHNESS_MAX - FRESHNESS_MIN);

    // 熱々オーラ（鮮度が高いほど温かい輝き）
    if (freshNorm > 0.15) {
      ctx.beginPath();
      ctx.arc(0, 0, ballR * 1.07, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(251, 191, 36, ${0.14 + freshNorm * 0.18})`;
      ctx.fill();
    }

    // こんがり黄金の球体
    const grad = ctx.createRadialGradient(
      -ballR * 0.3,
      -ballR * 0.32,
      ballR * 0.08,
      0,
      0,
      ballR
    );
    grad.addColorStop(0, '#f7be65');
    grad.addColorStop(0.5, '#cd6c1d');
    grad.addColorStop(1, '#7a330d');

    ctx.beginPath();
    ctx.arc(0, 0, ballR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // 甘辛ソースのツヤ掛け（上部キャップ）
    ctx.beginPath();
    ctx.ellipse(0, -ballR * 0.14, ballR * 0.66, ballR * 0.46, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(72, 26, 10, 0.78)';
    ctx.fill();

    // 完成ツヤハイライト
    ctx.beginPath();
    ctx.ellipse(-ballR * 0.24, -ballR * 0.32, ballR * 0.26, ballR * 0.13, -0.45, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 245, 224, ${0.42 + freshNorm * 0.32})`;
    ctx.fill();

    // 青海苔の細かいアクセント
    ctx.fillStyle = '#34d399';
    ctx.fillRect(-ballR * 0.2, -ballR * 0.18, 3, 2.2);
    ctx.fillRect(ballR * 0.14, -ballR * 0.24, 2.8, 2.2);
    ctx.fillRect(ballR * 0.02, -ballR * 0.02, 2.5, 2.2);

    // ジャスト返し品は金色の星ツヤ
    if (slot.justCount > 0) {
      ctx.beginPath();
      ctx.arc(ballR * 0.36, -ballR * 0.36, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();
    }

    // 放置で焦げ寸前の警告赤縁
    const burnTime = stats.freshnessDecaySec + READY_BURN_EXTRA_SEC;
    if (slot.readyAge > burnTime - 4) {
      const blink = 0.35 + Math.abs(Math.sin(this.time * 14)) * 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = `rgba(239, 68, 68, ${blink})`;
      ctx.stroke();
    }
  }

  _drawBurntBall(ctx, slot, r) {
    const ballR = r * 0.88;
    const emberPulse = 0.62 + Math.sin(this.time * 6 + slot.seed * 12) * 0.38;

    // 炭化した真っ黒ベース
    const grad = ctx.createRadialGradient(
      -ballR * 0.22,
      -ballR * 0.25,
      ballR * 0.1,
      0,
      0,
      ballR
    );
    grad.addColorStop(0, '#3a302d');
    grad.addColorStop(0.55, '#1e1918');
    grad.addColorStop(1, '#0d0b0a');

    ctx.beginPath();
    ctx.arc(0, 0, ballR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // 赤く光るひび割れ（マグマクラック）
    ctx.save();
    ctx.rotate(slot.seed * Math.PI * 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = `rgba(255, 68, 24, ${emberPulse})`;
    ctx.shadowBlur = 9;
    ctx.strokeStyle = `rgba(255, 102, 36, ${0.75 + emberPulse * 0.25})`;
    ctx.lineWidth = 2.1;

    ctx.beginPath();
    ctx.moveTo(-ballR * 0.48, -ballR * 0.12);
    ctx.lineTo(-ballR * 0.1, 0.05 * ballR);
    ctx.lineTo(ballR * 0.22, -ballR * 0.28);
    ctx.lineTo(ballR * 0.5, -ballR * 0.05);
    ctx.moveTo(-ballR * 0.1, 0.05 * ballR);
    ctx.lineTo(ballR * 0.06, ballR * 0.46);
    ctx.stroke();

    // ひび中心の白熱コア
    ctx.strokeStyle = `rgba(254, 215, 130, ${0.55 * emberPulse})`;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }

  _drawAutoPickStick(ctx, x, y, r, anim) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6 + (1 - anim) * 0.9);
    ctx.globalAlpha = anim;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 1.15, -r * 0.65);
    ctx.stroke();
    ctx.restore();
  }

  _drawTrails(ctx, trails, trailLifetime, stats) {
    if (!trails || trails.length === 0) return;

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
        ctx.lineWidth = 1.5 + progress * 6.5;
        ctx.strokeStyle = stats.gokukaActive
          ? `rgba(253, 186, 116, ${alpha * 0.85})`
          : `rgba(255, 244, 214, ${alpha * 0.72})`;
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
      const scale = 1 - t * 0.25;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(f.rot * t);
      ctx.scale(scale, scale);

      const grad = ctx.createRadialGradient(-f.r * 0.3, -f.r * 0.3, 2, 0, 0, f.r);
      grad.addColorStop(0, '#f9c873');
      grad.addColorStop(0.55, '#c9681b');
      grad.addColorStop(1, '#712c0a');

      ctx.beginPath();
      ctx.arc(0, 0, f.r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // ツヤ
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
      ctx.lineWidth = 1.6;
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

      ctx.font = '900 16px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(18, 12, 8, 0.85)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);

      if (p.subText) {
        ctx.font = '800 10px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
        ctx.lineWidth = 2.6;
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
    const scale = 1 + this.combo.popAnim * 0.28;

    ctx.save();
    ctx.translate(this.combo.x, this.combo.y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '900 18px system-ui, sans-serif';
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
