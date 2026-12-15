import { binColorsByRowCount, binPayouts } from '$lib/constants/game';
import {
  rowCount,
  winRecords,
  riskLevel,
  betAmount,
  balance,
  betAmountOfExistingBalls,
  totalProfitHistory,
} from '$lib/stores/game';
import type { RiskLevel, RowCount } from '$lib/types';
import { getRandomBetween } from '$lib/utils/numbers';
import Matter, { type IBodyDefinition } from 'matter-js';
import { get } from 'svelte/store';
import { v4 as uuidv4 } from 'uuid';

type BallFrictionsByRowCount = {
  friction: NonNullable<IBodyDefinition['friction']>;
  frictionAirByRowCount: Record<RowCount, NonNullable<IBodyDefinition['frictionAir']>>;
};

type TrailPoint = { x: number; y: number };
type Shockwave = { x: number; y: number; bornAt: number };
type Spark = { x: number; y: number; vx: number; vy: number; bornAt: number };
type BinFlash = { binIndex: number; bornAt: number };

const TRAIL_MAX = 14;
const SHOCKWAVE_MS = 220;
const SPARK_MS = 260;
const SPAWN_FLASH_MS = 150;
const BIN_FLASH_MS = 320;

/**
 * Engine for rendering the Plinko game using matter-js with NobreBet Studio VFX:
 * 1. Golden 3D Radial Metallic Sphere + Specular Rim
 * 2. Tapered Ribbon Trail (Ring Buffer + Additive Blend)
 * 3. Constellation Mesh + Ice-White Pegs + Expanding Shockwave Ring & 3 Sparks
 * 4. Metallic Funnel Emitter Gate ("BOLA") + Spawn Flash
 * 5. Volumetric Light Pillars above Multiplier Buckets
 */
class PlinkoEngine {
  private canvas: HTMLCanvasElement;
  private betAmount: number;
  private rowCount: RowCount;
  private riskLevel: RiskLevel;

  private engine: Matter.Engine;
  private render: Matter.Render;
  private runner: Matter.Runner;

  private pins: Matter.Body[] = [];
  private pinRows: Matter.Body[][] = [];
  private walls: Matter.Body[] = [];
  private sensor: Matter.Body;
  private pinsLastRowXCoords: number[] = [];

  // VFX state (purely visual — never alters physics or RNG)
  private trails = new Map<number, TrailPoint[]>();
  private shockwaves: Shockwave[] = [];
  private sparks: Spark[] = [];
  private binFlashes: BinFlash[] = [];
  private lastSpawnAt = 0;

  static WIDTH = 760;
  static HEIGHT = 570;

  private static PADDING_X = 52;
  private static PADDING_TOP = 54;
  private static PADDING_BOTTOM = 28;

  private static PIN_CATEGORY = 0x0001;
  private static BALL_CATEGORY = 0x0002;

  private static ballFrictions: BallFrictionsByRowCount = {
    friction: 0.5,
    frictionAirByRowCount: {
      8: 0.0395,
      9: 0.041,
      10: 0.038,
      11: 0.0355,
      12: 0.0414,
      13: 0.0437,
      14: 0.0401,
      15: 0.0418,
      16: 0.0364,
    },
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.betAmount = get(betAmount);
    this.rowCount = get(rowCount);
    this.riskLevel = get(riskLevel);
    betAmount.subscribe((value) => (this.betAmount = value));
    rowCount.subscribe((value) => this.updateRowCount(value));
    riskLevel.subscribe((value) => (this.riskLevel = value));

    this.engine = Matter.Engine.create({
      timing: { timeScale: 1 },
    });
    this.render = Matter.Render.create({
      engine: this.engine,
      canvas: this.canvas,
      options: {
        width: PlinkoEngine.WIDTH,
        height: PlinkoEngine.HEIGHT,
        background: 'transparent',
        wireframes: false,
      },
    });
    this.runner = Matter.Runner.create();

    this.placePinsAndWalls();

    this.sensor = Matter.Bodies.rectangle(
      this.canvas.width / 2,
      this.canvas.height,
      this.canvas.width,
      10,
      {
        isSensor: true,
        isStatic: true,
        render: { visible: false },
      },
    );
    Matter.Composite.add(this.engine.world, [this.sensor]);

    Matter.Events.on(this.engine, 'collisionStart', ({ pairs }) => {
      const now = performance.now();
      pairs.forEach(({ bodyA, bodyB }) => {
        if (bodyA === this.sensor) {
          this.handleBallEnterBin(bodyB);
        } else if (bodyB === this.sensor) {
          this.handleBallEnterBin(bodyA);
        } else if (
          bodyA.collisionFilter.category === PlinkoEngine.PIN_CATEGORY &&
          bodyB.collisionFilter.category === PlinkoEngine.BALL_CATEGORY
        ) {
          this.triggerPinHit(bodyA.position.x, bodyA.position.y, now);
        } else if (
          bodyB.collisionFilter.category === PlinkoEngine.PIN_CATEGORY &&
          bodyA.collisionFilter.category === PlinkoEngine.BALL_CATEGORY
        ) {
          this.triggerPinHit(bodyB.position.x, bodyB.position.y, now);
        }
      });
    });

    Matter.Events.on(this.render, 'afterRender', () => {
      this.renderVfx();
    });
  }

  start() {
    Matter.Render.run(this.render);
    Matter.Runner.run(this.runner, this.engine);
  }

  stop() {
    Matter.Render.stop(this.render);
    Matter.Runner.stop(this.runner);
  }

  dropBall() {
    const ballOffsetRangeX = this.pinDistanceX * 0.8;
    const ballRadius = this.pinRadius * 2;
    const { friction, frictionAirByRowCount } = PlinkoEngine.ballFrictions;

    const ball = Matter.Bodies.circle(
      getRandomBetween(
        this.canvas.width / 2 - ballOffsetRangeX,
        this.canvas.width / 2 + ballOffsetRangeX,
      ),
      18,
      ballRadius,
      {
        restitution: 0.8,
        friction,
        frictionAir: frictionAirByRowCount[this.rowCount],
        collisionFilter: {
          category: PlinkoEngine.BALL_CATEGORY,
          mask: PlinkoEngine.PIN_CATEGORY,
        },
        render: {
          visible: false, // Desenhado em alta definição pelo renderVfx()
        },
      },
    );
    Matter.Composite.add(this.engine.world, ball);
    this.trails.set(ball.id, [{ x: ball.position.x, y: ball.position.y }]);
    this.lastSpawnAt = performance.now();

    betAmountOfExistingBalls.update((value) => ({ ...value, [ball.id]: this.betAmount }));
    balance.update((value) => value - this.betAmount);
  }

  get binsWidthPercentage(): number {
    const lastPinX = this.pinsLastRowXCoords[this.pinsLastRowXCoords.length - 1];
    return (lastPinX - this.pinsLastRowXCoords[0]) / PlinkoEngine.WIDTH;
  }

  private get pinDistanceX(): number {
    const lastRowPinCount = 3 + this.rowCount - 1;
    return (this.canvas.width - PlinkoEngine.PADDING_X * 2) / (lastRowPinCount - 1);
  }

  private get pinRadius(): number {
    return (24 - this.rowCount) / 2;
  }

  private triggerPinHit(x: number, y: number, now: number) {
    this.shockwaves.push({ x, y, bornAt: now });
    for (let i = 0; i < 3; i += 1) {
      const angle = (Math.PI * 2 * i) / 3 + Math.random() * 1.1;
      const speed = 1.2 + Math.random() * 1.8;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.5,
        bornAt: now,
      });
    }
    if (this.shockwaves.length > 60) this.shockwaves.splice(0, this.shockwaves.length - 60);
    if (this.sparks.length > 120) this.sparks.splice(0, this.sparks.length - 120);
  }

  private renderVfx() {
    const ctx = this.render.context;
    const now = performance.now();
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();

    // 1. Ambient Gold Haze no ápice da pirâmide
    const apexGlow = ctx.createRadialGradient(w / 2, 48, 4, w / 2, 48, 175);
    apexGlow.addColorStop(0, 'rgba(212, 155, 56, 0.16)');
    apexGlow.addColorStop(0.6, 'rgba(212, 155, 56, 0.05)');
    apexGlow.addColorStop(1, 'rgba(212, 155, 56, 0)');
    ctx.fillStyle = apexGlow;
    ctx.fillRect(0, 0, w, 240);

    // 1B. Moldura triangular translúcida da pirâmide + linhas neon percorrendo as bordas
    if (this.pins.length > 0 && this.pinsLastRowXCoords.length > 1) {
      const topY = PlinkoEngine.PADDING_TOP - 22;
      const botY = h - 6;
      const topHalfW = Math.max(38, this.pinDistanceX * 1.18);
      const botLeftX = Math.max(14, this.pinsLastRowXCoords[0] - this.pinDistanceX * 0.62);
      const botRightX = Math.min(w - 14, this.pinsLastRowXCoords[this.pinsLastRowXCoords.length - 1] + this.pinDistanceX * 0.62);

      const drawPyramidOutline = () => {
        ctx.beginPath();
        ctx.moveTo(w / 2 - topHalfW, topY);
        ctx.lineTo(w / 2 + topHalfW, topY);
        ctx.quadraticCurveTo(w / 2 + topHalfW + 10, topY, w / 2 + topHalfW + 14, topY + 14);
        ctx.lineTo(botRightX, botY - 14);
        ctx.quadraticCurveTo(botRightX + 5, botY, botRightX - 12, botY);
        ctx.lineTo(botLeftX + 12, botY);
        ctx.quadraticCurveTo(botLeftX - 5, botY, botLeftX, botY - 14);
        ctx.lineTo(w / 2 - topHalfW - 14, topY + 14);
        ctx.quadraticCurveTo(w / 2 - topHalfW - 10, topY, w / 2 - topHalfW, topY);
        ctx.closePath();
      };

      // Fundo vidro escuro da pirâmide
      drawPyramidOutline();
      ctx.fillStyle = 'rgba(20, 24, 34, 0.42)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 200, 105, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Linhas de luz neon percorrendo continuamente a borda da pirâmide
      const dashCycle = 920;
      const offset = -((now * 0.16) % dashCycle);
      ctx.save();
      drawPyramidOutline();
      ctx.setLineDash([120, dashCycle - 120]);
      ctx.lineDashOffset = offset;
      ctx.strokeStyle = '#FDE68A';
      ctx.shadowColor = '#F5C869';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Segundo feixe oposto para simetria contínua
      ctx.lineDashOffset = offset - dashCycle / 2;
      ctx.strokeStyle = '#D49B38';
      ctx.shadowColor = '#D49B38';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Volumetric Light Pillars acima das caçapas
    if (this.pinsLastRowXCoords.length > 1) {
      const colors = binColorsByRowCount[this.rowCount]?.background ?? [];
      this.binFlashes = this.binFlashes.filter((f) => now - f.bornAt < BIN_FLASH_MS);
      const binCount = this.pinsLastRowXCoords.length - 1;
      for (let i = 0; i < binCount; i += 1) {
        const x0 = this.pinsLastRowXCoords[i];
        const x1 = this.pinsLastRowXCoords[i + 1];
        const bw = x1 - x0 - 2;
        const flash = this.binFlashes.find((f) => f.binIndex === i);
        const flashT = flash ? 1 - (now - flash.bornAt) / BIN_FLASH_MS : 0;
        const baseAlpha = 0.22 + flashT * 0.65;
        const pillarH = 44 + flashT * 36;
        const col = colors[i] ?? 'rgb(250, 204, 21)';
        const grad = ctx.createLinearGradient(0, h, 0, h - pillarH);
        grad.addColorStop(0, col.replace('rgb(', 'rgba(').replace(')', `, ${baseAlpha.toFixed(2)})`));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x0 + 1, h - pillarH, Math.max(4, bw), pillarH);
      }
    }

    // 3. Constellation Mesh ligando pinos vizinhos
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let r = 0; r < this.pinRows.length; r += 1) {
      const row = this.pinRows[r];
      for (let c = 0; c < row.length; c += 1) {
        const p = row[c].position;
        if (c + 1 < row.length) {
          const right = row[c + 1].position;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(right.x, right.y);
        }
        if (r + 1 < this.pinRows.length) {
          const nextRow = this.pinRows[r + 1];
          const dl = nextRow[c]?.position;
          const dr = nextRow[c + 1]?.position;
          if (dl) {
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(dl.x, dl.y);
          }
          if (dr) {
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(dr.x, dr.y);
          }
        }
      }
    }
    ctx.stroke();

    // 4. Dispensador Superior — Portal "BOLA" (Metallic Funnel Guides + Spawn Flash)
    const cx = w / 2;
    const spawnElapsed = now - this.lastSpawnAt;
    if (spawnElapsed < SPAWN_FLASH_MS) {
      const t = 1 - spawnElapsed / SPAWN_FLASH_MS;
      const flashGrad = ctx.createRadialGradient(cx, 26, 2, cx, 26, 36);
      flashGrad.addColorStop(0, `rgba(253, 230, 138, ${(0.8 * t).toFixed(2)})`);
      flashGrad.addColorStop(1, 'rgba(212, 155, 56, 0)');
      ctx.fillStyle = flashGrad;
      ctx.beginPath();
      ctx.arc(cx, 26, 36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#E4B779';
    ctx.font = '700 11px "Ubuntu Sans", "Noto Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOLA', cx, 13);

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#D49B38';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 32, 14);
    ctx.lineTo(cx - 19, 36);
    ctx.moveTo(cx + 32, 14);
    ctx.lineTo(cx + 19, 36);
    ctx.stroke();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 30, 15);
    ctx.lineTo(cx - 18, 35);
    ctx.moveTo(cx + 30, 15);
    ctx.lineTo(cx + 18, 35);
    ctx.stroke();

    // 5. Ice-White Pegs (núcleo #FFFFFF + halo azul-gelo #7DD3FC)
    const visualPinR = Math.max(3, Math.min(4.5, this.pinRadius * 0.85));
    ctx.shadowColor = '#7DD3FC';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < this.pins.length; i += 1) {
      const p = this.pins[i].position;
      ctx.beginPath();
      ctx.arc(p.x, p.y, visualPinR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // 6. Shockwave Rings + 3 faíscas douradas
    this.shockwaves = this.shockwaves.filter((s) => now - s.bornAt < SHOCKWAVE_MS);
    for (const sw of this.shockwaves) {
      const t = (now - sw.bornAt) / SHOCKWAVE_MS;
      const r = 4 + t * 12;
      const alpha = 0.85 * (1 - t);
      ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    this.sparks = this.sparks.filter((sp) => now - sp.bornAt < SPARK_MS);
    ctx.fillStyle = '#FCD34D';
    for (const sp of this.sparks) {
      const t = (now - sp.bornAt) / SPARK_MS;
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.vy += 0.08;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.7 * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 7. Tapered Ribbon Trail (Additive Blend) + 8. Esfera Dourada 3D
    const activeBalls = Matter.Composite.allBodies(this.engine.world).filter(
      (b) => b.collisionFilter.category === PlinkoEngine.BALL_CATEGORY,
    );
    const activeIds = new Set(activeBalls.map((b) => b.id));
    for (const id of this.trails.keys()) {
      if (!activeIds.has(id)) this.trails.delete(id);
    }

    const ballR = Math.max(7, this.pinRadius * 2);
    for (const ball of activeBalls) {
      const trail = this.trails.get(ball.id) ?? [];
      trail.unshift({ x: ball.position.x, y: ball.position.y });
      if (trail.length > TRAIL_MAX) trail.length = TRAIL_MAX;
      this.trails.set(ball.id, trail);

      if (trail.length > 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < trail.length - 1; i += 1) {
          const p0 = trail[i];
          const p1 = trail[i + 1];
          const ratio = 1 - i / (TRAIL_MAX - 1);
          ctx.strokeStyle = `rgba(251, 191, 36, ${(0.58 * ratio * ratio).toFixed(2)})`;
          ctx.lineWidth = Math.max(1, ballR * 1.55 * ratio);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Esfera dourada 3D (Radial Metallic Shader + Specular Rim)
      const { x, y } = ball.position;
      const grad = ctx.createRadialGradient(
        x - ballR * 0.34,
        y - ballR * 0.34,
        1,
        x,
        y,
        ballR,
      );
      grad.addColorStop(0, '#FFFBEB');
      grad.addColorStop(0.32, '#FCD34D');
      grad.addColorStop(0.74, '#D97706');
      grad.addColorStop(1, '#78350F');
      ctx.save();
      ctx.shadowColor = '#FBBF24';
      ctx.shadowBlur = 16;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private updateRowCount(rowCount: RowCount) {
    if (rowCount === this.rowCount) {
      return;
    }
    this.removeAllBalls();
    this.rowCount = rowCount;
    this.placePinsAndWalls();
  }

  private handleBallEnterBin(ball: Matter.Body) {
    const binIndex = this.pinsLastRowXCoords.findLastIndex((pinX) => pinX < ball.position.x);
    if (binIndex !== -1 && binIndex < this.pinsLastRowXCoords.length - 1) {
      const currentBet = get(betAmountOfExistingBalls)[ball.id] ?? 0;
      const multiplier = binPayouts[this.rowCount][this.riskLevel][binIndex];
      const payoutValue = currentBet * multiplier;
      const profit = payoutValue - currentBet;

      this.binFlashes.push({ binIndex, bornAt: performance.now() });

      winRecords.update((records) => [
        ...records,
        {
          id: uuidv4(),
          betAmount: currentBet,
          rowCount: this.rowCount,
          binIndex,
          payout: { multiplier, value: payoutValue },
          profit,
        },
      ]);
      totalProfitHistory.update((history) => {
        const lastTotalProfit = history.slice(-1)[0];
        return [...history, lastTotalProfit + profit];
      });
      balance.update((value) => value + payoutValue);
    }

    this.trails.delete(ball.id);
    Matter.Composite.remove(this.engine.world, ball);
    betAmountOfExistingBalls.update((value) => {
      const newValue = { ...value };
      delete newValue[ball.id];
      return newValue;
    });
  }

  private placePinsAndWalls() {
    const { PADDING_X, PADDING_TOP, PADDING_BOTTOM, PIN_CATEGORY, BALL_CATEGORY } = PlinkoEngine;

    if (this.pins.length > 0) {
      Matter.Composite.remove(this.engine.world, this.pins);
      this.pins = [];
    }
    this.pinRows = [];
    if (this.pinsLastRowXCoords.length > 0) {
      this.pinsLastRowXCoords = [];
    }
    if (this.walls.length > 0) {
      Matter.Composite.remove(this.engine.world, this.walls);
      this.walls = [];
    }

    for (let row = 0; row < this.rowCount; ++row) {
      const rowY =
        PADDING_TOP +
        ((this.canvas.height - PADDING_TOP - PADDING_BOTTOM) / (this.rowCount - 1)) * row;
      const rowPaddingX = PADDING_X + ((this.rowCount - 1 - row) * this.pinDistanceX) / 2;
      const rowBodies: Matter.Body[] = [];

      for (let col = 0; col < 3 + row; ++col) {
        const colX = rowPaddingX + ((this.canvas.width - rowPaddingX * 2) / (3 + row - 1)) * col;
        const pin = Matter.Bodies.circle(colX, rowY, this.pinRadius, {
          isStatic: true,
          render: { visible: false },
          collisionFilter: {
            category: PIN_CATEGORY,
            mask: BALL_CATEGORY,
          },
        });
        this.pins.push(pin);
        rowBodies.push(pin);

        if (row === this.rowCount - 1) {
          this.pinsLastRowXCoords.push(colX);
        }
      }
      this.pinRows.push(rowBodies);
    }
    Matter.Composite.add(this.engine.world, this.pins);

    const firstPinX = this.pins[0].position.x;
    const leftWallAngle = Math.atan2(
      firstPinX - this.pinsLastRowXCoords[0],
      this.canvas.height - PADDING_TOP - PADDING_BOTTOM,
    );
    const leftWallX =
      firstPinX - (firstPinX - this.pinsLastRowXCoords[0]) / 2 - this.pinDistanceX * 0.25;

    const leftWall = Matter.Bodies.rectangle(
      leftWallX,
      this.canvas.height / 2,
      10,
      this.canvas.height,
      {
        isStatic: true,
        angle: leftWallAngle,
        render: { visible: false },
      },
    );
    const rightWall = Matter.Bodies.rectangle(
      this.canvas.width - leftWallX,
      this.canvas.height / 2,
      10,
      this.canvas.height,
      {
        isStatic: true,
        angle: -leftWallAngle,
        render: { visible: false },
      },
    );
    this.walls.push(leftWall, rightWall);
    Matter.Composite.add(this.engine.world, this.walls);
  }

  private removeAllBalls() {
    Matter.Composite.allBodies(this.engine.world).forEach((body) => {
      if (body.collisionFilter.category === PlinkoEngine.BALL_CATEGORY) {
        Matter.Composite.remove(this.engine.world, body);
      }
    });
    this.trails.clear();
    betAmountOfExistingBalls.set({});
  }
}

export default PlinkoEngine;
