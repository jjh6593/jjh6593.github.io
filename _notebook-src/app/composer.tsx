"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold, Braces, CheckSquare, Code2, Heading2, Heading3, ImagePlus, Italic, Link2,
  List, ListOrdered, Minus, Pilcrow, Quote, Redo2, Undo2, FilePlus2, Underline,
  type LucideIcon,
} from "lucide-react";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import { uploadData } from "@/lib/github";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import Image from "@tiptap/extension-image";
import { MathPreview } from "./math";

type Props = {
  id: string;
  body: JSONContent;
  editable: boolean;
  onChange: (doc: JSONContent) => void;
  onChild: () => void;
  flush: () => Promise<boolean>;
  notify: (message: string) => void;
};

const blocks: [string, string, LucideIcon][] = [
  ["paragraph", "본문", Pilcrow],
  ["h2", "큰 제목", Heading2],
  ["h3", "작은 제목", Heading3],
  ["bulletList", "글머리 기호", List],
  ["orderedList", "번호 목록", ListOrdered],
  ["taskList", "체크리스트", CheckSquare],
  ["blockquote", "인용", Quote],
  ["codeBlock", "코드 블록", Braces],
  ["horizontalRule", "구분선", Minus],
  ["image", "이미지", ImagePlus],
  ["page", "하위 페이지", FilePlus2],
];
const styles: typeof blocks = [
  ["bold", "굵게", Bold], ["italic", "기울임", Italic], ["underline", "밑줄", Underline],
  ["code", "인라인 코드", Code2], ["link", "링크", Link2],
];
const commands: typeof blocks = [
  ...blocks.slice(1, 3), ...styles, ...blocks.slice(3, 10),
  ["undo", "실행 취소", Undo2], ["redo", "다시 실행", Redo2],
];

function Toolbar({ editor, execute }: { editor: Editor; execute: (key: string) => void }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => commands.map(([key]) =>
      key === "h2" || key === "h3" ? editor.isActive("heading", { level: Number(key[1]) }) : editor.isActive(key)),
  });
  return <div className="tools" role="toolbar" aria-label="본문 서식">
    {commands.map(([key, label, Icon], index) => (
      <button type="button" key={key} aria-label={label} title={label}
        aria-pressed={active[index]} className={["bold", "bulletList", "blockquote", "undo"].includes(key) ? "spaced" : ""}
        onMouseDown={event => event.preventDefault()} onClick={() => execute(key)}>
        <Icon size={17} />
      </button>
    ))}
  </div>;
}

export default function Composer({ id, body, editable, onChange, onChild, flush, notify }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [popup, setPopup] = useState<{ x: number; y: number; pos: number; up: boolean } | null>(null);
  const [picked, setPicked] = useState(0);
  const [href, setHref] = useState<string | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const action = useRef({ upload: async (_file: File) => {}, child: onChild, notify });
  action.current.child = onChild;
  action.current.notify = notify;

  const editor = useEditor({
    immediatelyRender: false, editable, content: body,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: !editable, defaultProtocol: "https", HTMLAttributes: {
          rel: "noopener noreferrer", target: "_blank",
        } },
      }),
      TaskList, TaskItem.configure({ nested: true }),
      Image.configure({ allowBase64: true }),
      MathPreview,
      Placeholder.configure({ placeholder: "본문을 입력하거나 / 를 눌러 블록을 추가하세요." }),
    ],
    editorProps: {
      attributes: { class: "prose", "aria-label": "본문", spellcheck: "false" },
      handlePaste(_view, event) {
        const file = event.clipboardData?.files[0];
        if (!editable || !file?.type.startsWith("image/")) return false;
        void action.current.upload(file);
        return true;
      },
      handleDrop(_view, event) {
        const file = event.dataTransfer?.files[0];
        if (!editable || !file?.type.startsWith("image/")) return false;
        event.preventDefault();
        void action.current.upload(file);
        return true;
      },
    },
    onUpdate({ editor, transaction }) {
      // Focusing a formula can trigger a trailing paragraph in the editor.
      // A selection-only action must not write a new revision.
      if (!editable || !transaction.docChanged) return;
      onChange(editor.getJSON());
      const { $from, empty } = editor.state.selection;
      if (!empty || $from.parent.type.name !== "paragraph" || $from.parent.textContent !== "/") {
        setPopup(null);
        return;
      }
      const rect = editor.view.coordsAtPos($from.pos);
      setPicked(0);
      setPopup({ x: Math.max(8, Math.min(window.innerWidth - 236, rect.left)),
        y: rect.bottom + 6, pos: $from.pos, up: window.innerHeight - rect.bottom < 325 && rect.top > 350 });
    },
    onSelectionUpdate({ editor }) {
      setPopup(prev => prev && editor.state.selection.from === prev.pos ? prev : null);
    },
  }, [id, editable]);

  action.current.upload = async file => {
    if (!editor || !editable) return;
    if (file.size > 8 * 1024 * 1024) return action.current.notify("8MB 이하의 이미지를 선택하세요.");
    setUploading(true);
    try {
      const src = await uploadData(file);
      if (!editor.isDestroyed) editor.chain().focus().setImage({ src, alt: "첨부 이미지" }).run();
    } catch (error) {
      action.current.notify(error instanceof Error && /[가-힣]/.test(error.message) ? error.message : "이미지를 업로드할 수 없습니다.");
    } finally { setUploading(false); }
  };

  function execute(key: string) {
    if (!editor) return;
    if (popup) {
      const { pos } = popup;
      setPopup(null);
      if (editor.state.doc.textBetween(pos - 1, pos) === "/") {
        editor.chain().focus().deleteRange({ from: pos - 1, to: pos }).run();
      }
    }
    const chain = editor.chain().focus();
    switch (key) {
      case "paragraph": chain.setParagraph().run(); break;
      case "h2": chain.toggleHeading({ level: 2 }).run(); break;
      case "h3": chain.toggleHeading({ level: 3 }).run(); break;
      case "bold": chain.toggleBold().run(); break;
      case "italic": chain.toggleItalic().run(); break;
      case "underline": chain.toggleUnderline().run(); break;
      case "code": chain.toggleCode().run(); break;
      case "link": setHref(editor.getAttributes("link").href ?? ""); break;
      case "bulletList": chain.toggleBulletList().run(); break;
      case "orderedList": chain.toggleOrderedList().run(); break;
      case "taskList": chain.toggleTaskList().run(); break;
      case "blockquote": chain.toggleBlockquote().run(); break;
      case "codeBlock": chain.toggleCodeBlock().run(); break;
      case "horizontalRule": chain.setHorizontalRule().run(); break;
      case "image": input.current?.click(); break;
      case "page": action.current.child(); break;
      case "undo": chain.undo().run(); break;
      case "redo": chain.redo().run(); break;
    }
  }
  useEffect(() => {
    if (!popup) return;
    const close = () => setPopup(null);
    const keydown = (event: KeyboardEvent) => {
      if (event.isComposing || !["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") close();
      else if (event.key === "Enter") execute(blocks[picked][0]);
      else setPicked(prev => (prev + (event.key === "ArrowDown" ? 1 : -1) + blocks.length) % blocks.length);
    };
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", close);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [popup, picked, editor]);
  useEffect(() => {
    menu.current?.children[picked]?.scrollIntoView({ block: "nearest" });
  }, [picked]);

  function applyLink() {
    if (!editor || href === null) return;
    let url = href.trim();
    if (url && !/^(https?:\/\/|mailto:|\/|#)/i.test(url)) url = "https://" + url;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!url) chain.unsetLink().run();
    else if (editor.state.selection.empty && !editor.isActive("link")) {
      chain.insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
    } else chain.setLink({ href: url }).run();
    setHref(null);
  }
  return <div className={"composer" + (editable ? " writing" : "")}>
    {editor && editable && <Toolbar editor={editor} execute={execute} />}
    {editable && <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        if (file) void action.current.upload(file);
        event.currentTarget.value = "";
      }} />}
    {href !== null && <form className="linkForm" onSubmit={event => { event.preventDefault(); applyLink(); }}>
      <input autoFocus placeholder="https://…" aria-label="링크 주소" value={href}
        onKeyDown={e => { if (e.key === "Escape") setHref(null); }} onChange={event => setHref(event.target.value)} />
      <button type="button" onClick={() => setHref(null)}>취소</button>
      <button className="primary" type="submit">{href.trim() ? "적용" : "링크 해제"}</button>
    </form>}
    {uploading && <p role="status" className="imageStatus">이미지를 올리는 중…</p>}
    <EditorContent editor={editor} />
    {popup && <div ref={menu} className="floating slash" style={{ left: popup.x, top: popup.y,
      transform: popup.up ? "translateY(calc(-100% - 46px))" : undefined }}>
      {blocks.map(([key, name, Icon], index) => <button key={key} className={picked === index ? "selected" : ""}
        onMouseDown={e => e.preventDefault()} onClick={() => execute(key)}>
        <Icon size={17}/>{name}
      </button>)}
    </div>}
  </div>;
}
