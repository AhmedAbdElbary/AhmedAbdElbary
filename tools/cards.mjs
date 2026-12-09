// Card layouts. Every card is one 400 px wide image: a tile with a 1 px transparent inset,
// so neighbouring tiles sit 2 px apart, like Carbon's condensed grid.
import { type } from './carbon.mjs';
import { Svg, fit, measure, wrap } from './svg.mjs';

const WIDTH = 400;
const INSET = 1;
const TILE = WIDTH - 2 * INSET;
const PAD = 24;
const CONTENT = TILE - 2 * PAD;
const TAG_HEIGHT = 24;

// A block is a piece of vertical layout: a height and a function that draws it at (x, y).
const block = (height, draw = () => {}) => ({ height, draw });
const space = (height) => block(height);
const stack = (blocks) =>
  block(
    blocks.reduce((sum, b) => sum + b.height, 0),
    (svg, x, y) => blocks.reduce((top, b) => (b.draw(svg, x, top), top + b.height), y),
  );

const text = (content, style, fill, width = CONTENT) => {
  const lines = wrap(content, type[style], width);
  const { lineHeight } = type[style];
  return block(lines.length * lineHeight, (svg, x, y) =>
    lines.forEach((line, i) => svg.text(line, type[style], x, y + i * lineHeight, fill)),
  );
};

const tagWidth = (label) => measure(label, type.label) + 16;

function tag(svg, label, color, x, y) {
  svg.rect(x, y, tagWidth(label), TAG_HEIGHT, `${color}TagBackground`, TAG_HEIGHT / 2);
  svg.text(label, type.label, x + 8, y + 4, `${color}TagText`);
}

const singleTag = (label, color) => block(TAG_HEIGHT, (svg, x, y) => tag(svg, label, color, x, y));

// Tags flow left to right and wrap onto new rows.
function tags(labels, color = 'gray') {
  const rows = [[]];
  let used = 0;
  for (const label of labels) {
    const width = tagWidth(fit(label, type.label, CONTENT - 16));
    if (rows.at(-1).length && used + 8 + width > CONTENT) {
      rows.push([]);
      used = 0;
    }
    used += (rows.at(-1).length ? 8 : 0) + width;
    rows.at(-1).push(label);
  }
  return block(rows.length * (TAG_HEIGHT + 8) - 8, (svg, x, y) =>
    rows.forEach((row, i) =>
      row.reduce((left, label) => (tag(svg, label, color, left, y + i * (TAG_HEIGHT + 8)), left + tagWidth(label) + 8), x),
    ),
  );
}

// Carbon unordered list: an en dash hangs in the 16 px indent.
const list = (items, style, fill, gap = 8) =>
  stack(
    items.flatMap((item, i) => {
      const body = text(item, style, fill, CONTENT - 16);
      const entry = block(body.height, (svg, x, y) => {
        svg.text('–', type[style], x, y, fill);
        body.draw(svg, x + 16, y);
      });
      return i ? [space(gap), entry] : [entry];
    }),
  );

// Divider plus a label with an arrow at the right edge, as on a clickable tile.
const link = (label, fill, divider) =>
  block(37, (svg, x, y) => {
    svg.rect(x, y, CONTENT, 1, divider);
    svg.text(fit(label, type.body, CONTENT - 32), type.body, x, y + 17, fill);
    svg.arrow(x + CONTENT - 16, y + 27, fill);
  });

// A text link followed by an arrow, placed in the flow of the tile.
const inlineLink = (label, fill) =>
  block(type.body.lineHeight, (svg, x, y) => {
    svg.text(fit(label, type.body, CONTENT - 24), type.body, x, y, fill);
    svg.arrow(x + measure(label, type.body) + 8, y + 10.5, fill);
  });

// A tile with content pinned to its top and, optionally, to its bottom.
function tile({ fill = 'layer', top, bottom = [] }) {
  const head = stack(top);
  const foot = stack(bottom);
  return {
    height: PAD + head.height + (bottom.length ? 24 + foot.height : 0) + PAD,
    draw(svg, height) {
      svg.rect(INSET, INSET, TILE, height, fill);
      head.draw(svg, INSET + PAD, INSET + PAD);
      foot.draw(svg, INSET + PAD, INSET + height - PAD - foot.height);
    },
  };
}

const card = (name, title, alt, layout, href) => ({
  name,
  title,
  alt,
  href,
  height: layout.height,
  svg(height) {
    const svg = new Svg(WIDTH, height + 2 * INSET);
    layout.draw(svg, height);
    return svg;
  },
});

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const sentence = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);

export function identity({ name, role, focus, linkedin }) {
  const [first, ...rest] = name.split(' ');
  const layout = tile({
    fill: 'brand',
    top: [
      text(role, 'headingCompact', 'textOnBrand'),
      space(16),
      text(first, 'display', 'textOnBrand'),
      text(rest.join(' '), 'display', 'textOnBrand'),
      space(16),
      ...focus.map((line) => text(line, 'body', 'textOnBrand')),
    ],
    bottom: [link(linkedin.label, 'textOnBrand', 'brandBorder')],
  });
  const alt = `${name}, ${role}. ${focus.join('; ')}. ${linkedin.label}.`;
  return card('identity', name, alt, layout, linkedin.url);
}

// Four numbers on a 2 x 2 sub-grid of tiles, 2 px apart like the main grid.
export function numbers(items) {
  const cellWidth = (TILE - 2) / 2;
  const inner = cellWidth - 32;
  const cells = items.map(({ value, label, note }) => ({
    value: text(value, 'number', 'textPrimary', inner),
    foot: stack([text(label, 'headingCompact', 'textPrimary', inner), space(4), text(note, 'label', 'textHelper', inner)]),
  }));
  const cellHeight = Math.max(...cells.map((c) => 16 + c.value.height + 16 + c.foot.height + 16));
  const layout = {
    height: 2 * cellHeight + 2,
    draw(svg, height) {
      const h = (height - 2) / 2;
      cells.forEach((cell, i) => {
        const x = INSET + (i % 2) * (cellWidth + 2);
        const y = INSET + Math.floor(i / 2) * (h + 2);
        // Bottom-align each foot with the taller foot in its row, so the labels line up.
        const footHeight = Math.max(cell.foot.height, cells[i ^ 1].foot.height);
        svg.rect(x, y, cellWidth, h, 'layer');
        cell.value.draw(svg, x + 16, y + 16);
        cell.foot.draw(svg, x + 16, y + h - 16 - footHeight);
      });
    },
  };
  const alt = `Key numbers: ${items.map((n) => `${n.value} ${n.label} (${n.note})`).join('; ')}.`;
  return card('key-numbers', 'Key numbers', alt, layout);
}

export function role(job) {
  const top = [
    singleTag(job.period, job.period === 'Now' ? 'green' : 'gray'),
    space(16),
    text(job.organisation, 'heading', 'textPrimary'),
    text(job.role, 'body', 'textSecondary'),
    space(16),
    text(job.body, 'body', 'textPrimary'),
  ];
  if (job.evidence) top.push(space(16), list(job.evidence, 'bodyCompact', 'textSecondary', 4));
  const layout = tile({ top, bottom: [tags(job.tags)] });
  const alt = [
    `${job.period}: ${job.organisation}, ${job.role}.`,
    sentence(job.body),
    job.evidence && `${job.evidence.join('; ')}.`,
    `Tech: ${job.tags.join(', ')}.`,
  ];
  return card(slug(job.organisation), job.organisation, alt.filter(Boolean).join(' '), layout);
}

export function community({ eyebrow, title, items, link: course }) {
  const layout = tile({
    top: [singleTag(eyebrow, 'teal'), space(16), text(title, 'heading', 'textPrimary'), space(8), list(items, 'body', 'textPrimary')],
    bottom: [link(course.label, 'link', 'borderSubtle')],
  });
  const alt = `${eyebrow}: ${title}. ${items.map(sentence).join(' ')} ${course.label}.`;
  return card(slug(title), title, alt, layout, course.url);
}

export function project(item) {
  const visibility = item.visibility === 'Public' ? 'green' : 'purple';
  const header = block(TAG_HEIGHT, (svg, x, y) => {
    const width = tagWidth(item.visibility);
    svg.text(fit(item.category, type.label, CONTENT - width - 16), type.label, x, y + 4, 'textHelper');
    tag(svg, item.visibility, visibility, x + CONTENT - width, y);
  });
  const top = [header, space(16), text(item.name, 'heading', 'textPrimary'), space(8), text(item.body, 'body', 'textPrimary')];
  if (item.link) top.push(space(16), inlineLink(item.link.label, 'link'));
  const layout = tile({ top, bottom: [tags(item.tags)] });
  const alt = [
    `${item.name}, ${item.category} (${item.visibility}).`,
    sentence(item.body),
    `Tech: ${item.tags.join(', ')}.`,
    item.link && `${item.link.label}.`,
  ];
  return card(slug(item.name), item.name, alt.filter(Boolean).join(' '), layout, item.link?.url);
}
