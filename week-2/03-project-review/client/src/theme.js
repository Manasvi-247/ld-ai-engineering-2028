// The only place colours are defined. Palette "Graphite, Teal & Marigold" (light mode only).
// Graphite carries navigation, teal the one primary action, marigold marks drafts, olive marks
// approved work and violet marks text the model wrote, so AI output never reads as app copy.
// Components read these values directly or through antd tokens, never as literals.

export const colors = {
  page: "#f8f8fc",
  surface: "#ffffff",
  subtle: "#f3f3f8",
  line: "#e1e1ea",
  ink: "#222a2c",
  ink2: "#384244",
  muted: "#61696b",

  sidebar: "#4a5759",
  sidebarText: "#f7f7ff",
  sidebarMuted: "#ced5d6",
  sidebarActive: "#5c6a6c",
  sidebarHover: "#53615f",
  sidebarBorder: "#5f6c6e",

  primary: "#028090",
  primaryHover: "#016e7c",
  primaryText: "#ffffff",
  // Teal is dark enough to double as link text on white and on the page background.
  link: "#027281",
  tint: "#e3f2f4",
  tintText: "#01535d",

  aiMark: "#7a45c4",
  aiTint: "#f4effb",
  codeBg: "#f1f0f7",
  codeInk: "#2e2a3a",

  error: "#a80a10",
  errorBg: "#fde0e1",
  errorBorder: "#f3b0b3",
  warning: "#734c00",
  warningBg: "#ffefc4",
  warningBorder: "#f2d58a",
  success: "#475410",
  successBg: "#e8f0cf",
  successBorder: "#c9d79a",
  info: "#01535d",
  infoBg: "#e3f2f4",
  infoBorder: "#a9d5db",

  // Step bar circles: done steps use the olive pair, the current step a teal ring.
  stepDoneBg: "#d5e2a8",
  stepDoneText: "#3f4a0e",

  skeleton: "#ececf3",
  skeletonShine: "#f6f6fa",
};

// Tags: solid background with dark text of the same hue, all at least 4.5:1 (npm run check:contrast).
export const tags = {
  pending: { bg: "#ebe6f8", text: "#55339a" },
  draft: { bg: "#ffefc4", text: "#734c00" },
  approved: { bg: "#e8f0cf", text: "#475410" },
  sufficient: { bg: "#e8f0cf", text: "#475410" },
  partial: { bg: "#fbe3e7", text: "#8a3442" },
  insufficient: { bg: "#fde0e1", text: "#a80a10" },
  done: { bg: "#d5e2a8", text: "#3f4a0e" },
  none: { bg: "#f1f0f7", text: "#384244", border: "#e1e1ea" },
  ai: { bg: "#f4effb", text: "#6a35b4", border: "#ddd0f2" },
};

export const fonts = {
  ui: '"Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
};

// CSS custom properties for the few rules that live in styles.css (focus ring, row hover).
export const cssVariables = {
  "--rd-focus": colors.primary,
  "--rd-row-hover": colors.subtle,
  "--rd-line": colors.line,
  "--rd-page": colors.page,
  "--rd-side-focus": colors.sidebarText,
  "--rd-side-hover": colors.sidebarHover,
};

export const antdTheme = {
  token: {
    colorPrimary: colors.primary,
    colorLink: colors.link,
    colorLinkHover: colors.primaryHover,
    colorText: colors.ink,
    colorTextHeading: colors.ink,
    colorTextSecondary: colors.muted,
    colorTextDescription: colors.muted,
    colorBgLayout: colors.page,
    colorBgContainer: colors.surface,
    colorBgElevated: colors.surface,
    colorBorder: colors.line,
    colorBorderSecondary: colors.line,
    colorSplit: colors.line,
    colorSuccess: colors.success,
    colorSuccessBg: colors.successBg,
    colorSuccessBorder: colors.successBorder,
    colorWarning: colors.warning,
    colorWarningBg: colors.warningBg,
    colorWarningBorder: colors.warningBorder,
    colorError: colors.error,
    colorErrorBg: colors.errorBg,
    colorErrorBorder: colors.errorBorder,
    colorInfo: colors.info,
    colorInfoBg: colors.infoBg,
    colorInfoBorder: colors.infoBorder,
    fontFamily: fonts.ui,
    fontFamilyCode: fonts.mono,
    fontSize: 14,
    borderRadius: 8,
    boxShadow: "none",
    boxShadowSecondary: "0 6px 16px rgba(34, 42, 44, 0.12)",
  },
  components: {
    Layout: {
      bodyBg: colors.page,
      siderBg: colors.sidebar,
      headerBg: colors.surface,
      headerColor: colors.ink,
      headerHeight: 56,
      headerPadding: "0 20px",
    },
    Breadcrumb: {
      itemColor: colors.muted,
      linkColor: colors.muted,
      linkHoverColor: colors.ink,
      lastItemColor: colors.ink,
      separatorColor: colors.muted,
      fontSize: 14,
    },
    Button: {
      colorPrimary: colors.primary,
      colorPrimaryHover: colors.primaryHover,
      colorPrimaryActive: colors.primaryHover,
      primaryColor: colors.primaryText,
      primaryShadow: "none",
      defaultShadow: "none",
      dangerShadow: "none",
      fontWeight: 600,
      controlHeight: 36,
      paddingInline: 16,
    },
    Card: { headerFontSize: 15, headerBg: colors.surface, colorBgContainer: colors.surface },
    Segmented: {
      itemSelectedBg: colors.surface,
      itemSelectedColor: colors.ink,
      trackBg: colors.codeBg,
      itemColor: colors.muted,
      itemHoverColor: colors.ink,
    },
    Select: { optionSelectedBg: colors.tint, optionSelectedColor: colors.tintText, optionActiveBg: colors.subtle },
    Table: {
      headerBg: colors.subtle,
      headerColor: colors.muted,
      rowHoverBg: colors.subtle,
      borderColor: colors.line,
    },
    Collapse: { headerBg: colors.surface, contentBg: colors.surface },
    Skeleton: { gradientFromColor: colors.skeleton, gradientToColor: colors.skeletonShine },
    Tooltip: { colorBgSpotlight: colors.ink, colorTextLightSolid: colors.surface },
  },
};
