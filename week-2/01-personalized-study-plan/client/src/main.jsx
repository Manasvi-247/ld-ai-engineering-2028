import React from "react";
import { createRoot } from "react-dom/client";
import { App as AntApp, ConfigProvider } from "antd";
import enGB from "antd/locale/en_GB";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import "dayjs/locale/en-gb";
import App from "./App.jsx";
import { antdTheme } from "./theme.js";
import "./styles.css";

dayjs.extend(utc);
dayjs.locale("en-gb");

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ConfigProvider theme={antdTheme} locale={enGB}>
      <AntApp>
        <App />
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);
