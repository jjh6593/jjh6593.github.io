import { visibleTree, type Notebook, type Note, type PageItem } from "./notes";
import type { JSONContent } from "@tiptap/react";

export const owner = "jjh6593";
const ownerId = 101195937;
const repositoryId = 849921242;
export class AccessDenied extends Error {}
export const repo = owner + "/" + owner + ".github.io";
export const branch = "notes-data";
export const tokenPage = "https://github.com/settings/personal-access-tokens/new?name=Jeon+Notes&target_name=jjh6593&contents=write&expires_in=90";
const api = "https://api.github.com";
const path = "/repos/" + repo;
const raw = "https://raw.githubusercontent.com/" + repo + "/" + branch + "/";
const file = "notebook.json";
const text = new TextEncoder();
export type Pages = Pick<Notebook, "tree" | "docs">;
export type Remote = { sha: string; data: Pages };
export const conflict = "다른 기기에서 먼저 저장했습니다. 이 기기의 작성본을 내려받은 뒤 최신 글을 확인하세요.";
const offline = "GitHub에서 글을 가져오지 못했습니다. 네트워크 연결을 확인하세요.";

export function publishable(book: Pages): Pages {
  const tree = visibleTree(book.tree, true).map(p => ({ ...p, favorite: false }));
  return { tree, docs: Object.fromEntries(tree.map(p => [p.id, book.docs[p.id]])) };
}
function validNote(doc: Note) {
  return doc && typeof doc.title === "string" && doc.body?.type === "doc" && Array.isArray(doc.body.content) &&
    (doc.keywords === undefined || (Array.isArray(doc.keywords) && doc.keywords.every(tag => typeof tag === "string")));
}
function parse(bytes: ArrayBuffer): Pages {
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(data?.tree) || !data.tree.every((p: PageItem) =>
    /^[a-z0-9-]+$/.test(p.id) && p.published === true && !p.trashed && validNote(data.docs?.[p.id]))) {
    throw new Error("노트 데이터 형식을 확인해 주세요.");
  }
  return publishable(data);
}
function join(bytes: Uint8Array, prefix: string) {
  const head = text.encode(prefix);
  const buf = new Uint8Array(bytes.length + head.length);
  buf.set(head); buf.set(bytes, head.length);
  return buf;
}
async function digest(bytes: Uint8Array<ArrayBuffer>, algorithm = "SHA-256") {
  const value = await crypto.subtle.digest(algorithm, bytes);
  return Array.from(new Uint8Array(value), b => b.toString(16).padStart(2, "0")).join("");
}
async function decode(bytes: ArrayBuffer): Promise<Remote> {
  const sha = await digest(join(new Uint8Array(bytes), "blob " + bytes.byteLength + "\0"), "SHA-1");
  return { sha, data: parse(bytes) };
}
function bytes64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 16384) s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
}
export function uploadData(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type) || file.size > 8388608) {
    throw new Error("8MB 이하의 PNG, JPEG, GIF, WebP 이미지를 선택하세요.");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("이미지를 읽을 수 없습니다."));
    reader.readAsDataURL(file);
  });
}
async function request(url: string, token: string, method = "GET", body?: object, accept = "application/vnd.github+json") {
  const response = await fetch(api + url, {
    method, cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    headers: { Accept: accept, ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(45000),
  });
  if (response.status === 409) throw new Error(conflict);
  if (token && response.status === 401) throw new AccessDenied("토큰이 만료되었거나 유효하지 않습니다. GitHub에서 토큰을 확인하세요.");
  if (response.status === 403 || response.status === 429) {
    if (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after") || response.status === 429)
      throw new Error("GitHub 요청 한도에 도달했습니다. 잠시 후 다시 시도하세요.");
    throw new AccessDenied("이 저장소의 Contents 쓰기 권한을 확인하세요.");
  }
  if (token && response.status === 404) throw new AccessDenied("토큰이 블로그 저장소에 접근할 수 없습니다. 저장소 선택과 권한을 확인하세요.");
  if (!response.ok) throw new Error(method === "GET" ? offline : "GitHub에 반영되지 않았습니다. 저장소 권한과 최신 버전을 확인하세요.");
  return response;
}
export async function current(token: string) {
  const res = await request(path + "/contents/" + file + "?ref=" + branch + "&t=" + Date.now(), token, "GET", undefined, "application/vnd.github.raw+json");
  return decode(await res.arrayBuffer());
}
export async function publicNotes(direct = false): Promise<Remote> {
  if (direct) {
    try { return await current(""); } catch { /* The public raw endpoint has a separate quota. */ }
  }
  try {
    const response = await fetch(raw + file + "?v=" + Date.now(), {
      cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(offline);
    return await decode(await response.arrayBuffer());
  } catch { throw new Error(offline); }
}
export async function verify(token: string) {
  if (!/^github_pat_[A-Za-z0-9_]+$/.test(token)) throw new Error("이 저장소만 선택한 Fine-grained 토큰을 입력하세요.");
  const profile = await (await request("/user", token)).json();
  if (profile.id !== ownerId || profile.login?.toLowerCase() !== owner)
    throw new AccessDenied("이 블로그의 소유자 계정으로만 로그인할 수 있습니다.");
  const info = await (await request(path, token)).json();
  if (info.id !== repositoryId || info.owner?.id !== ownerId || info.permissions?.push !== true || info.full_name?.toLowerCase() !== repo)
    throw new AccessDenied("jjh6593.github.io 저장소를 선택하고 Contents 권한을 확인하세요.");
  return current(token);
}
async function put(filename: string, content: string, token: string, sha?: string) {
  const res = await request(path + "/contents/" + filename, token, "PUT", {
    branch, sha, content, message: sha ? "연구·개발 노트 수정" : "공개 글 이미지 추가",
  });
  return (await res.json()).content.sha as string;
}
const sent = new Map<string, string>();
function images(node: JSONContent, result: Set<string>) {
  if (node.type === "image" && typeof node.attrs?.src === "string" && node.attrs.src.startsWith("data:")) result.add(node.attrs.src);
  node.content?.forEach(child => images(child, result));
}
export async function sync(book: Pages, token: string, sha: string): Promise<Remote> {
  const data = publishable(book);
  const all = new Set<string>();
  for (const doc of Object.values(data.docs)) images(doc.body, all);
  if (all.size && (await current(token)).sha !== sha) throw new Error(conflict);
  let value = JSON.stringify(data);
  for (const src of all) {
    const match = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(src);
    if (!match || src.length > 11200000) throw new Error("업로드할 수 없는 이미지가 있습니다.");
    const id = await digest(text.encode(src));
    let url = sent.get(id);
    if (!url) {
      const filename = "media/" + crypto.randomUUID() + "." + match[1];
      await put(filename, match[2], token);
      url = raw + filename;
      sent.set(id, url);
    }
    value = value.split(src).join(url);
  }
  const content = text.encode(value + "\n");
  const updated = await put(file, bytes64(content), token, sha);
  return { data: JSON.parse(value), sha: updated };
}
