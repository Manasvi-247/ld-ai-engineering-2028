// The only place colours are defined. "Berry & Pastels", light mode only: sage and butter
// carry the interface, berry is the one primary action, lavender marks AI-generated text.
// Pastels are backgrounds; text on them uses a darker shade of the same hue.

export const palette = {
  sage: "#ccddbb",
  butter: "#fcf6bd",
  berry: "#a53860",
  lavender: "#e4c1f9",
  sky: "#bde0fe",
  rose: "#f48498",
};

export const colors = {
  primary: palette.berry,
  text: "#2B2D22",
  muted: "#66695A",
  border: "#E6E4CC",
  page: "#FFFDF0",
  surface: "#FFFFFF",
  subtle: "#F4F2DF",

  sidebar: "#33452E",
  sidebarHover: "#3E5338",
  sidebarText: "#DDE7D2",
  sidebarMuted: "#A9B99C",
  sidebarActive: palette.sage,
  sidebarActiveText: "#23311F",

  cardHeader: palette.butter,
  factFill: "#F2F7EC",
  factBorder: palette.sage,
  aiFill: "#F6EAFD",
  aiBorder: palette.lavender,
  highlight: "#FBF8D8",
  rowStripe: "#F7FAF3",
  rowDone: "#EEF4E8",
  focusRing: palette.berry,

  success: "#4F7038",
  successBg: "#EEF4E8",
  successBorder: palette.sage,
  warning: "#7D6510",
  warningBg: palette.butter,
  warningBorder: "#E9DD86",
  error: "#B03252",
  errorBg: "#FDE6EB",
  errorBorder: palette.rose,
  info: "#2F5F8F",
  infoBg: "#EAF5FF",
  infoBorder: palette.sky,
};

// Status and source tags: [background, text].
export const tagColors = {
  preview: ["#F1E0FC", "#6B3A8A"],
  ai: ["#F1E0FC", "#6B3A8A"],
  saved: [palette.sage, "#2F4524"],
  approved: [palette.sage, "#2F4524"],
  draft: [palette.butter, "#6A560C"],
  error: ["#FDE0E6", "#9A2847"],
  info: ["#DDEEFE", "#28537D"],
  manual: ["#F4F2DF", "#5C5B45"],
  neutral: ["#F4F2DF", "#5C5B45"],
  // Activity labels in the planner sheet.
  learning: ["#DDEEFE", "#28537D"],
  practice: [palette.sage, "#2F4524"],
  revision: [palette.butter, "#6A560C"],
  project: ["#FDE0E6", "#9A2847"],
};

export const fonts = {
  ui: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
};

export const antdTheme = {
  token: {
    colorPrimary: colors.primary,
    colorLink: colors.primary,
    colorSuccess: colors.success,
    colorWarning: colors.warning,
    colorError: colors.error,
    colorInfo: colors.info,
    colorText: colors.text,
    colorTextSecondary: colors.muted,
    colorTextDescription: colors.muted,
    colorBgLayout: colors.page,
    colorBgContainer: colors.surface,
    colorBorder: colors.border,
    colorBorderSecondary: colors.border,
    colorSuccessBg: colors.successBg,
    colorSuccessBorder: colors.successBorder,
    colorWarningBg: colors.warningBg,
    colorWarningBorder: colors.warningBorder,
    colorErrorBg: colors.errorBg,
    colorErrorBorder: colors.errorBorder,
    colorInfoBg: colors.infoBg,
    colorInfoBorder: colors.infoBorder,
    fontFamily: fonts.ui,
    fontFamilyCode: fonts.mono,
    fontSize: 14,
    borderRadius: 6,
    boxShadow: "none",
    boxShadowSecondary: "0 2px 8px rgba(43, 45, 34, 0.08)",
  },
  components: {
    Layout: { bodyBg: colors.page, siderBg: colors.sidebar, headerBg: colors.page },
    Card: { headerBg: colors.cardHeader, headerFontSize: 15 },
    Button: { primaryShadow: "none", defaultShadow: "none", dangerShadow: "none" },
    Menu: {
      darkItemBg: colors.sidebar,
      darkSubMenuItemBg: colors.sidebar,
      darkItemColor: colors.sidebarText,
      darkItemHoverBg: colors.sidebarHover,
      darkItemHoverColor: colors.surface,
      darkItemSelectedBg: colors.sidebarActive,
      darkItemSelectedColor: colors.sidebarActiveText,
      itemBorderRadius: 6,
      itemHeight: 38,
      iconSize: 18,
    },
    Table: { headerBg: colors.subtle, headerColor: colors.muted, rowHoverBg: colors.highlight },
    Progress: { defaultColor: colors.success, remainingColor: colors.subtle },
  },
};
