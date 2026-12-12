// Checks WCAG contrast for every tag pair and the main text/background pairs.
// Exits with code 1 when any pair falls below its minimum. Run: npm run check:contrast
import { colors, tags } from "../src/theme.js";

function channel(value) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [label, foreground token, background token, minimum]. 4.5 is WCAG AA for body text.
// 3.0 applies only to non-text UI (focus rings, step circles), per WCAG 1.4.11.
const TEXT_PAIRS = [
  ["ink on page", "ink", "page", 4.5],
  ["ink on surface", "ink", "surface", 4.5],
  ["ink2 on surface", "ink2", "surface", 4.5],
  ["muted on surface", "muted", "surface", 4.5],
  ["muted on page", "muted", "page", 4.5],
  ["muted on subtle", "muted", "subtle", 4.5],
  ["muted on code background", "muted", "codeBg", 4.5],
  ["link text on surface", "link", "surface", 4.5],
  ["link text on page", "link", "page", 4.5],
  ["tint text on tint", "tintText", "tint", 4.5],
  ["primary button text", "primaryText", "primary", 4.5],
  ["primary button text (hover)", "primaryText", "primaryHover", 4.5],
  ["current step number", "primary", "surface", 4.5],
  ["done step number", "stepDoneText", "stepDoneBg", 4.5],
  ["AI marker label on surface", "aiMark", "surface", 4.5],
  ["AI marker label on tint", "aiMark", "aiTint", 4.5],
  ["code / quote text", "codeInk", "codeBg", 4.5],
  ["sidebar text", "sidebarText", "sidebar", 4.5],
  ["sidebar muted text", "sidebarMuted", "sidebar", 4.5],
  ["sidebar active item", "sidebarText", "sidebarActive", 4.5],
  ["sidebar hovered item", "sidebarText", "sidebarHover", 4.5],
  ["error text", "error", "errorBg", 4.5],
  ["error text on surface", "error", "surface", 4.5],
  ["success text", "success", "successBg", 4.5],
  ["warning text", "warning", "warningBg", 4.5],
  ["info text", "info", "infoBg", 4.5],
  ["focus ring on surface (non-text)", "primary", "surface", 3],
  ["focus ring on page (non-text)", "primary", "page", 3],
  ["sidebar focus ring (non-text)", "sidebarText", "sidebar", 3],
  ["AI marker bar on surface (non-text)", "aiMark", "surface", 3],
];

let failures = 0;

function report(label, fg, bg, min) {
  const ratio = contrast(fg, bg);
  const ok = ratio >= min;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label.padEnd(38)} ${fg} on ${bg}  ${ratio.toFixed(2)}:1 (min ${min})`);
}

for (const [name, pair] of Object.entries(tags)) {
  report(`tag ${name}`, pair.text, pair.bg, 4.5);
}
for (const [label, fg, bg, min] of TEXT_PAIRS) {
  report(label, colors[fg], colors[bg], min);
}

if (failures) {
  console.error(`\n${failures} pair(s) below the minimum contrast.`);
  process.exit(1);
}
console.log("\nAll tag and text pairs meet their contrast minimum.");
