// The only place colours are defined. Palette "Slate & Lime": a dark slate chat list, lime for
// the main actions (New chat, Send), a deep olive accent for focus rings and links, and a
// light page so the transcript stays easy to read. Light mode only, by design.
// Components read these values through antd tokens, the --ct-* CSS variables or `colors`.

const lime = "#B7E35A";
const slate = "#1F252B";

export const colors = {
  page: "#F7F8F6",
  surface: "#FFFFFF",
  subtle: "#F0F2EE",
  line: "#E3E6E1",
  ink: "#1C2126",
  muted: "#5D666E",

  primary: lime,
  primaryHover: "#A6D646",
  primaryText: "#1F2A07",

  // Focus rings, links and the "thinking" dots. Deep enough for text on white and on the page.
  accent: "#4E7A12",

  userBg: "#EAF6D3",
  userText: "#1F2A07",
  tutorBg: "#FFFFFF",
  tutorBorder: "#E3E6E1",

  codeBg: slate,
  codeText: "#E4EAEF",
  codeMuted: "#AEB9C3",
  codeLine: "#323B44",
  inlineCodeBg: "#EEF1EC",
  inlineCodeText: "#1C2126",

  sidebar: slate,
  sidebarHover: "#283038",
  sidebarLine: "#2C343C",
  sidebarText: "#C9D1D8",
  sidebarMuted: "#8A96A1",
  sidebarActive: "#2E3740",
  sidebarActiveText: "#FFFFFF",
  sidebarBrand: "#FFFFFF",
  sidebarFocus: lime,
  sidebarNote: "#E3C27A",
  skeleton: "#ECEFEA",

  error: "#9B1C1C",
  errorBg: "#FDE8E8",
  errorBorder: "#F3B8B8",
  info: "#1D4B8F",
  infoBg: "#EAF1FB",
  infoBorder: "#C6D8F2",
  success: "#2F5A0A",
  successBg: "#E6F4D2",
  successBorder: "#C3E39A",
  warning: "#7A4B00",
  warningBg: "#FFF3D6",
  warningBorder: "#F0D595",
};

// Tags and pills: solid backgrounds with dark text, every pair at least 4.5:1
// (npm run check:contrast). "saved" marks a chat stored in MongoDB; "notSaved" marks a new chat
// that exists only in this tab until the tutor's first reply.
export const tags = {
  tutor: { bg: "#DDF1B8", text: "#2F4A08" },
  saved: { bg: colors.successBg, text: colors.success },
  notSaved: { bg: colors.warningBg, text: colors.warning },
  notSent: { bg: colors.errorBg, text: colors.error },
  status: { bg: colors.subtle, text: colors.ink },
};

export const fonts = {
  ui: '"Figtree", system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
};

// CSS custom properties for the rules that live in styles.css (focus rings, hovers, code).
export function cssVariables() {
  return {
    "--ct-focus": colors.accent,
    "--ct-side-focus": colors.sidebarFocus,
    "--ct-side-hover": colors.sidebarHover,
    "--ct-subtle": colors.subtle,
    "--ct-line": colors.line,
    "--ct-accent": colors.accent,
    "--ct-inline-code-bg": colors.inlineCodeBg,
    "--ct-inline-code-text": colors.inlineCodeText,
    "--ct-font-mono": fonts.mono,
  };
}

export const antdTheme = {
  token: {
    colorPrimary: colors.accent,
    colorLink: colors.accent,
    colorLinkHover: colors.ink,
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
    colorError: colors.error,
    colorErrorBg: colors.errorBg,
    colorErrorBorder: colors.errorBorder,
    colorInfo: colors.info,
    colorInfoBg: colors.infoBg,
    colorInfoBorder: colors.infoBorder,
    colorSuccess: colors.success,
    colorSuccessBg: colors.successBg,
    colorSuccessBorder: colors.successBorder,
    colorWarning: colors.warning,
    colorWarningBg: colors.warningBg,
    colorWarningBorder: colors.warningBorder,
    fontFamily: fonts.ui,
    fontFamilyCode: fonts.mono,
    fontSize: 14,
    borderRadius: 10,
    boxShadow: "none",
    boxShadowSecondary: "0 6px 16px rgba(0, 0, 0, 0.12)",
  },
  components: {
    Button: {
      colorPrimary: colors.primary,
      colorPrimaryHover: colors.primaryHover,
      colorPrimaryActive: colors.primaryHover,
      primaryColor: colors.primaryText,
      primaryShadow: "none",
      defaultShadow: "none",
      dangerShadow: "none",
      fontWeight: 700,
    },
    Input: { activeShadow: "none" },
    Tooltip: { colorBgSpotlight: colors.ink, colorTextLightSolid: colors.surface },
    Drawer: { colorBgElevated: colors.surface },
    Dropdown: { controlItemBgHover: colors.subtle },
    Skeleton: { gradientFromColor: colors.skeleton },
  },
};

// The chat list is dark, so its controls (the New chat pill keeps lime) get a dark base.
export function sidebarTheme(algorithms) {
  return {
    algorithm: algorithms.darkAlgorithm,
    token: { colorPrimary: colors.sidebarFocus, fontFamily: fonts.ui, borderRadius: 10, colorText: colors.sidebarText },
    components: {
      Button: {
        colorPrimary: colors.primary,
        colorPrimaryHover: colors.primaryHover,
        colorPrimaryActive: colors.primaryHover,
        primaryColor: colors.primaryText,
        primaryShadow: "none",
        fontWeight: 700,
        colorText: colors.sidebarText,
        textHoverBg: colors.sidebarHover,
      },
      Skeleton: { gradientFromColor: colors.sidebarHover },
    },
  };
}

// Light islands inside the dark chat list (the list's error notice). Button text is reset here
// because nested providers inherit the sidebar's light-on-dark button colours.
export function sidebarNoticeTheme(algorithms) {
  return {
    ...antdTheme,
    algorithm: algorithms.defaultAlgorithm,
    components: { ...antdTheme.components, Button: { ...antdTheme.components.Button, colorText: colors.ink, textHoverBg: colors.subtle } },
  };
}
