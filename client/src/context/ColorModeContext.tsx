"use client";
import { createContext, useContext, useState, useEffect, useMemo, type ReactNode } from "react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import {
  INK,
  INK_SOFT,
  KINARI,
  KINARI_TEXT,
  KINARI_TEXT_SOFT,
  MINCHO,
  RULE,
  RULE_DARK,
  SUMI,
  SUMI_PAPER,
  SUMI_TEXTURE,
  VERMILION,
  VERMILION_LIGHT,
  WASHI,
  WASHI_TEXTURE,
} from "@/lib/washi";

interface ColorModeContextType {
  mode: "light" | "dark";
  toggleColorMode: () => void;
}

const ColorModeContext = createContext<ColorModeContextType>({
  mode: "light",
  toggleColorMode: () => {},
});

export function ColorModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = localStorage.getItem("colorMode") as "light" | "dark" | null;
    if (saved === "light" || saved === "dark") setMode(saved);
  }, []);

  const toggleColorMode = () => {
    setMode((prev) => {
      const next = prev === "light" ? "dark" : "light";
      localStorage.setItem("colorMode", next);
      return next;
    });
  };

  // ライトは和紙と墨、ダークは墨の地に生成りの文字。どちらも朱を差し色にする
  const theme = useMemo(() => {
    const light = mode === "light";
    const text = light ? INK : KINARI_TEXT;
    const textSoft = light ? INK_SOFT : KINARI_TEXT_SOFT;
    const accent = light ? VERMILION : VERMILION_LIGHT;
    const rule = light ? RULE : RULE_DARK;
    return createTheme({
      palette: {
        mode,
        primary: { main: text, contrastText: light ? KINARI : SUMI },
        secondary: { main: accent },
        error: { main: accent },
        text: { primary: text, secondary: textSoft },
        divider: rule,
        background: { default: light ? WASHI : SUMI, paper: light ? KINARI : SUMI_PAPER },
      },
      shape: { borderRadius: 2 },
      typography: {
        fontFamily: MINCHO,
        button: { letterSpacing: "0.12em", fontWeight: 600 },
      },
      components: {
        MuiCssBaseline: {
          styleOverrides: {
            body: { backgroundImage: light ? WASHI_TEXTURE : SUMI_TEXTURE },
          },
        },
        MuiPaper: {
          defaultProps: { elevation: 0 },
          styleOverrides: {
            root: { backgroundImage: "none" },
          },
        },
        MuiCard: {
          defaultProps: { variant: "outlined" },
          styleOverrides: {
            root: {
              borderColor: rule,
              boxShadow: light ? "0 8px 24px rgba(60, 40, 20, 0.06)" : "none",
              transition: "border-color 0.2s",
              "&:hover": { borderColor: accent },
            },
          },
        },
        MuiAppBar: {
          defaultProps: { elevation: 0, color: "transparent" },
          styleOverrides: {
            root: { borderBottom: `1px solid ${rule}`, color: text },
          },
        },
        MuiButton: {
          defaultProps: { disableElevation: true },
          styleOverrides: {
            containedPrimary: {
              "&:hover": { backgroundColor: accent, color: light ? KINARI : SUMI },
            },
          },
        },
        MuiDialog: {
          styleOverrides: {
            paper: { border: `1px solid ${rule}` },
          },
        },
        MuiToggleButton: {
          styleOverrides: {
            root: { borderColor: rule },
          },
        },
      },
    });
  }, [mode]);

  return (
    <ColorModeContext.Provider value={{ mode, toggleColorMode }}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

export function useColorMode() {
  return useContext(ColorModeContext);
}
