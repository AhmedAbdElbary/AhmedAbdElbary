// Carbon Design System v11 tokens, checked against @carbon/themes and @carbon/type.
// Cards are drawn with token names; each theme maps them to colours.

const tagColors = {
  light: {
    gray: ['#e0e0e0', '#161616'],
    green: ['#a7f0ba', '#0e6027'],
    purple: ['#e8daff', '#6929c4'],
    teal: ['#9ef0f0', '#005d5d'],
  },
  dark: {
    gray: ['#525252', '#f4f4f4'],
    green: ['#0e6027', '#a7f0ba'],
    purple: ['#6929c4', '#e8daff'],
    teal: ['#005d5d', '#9ef0f0'],
  },
};

const flattenTags = (tags) =>
  Object.fromEntries(
    Object.entries(tags).flatMap(([name, [background, text]]) => [
      [`${name}TagBackground`, background],
      [`${name}TagText`, text],
    ]),
  );

export const themes = {
  // White theme
  light: {
    layer: '#f4f4f4',
    borderSubtle: '#c6c6c6',
    textPrimary: '#161616',
    textSecondary: '#525252',
    textHelper: '#6f6f6f',
    link: '#0f62fe',
    brand: '#0f62fe',
    brandBorder: '#78a9ff',
    textOnBrand: '#ffffff',
    ...flattenTags(tagColors.light),
  },
  // Gray 100 theme
  dark: {
    layer: '#262626',
    borderSubtle: '#525252',
    textPrimary: '#f4f4f4',
    textSecondary: '#c6c6c6',
    textHelper: '#a8a8a8',
    link: '#78a9ff',
    brand: '#0f62fe',
    brandBorder: '#78a9ff',
    textOnBrand: '#ffffff',
    ...flattenTags(tagColors.dark),
  },
};

// Type styles: size and line height in px, tracking (letter-spacing) in px.
export const type = {
  display: { weight: 300, size: 54, lineHeight: 64, tracking: 0 }, // heading-07
  number: { weight: 300, size: 42, lineHeight: 50, tracking: 0 }, // heading-06
  heading: { weight: 400, size: 20, lineHeight: 28, tracking: 0 }, // heading-03
  headingCompact: { weight: 600, size: 14, lineHeight: 18, tracking: 0.16 }, // heading-compact-01
  body: { weight: 400, size: 14, lineHeight: 20, tracking: 0.16 }, // body-01
  bodyCompact: { weight: 400, size: 14, lineHeight: 18, tracking: 0.16 }, // body-compact-01
  label: { weight: 400, size: 12, lineHeight: 16, tracking: 0.32 }, // label-01
};
