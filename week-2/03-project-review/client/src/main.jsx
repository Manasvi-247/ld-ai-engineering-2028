import React from "react";
import { createRoot } from "react-dom/client";
import { App as AntApp, ConfigProvider } from "antd";
import enGB from "antd/locale/en_GB";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "dayjs/locale/en-gb";
import App from "./App.jsx";
import { antdTheme, colors, cssVariables } from "./theme.js";
import "./styles.css";

dayjs.extend(relativeTime);
dayjs.locale("en-gb");

// styles.css holds layout only; its few colours come from these variables so theme.js stays
// the single source of colour.
const root = document.documentElement;
Object.entries(cssVariables).forEach(([name, value]) => root.style.setProperty(name, value));
document.body.style.background = colors.page;
document.body.style.color = colors.ink;

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ConfigProvider theme={antdTheme} locale={enGB}>
      <AntApp>
        <App />
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);
