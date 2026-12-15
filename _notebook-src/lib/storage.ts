import { visibleTree, type Notebook, type PageItem } from "./notes";
import { publishable, type Pages, type Remote } from "./github";

export interface Device {
  base: Remote;
  local: Pages;
  revision: number;
  review?: boolean;
}
export function same(a: Pages, b: Pages) { return JSON.stringify(a) === JSON.stringify(b); }
export const hasPending = (model: Device) => !same(publishable(model.local), model.base.data);
export const asBook = (pages: Pages, authorized: boolean): Notebook =>
  ({ ...pages, editable: authorized, signedIn: authorized, version: 0 });

export function rebase(state: Device, incoming: Remote): Device {
  if (state.base.sha === incoming.sha) return state;
  if (same(publishable(state.local), incoming.data)) return { ...state, base: incoming };
  if (hasPending(state)) throw new Error("다른 기기에서 먼저 저장했습니다.");
  const prev = state.local;
  const kept = prev.tree.filter(t => !state.base.data.docs[t.id] && !incoming.data.docs[t.id]);
  const old = new Map(prev.tree.map(t => [t.id, t]));
  const tree: PageItem[] = incoming.data.tree.map(t => ({ ...t, favorite: old.get(t.id)?.favorite ?? false }));
  const ids = new Set([...tree, ...kept].map(t => t.id));
  const docs = { ...incoming.data.docs };
  for (const page of kept) {
    const item = page.parent && !ids.has(page.parent) ? { ...page, parent: null, published: false } : page;
    tree.push(item);
    docs[page.id] = prev.docs[page.id];
  }
  return { ...state, base: incoming, local: { tree, docs } };
}

let opening: Promise<IDBDatabase> | undefined;
function storage() {
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("jeon-github-notes", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("data");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
const key = "writing";
export async function restore(): Promise<Device | undefined> {
  const db = await storage();
  return new Promise((resolve, reject) => {
    const req = db.transaction("data").objectStore("data").get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function persist(value: Device) {
  const db = await storage();
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction("data", "readwrite");
    const store = tx.objectStore("data");
    const req = store.get(key);
    let stale = false;
    req.onsuccess = () => {
      if ((req.result?.revision || 0) !== value.revision) {
        stale = true; tx.abort(); return;
      }
      store.put({ ...value, review: value.review === true, revision: value.revision + 1 }, key);
    };
    tx.oncomplete = () => resolve(value.revision + 1);
    tx.onabort = () => reject(new Error(stale ? "다른 탭에서 먼저 저장했습니다." : "브라우저 저장 공간을 확인하세요."));
  });
}
export function discardSharedChanges(value: Device, fresh: Remote): Device {
  const isolated = value.local.tree.filter(t => !visibleTree(value.local.tree, true).some(p => p.id === t.id));
  const local = { tree: isolated, docs: value.local.docs };
  return rebase({ ...value, base: { sha: "", data: { tree: [], docs: {} } }, local }, fresh);
}
