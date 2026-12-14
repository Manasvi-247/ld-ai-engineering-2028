import { useLayoutEffect } from "react";
import { App as AntApp, ConfigProvider } from "antd";
import ChatPage from "./pages/ChatPage.jsx";
import { antdTheme, colors, cssVariables } from "./theme.js";

export default function App() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const [name, value] of Object.entries(cssVariables())) root.style.setProperty(name, value);
    document.body.style.background = colors.page;
    document.body.style.color = colors.ink;
  }, []);

  return (
    <ConfigProvider theme={antdTheme}>
      <AntApp>
        <ChatPage />
      </AntApp>
    </ConfigProvider>
  );
}
