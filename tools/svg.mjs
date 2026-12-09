// Text layout and SVG output. All text is outlined from IBM Plex Sans, because SVGs shown
// in a README cannot load fonts. Each glyph is defined once per file and placed with <use>.
import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';

const loadFont = (weight) => {
  const file = `@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-${weight}-normal.woff`;
  const bytes = readFileSync(new URL(import.meta.resolve(file)));
  return opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
};

const fonts = { 300: loadFont(300), 400: loadFont(400), 600: loadFont(600) };
const glyphPrefix = { 300: 'l', 400: 'r', 600: 's' };

const num = (n) => String(Math.round(n * 100) / 100);

export const escapeXml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Characters are mapped one at a time: opentype.js 2.0 cannot run string-level shaping on
// these fonts, and it cannot read Plex's kerning (GPOS extension lookups), so none is applied.
function shape(text, style) {
  const font = fonts[style.weight];
  const scale = style.size / font.unitsPerEm;
  const tracking = style.tracking / scale;
  const glyphs = [];
  let x = 0;
  for (const char of text) {
    const glyph = font.charToGlyph(char);
    if (glyph.index === 0) throw new Error(`IBM Plex Sans has no glyph for "${char}" in "${text}"`);
    glyphs.push({ glyph, x });
    x += glyph.advanceWidth + tracking;
  }
  return { font, scale, glyphs, width: glyphs.length ? (x - tracking) * scale : 0 };
}

export const measure = (text, style) => shape(text, style).width;

export function fit(text, style, width) {
  const actual = measure(text, style);
  if (actual > width) {
    throw new Error(`"${text}" is ${num(actual)}px wide but its box is ${num(width)}px`);
  }
  return text;
}

// Words for line breaking. A spaced en dash binds to both neighbours ("2022 – present"),
// a middle dot binds to the word before it, and a one-letter word ("a", "I") to the word
// after it, so no line starts with a dash or dot or ends with a lone letter.
const words = (text) =>
  text.split(' ').reduce((out, word) => {
    const previous = out.at(-1);
    if (previous !== undefined && (word === '–' || word === '·' || /(^| )(–|\p{L})$/u.test(previous))) {
      out[out.length - 1] = `${previous} ${word}`;
    } else {
      out.push(word);
    }
    return out;
  }, []);

export function wrap(text, style, width) {
  const lines = [];
  for (const word of words(text)) {
    const line = lines.at(-1);
    if (line && measure([...line, word].join(' '), style) <= width) line.push(word);
    else lines.push([word]);
  }
  // Pull a word down rather than leave a single word on the last line.
  const [previous, last] = lines.slice(-2);
  if (last?.length === 1 && previous.length > 2 && measure([previous.at(-1), ...last].join(' '), style) <= width) {
    last.unshift(previous.pop());
  }
  return lines.map((line) => fit(line.join(' '), style, width));
}

// Distance from the top of a CSS line box to the baseline, as a browser would place it.
const baselineOffset = (style) => {
  const { ascender, descender, unitsPerEm } = fonts[style.weight];
  const scale = style.size / unitsPerEm;
  return (style.lineHeight - (ascender - descender) * scale) / 2 + ascender * scale;
};

// Colours are written as {token} and resolved per theme in render().
export class Svg {
  #defs = new Map();
  #body = [];

  constructor(width, height) {
    this.width = width;
    this.height = height;
  }

  rect(x, y, width, height, fill, radius = 0) {
    const rx = radius ? ` rx="${num(radius)}"` : '';
    this.#body.push(`<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${num(height)}"${rx} fill="{${fill}}"/>`);
  }

  // Draws one line of text whose line box starts at (x, top).
  text(text, style, x, top, fill) {
    const { scale, glyphs } = shape(text, style);
    const uses = glyphs
      .filter(({ glyph }) => glyph.getPath().commands.length)
      .map(({ glyph, x: offset }) => {
        const id = this.#glyph(style.weight, glyph);
        return `<use href="#${id}"${offset ? ` x="${Math.round(offset)}"` : ''}/>`;
      });
    const origin = `${num(x)} ${num(top + baselineOffset(style))}`;
    this.#body.push(`<g fill="{${fill}}" transform="translate(${origin}) scale(${scale})">${uses.join('')}</g>`);
  }

  // A 16 px right arrow, vertically centred on y.
  arrow(x, y, stroke) {
    this.#body.push(`<path d="M${num(x + 1)} ${num(y)}h14m-6-6 6 6-6 6" fill="none" stroke="{${stroke}}" stroke-width="1.5"/>`);
  }

  #glyph(weight, glyph) {
    const id = `${glyphPrefix[weight]}${glyph.index}`;
    if (!this.#defs.has(id)) {
      this.#defs.set(id, `<path id="${id}" d="${glyph.getPath(0, 0, fonts[weight].unitsPerEm).toPathData(0)}"/>`);
    }
    return id;
  }

  render(theme, title) {
    const body = this.#body.join('').replace(/\{(\w+)\}/g, (_, token) => {
      if (!(token in theme)) throw new Error(`Unknown colour token "${token}"`);
      return theme[token];
    });
    const { width, height } = this;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">` +
      `<title>${escapeXml(title)}</title><defs>${[...this.#defs.values()].join('')}</defs>${body}</svg>\n`
    );
  }
}
