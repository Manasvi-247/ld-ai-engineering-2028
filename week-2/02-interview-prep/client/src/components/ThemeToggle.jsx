import { Segmented, Tooltip } from "antd";
import { DesktopIcon, MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useThemeMode } from "../themeMode.jsx";

const OPTIONS = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "system", label: "Match system", Icon: DesktopIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
];

// Light / system / dark. "System" follows the OS and is the default until the user picks.
export default function ThemeToggle() {
  const { preference, setPreference } = useThemeMode();
  return (
    <Segmented
      size="small"
      value={preference}
      onChange={setPreference}
      aria-label="Colour theme"
      options={OPTIONS.map(({ value, label, Icon }) => ({
        value,
        label: (
          <Tooltip title={`${label} theme`}>
            <span className="theme-option">
              <Icon size={15} weight="bold" aria-hidden />
              <span className="visually-hidden">{label} theme</span>
            </span>
          </Tooltip>
        ),
      }))}
    />
  );
}
