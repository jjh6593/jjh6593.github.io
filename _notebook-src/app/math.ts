import { Node, type JSONContent } from "@tiptap/core";
import katex from "katex";
import "katex/dist/katex.css";

// Only the read view gets math nodes. Saved text, search and the editor retain the LaTeX.
export const Formula = Node.create({
  name: "formulaPreview",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() { return { source: { default: "" }, display: { default: false } }; },
  renderHTML({ node }) { return ["span", node.attrs.source]; },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("span");
      const { source, display } = node.attrs;
      dom.className = display ? "formula formulaBlock" : "formula";
      const width = source.startsWith("$$") || source.startsWith("\\") ? 2 : 1;
      try {
        katex.render(source.slice(width, -width).trim(), dom, {
          displayMode: display, trust: false, strict: "ignore", throwOnError: true,
          maxExpand: 500, maxSize: 20,
        });
      } catch {
        dom.textContent = source;
        dom.classList.add("formulaSource");
      }
      return { dom };
    };
  },
});

const mathPattern = /(?<!\\)(?:\$\$[^$]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?![\s\d]+(?:원|USD))[^$]+?\$)/g;

function splitMath(node: JSONContent): JSONContent[] {
  if (node.type !== "text" || !node.text || node.marks?.some(m => m.type === "code" || m.type === "link"))
    return [node];
  const parts: JSONContent[] = [];
  const text = node.text;
  let previous = 0;
  for (const match of text.matchAll(mathPattern)) {
    const source = match[0];
    if (source.startsWith("$") && !source.startsWith("$$") &&
      /^\$[\d.,]+[\s]+[^\\_^{}]+/.test(source)) continue;
    const display = source.startsWith("$$") || source.startsWith("\\[") ||
      text.trim() === source || source.includes("\n");
    if (match.index! > previous) parts.push({ ...node, text: text.slice(previous, match.index!) });
    parts.push({ type: "formulaPreview", attrs: { source, display } });
    previous = match.index! + source.length;
  }
  if (!parts.length) return [node];
  if (previous < text.length) parts.push({ ...node, text: text.slice(previous) });
  return parts;
}

export function mathPreview(body: JSONContent): JSONContent {
  if (!body.content || body.type === "codeBlock") return body;
  if (body.type === "paragraph" || body.type === "heading")
    return { ...body, content: body.content.flatMap(splitMath) };
  return { ...body, content: body.content.map(mathPreview) };
}
