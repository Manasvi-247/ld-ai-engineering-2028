import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { App as AntApp, ConfigProvider, theme as antdAlgorithms } from "antd";
import enGB from "antd/locale/en_GB";
import { antdTheme, cssVariables, tagsFor, tokensFor } from "./theme.js";
import { readStored, writeStored } from "./utils/storage.js";

const STORAGE_KEY = "ip-theme-mode";
const DARK_QUERY = "(prefers-color-scheme: dark)";

const ThemeContext = createContext(null);

function systemMode() {
  return window.matchMedia?.(DARK_QUERY).matches ? "dark" : "light";
}

function storedPreference() {
  const value = readStored(STORAGE_KEY);
  return value === "light" || value === "dark" ? value : "system";
}

// Follows the OS until the user picks light or dark; "system" clears the stored choice.
export function ThemeModeProvider({ children }) {
  const [preference, setPreference] = useState(storedPreference);
  const [system, setSystem] = useState(systemMode);
  const mode = preference === "system" ? system : preference;

  useEffect(() => {
    const query = window.matchMedia?.(DARK_QUERY);
    if (!query) return undefined;
    const onChange = () => setSystem(query.matches ? "dark" : "light");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // Layout effect: the page background switches before the first paint, so no flash.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.colorScheme = mode;
    root.dataset.theme = mode;
    Object.entries(cssVariables(mode)).forEach(([name, value]) => root.style.setProperty(name, value));
    document.body.style.background = tokensFor(mode).page;
    document.body.style.color = tokensFor(mode).ink;
  }, [mode]);

  const value = useMemo(
    () => ({
      mode,
      preference,
      colors: tokensFor(mode),
      tags: tagsFor(mode),
      setPreference: (next) => {
        setPreference(next);
        writeStored(STORAGE_KEY, next === "system" ? null : next);
      },
    }),
    [mode, preference],
  );

  const config = useMemo(() => antdTheme(mode, antdAlgorithms), [mode]);

  return (
    <ThemeContext.Provider value={value}>
      <ConfigProvider theme={config} locale={enGB}>
        <AntApp>{children}</AntApp>
      </ConfigProvider>
    </ThemeContext.Provider>
  );
}

export function useThemeMode() {
  return useContext(ThemeContext);
}

export function useColors() {
  return useContext(ThemeContext).colors;
}

export function useTags() {
  return useContext(ThemeContext).tags;
}
