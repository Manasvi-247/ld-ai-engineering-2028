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
// 3.0 applies only to non-text UI (focus rings, the thinking dots), per WCAG 1.4.11.
const TEXT_PAIRS = [
  ["ink on page", "ink", "page", 4.5],
  ["ink on surface", "ink", "surface", 4.5],
  ["ink on subtle (hover, ID chip)", "ink", "subtle", 4.5],
  ["muted on surface", "muted", "surface", 4.5],
  ["muted on page", "muted", "page", 4.5],
  ["muted on subtle", "muted", "subtle", 4.5],
  ["link text on surface", "accent", "surface", 4.5],
  ["link text on page", "accent", "page", 4.5],
  ["primary button text", "primaryText", "primary", 4.5],
  ["primary button text (hover)", "primaryText", "primaryHover", 4.5],
  ["your message bubble", "userText", "userBg", 4.5],
  ["tutor message bubble", "ink", "tutorBg", 4.5],
  ["code block text", "codeText", "codeBg", 4.5],
  ["code block label / Copy", "codeMuted", "codeBg", 4.5],
  ["inline code", "inlineCodeText", "inlineCodeBg", 4.5],
  ["chat list text", "sidebarText", "sidebar", 4.5],
  ["chat list muted text", "sidebarMuted", "sidebar", 4.5],
  ["chat list hover row", "sidebarText", "sidebarHover", 4.5],
  ["chat list active row", "sidebarActiveText", "sidebarActive", 4.5],
  ["chat list brand", "sidebarBrand", "sidebar", 4.5],
  ["chat list \"Not saved yet\" note", "sidebarNote", "sidebar", 4.5],
  ["chat list \"Not saved yet\" note (hover row)", "sidebarNote", "sidebarHover", 4.5],
  ["chat list \"Not saved yet\" note (active row)", "sidebarActiveText", "sidebarActive", 4.5],
  ["error text", "error", "errorBg", 4.5],
  ["error text on surface", "error", "surface", 4.5],
  ["info text", "info", "infoBg", 4.5],
  ["success text", "success", "successBg", 4.5],
  ["warning text", "warning", "warningBg", 4.5],
  ["focus ring on surface (non-text)", "accent", "surface", 3],
  ["focus ring on page (non-text)", "accent", "page", 3],
  ["chat list focus ring (non-text)", "sidebarFocus", "sidebar", 3],
  ["chat list focus ring on active row (non-text)", "sidebarFocus", "sidebarActive", 3],
  ["thinking dots (non-text)", "accent", "tutorBg", 3],
];

let failures = 0;

function report(label, fg, bg, min) {
  const ratio = contrast(fg, bg);
  const ok = ratio >= min;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label.padEnd(46)} ${fg} on ${bg}  ${ratio.toFixed(2)}:1 (min ${min})`);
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
