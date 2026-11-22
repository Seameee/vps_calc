import type { CalculatorResult, VPSInputs } from '@/types/calculator';
import type { CurrencyCode } from '@/types/currency';
import { BILLING_CYCLES, CURRENCY_SYMBOLS } from './constants';

const WIDTH = 664;
const MARGIN = 28;
const INSET = 22;
const GAP = 12;
const CONTENT = WIDTH - MARGIN * 2;
const COLUMN = (CONTENT - GAP) / 2;
const FONT = 'Inter, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
const decimals = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const days = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });

const themes = {
  dark: {
    background: ['#0f0c29', '#272348', '#19172e'],
    blueGlow: 'rgba(96,165,250,0.24)', purpleGlow: 'rgba(167,139,250,0.28)',
    glass: 'rgba(255,255,255,0.065)', stroke: 'rgba(255,255,255,0.16)',
    heroFrom: 'rgba(96,165,250,0.17)', heroTo: 'rgba(167,139,250,0.15)',
    text: '#f8f7ff', muted: '#c2c5de', accent: '#a5caff', price: '#fcd269',
  },
  light: {
    background: ['#eaf0ff', '#f8f7fc', '#eae3fb'],
    blueGlow: 'rgba(96,165,250,0.25)', purpleGlow: 'rgba(167,139,250,0.26)',
    glass: 'rgba(255,255,255,0.64)', stroke: 'rgba(54,57,100,0.16)',
    heroFrom: 'rgba(96,165,250,0.18)', heroTo: 'rgba(167,139,250,0.14)',
    text: '#24233d', muted: '#51536d', accent: '#294b99', price: '#854400',
  },
} as const;

type Detail = [label: string, value: string];

const tradeMethods: Record<NonNullable<VPSInputs['tradeMethod']>, string> = {
  original_email: '原始邮箱', push: '站内 Push', account_password: '账号密码/子账户', root_account: 'Root 账号',
};
const trafficMethods: Record<VPSInputs['trafficCalc'], string> = {
  sum: '总和', max: '取最大', min: '取最小', upload: '仅上传', download: '仅下载',
};

function currency(amount: number, code: CurrencyCode): string {
  const sign = amount < 0 ? '−' : '';
  return `${sign}${CURRENCY_SYMBOLS[code]}${decimals.format(Math.abs(amount))} ${code}`;
}

function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function elide(ctx: CanvasRenderingContext2D, value: string, width: number): string {
  if (ctx.measureText(value).width <= width) return value;
  const chars = Array.from(value);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${chars.slice(0, mid).join('')}…`).width <= width) lo = mid;
    else hi = mid - 1;
  }
  return `${chars.slice(0, lo).join('')}…`;
}

function paintBackdrop(ctx: CanvasRenderingContext2D, theme: (typeof themes)[keyof typeof themes], height: number) {
  const backdrop = document.createElement('canvas');
  // The background is soft by design. Rasterize it at lower resolution so gradient dithering does not dominate the PNG size.
  const backdropScale = 4;
  backdrop.width = Math.ceil(WIDTH / backdropScale);
  backdrop.height = Math.ceil(height / backdropScale);
  const backdropCtx = backdrop.getContext('2d');
  if (!backdropCtx) throw new Error('无法创建背景画布');
  backdropCtx.scale(backdrop.width / WIDTH, backdrop.height / height);
  const background = backdropCtx.createLinearGradient(0, 0, WIDTH, height);
  theme.background.forEach((color, i) => background.addColorStop(i / 2, color));
  backdropCtx.fillStyle = background;
  backdropCtx.fillRect(0, 0, WIDTH, height);
  const glow = (x: number, y: number, radius: number, color: string) => {
    const gradient = backdropCtx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    backdropCtx.fillStyle = gradient;
    backdropCtx.fillRect(0, 0, WIDTH, height);
  };
  glow(WIDTH - 40, 44, 450, theme.purpleGlow);
  glow(22, height - 56, 460, theme.blueGlow);
  ctx.drawImage(backdrop, 0, 0, WIDTH, height);
}

function layoutChips(ctx: CanvasRenderingContext2D, features: string[]) {
  // Measure chips and reserve their rows before allocating the canvas.
  const chips: { text: string; x: number; row: number; width: number }[] = [];
  const chipLimit = 2;
  ctx.font = `500 15px ${FONT}`;
  const overflowWidth = Math.ceil(ctx.measureText(`+${features.length}`).width) + 24;
  let x = INSET;
  let row = 0;
  for (const tag of features) {
    const text = elide(ctx, tag, (CONTENT - 2 * INSET) / 2 - 30);
    const width = Math.ceil(ctx.measureText(text).width) + 24;
    const hasMore = chips.length < features.length - 1;
    if (x + width + (row === chipLimit - 1 && hasMore ? 8 + overflowWidth : 0) > CONTENT - INSET) {
      if (row === chipLimit - 1) {
        const more = `+${features.length - chips.length}`;
        chips.push({ text: more, x, row, width: Math.ceil(ctx.measureText(more).width) + 24 });
        break;
      }
      x = INSET;
      row++;
    }
    chips.push({ text, x, row, width });
    x += width + 8;
  }
  return { chips, rows: row + 1 };
}

export function renderTradeImage(inputs: VPSInputs, result: CalculatorResult, light: boolean): HTMLCanvasElement {
  const theme = light ? themes.light : themes.dark;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');

  const quantity = (value: number, unit: string) => value > 0 ? `${value} ${unit}` : '—';
  const specs: Detail[] = [
    ['CPU', quantity(inputs.cpu ?? 0, '核')],
    ['内存', quantity(inputs.ram.value, inputs.ram.unit)],
    ['存储', quantity(inputs.storage.value, `GB ${inputs.storage.type}`)],
    ['带宽', quantity(inputs.bandwidth.value, inputs.bandwidth.unit)],
    ['流量', inputs.traffic.unlimited ? '不限' : quantity(inputs.traffic.value, `${inputs.traffic.unit}/月`)],
    ['流量计算', trafficMethods[inputs.trafficCalc]],
  ];
  const trade = inputs.tradeCurrency;
  const billing = inputs.billingCurrency;
  const cycle = BILLING_CYCLES.find(({ value }) => value === inputs.billingCycle)?.label ?? '';
  const details: Detail[] = [
    ['到期时间', date.format(inputs.expirationDate)],
    ['续费价格', `${currency(inputs.renewalPrice, billing)} / ${cycle}`],
    ['日均成本', currency(result.dailyPrice, billing)],
    ...(billing === trade ? [] : [['原币剩余', currency(result.remainingValue, billing)] as Detail]),
    ['溢价 / 折价', `${result.calculatedSurcharge > 0 ? '+' : ''}${currency(result.calculatedSurcharge, trade)}`],
    ['PUSH 费用', inputs.pushFee ? `${currency(inputs.pushFee, trade)} · ${inputs.feeBearer === 'seller' ? '卖家承担' : '买家承担'}` : '—'],
  ];
  if (inputs.tradeMethod) details.push(['交易方式', tradeMethods[inputs.tradeMethod]]);

  const { chips, rows: chipRows } = layoutChips(ctx, inputs.features);

  const heroY = 128;
  const heroH = 148;
  const metricsY = heroY + heroH + GAP;
  const metricsH = 82;
  const detailsY = metricsY + metricsH + GAP;
  const detailsH = 64 + Math.max(specs.length, details.length) * 35;
  const chipsY = detailsY + detailsH + GAP;
  const chipsH = chips.length ? 58 + chipRows * 36 : 0;
  const footerY = chips.length ? chipsY + chipsH + 28 : detailsY + detailsH + 28;
  const height = footerY + 36;
  canvas.width = WIDTH * 2;
  canvas.height = height * 2;
  ctx.scale(2, 2);
  ctx.textBaseline = 'middle';

  const text = (value: string, x: number, y: number, size: number, weight = 500, color: string = theme.text) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const label = (value: string, x: number, y: number) => text(value, x, y, 15, 500, theme.muted);
  const fitted = (value: string, x: number, y: number, max: number, size: number, weight = 600) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    text(elide(ctx, value, max), x, y, size, weight);
  };
  const card = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient = theme.glass) => {
    roundedPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 20);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = theme.stroke;
    ctx.stroke();
  };

  paintBackdrop(ctx, theme, height);

  // Server glyph follows the same outlined icon style as the calculator.
  card(MARGIN, 32, 52, 52);
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.8;
  for (const y of [45, 58]) {
    roundedPath(ctx, MARGIN + 13, y, 26, 11, 3);
    ctx.stroke();
    ctx.fillStyle = theme.accent;
    ctx.fillRect(MARGIN + 18, y + 4.5, 2.5, 2);
  }
  ctx.lineWidth = 1;
  text('VPS 交易帖', MARGIN + 66, 42, 15, 600, theme.accent);
  fitted(inputs.provider || '未填写服务商', MARGIN + 66, 69, CONTENT - 66, 25, 700);
  if (inputs.model) fitted(inputs.model, MARGIN + 66, 96, CONTENT - 66, 16, 500);

  const hero = ctx.createLinearGradient(MARGIN, heroY, WIDTH - MARGIN, heroY + heroH);
  hero.addColorStop(0, theme.heroFrom);
  hero.addColorStop(1, theme.heroTo);
  card(MARGIN, heroY, CONTENT, heroH, hero);
  label('最终售价', MARGIN + INSET, heroY + 31);
  const priceText = currency(result.finalValue, trade);
  const priceWidth = CONTENT - 2 * INSET;
  ctx.font = `700 56px ${FONT}`;
  const priceSize = Math.max(24, Math.min(56, Math.floor(56 * priceWidth / Math.max(1, ctx.measureText(priceText).width))));
  ctx.font = `700 ${priceSize}px ${FONT}`;
  ctx.fillStyle = theme.price;
  ctx.fillText(priceText, MARGIN + INSET, heroY + 90, priceWidth);

  for (const [index, [title, value]] of ([
    ['剩余价值', currency(result.convertedValue, trade)],
    ['剩余天数', `${days.format(result.remainingDays)} 天`],
  ] as Detail[]).entries()) {
    const left = MARGIN + index * (COLUMN + GAP);
    card(left, metricsY, COLUMN, metricsH);
    label(title, left + INSET, metricsY + 23);
    fitted(value, left + INSET, metricsY + 54, COLUMN - 2 * INSET, 25, 700);
  }

  const detailCard = (title: string, entries: Detail[], x: number) => {
    card(x, detailsY, COLUMN, detailsH);
    text(title, x + INSET, detailsY + 27, 19, 700, theme.accent);
    entries.forEach(([name, value], i) => {
      const y = detailsY + 62 + i * 35;
      label(name, x + INSET, y);
      const available = COLUMN - 2 * INSET - ctx.measureText(name).width - 12;
      ctx.font = `600 15px ${FONT}`;
      const fit = elide(ctx, value, available);
      ctx.textAlign = 'right';
      text(fit, x + COLUMN - INSET, y, 15, 600);
      ctx.textAlign = 'left';
    });
  };
  detailCard('配置信息', specs, MARGIN);
  detailCard('计费与交易', details, MARGIN + COLUMN + GAP);

  if (chips.length) {
    card(MARGIN, chipsY, CONTENT, chipsH);
    text('特性标签', MARGIN + INSET, chipsY + 25, 18, 700, theme.accent);
    for (const chip of chips) {
      const y = chipsY + 46 + chip.row * 36;
      roundedPath(ctx, MARGIN + chip.x, y, chip.width, 29, 14);
      ctx.fillStyle = theme.heroFrom;
      ctx.fill();
      text(chip.text, MARGIN + chip.x + 12, y + 14.5, 15, 500);
    }
  }
  text('vpscalc.seaya.link', MARGIN + 4, footerY, 14, 600, theme.accent);
  ctx.textAlign = 'right';
  text(date.format(new Date()), WIDTH - MARGIN - 4, footerY, 14, 500, theme.muted);
  return canvas;
}
