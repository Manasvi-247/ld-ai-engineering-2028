import React from "react";
import { createRoot } from "react-dom/client";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "dayjs/locale/en-gb";
import App from "./App.jsx";
import { ThemeModeProvider } from "./themeMode.jsx";
import "./styles.css";

dayjs.extend(relativeTime);
dayjs.locale("en-gb");

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeModeProvider>
      <App />
    </ThemeModeProvider>
  </React.StrictMode>,
);
