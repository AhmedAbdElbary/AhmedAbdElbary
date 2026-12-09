// Inter, outlined: measuring, line breaking and SVG glyph runs.
import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';

const EM = 512; // outlines are stored at 512 units per em and scaled per text style

const fonts = new Map();
function font(weight) {
  if (!fonts.has(weight)) {
    const file = new URL(import.meta.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`));
    const { buffer, byteOffset, byteLength } = readFileSync(file);
    fonts.set(weight, opentype.parse(buffer.slice(byteOffset, byteOffset + byteLength)));
  }
  return fonts.get(weight);
}

export const num = (n) => String(Math.round(n * 100) / 100);

export function capHeight(style) {
  const f = font(style.weight);
  return (f.tables.os2.sCapHeight / f.unitsPerEm) * style.size;
}

// opentype.js 2.0.0 throws on Inter's contextual substitutions in every string-level
// call, so characters are mapped one at a time and pair kerning is added by hand.
function shape(text, style) {
  const f = font(style.weight);
  const scale = style.size / f.unitsPerEm;
  const glyphs = [];
  let x = 0;
  let previous;
  for (const char of text) {
    const glyph = f.charToGlyph(char);
    if (glyph.index === 0) throw new Error(`Inter has no glyph for "${char}" in "${text}"`);
    if (previous) x += f.getKerningValue(previous, glyph) * scale + style.track * style.size;
    glyphs.push({ glyph, x });
    x += glyph.advanceWidth * scale;
    previous = glyph;
  }
  return { font: f, glyphs, width: x };
}

export const measure = (text, style) => shape(text, style).width;

export function fit(text, style, width) {
  if (measure(text, style) > width) throw new Error(`"${text}" does not fit in ${num(width)}px`);
  return text;
}

// Breaks at spaces into the fewest lines, then prefers the most even rag and no
// one-word last line. Dashes and dots never start a line; no-break spaces are kept.
export function wrap(text, style, width) {
  const words = text.replace(/ ([–·]) /g, '\u00a0$1 ').split(' ');
  const best = [];
  best[words.length] = { lines: 0, cost: 0 };
  for (let i = words.length - 1; i >= 0; i--) {
    for (let j = i + 1; j <= words.length; j++) {
      const slack = width - measure(words.slice(i, j).join(' '), style);
      if (slack < 0) {
        if (j === i + 1) throw new Error(`"${words[i]}" does not fit in ${num(width)}px`);
        break;
      }
      const orphan = j === words.length && j - i === 1 && i > 0;
      const cost = best[j].cost + (j === words.length ? (orphan ? width ** 2 : 0) : slack ** 2);
      const lines = best[j].lines + 1;
      if (!best[i] || lines < best[i].lines || (lines === best[i].lines && cost < best[i].cost)) {
        best[i] = { lines, cost, next: j };
      }
    }
  }
  const lines = [];
  for (let i = 0; i < words.length; i = best[i].next) lines.push(words.slice(i, best[i].next).join(' '));
  return lines;
}

// Path data in EM units, y down, relative commands on a whole-unit grid.
function outline(glyph, upm, dx = 0) {
  const at = (x, y) => [Math.round((x * EM) / upm + dx), Math.round((-y * EM) / upm)];
  let d = '';
  let cx = 0;
  let cy = 0;
  const emit = (command, ...points) => {
    const values = points.flatMap(([x, y]) => [x - cx, y - cy]);
    d += command + values.map((v, i) => (i && v >= 0 ? ' ' : '') + v).join('');
    [cx, cy] = points.at(-1);
  };
  for (const c of glyph.path.commands) {
    if (c.type === 'M') {
      [cx, cy] = at(c.x, c.y);
      d += `M${cx} ${cy}`;
    } else if (c.type === 'L') {
      const p = at(c.x, c.y);
      if (p[0] !== cx || p[1] !== cy) emit('l', p);
    } else if (c.type === 'Q') emit('q', at(c.x1, c.y1), at(c.x, c.y));
    else if (c.type === 'C') emit('c', at(c.x1, c.y1), at(c.x2, c.y2), at(c.x, c.y));
    else if (c.type === 'Z') d += 'z';
  }
  return d;
}

const letters = (n) => (n >= 26 ? letters(Math.floor(n / 26) - 1) : '') + String.fromCharCode(97 + (n % 26));

// Collects the outlines one SVG uses, so each glyph is defined once and placed with <use>.
export function glyphSet() {
  const ids = new Map();
  const defs = [];
  const idFor = (style, f, glyph) => {
    const key = `${style.weight}/${glyph.index}`;
    if (!ids.has(key)) {
      ids.set(key, letters(ids.size));
      defs.push(`<path id="${ids.get(key)}" d="${outline(glyph, f.unitsPerEm)}"/>`);
    }
    return ids.get(key);
  };
  return {
    defs: () => defs.join(''),
    // One line of text, left edge at x, baseline at y. `merged` draws the run as a single
    // path, so a gradient fill spans the whole run instead of restarting on every glyph.
    run(text, style, x, y, fill, { merged = false } = {}) {
      const { font: f, glyphs } = shape(text, style);
      const inked = glyphs.filter(({ glyph }) => glyph.path.commands.length);
      const units = (px) => Math.round((px / style.size) * EM);
      const transform = `translate(${num(x)} ${num(y)}) scale(${Number((style.size / EM).toFixed(6))})`;
      if (merged) {
        const d = inked.map(({ glyph, x: gx }) => outline(glyph, f.unitsPerEm, units(gx))).join('');
        return `<path transform="${transform}" fill="${fill}" d="${d}"/>`;
      }
      const uses = inked.map(({ glyph, x: gx }) => `<use href="#${idFor(style, f, glyph)}"${gx ? ` x="${units(gx)}"` : ''}/>`);
      return `<g transform="${transform}" fill="${fill}">${uses.join('')}</g>`;
    },
  };
}
