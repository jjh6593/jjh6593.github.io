import type { JSONContent } from "@tiptap/react";

export const iconNames = [
  "paper", "agent", "terminal", "project", "note", "network",
  "book", "code", "flask", "ideas", "folder", "list",
] as const;
export type IconName = (typeof iconNames)[number];

export interface PageItem {
  id: string;
  parent: string | null;
  icon: IconName;
  favorite: boolean;
  published: boolean;
  trashed: boolean;
}
export interface Note {
  title: string;
  keywords?: string[];
  body: JSONContent;
  modified: number;
  version: number;
}
export interface Notebook {
  tree: PageItem[];
  version: number;
  docs: Record<string, Note>;
  editable: boolean;
  signedIn: boolean;
}
export const emptyBody: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
export const maxDepth = 24;

export function pageTitle(page?: Note) {
  return page?.title.trim() || "제목 없음";
}

export function plainText(body: JSONContent): string {
  if (body.text) return body.text;
  if (!body.content) return "";
  const inline = ["paragraph", "heading", "codeBlock"].includes(body.type || "");
  return body.content.map(plainText).join(inline ? "" : " ");
}

export function pathTo(tree: PageItem[], id: string | null) {
  const path: PageItem[] = [];
  while (id) {
    const item = tree.find(page => page.id === id);
    if (!item || path.includes(item)) break;
    path.unshift(item);
    id = item.parent;
  }
  return path;
}

export function visibleTree(tree: PageItem[], publicOnly = false) {
  const grouped = new Map<string | null, PageItem[]>();
  for (const page of tree) {
    if (page.trashed || (publicOnly && !page.published)) continue;
    if (!grouped.has(page.parent)) grouped.set(page.parent, []);
    grouped.get(page.parent)!.push(page);
  }
  const result: PageItem[] = [];
  function visit(id: string | null) {
    for (const child of grouped.get(id) ?? []) {
      result.push(child);
      visit(child.id);
    }
  }
  visit(null);
  return result;
}

export type Placement = "before" | "after" | "inside";

export function movePage(tree: PageItem[], id: string, target: string | null, placement: Placement) {
  const source = tree.find(page => page.id === id);
  const destination = tree.find(page => page.id === target);
  if (!source || source.trashed || destination?.trashed || (target && !destination)) return tree;
  if (pathTo(tree, target).includes(source)) return tree;
  const parent = placement === "inside" ? target : destination?.parent ?? null;
  const updated = tree.filter(page => page.id !== id);
  const insert = placement === "inside" ? updated.length :
    updated.findIndex(page => page.id === target) + (placement === "after" ? 1 : 0);
  updated.splice(insert, 0, { ...source, parent });
  if (updated.some(page => pathTo(updated, page.id).length > maxDepth)) return tree;
  return updated;
}

export function publicUrl(id: string) {
  return id === "home" ? "/" : "/?p=" + encodeURIComponent(id);
}

export function editUrl(id: string) {
  return id === "home" ? "/edit/" : "/edit/?p=" + encodeURIComponent(id);
}
export function noteUrl(id: string) {
  return location.pathname.startsWith("/edit") ? editUrl(id) : publicUrl(id);
}
export function formatDate(ts: number) {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Seoul",
  }).format(ts);
}
