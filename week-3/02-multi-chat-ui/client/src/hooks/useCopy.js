import { useEffect, useRef, useState } from "react";
import { App } from "antd";

// Copies text and flips a short "Copied" state; reports a clipboard failure instead of hiding it.
export function useCopy(resetMs = 1600) {
  const { message } = App.useApp();
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), resetMs);
    } catch {
      message.error("Couldn't copy. Select the text and copy it manually.");
    }
  }

  return [copied, copy];
}
