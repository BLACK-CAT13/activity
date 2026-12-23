const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const validPercent = (n) => finite(n) && n >= 0 && n <= 100;
const fmt = (n, unit = '', digits = 1) => (finite(n) ? Number(n.toFixed(digits)) + unit : 'N/A');
const percent = (n) => (validPercent(n) ? fmt(n, '%', 0) : 'N/A');
const hsl = (h, s, l) => {
  h = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
};
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const rgb = (a) =>
  '#' +
  a
    .map((v) =>
      Math.round(clamp(v, 0, 1) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const parse = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const luminance = (a) =>
  a
    .map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)))
    .reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  let x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
function safeColor(h, s, l, surfaces, minimum = 4.5) {
  let c = hsl(h, s, l);
  const dark = surfaces.every((x) => luminance(x) < 0.18);
  for (let i = 0; i < 100 && surfaces.some((x) => ratio(parse(rgb(c)), parse(rgb(x))) < minimum); i++) {
    l = clamp(l + (dark ? 0.01 : -0.01), 0, 1);
    c = hsl(h, s, l);
  }
  return rgb(c);
}
const presets = [
  { name: 'Lime', mode: 'Dark', hue: 82, surfaceHue: 225, tint: 0, cardTint: 0 },
  { name: 'Clean light', mode: 'Light', hue: 224, surfaceHue: 220, tint: 12, cardTint: 8 },
  { name: 'Soft rose', mode: 'Light', hue: 330, surfaceHue: 330, tint: 48, cardTint: 45 },
  { name: 'Slate blue', mode: 'Dark', hue: 210, surfaceHue: 220, tint: 35, cardTint: 35 },
  { name: 'Midnight', mode: 'Dark', hue: 174, surfaceHue: 255, tint: 28, cardTint: 42 },
  { name: 'Neutral', mode: 'Light', hue: 215, surfaceHue: 215, tint: 0, cardTint: 0 },
  { name: 'OLED', mode: 'OLED', hue: 174, surfaceHue: null, tint: 0, cardTint: 0 },
];
function themeVars(t, dark) {
  const h = finite(t.hue) ? t.hue : 224,
    sh = finite(t.surfaceHue) ? t.surfaceHue : h,
    ti = clamp(Number(t.tint) || 0, 0, 100) / 100,
    ct = clamp(Number(t.linkTint ? t.tint : t.cardTint) || 0, 0, 100) / 100,
    oled = t.mode === 'OLED';
  const base = parse(dark ? (oled ? '#000000' : '#0e0f12') : '#f5f6f8'),
    panel = parse(dark ? (oled ? '#0b0b0e' : '#181a1e') : '#ffffff'),
    raised = parse(dark ? (oled ? '#16161b' : '#24262b') : '#f0f2f5');
  const tint = hsl(sh, dark ? 0.38 : 0.52, dark ? 0.2 : 0.8);
  const canvas = oled ? base : mix(base, tint, ti * 0.36),
    surface = mix(panel, tint, ct * (oled ? 0.25 : 0.48)),
    soft = mix(raised, tint, ct * 0.45);
  const surfaces = [canvas, surface, soft];
  const accentSoft = mix(surface, hsl(h, 0.55, dark ? 0.54 : 0.6), dark ? 0.2 : 0.14),
    accent = safeColor(h, 0.92, dark ? 0.68 : 0.36, [...surfaces, accentSoft]),
    solid = hsl(h, dark ? 0.94 : 0.76, dark ? 0.7 : 0.43),
    on = ratio(solid, [1, 1, 1]) >= ratio(solid, [0, 0, 0]) ? '#ffffff' : '#000000';
  const muted = safeColor(sh, 0.1, dark ? 0.71 : 0.4, surfaces);
  const palette =
    t.resourcePalette === 'accent' ? [h, h, h, h] : t.resourcePalette === 'soft' ? [218, 275, 168, 188] : [218, 271, 162, 188];
  const out = {
    '--accent': accent,
    '--accent-solid': rgb(solid),
    '--on-accent': on,
    '--accent-soft': rgb(accentSoft),
    '--canvas': rgb(canvas),
    '--surface': rgb(surface),
    '--soft': rgb(soft),
    '--line': rgb(mix(surface, parse(dark ? '#697383' : '#98a2b3'), dark ? 0.29 : 0.22)),
    '--fg': dark ? '#f2f4f7' : '#20242c',
    '--muted': muted,
    '--green': safeColor(153, 0.52, dark ? 0.7 : 0.3, surfaces),
    '--red': safeColor(2, 0.64, dark ? 0.76 : 0.39, surfaces),
    '--font':
      t.font === 'Georgia'
        ? 'Georgia, serif'
        : t.font === 'Arial'
          ? 'Arial, sans-serif'
          : '"Inter Variable","Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
    '--scale': clamp(Number(t.text) || 100, 90, 120) / 100,
    '--space': t.density === 'Compact' ? '12px' : '18px',
  };
  ['cpu', 'ram', 'gpu', 'vram'].forEach(
    (k, i) =>
      (out['--metric-' + k] = safeColor(
        palette[i],
        t.resourcePalette === 'soft' ? 0.43 : 0.62,
        dark ? 0.69 : 0.39,
        surfaces,
        4.5,
      )),
  );
  return out;
}
function secondary(k, s) {
  if (k === 'cpu' || k === 'gpu') return fmt(s?.[k + 'Temp'], '°C', 0);
  if (k === 'ram' || k === 'vram') {
    const used = s?.[k + 'Used'],
      total = s?.[k + 'Total'];
    return finite(used) && finite(total) ? fmt(used) + ' / ' + fmt(total, ' GiB') : 'N/A';
  }
  return '';
}
function gauge(n) {
  return validPercent(n) ? n : 0;
}
function layoutSpan(w) {
  return clamp(Math.round(Number(w) || 6), 3, 12);
}
module.exports = { clamp, finite, validPercent, fmt, percent, secondary, gauge, themeVars, presets, ratio, parse, layoutSpan };

// Apply the approved rose canvas to the new workspace on first use. The Player
// keeps its saved palette. Explicit edits replace the initial workspace preset.
module.exports.workspaceLook = (theme) =>
  theme.mode === 'Dark' && !theme.workspaceColors
    ? { ...theme, hue:345, surfaceHue:236, tint:20, cardTint:20, linkTint:true }
    : theme;
