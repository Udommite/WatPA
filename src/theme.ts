import { createTheme, alpha } from "@mui/material/styles";

// Material Design 3 look on top of MUI: one gold accent, one red error colour,
// tonal surfaces (no borders/shadows for resting surfaces), pill buttons, 28px dialogs,
// 8/12% state layers, Noto Sans Thai.
const c = {
  primary: "#8a6208",
  onPrimary: "#ffffff",
  primaryContainer: "#f6e9bb",
  onPrimaryContainer: "#3b2a00",
  error: "#ba1a1a",
  errorContainer: "#ffdad6",
  onErrorContainer: "#410002",
  surface: "#fffdf7",
  surfaceLow: "#f9f4e8",
  surfaceContainer: "#f3eee1",
  surfaceHigh: "#ede8da",
  onSurface: "#1e1b13",
  onSurfaceVariant: "#4c4639",
  outline: "#7e7667",
  outlineVariant: "#d0c5b4",
};
declare module "@mui/material/Button" {
  interface ButtonPropsVariantOverrides {
    tonal: true;
  }
}
const ease = "cubic-bezier(0.2, 0, 0, 1)";
export const theme = createTheme({
  palette: {
    primary: { main: c.primary, contrastText: c.onPrimary, light: c.primaryContainer, dark: c.onPrimaryContainer },
    secondary: { main: c.onPrimaryContainer, light: c.primaryContainer, contrastText: c.onPrimaryContainer },
    error: { main: c.error, light: c.errorContainer, dark: c.onErrorContainer },
    background: { default: c.surface, paper: c.surface },
    text: { primary: c.onSurface, secondary: c.onSurfaceVariant },
    divider: c.outlineVariant,
    action: { hoverOpacity: 0.08, focusOpacity: 0.12, selectedOpacity: 0.12, activatedOpacity: 0.12 },
  },
  shape: { borderRadius: 12 },
  transitions: { easing: { easeInOut: ease, easeOut: ease, easeIn: ease } },
  typography: {
    fontFamily: '"Noto Sans Thai", "Noto Sans", system-ui, sans-serif',
    button: { textTransform: "none", fontWeight: 600, letterSpacing: 0.1 },
    h1: { fontSize: "2rem", fontWeight: 500, lineHeight: 1.3 },
    h2: { fontSize: "1.5rem", fontWeight: 500, lineHeight: 1.3 },
    h3: { fontSize: "1.25rem", fontWeight: 500, lineHeight: 1.35 },
    h4: { fontSize: "1.125rem", fontWeight: 500 },
    subtitle1: { fontWeight: 500 },
  },
  components: {
    MuiCssBaseline: { styleOverrides: { body: { WebkitFontSmoothing: "antialiased" } } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 9999, paddingInline: 24, minHeight: 40 },
        outlined: { borderColor: c.outline },
        text: { paddingInline: 12 },
      },
      variants: [
        {
          props: { variant: "tonal" },
          style: {
            backgroundColor: c.primaryContainer,
            color: c.onPrimaryContainer,
            "&:hover": { backgroundColor: alpha(c.primary, 0.2) },
          },
        },
      ],
    },
    MuiIconButton: { styleOverrides: { root: { color: c.onSurfaceVariant } } },
    MuiTextField: { defaultProps: { variant: "outlined", size: "small", fullWidth: true } },
    MuiOutlinedInput: {
      styleOverrides: {
        // M3 text field: 56px tall, 16px text, 16px side padding (also for size="small")
        input: { fontSize: "1rem", padding: "16.5px 16px", height: "1.4375em", "&.MuiInputBase-inputSizeSmall": { padding: "16.5px 16px" } },
        root: {
          borderRadius: 4,
          "& .MuiOutlinedInput-notchedOutline": { borderColor: c.outline },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: c.onSurface },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: 2, borderColor: c.primary },
        },
      },
    },
    // Required fields are not marked with an asterisk; the browser still enforces them.
    MuiFormLabel: { styleOverrides: { asterisk: { display: "none" } } },
    MuiSelect: { styleOverrides: { select: { "&&": { padding: "16.5px 40px 16.5px 16px", minHeight: "auto" } } } },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          color: c.onSurfaceVariant,
          "&.MuiInputLabel-sizeSmall:not(.MuiInputLabel-shrink)": { transform: "translate(16px, 16px) scale(1)" },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none" },
        outlined: { borderColor: c.outlineVariant },
        elevation1: { backgroundColor: c.surfaceLow, boxShadow: "none" },
        elevation2: { backgroundColor: c.surfaceContainer, boxShadow: "none" },
        elevation3: { backgroundColor: c.surfaceHigh },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundColor: c.surfaceLow, borderRadius: 12 } },
    },
    MuiDialog: {
      defaultProps: { fullWidth: true },
      styleOverrides: {
        paper: { borderRadius: 28, backgroundColor: c.surfaceHigh, boxShadow: "0 4px 8px 3px rgb(0 0 0 / 0.15)" },
      },
    },
    MuiDialogTitle: { styleOverrides: { root: { padding: "24px 24px 16px", fontSize: "1.5rem", fontWeight: 400 } } },
    MuiDialogActions: { styleOverrides: { root: { padding: "16px 24px 24px" } } },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: c.surfaceContainer,
          border: 0,
          "&.MuiDrawer-paperAnchorRight": { borderRadius: "16px 0 0 16px", backgroundColor: c.surfaceHigh },
          "&.MuiDrawer-paperAnchorLeft": { borderRadius: "0 16px 16px 0" },
        },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: "inherit" },
      styleOverrides: { root: { backgroundColor: c.surfaceContainer, color: c.onSurface } },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 9999,
          minHeight: 48,
          "&.Mui-selected": { backgroundColor: c.primaryContainer, color: c.onPrimaryContainer },
          "&.Mui-selected:hover": { backgroundColor: alpha(c.primary, 0.2) },
        },
      },
    },
    MuiListItemIcon: { styleOverrides: { root: { minWidth: 40, color: "inherit" } } },
    MuiListSubheader: {
      styleOverrides: { root: { backgroundColor: "transparent", fontWeight: 600, color: c.onSurfaceVariant, lineHeight: "40px" } },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 8 }, filled: { backgroundColor: c.primaryContainer, color: c.onPrimaryContainer } } },
    MuiTabs: { styleOverrides: { indicator: { height: 3, borderRadius: "3px 3px 0 0" } } },
    MuiTab: { styleOverrides: { root: { textTransform: "none", fontWeight: 600, minHeight: 48 } } },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottomColor: c.outlineVariant },
        head: { fontWeight: 600, color: c.onSurfaceVariant, backgroundColor: "transparent" },
      },
    },
    MuiTableRow: { styleOverrides: { root: { "&:hover": { backgroundColor: alpha(c.primary, 0.08) } } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiSnackbar: { defaultProps: { anchorOrigin: { vertical: "bottom", horizontal: "center" } } },
    MuiLinearProgress: { styleOverrides: { root: { borderRadius: 9999, height: 8, backgroundColor: c.primaryContainer } } },
    MuiCheckbox: { styleOverrides: { root: { color: c.onSurfaceVariant } } },
    MuiRadio: { styleOverrides: { root: { color: c.onSurfaceVariant } } },
  },
});
