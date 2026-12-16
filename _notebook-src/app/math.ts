import { Extension } from "@tiptap/core";
import type { Node as DocumentNode } from "@tiptap/pm/model";
import { Plugin, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import katex from "katex";
import "katex/dist/katex.css";

type Formula = { from: number; to: number; source: string; display: boolean };

const pattern = /(?<!\\)(?:\$\$(?:\\\$|[^$\u0000])+?\$\$|\\\[[^\u0000]+?\\\]|\\\([^\u0000]+?\\\)|\$(?!\$)(?:\\\$|[^$\u0000])+?\$)/g;

// Build a view of a text block with the same offsets as ProseMirror, including
// soft line breaks and emphasis. Links, inline code and embedded objects are boundaries.
function formulas(doc: DocumentNode) {
  const result: Formula[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    // Imported Markdown tables are stored as preformatted blocks. Keep literal
    // code alone, while allowing math in their table cells.
    if (node.type.spec.code && !/^\|.*\|\n\|(?:\s*:?-{3,}:?\s*\|){2,}[ \t]*\n/.test(node.textContent))
      return false;
    let text = "";
    node.forEach(child => {
      if (child.type.name === "hardBreak") text += "\n";
      else if (child.isText && !child.marks.some(mark => mark.type.spec.code || mark.type.name === "link"))
        text += child.text;
      else text += "\0".repeat(child.nodeSize);
    });
    for (const match of text.matchAll(pattern)) {
      const source = match[0];
      const block = source.startsWith("$$") || source.startsWith("\\[");
      if (!block && source.startsWith("$") &&
          (/^\$[\s\d]+(?:원|USD)/.test(source) || /^\$[\d.,]+\s+[^\\_^{}]+/.test(source))) continue;
      const from = pos + 1 + match.index!;
      const display = block || source === text.trim() || source.includes("\n");
      result.push({ from, to: from + source.length, source, display });
    }
    return false;
  });
  return result;
}

function render({ source, display }: Formula) {
  const dom = document.createElement("span");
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
  return dom;
}

// Decorations are never part of a saved document. Moving the caret into a
// formula exposes only its original text, so normal editing and undo work.
function decorate(state: EditorState, items: Formula[], editing: boolean, focused: boolean) {
  const { from: start, to: end } = state.selection;
  const decorations: Decoration[] = [];
  for (const item of items) {
    const { from, to, source, display } = item;
    if (editing && focused && start > from && end < to) {
      decorations.push(Decoration.inline(from, to, { class: "formulaEditing" }));
      continue;
    }
    decorations.push(Decoration.inline(from, to, { class: "formulaHidden", "aria-hidden": "true" }));
    decorations.push(Decoration.widget(from, (view, getPos) => {
      const dom = render(item);
      if (editing) {
        dom.title = "수식 수정";
        dom.addEventListener("mousedown", event => event.preventDefault());
        dom.addEventListener("click", event => {
          event.preventDefault();
          const offset = getPos();
          if (offset === undefined) return;
          const width = source.startsWith("$$") || source.startsWith("\\") ? 2 : 1;
          view.focus();
          view.dispatch(view.state.tr.setSelection(TextSelection.create(
            view.state.doc, offset + width, offset + source.length - width,
          )).setMeta("addToHistory", false));
        });
      }
      return dom;
    }, { key: JSON.stringify([source, display, editing]), side: -1, marks: [], ignoreSelection: true }));
  }
  return DecorationSet.create(state.doc, decorations);
}

export const MathPreview = Extension.create({
  name: "mathPreview",
  addProseMirrorPlugins() {
    const editing = this.editor.isEditable;
    return [new Plugin<{ items: Formula[]; decorations: DecorationSet }>({
      state: {
        init: (_, state) => {
          const items = formulas(state.doc);
          return { items, decorations: decorate(state, items, editing, false) };
        },
        apply: (tr, prev, _old, state) => {
          if (!tr.docChanged && !tr.selectionSet && !tr.getMeta("focus") && !tr.getMeta("blur")) return prev;
          const items = tr.docChanged ? formulas(state.doc) : prev.items;
          return { items, decorations: decorate(state, items, editing, this.editor.isFocused) };
        },
      },
      props: {
        decorations(state) { return this.getState(state)?.decorations; },
        handleKeyDown(view, event) {
          if (!editing || event.key !== "Escape" || event.isComposing) return false;
          const { state } = view;
          const item = this.getState(state)?.items.find(({ from, to }) =>
            state.selection.from > from && state.selection.to < to);
          if (!item) return false;
          view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, item.to)));
          return true;
        },
      },
    })];
  },
});
