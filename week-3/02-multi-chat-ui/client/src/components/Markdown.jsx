import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import CodeBlock from "./CodeBlock.jsx";

function textOf(node) {
  if (!node) return "";
  if (node.type === "text") return node.value;
  return (node.children ?? []).map(textOf).join("");
}

// Fenced code arrives as <pre><code class="language-x">; render it as a CodeBlock instead.
function Pre({ node }) {
  const codeNode = node?.children?.find((child) => child.tagName === "code");
  const className = codeNode?.properties?.className?.find((name) => String(name).startsWith("language-"));
  const language = className ? String(className).slice("language-".length) : "";
  return <CodeBlock code={textOf(codeNode).replace(/\n$/, "")} language={language} />;
}

function Link({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
}

function Table({ children }) {
  return (
    <div className="md-table" tabIndex={0}>
      <table>{children}</table>
    </div>
  );
}

const COMPONENTS = { pre: Pre, a: Link, table: Table };

// Tutor replies are Markdown. Raw HTML in a reply is dropped, never rendered.
export default function Markdown({ text }) {
  return (
    <div className="markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
