// The only place colours are defined. Palette "Ocean & Peach", built from
// #0081a7 (cerulean), #00afb9 (teal), #fdfcdc (cream), #fed9b7 (peach) and #f07167 (coral).
// Peach carries the one primary action, teal tints mark the current selection, coral always
// means "wrong or missing". Light and dark modes share the same roles; components read these
// values through antd tokens or the colour context, never as literals.

const peach = "#fed9b7";
const coral = "#f07167";

export const lightTokens = {
  ink: "#12262C",
  muted: "#56686D",
  page: "#FFFEF6",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  subtle: "#F7F5E8",
  border: "#E8E6D2",

  primary: peach,
  primaryHover: "#FCC99B",
  primaryText: "#4A2511",

  // #0081a7 is the accent for focus rings, selection bars and icons (non-text, needs 3:1).
  // Link text uses a slightly deeper shade so it clears 4.5:1 on both cream and white.
  accent: "#0081a7",
  accentText: "#00708F",
  tint: "#E1F5F6",
  tintText: "#06535E",

  sidebar: "#0B3440",
  sidebarHover: "#12434F",
  sidebarBorder: "#24515D",
  sidebarText: "#C4DCE2",
  sidebarMuted: "#86A9B2",
  sidebarActive: peach,
  sidebarActiveText: "#3D1E0C",
  sidebarBrand: "#FFFFFF",

  coral,
  error: "#B53C33",
  errorBg: "#FDE7E4",
  errorBorder: "#F5A49D",
  success: "#2F7A4F",
  successBg: "#E8F4EC",
  successBorder: "#B6DCC3",
  warning: "#8A5A00",
  warningBg: "#FFF3D6",
  warningBorder: "#F0D595",
  info: "#2C5B9E",
  infoBg: "#E8F0FC",
  infoBorder: "#C2D5F3",

  rawBg: "#FBFAEE",
  rawText: "#12262C",
  skeleton: "#EFEEE2",
  skeletonShine: "#F8F7EF",

  // Verdict-mix bar segments (always paired with labelled pills).
  barCorrect: "#2F7A4F",
  barPartial: "#C08410",
  barIncorrect: "#C4453B",
};

export const darkTokens = {
  // Soft charcoal greys with only a faint teal bias; no navy or blue-black surfaces.
  ink: "#EDF0EF",
  muted: "#A9B3B2",
  page: "#1D2122",
  surface: "#252A2B",
  elevated: "#2C3233",
  subtle: "#2F3637",
  border: "#3A4142",

  primary: peach,
  primaryHover: "#FFE6CF",
  primaryText: "#4A2511",

  accent: "#6CC9DC",
  accentText: "#6CC9DC",
  tint: "#2A3D3E",
  tintText: "#B4E6E7",

  sidebar: "#171B1C",
  sidebarHover: "#22282A",
  sidebarBorder: "#2E3536",
  sidebarText: "#C9D2D1",
  sidebarMuted: "#8C9796",
  sidebarActive: peach,
  sidebarActiveText: "#3D1E0C",
  sidebarBrand: "#FFFFFF",

  coral,
  error: "#F4A79F",
  errorBg: "#3A2826",
  errorBorder: "#6E3B36",
  success: "#8FD5A9",
  successBg: "#1F3A2D",
  successBorder: "#355C47",
  warning: "#F0CB76",
  warningBg: "#3A3121",
  warningBorder: "#5E5132",
  info: "#A6C8F2",
  infoBg: "#22324A",
  infoBorder: "#3A5275",

  rawBg: "#1A1E1F",
  rawText: "#EDF0EF",
  skeleton: "#2C3233",
  skeletonShine: "#363D3E",

  barCorrect: "#8FD5A9",
  barPartial: "#F0CB76",
  barIncorrect: "#F4A79F",
};

// Tags and pills: solid backgrounds with dark text, all at least 4.5:1 (npm run check:contrast).
// The pastel pairs read well on the dark page too, so dark mode reuses them except "Advanced",
// whose deep-ocean background would sink into the dark page and sidebar.
export const lightTags = {
  correct: { bg: "#CDEBD8", text: "#14532D" },
  partial: { bg: "#FFE2A8", text: "#6B4300" },
  incorrect: { bg: "#FBCFCB", text: "#8F1D17" },
  conceptual: { bg: "#CFEFF1", text: "#06535E" },
  coding: { bg: peach, text: "#4A2511" },
  saved: { bg: "#CDEBD8", text: "#14532D" },
  beginner: { bg: "#E1F5F6", text: "#06535E" },
  intermediate: { bg: peach, text: "#4A2511" },
  advanced: { bg: "#0B3440", text: "#FFFFFF" },
  topic: { bg: "#EAF2F3", text: "#1E3A41", border: "#C9DCDF" },
  answering: { bg: "#FFFFFF", text: "#06535E", border: "#9FD6DB" },
};

export const darkTags = {
  ...lightTags,
  advanced: { bg: "#6CC9DC", text: "#102326" },
  answering: { bg: "#E1F5F6", text: "#06535E", border: "#E1F5F6" },
};

export const fonts = {
  ui: '"Manrope", system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
};

export function tokensFor(mode) {
  return mode === "dark" ? darkTokens : lightTokens;
}

export function tagsFor(mode) {
  return mode === "dark" ? darkTags : lightTags;
}

// CSS custom properties for the few rules that live in styles.css (focus ring, row hover).
export function cssVariables(mode) {
  const c = tokensFor(mode);
  return {
    "--ip-focus": c.accent,
    "--ip-row-hover": c.subtle,
    "--ip-selected": c.tint,
    "--ip-border": c.border,
    "--ip-page": c.page,
    "--ip-side-focus": c.sidebarActive,
    "--ip-side-hover": c.sidebarHover,
  };
}

export function antdTheme(mode, algorithms) {
  const c = tokensFor(mode);
  return {
    algorithm: mode === "dark" ? algorithms.darkAlgorithm : algorithms.defaultAlgorithm,
    token: {
      colorPrimary: c.accent,
      colorLink: c.accentText,
      colorLinkHover: c.accent,
      colorText: c.ink,
      colorTextHeading: c.ink,
      colorTextSecondary: c.muted,
      colorTextDescription: c.muted,
      colorBgLayout: c.page,
      colorBgContainer: c.surface,
      colorBgElevated: c.elevated,
      colorBorder: c.border,
      colorBorderSecondary: c.border,
      colorSplit: c.border,
      colorSuccess: c.success,
      colorSuccessBg: c.successBg,
      colorSuccessBorder: c.successBorder,
      colorWarning: c.warning,
      colorWarningBg: c.warningBg,
      colorWarningBorder: c.warningBorder,
      colorError: c.error,
      colorErrorBg: c.errorBg,
      colorErrorBorder: c.errorBorder,
      colorInfo: c.info,
      colorInfoBg: c.infoBg,
      colorInfoBorder: c.infoBorder,
      fontFamily: fonts.ui,
      fontFamilyCode: fonts.mono,
      fontSize: 14,
      borderRadius: 10,
      boxShadow: "none",
      boxShadowSecondary: "0 6px 16px rgba(0, 0, 0, 0.12)",
    },
    components: {
      Layout: {
        bodyBg: c.page,
        siderBg: c.sidebar,
        headerBg: c.surface,
        headerColor: c.ink,
        headerHeight: 56,
        headerPadding: "0 20px",
      },
      Breadcrumb: {
        itemColor: c.muted,
        linkColor: c.muted,
        linkHoverColor: c.ink,
        lastItemColor: c.ink,
        separatorColor: c.muted,
        fontSize: 14,
      },
      Button: {
        colorPrimary: c.primary,
        colorPrimaryHover: c.primaryHover,
        colorPrimaryActive: c.primaryHover,
        primaryColor: c.primaryText,
        primaryShadow: "none",
        defaultShadow: "none",
        dangerShadow: "none",
        fontWeight: 700,
        controlHeight: 38,
        paddingInline: 18,
      },
      Card: { headerFontSize: 15, headerBg: c.surface, colorBgContainer: c.surface },
      Segmented: {
        itemSelectedBg: c.tint,
        itemSelectedColor: c.tintText,
        trackBg: c.subtle,
        itemColor: c.muted,
        itemHoverColor: c.ink,
      },
      Input: { controlHeight: 36 },
      InputNumber: { controlHeight: 36 },
      Select: { controlHeight: 36, optionSelectedBg: c.tint, optionSelectedColor: c.tintText, optionActiveBg: c.subtle },
      Table: {
        headerBg: c.subtle,
        headerColor: c.muted,
        rowHoverBg: c.subtle,
        rowExpandedBg: c.surface,
        borderColor: c.border,
      },
      Skeleton: { gradientFromColor: c.skeleton, gradientToColor: c.skeletonShine },
      Tooltip: { colorBgSpotlight: mode === "dark" ? c.border : c.ink, colorTextLightSolid: mode === "dark" ? c.ink : c.surface },
    },
  };
}

// The sidebar is dark in both modes, so its controls get their own dark theme.
export function sidebarTheme(mode, algorithms) {
  const c = tokensFor(mode);
  return {
    algorithm: algorithms.darkAlgorithm,
    token: { colorPrimary: c.accent, fontFamily: fonts.ui, borderRadius: 10, colorText: c.sidebarText },
    components: {
      Segmented: {
        trackBg: c.sidebarHover,
        itemSelectedBg: c.sidebarActive,
        itemSelectedColor: c.sidebarActiveText,
        itemColor: c.sidebarText,
        itemHoverColor: c.sidebarBrand,
        itemHoverBg: c.sidebarBorder,
      },
    },
  };
}
