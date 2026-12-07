/**
 * 公共拉力条组件（纯逻辑 + 可选绘制）
 *
 * 两个成员共用同一套手感：
 * - 你的钓鱼核心直接使用
 * - 同学的“借用小动物钓鱼”通过 setRole() 传入小动物属性
 */

const DEFAULTS = {
  greenMin: 30,
  greenMax: 70,
  redMin: 85,
  risePerSecond: 25,
  fallPerSecond: 18,
  progressGreen: 12,
  progressYellow: 6,
  progressRed: -8,
  snapSeconds: 1.5,
  baseReelSpeed: 1,
  reelSpeed: 1,
};

export class TensionBar {
  constructor(options = {}) {
    this.params = { ...DEFAULTS, ...options };
    this.baseGreenMin = this.params.greenMin;
    this.baseGreenMax = this.params.greenMax;
    this.reset();
  }

  /**
   * 按角色属性调整手感
   * @param {{ speed?: number, stamina?: number }} role
   * speed 影响收线速度，stamina 影响绿区宽度
   */
  setRole({ speed = 1, stamina = 1 } = {}) {
    this.params.reelSpeed = this.params.baseReelSpeed * speed;

    const center = (this.baseGreenMin + this.baseGreenMax) / 2;
    const half = ((this.baseGreenMax - this.baseGreenMin) / 2) * stamina;
    this.params.greenMin = Math.max(0, center - half);
    this.params.greenMax = Math.min(100, center + half);
  }

  /**
   * 鱼的挣扎：让张力瞬间上跳，由松手回落自然消化
   * @param {number} amount 张力增量
   */
  disturb(amount) {
    if (this.status !== 'playing') return;
    this.tension = Math.min(100, this.tension + amount);
  }

  reset() {
    this.tension = (this.params.greenMin + this.params.greenMax) / 2;
    this.progress = 0;
    this.redTime = 0;
    this.status = 'idle';
  }

  start() {
    this.reset();
    this.status = 'playing';
  }

  /**
   * 推进一帧
   * @param {number} dt 秒
   * @param {boolean} holding 是否按住收线
   * @returns {'idle'|'playing'|'caught'|'snapped'}
   */
  update(dt, holding) {
    if (this.status !== 'playing') return this.status;

    const p = this.params;
    const step = Math.min(Math.max(dt, 0), 0.05);

    this.tension += (holding ? p.risePerSecond : -p.fallPerSecond) * step;
    this.tension = Math.min(100, Math.max(0, this.tension));

    if (this.tension >= p.redMin) {
      this.progress += p.progressRed * step * p.reelSpeed;
      this.redTime += step;
      if (this.redTime >= p.snapSeconds) {
        this.status = 'snapped';
        return this.status;
      }
    } else {
      this.redTime = 0;
      const inGreen = this.tension >= p.greenMin && this.tension <= p.greenMax;
      this.progress += (inGreen ? p.progressGreen : p.progressYellow) * step * p.reelSpeed;
    }

    this.progress = Math.min(100, Math.max(0, this.progress));
    if (this.progress >= 100) this.status = 'caught';
    return this.status;
  }

  /**
   * 绘制张力条与进度条
   */
  draw(ctx, width, height) {
    const p = this.params;
    const labelW = 44;
    const barW = width - labelW;
    const barH = 14;
    const gap = 16;
    const y1 = (height - barH * 2 - gap) / 2;
    const y2 = y1 + barH + gap;

    ctx.clearRect(0, 0, width, height);
    ctx.font = '12px "PingFang SC", system-ui, sans-serif';
    ctx.textBaseline = 'middle';

    const x = (percent) => labelW + (barW * percent) / 100;

    // 张力条
    ctx.fillStyle = '#E9ECEF';
    ctx.fillRect(labelW, y1, barW, barH);
    ctx.fillStyle = '#B4FDD9';
    ctx.fillRect(x(p.greenMin), y1, x(p.greenMax) - x(p.greenMin), barH);
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(x(p.greenMax), y1, x(p.redMin) - x(p.greenMax), barH);
    ctx.fillStyle = '#FECACA';
    ctx.fillRect(x(p.redMin), y1, x(100) - x(p.redMin), barH);

    const pointerX = x(this.tension);
    ctx.fillStyle = '#171717';
    ctx.fillRect(pointerX - 2, y1 - 3, 4, barH + 6);

    // 进度条
    ctx.fillStyle = '#E9ECEF';
    ctx.fillRect(labelW, y2, barW, barH);
    ctx.fillStyle = this.status === 'snapped' ? '#E8463A' : '#0AB861';
    ctx.fillRect(labelW, y2, (barW * this.progress) / 100, barH);

    ctx.fillStyle = '#52525B';
    ctx.fillText('张力', 0, y1 + barH / 2);
    ctx.fillText('进度', 0, y2 + barH / 2);
  }
}
