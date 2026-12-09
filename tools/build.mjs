// Builds README.md and the cards in assets/ from profile.json: npm run build
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as cards from './cards.mjs';

const root = new URL('../', import.meta.url);
const profile = JSON.parse(readFileSync(new URL('profile.json', root), 'utf8'));
mkdirSync(new URL('assets/', root), { recursive: true });
cards.checkContrast();

const sentences = (...parts) => parts.filter(Boolean).map((s) => (/[.!?]$/.test(s) ? s : `${s}.`)).join(' ');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const { linkedin, community } = profile;
const hero = [
  {
    file: 'identity',
    layout: (height) => cards.identity(profile, height),
    alt: sentences(`${profile.name}, ${profile.role}`, ...profile.focus, linkedin.label),
    href: linkedin.url,
  },
  {
    file: 'numbers',
    layout: (height) => cards.numbers(profile.numbers, height),
    alt: sentences(...profile.numbers.map(({ value, label, note }) => `${value} ${label}: ${note}`)),
  },
];
const experience = [
  ...profile.experience.map((job) => ({
    file: slug(job.organisation),
    layout: (height) => cards.role(job, height),
    alt: sentences(
      job.period,
      `${job.organisation}, ${job.role}`,
      job.body,
      job.stats?.map(({ value, label }) => `${value} ${label}`).join(', '),
      job.note,
      `Stack: ${job.tags.join(', ')}`,
    ),
  })),
  {
    file: 'community',
    layout: (height) => cards.community(community, height),
    alt: sentences('Community', community.title, ...community.items, community.link.label, community.link.description),
    href: community.link.url,
  },
];
const projects = profile.projects.map((p) => ({
  file: slug(p.name),
  layout: (height) => cards.project(p, height),
  alt: sentences(p.category, `${p.name}, ${p.visibility}`, p.body, `Stack: ${p.tags.join(', ')}`, p.link?.label),
  href: p.link?.url,
}));

function picture({ file, alt, href }) {
  const img =
    `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/${file}-dark.svg">` +
    `<img src="assets/${file}-light.svg" width="${cards.WIDTH}" align="top" alt="${attr(alt)}"></picture>`;
  return href ? `<a href="${attr(href)}">${img}</a>` : img;
}

// Two cards per row, each row one line of the README. Both cards in a row share the taller
// card's height, so rows sit flush and the transparent gutters stay even.
function grid(list) {
  const rows = [];
  for (let i = 0; i < list.length; i += 2) rows.push(list.slice(i, i + 2));
  return rows
    .map((row) => {
      const height = Math.max(...row.map((card) => card.layout().height));
      for (const card of row) {
        const laidOut = card.layout(height);
        for (const theme of Object.keys(cards.themes)) {
          writeFileSync(new URL(`assets/${card.file}-${theme}.svg`, root), cards.svg(laidOut, theme, card.alt));
        }
      }
      return row.map(picture).join('');
    })
    .join('\n');
}

const readme = [
  '<!-- Generated from profile.json by tools/build.mjs: edit those, not this file, then run `npm run build`. -->',
  '',
  grid(hero),
  '',
  '## Experience',
  '',
  grid(experience),
  '',
  '## Projects',
  '',
  grid(projects),
  '',
  '## Tech stack',
  '',
  '| Area | Tools |',
  '| :-- | :-- |',
  // A no-break space before each dot keeps wrapped lines from starting with one.
  ...profile.stack.map(({ area, tools }) => `| ${area} | ${tools.join('\u00a0· ')} |`),
  '',
  '<sub>Cards generated from [`profile.json`](profile.json) by [`tools/build.mjs`](tools/build.mjs).</sub>',
  '',
];
writeFileSync(new URL('README.md', root), readme.join('\n'));
