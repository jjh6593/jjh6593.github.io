import { useSyncExternalStore } from "react";
import { emptyBody, type Note, type Notebook, type PageItem } from "@/lib/notes";
import { asBook, discardSharedChanges, hasPending, persist, rebase, restore, type Device } from "@/lib/storage";
import { conflict, current, publicNotes, sync, verify, type Remote } from "@/lib/github";

type Status = "saved" | "pending" | "error" | "conflict";
type View = {
  book: Notebook;
  status: Status;
  message: string;
  refresh: number;
  unsynced: boolean;
};

const writing = location.pathname === "/edit/" || location.pathname === "/edit";
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("notes-published") : null;
const listeners = new Set<() => void>();
let model: Device;
let view: View;
let token = "";
let dirty = false;
let saving: Promise<boolean> | null = null;
let sending: Promise<boolean> | null = null;
let loading = false;
let localTimer = 0;
let remoteTimer = 0;
let conflictPending = false;
let generation = 0;

function emit(change: Partial<View> = {}) {
  view = {
    ...view, book: asBook(model.local, writing, !!token),
    unsynced: writing && hasPending(model), ...change,
  };
  for (const f of listeners) f();
}
function errorMessage(e: unknown, fallback: string) {
  return e instanceof Error && /[가-힣]/.test(e.message) ? e.message : fallback;
}
function fail(e: unknown) {
  const message = errorMessage(e, "GitHub에 반영하지 못했습니다. 네트워크를 확인하고 다시 시도하세요.");
  if (message.includes("먼저 저장")) conflictPending = true;
  emit({ status: conflictPending ? "conflict" : "error", message });
}
async function initialize() {
  let local = writing ? await restore() : undefined;
  let msg = "";
  try {
    const fresh = await publicNotes(true);
    local = local ? rebase(local, fresh) : { local: fresh.data, base: fresh, revision: 0 };
  } catch (e) {
    if (!local) throw e;
    if (e instanceof Error && e.message.includes("먼저 저장")) {
      msg = conflict; conflictPending = true;
    } else msg = "이 기기의 저장본을 열었습니다. 최신 공개 글을 다시 확인하세요.";
  }
  model = local;
  emit({ refresh: 0, message: msg, status: conflictPending ? "conflict" : msg ? "error" : "saved" });
  window.addEventListener("online", () => void retry());
  window.addEventListener("focus", () => void refresh(false));
  channel?.addEventListener("message", () => void refresh(true));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void flush();
    else void refresh(false);
  });
  window.addEventListener("beforeunload", e => {
    if (dirty || saving || sending || (token && hasPending(model))) {
      void flush(); e.preventDefault(); e.returnValue = true;
    }
  });
  window.setInterval(() => {
    if (!document.hidden) void refresh(false);
  }, writing ? 45000 : 12000);
}
export const ready = initialize;

function saveDevice() {
  window.clearTimeout(localTimer);
  if (saving) return saving;
  if (!writing || !dirty) return Promise.resolve(true);
  async function run() {
    try {
      while (dirty) {
        const snapshot = model;
        const revision = await persist(snapshot);
        dirty = model !== snapshot;
        model = { ...model, revision };
      }
      if (!conflictPending && !sending && (!token || !hasPending(model))) emit({ status: "saved", message: "" });
      return true;
    } catch (e) {
      fail(e instanceof Error && e.message.includes("먼저 저장") ? e : new Error("기기 저장 공간을 확인하세요. 이 창을 닫기 전에 작성본을 내려받으세요."));
      return false;
    }
  }
  saving = run().finally(() => { saving = null; });
  return saving;
}

function scheduleRemote(delay: number) {
  window.clearTimeout(remoteTimer);
  if (token && !conflictPending) remoteTimer = window.setTimeout(() => void flush(), delay);
}
async function flush(): Promise<boolean> {
  window.clearTimeout(remoteTimer);
  if (!writing) return true;
  if (!await saveDevice() || conflictPending) return false;
  if (!token) return true;
  if (sending) return sending;
  if (!hasPending(model)) { emit({ status: "saved", message: "" }); return true; }
  async function push() {
    const snapshot = model;
    emit({ status: "pending", message: "" });
    try {
      const fresh = await sync(snapshot.local, token, snapshot.base.sha);
      const docs = { ...model.local.docs };
      for (const [id, doc] of Object.entries(fresh.data.docs)) {
        if (docs[id] === snapshot.local.docs[id]) docs[id] = doc;
      }
      model = { ...model, base: fresh, local: { ...model.local, docs } };
      dirty = true;
      channel?.postMessage("updated");
      const saved = await saveDevice();
      if (!saved) return false;
      if (hasPending(model)) scheduleRemote(1450);
      else emit({ status: "saved", message: "" });
      return true;
    } catch (e) {
      fail(e); return false;
    }
  }
  sending = push().finally(() => { sending = null; });
  return sending;
}
function change(local: Device["local"], soon: boolean) {
  if (!writing) return;
  generation++;
  model = { ...model, local };
  dirty = true;
  emit(conflictPending ? {} : { status: "pending", message: "" });
  window.clearTimeout(localTimer);
  if (soon) void saveDevice();
  else localTimer = window.setTimeout(() => void saveDevice(), 110);
  scheduleRemote(soon ? 250 : 1650);
}
function updateTree(tree: PageItem[]) {
  change({ ...model.local, tree }, true);
}
function updateNote(id: string, patch: Partial<Pick<Note, "title" | "body">>) {
  const docs = model.local.docs;
  const note = { ...docs[id], ...patch, modified: Date.now(), version: docs[id].version + 1 };
  change({ ...model.local, docs: { ...docs, [id]: note } }, false);
}
function create(parent: string | null) {
  const id = crypto.randomUUID();
  const page: PageItem = { id, parent, icon: "note", favorite: false, published: false, trashed: false };
  const doc = { title: "", body: emptyBody, modified: Date.now(), version: 0 };
  const { tree, docs } = model.local;
  change({ tree: [...tree, page], docs: { ...docs, [id]: doc } }, true);
  return id;
}

function accept(fresh: Remote) {
  if (fresh.sha !== model.base.sha) {
    model = writing ? rebase(model, fresh) : { base: fresh, local: fresh.data, revision: 0 };
    emit({ status: "saved", message: "", refresh: view.refresh + 1 });
    if (writing) { dirty = true; void saveDevice(); }
  } else if (view.status === "error") emit({ status: "saved", message: "" });
}
async function refresh(direct: boolean) {
  if (loading || dirty || saving || sending || conflictPending || (writing && hasPending(model))) return;
  loading = true;
  const before = generation;
  try {
    const fresh = token ? await current(token) : await publicNotes(direct);
    if (generation === before && !dirty && !sending) accept(fresh);
  } catch (e) { if (direct) fail(e); }
  finally { loading = false; }
}
async function connect(value: string) {
  if (!writing) return;
  if (!await saveDevice()) throw new Error("기기 저장 문제를 먼저 확인하세요.");
  const fresh = await verify(value);
  generation++;
  try { accept(fresh); }
  catch (e) { fail(e); throw e; }
  token = value;
  emit();
  await flush();
}
async function disconnect() {
  if (sending) await sending;
  await saveDevice();
  window.clearTimeout(remoteTimer);
  token = "";
  generation++;
  emit(conflictPending ? {} : { status: dirty ? "error" : "saved", message: dirty ? view.message : "" });
}
async function retry() {
  if (writing && (dirty || hasPending(model))) await flush();
  else await refresh(true);
}

function downloadDraft() {
  const data = new Blob([JSON.stringify(model.local, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = "연구개발노트-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function resolveConflict() {
  if (!confirm("이 기기의 글을 파일로 내려받고 최신 공개 글을 열까요? 겹치는 수정은 내려받은 파일에서 확인할 수 있습니다.")) return;
  downloadDraft();
  try {
    const disk = await restore();
    const fresh = await current(token);
    const next = discardSharedChanges(disk || model, fresh);
    const revision = await persist(next);
    model = { ...next, revision };
    dirty = false; conflictPending = false; generation++;
    emit({ refresh: view.refresh + 1, status: "saved", message: "" });
  } catch (e) { fail(e); }
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function useNotebook() {
  const state = useSyncExternalStore(subscribe, () => view);
  return { ...state, updateTree, updateNote, create, flush, downloadDraft, connect, disconnect, retry, resolveConflict };
}
