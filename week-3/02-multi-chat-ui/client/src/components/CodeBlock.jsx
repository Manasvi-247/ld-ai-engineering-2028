import { Button } from "antd";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { useCopy } from "../hooks/useCopy.js";
import { colors } from "../theme.js";

// A fenced code block from a tutor reply: dark slate panel, language label and a Copy button.
export default function CodeBlock({ code, language }) {
  const [copied, copy] = useCopy();
  return (
    <div className="code-block" style={{ background: colors.codeBg, color: colors.codeText }}>
      <div className="code-bar" style={{ color: colors.codeMuted, borderColor: colors.codeLine }}>
        <span className="code-lang">{language || "code"}</span>
        <Button
          type="text"
          size="small"
          className="code-copy"
          style={{ color: colors.codeMuted }}
          icon={copied ? <CheckIcon size={14} aria-hidden /> : <CopyIcon size={14} aria-hidden />}
          onClick={() => copy(code)}
          aria-label={copied ? "Code copied" : language ? `Copy ${language} code` : "Copy code"}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre tabIndex={0} aria-label={`${language || "Code"} example`}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
