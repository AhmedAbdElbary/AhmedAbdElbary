// Card layouts and design tokens. Every card is a list of drawing operations that
// render for either theme, so light and dark share one layout.
import { capHeight, fit, glyphSet, measure, num, wrap } from './type.mjs';

export const WIDTH = 400; // the README shows each card at this width, two per row
const GUTTER = 12; // transparent strip on the right and bottom edges: the gap between cards
const CARD = WIDTH - GUTTER;
const PAD = 28;
const INNER = CARD - 2 * PAD;

export const themes = {
  light: {
    card: '#f5f5f7', text: '#1d1d1f', secondary: '#6e6e73', hairline: '#d2d2d7', chip: '#e8e8ed',
    blue: '#0066cc', purple: '#8944ab', button: '#0071e3', onButton: '#ffffff',
  },
  dark: {
    card: '#1c1c1e', text: '#f5f5f7', secondary: '#a1a1a6', hairline: '#38383a', chip: '#2c2c2e',
    blue: '#2997ff', purple: '#bf5af2', button: '#0071e3', onButton: '#ffffff',
  },
};

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

// Every text colour must reach WCAG AA (4.5:1) on the surface it sits on.
export function checkContrast() {
  const pairs = [['text', 'card'], ['secondary', 'card'], ['blue', 'card'], ['purple', 'card'], ['text', 'chip'], ['onButton', 'button']];
  for (const [name, c] of Object.entries(themes)) {
    for (const [fg, bg] of pairs) {
      const [hi, lo] = [luminance(c[fg]), luminance(c[bg])].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 4.5) throw new Error(`${name}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1, below 4.5:1`);
    }
  }
}

const type = {
  name: { weight: 700, size: 48, line: 52, track: -0.03 },
  numeral: { weight: 700, size: 44, line: 48, track: -0.03 },
  stat: { weight: 600, size: 22, line: 26, track: -0.02 },
  headline: { weight: 600, size: 26, line: 30, track: -0.02 },
  lead: { weight: 400, size: 17, line: 24, track: -0.013 },
  body: { weight: 400, size: 15, line: 22, track: -0.009 },
  label: { weight: 600, size: 15, line: 20, track: -0.009 },
  link: { weight: 500, size: 15, line: 22, track: -0.009 },
  eyebrow: { weight: 600, size: 14, line: 18, track: -0.006 },
  caption: { weight: 400, size: 13, line: 18, track: -0.003 },
  chip: { weight: 500, size: 12, line: 16, track: 0 },
};

// The one accent: blue, turning purple across the big numerals.
const gradient = (glyphs, c) =>
  `<linearGradient id="accent" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="${c.blue}"/><stop offset="1" stop-color="${c.purple}"/></linearGradient>`;
const rect = (x, y, width, height, radius, color) => (glyphs, c) =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${num(height)}" rx="${radius}" fill="${c[color]}"/>`;
const text = (line, style, x, baseline, color) => (glyphs, c) => glyphs.run(line, style, x, baseline, c[color]);
const rule = (width) => ({ height: 1, draw: (x, y) => [rect(x, y, width, 1, 0, 'hairline')] });
const chevron = (x, middle, color) => (glyphs, c) =>
  `<path d="M${num(x)} ${num(middle - 4)}l4 4-4 4" fill="none" stroke="${c[color]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;

// Stacks text and boxes downwards. A gap runs from the previous baseline (or box edge) to
// the next cap height, so the spacing set here is the spacing you see.
function column(x, y, width) {
  const ops = [];
  let bottom = y;
  return {
    ops,
    get bottom() {
      return bottom;
    },
    // A string wraps to fit; an array puts each item on its own line(s).
    text(content, style, color, gap = 0) {
      let baseline = bottom + gap + capHeight(style);
      for (const line of [content].flat().flatMap((item) => wrap(item, style, width))) {
        ops.push(text(line, style, x, baseline, color));
        bottom = baseline;
        baseline += style.line;
      }
      return this;
    },
    box({ height, draw }, gap = 0) {
      ops.push(...draw(x, bottom + gap));
      bottom += gap + height;
      return this;
    },
  };
}

function chips(tags) {
  const height = 26;
  const padding = 11;
  const placed = [];
  let x = 0;
  let y = 0;
  for (const tag of tags) {
    const w = measure(fit(tag, type.chip, INNER - 2 * padding), type.chip) + 2 * padding;
    if (x && x + w > INNER) [x, y] = [0, y + height + 6];
    placed.push({ tag, x, y, w });
    x += w + 6;
  }
  const baseline = (height + capHeight(type.chip)) / 2;
  return {
    height: y + height,
    draw: (ox, oy) =>
      placed.flatMap(({ tag, x, y, w }) => [
        rect(ox + x, oy + y, w, height, height / 2, 'chip'),
        text(tag, type.chip, ox + x + padding, oy + y + baseline, 'text'),
      ]),
  };
}

function link(label) {
  const width = measure(fit(label, type.link, INNER - 12), type.link);
  const cap = capHeight(type.link);
  return {
    height: cap,
    draw: (x, y) => [text(label, type.link, x, y + cap, 'blue'), chevron(x + width + 6, y + cap / 2, 'blue')],
  };
}

function button(label) {
  const height = 38;
  const padding = 20;
  const width = measure(fit(label, type.link, INNER - 2 * padding), type.link) + 2 * padding;
  return {
    height,
    draw: (x, y) => [
      rect(x, y, width, height, height / 2, 'button'),
      text(label, type.link, x + padding, y + (height + capHeight(type.link)) / 2, 'onButton'),
    ],
  };
}

// Content flows down from the top padding; `foot` rests on the bottom padding, so two
// cards stretched to the same height keep their chips or links on one line. At least
// one padding's worth of space separates the two.
function frame(top, foot, height) {
  const natural = Math.ceil(top.bottom + PAD + foot.height + PAD + GUTTER);
  height ??= natural;
  if (height < natural) throw new Error(`card needs ${natural}px but has ${height}px`);
  const footTop = height - GUTTER - PAD - foot.height;
  return { height, ops: [rect(0, 0, CARD, height - GUTTER, 28, 'card'), ...top.ops, ...foot.draw(PAD, footTop)] };
}

export function identity(profile, height) {
  const [first, ...rest] = profile.name.split(' ');
  const top = column(PAD, PAD, INNER)
    .text(profile.role, type.eyebrow, 'blue')
    .text([first, rest.join(' ')], type.name, 'text', 18)
    .text(profile.focus.map((area) => `${area}.`), type.lead, 'secondary', 22);
  return frame(top, button(profile.linkedin.label), height);
}

// Four small tiles in a 2 × 2 grid that continues the gutters of the page grid.
export function numbers(items, height) {
  const size = (CARD - GUTTER) / 2;
  const pad = 20;
  const cap = capHeight(type.numeral);
  const numeral = (value) => ({
    height: cap,
    draw: (x, y) => [(glyphs) => glyphs.run(fit(value, type.numeral, size - 2 * pad), type.numeral, x, y + cap, 'url(#accent)', { merged: true })],
  });
  const tile = (item, x, y) =>
    column(x + pad, y + pad, size - 2 * pad)
      .box(numeral(item.value))
      .text(item.label, type.label, 'text', 14)
      .text(item.note, type.caption, 'secondary', 6);
  const tallest = Math.max(...items.map((item) => tile(item, 0, 0).bottom));
  const natural = 2 * Math.ceil(tallest + pad) + 2 * GUTTER;
  height ??= natural;
  if (height < natural) throw new Error(`numbers need ${natural}px but have ${height}px`);
  const tileHeight = (height - 2 * GUTTER) / 2;
  const ops = items.flatMap((item, i) => {
    const [x, y] = [(i % 2) * (size + GUTTER), Math.floor(i / 2) * (tileHeight + GUTTER)];
    return [rect(x, y, size, tileHeight, 22, 'card'), ...tile(item, x, y).ops];
  });
  return { height, defs: [gradient], ops };
}

// Small figures side by side: value over a short label.
function stats(items) {
  const gap = 12;
  const width = (INNER - gap * (items.length - 1)) / items.length;
  const columns = (x, y) => items.map(({ value, label }, i) =>
    column(x + i * (width + gap), y, width).text(value, type.stat, 'text').text(label, type.caption, 'secondary', 6));
  return {
    height: Math.max(...columns(0, 0).map((c) => c.bottom)),
    draw: (x, y) => columns(x, y).flatMap((c) => c.ops),
  };
}

export function role(job, height) {
  const top = column(PAD, PAD, INNER)
    .text(job.period, type.eyebrow, job.period === 'Now' ? 'blue' : 'secondary')
    .text(job.organisation, type.headline, 'text', 12)
    .text(job.role, type.body, 'secondary', 10)
    .text(job.body, type.body, 'text', 18);
  if (job.stats) top.box(stats(job.stats), 20);
  if (job.note) top.text(job.note, type.caption, 'secondary', 14);
  return frame(top, chips(job.tags), height);
}

export function community(section, height) {
  const top = column(PAD, PAD, INNER)
    .text('Community', type.eyebrow, 'secondary')
    .text(section.title, type.headline, 'text', 12)
    .text(section.items[0], type.body, 'text', 18);
  // Hairlines keep three short paragraphs reading as a list.
  for (const item of section.items.slice(1)) top.box(rule(INNER), 16).text(item, type.body, 'text', 15);
  return frame(top, link(section.link.label), height);
}

export function project(p, height) {
  const top = column(PAD, PAD, INNER)
    .text(p.category, type.eyebrow, 'secondary')
    .text(p.name, type.headline, 'text', 12)
    .text(p.visibility, type.body, 'secondary', 10)
    .text(p.body, type.body, 'text', 18);
  if (p.link) top.box(link(p.link.label), 16);
  return frame(top, chips(p.tags), height);
}

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function svg({ height, defs = [], ops }, theme, title) {
  const glyphs = glyphSet();
  const draw = (list) => list.map((op) => op(glyphs, themes[theme])).join('');
  const body = draw(ops); // drawing collects the glyph outlines that <defs> needs
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img">` +
    `<title>${xml(title)}</title><defs>${draw(defs)}${glyphs.defs()}</defs>${body}</svg>\n`
  );
}
