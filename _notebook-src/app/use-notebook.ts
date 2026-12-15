import { useSyncExternalStore } from "react";
import { emptyBody, type Note, type Notebook, type PageItem } from "@/lib/notes";
import { asBook, discardSharedChanges, hasPending, persist, rebase, restore, type Device } from "@/lib/storage";
import { AccessDenied, conflict, current, publicNotes, sync, verify, type Remote } from "@/lib/github";
import { forgetLogin, keepLogin, savedLogin } from "@/lib/remember";

type Status = "saved" | "pending" | "error" | "conflict";
type View = {
  book: Notebook;
  status: Status;
  message: string;
  refresh: number;
  unsynced: boolean;
  remembered: boolean;
  needsReview: boolean;
};

export const editorRoute = location.pathname === "/edit/" || location.pathname === "/edit";
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("notes-published") : null;
const listeners = new Set<() => void>();
let model: Device;
let view: View;
let token = "";
let savedId = "";
let ending = false;
const authorized = () => editorRoute && !!token && !ending;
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
    ...view, book: asBook(model.local, authorized()),
    remembered: !!savedId, needsReview: !!model.review,
    unsynced: authorized() && hasPending(model), ...change,
  };
  for (const f of listeners) f();
}
function errorMessage(e: unknown, fallback: string) {
  return e instanceof Error && /[가-힣]/.test(e.message) ? e.message : fallback;
}
function fail(e: unknown) {
  if (e instanceof AccessDenied && authorized()) { void endSession(true); return; }
  const message = errorMessage(e, "GitHub에 반영하지 못했습니다. 네트워크를 확인하고 다시 시도하세요.");
  if (message.includes("먼저 저장")) conflictPending = true;
  emit({ status: conflictPending ? "conflict" : "error", message });
}
export async function ready(): Promise<boolean> {
  if (!editorRoute) {
    const fresh = await publicNotes(true);
    model = { local: fresh.data, base: fresh, revision: 0 };
    initialize();
    return true;
  }
  const saved = await savedLogin();
  if (!saved) return false;
  try {
    await signIn(saved.value, true, saved.id);
    return true;
  } catch (error) {
    if (error instanceof AccessDenied) await forgetLogin(saved.id);
    throw error;
  }
}

export async function signIn(value: string, remember: boolean, existingId?: string) {
  if (!editorRoute || ending || token) throw new Error("편집 화면을 다시 열어 주세요.");
  const fresh = await verify(value);
  // Private drafts must never be loaded until the owner and repository are verified.
  const disk = await restore();
  let next: Device = { local: fresh.data, base: fresh, revision: 0, review: false };
  let stale = false;
  if (disk) {
    try { next = rebase(disk, fresh); }
    catch { stale = true; next = disk; }
    // Older versions allowed local edits before authentication.
    next = { ...next, review: !stale && disk.review !== false && hasPending(next) };
  }
  if (existingId) {
    if ((await savedLogin())?.id !== existingId) throw new Error("다른 창에서 로그아웃했습니다.");
    savedId = existingId;
  } else if (remember) {
    savedId = await keepLogin(value);
  } else {
    await forgetLogin();
  }
  model = next;
  token = value;
  conflictPending = stale;
  initialize();
}

function initialize() {
  const pending = authorized() && hasPending(model) && !model.review && !conflictPending;
  emit({ refresh: 0, message: conflictPending ? conflict : "", status: conflictPending ? "conflict" : pending ? "pending" : "saved" });
  if (pending) scheduleRemote(350);
  window.addEventListener("online", () => void retry());
  window.addEventListener("focus", () => void refresh(false));
  channel?.addEventListener("message", ({ data }) => {
    if (data === "logout" && authorized()) void endSession(false, true);
    else if (data === "updated") void refresh(true);
  });
  if (editorRoute) {
    window.addEventListener("pagehide", e => {
      if (e.persisted) document.getElementById("root")!.hidden = true;
    });
    window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void flush();
    else void refresh(false);
  });
  window.addEventListener("beforeunload", e => {
    if (authorized() && (dirty || saving || sending || (!model.review && hasPending(model)))) {
      void flush(); e.preventDefault(); e.returnValue = true;
    }
  });
  window.setInterval(() => {
    if (!document.hidden) void refresh(false);
  }, editorRoute ? 45000 : 12000);
}

function saveDevice() {
  window.clearTimeout(localTimer);
  if (saving) return saving;
  if (!token || !dirty) return Promise.resolve(true);
  async function run() {
    try {
      while (dirty) {
        const snapshot = model;
        const revision = await persist(snapshot);
        dirty = model !== snapshot;
        model = { ...model, revision };
      }
      if (!conflictPending && !sending && (model.review || !hasPending(model))) emit({ status: "saved", message: "" });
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
  if (authorized() && !model.review && !conflictPending) remoteTimer = window.setTimeout(() => void flush(), delay);
}
async function flush(): Promise<boolean> {
  window.clearTimeout(remoteTimer);
  if (!authorized()) return false;
  if (!await saveDevice() || !authorized() || conflictPending || model.review) return false;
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
  if (!authorized()) return;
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
function updateNote(id: string, patch: Partial<Pick<Note, "title" | "body" | "keywords">>) {
  if (!authorized()) return;
  const docs = model.local.docs;
  const note = { ...docs[id], ...patch, modified: Date.now(), version: docs[id].version + 1 };
  change({ ...model.local, docs: { ...docs, [id]: note } }, false);
}
function create(parent: string | null) {
  if (!authorized()) throw new Error("작성자 로그인이 필요합니다.");
  const id = crypto.randomUUID();
  const page: PageItem = { id, parent, icon: "note", favorite: false, published: false, trashed: false };
  const doc = { title: "", body: emptyBody, modified: Date.now(), version: 0 };
  const { tree, docs } = model.local;
  change({ tree: [...tree, page], docs: { ...docs, [id]: doc } }, true);
  return id;
}

function accept(fresh: Remote) {
  if (fresh.sha !== model.base.sha) {
    model = authorized() ? rebase(model, fresh) : { base: fresh, local: fresh.data, revision: 0 };
    emit({ status: "saved", message: "", refresh: view.refresh + 1 });
    if (authorized()) { dirty = true; void saveDevice(); }
  } else if (view.status === "error") emit({ status: "saved", message: "" });
}
async function refresh(direct: boolean) {
  if (loading || ending || dirty || saving || sending) return;
  loading = true;
  const before = generation;
  try {
    const fresh = token ? await current(token) : await publicNotes(direct);
    if (generation === before && !dirty && !sending && !conflictPending && !ending && !(token && hasPending(model))) accept(fresh);
  } catch (e) { if (direct || e instanceof AccessDenied) fail(e); }
  finally { loading = false; }
}
async function endSession(expired: boolean, fromAnotherTab = false) {
  if (!authorized()) return;
  ending = true;
  generation++;
  window.clearTimeout(remoteTimer);
  const root = document.getElementById("root")!;
  root.hidden = true;
  try {
    if (!fromAnotherTab) {
      await forgetLogin(expired && savedId ? savedId : undefined);
      channel?.postMessage("logout");
    }
    await saveDevice();
  } catch {
    alert("브라우저에서 로그인 정보를 지우지 못했습니다. 브라우저 설정에서 이 사이트의 데이터를 확인하세요.");
  } finally {
    token = "";
    savedId = "";
    location.replace(expired ? "/edit/?login=expired" : "/");
  }
}
async function disconnect() {
  if (!authorized()) return;
  if (sending) await sending;
  await endSession(false);
}
async function approveLocal() {
  if (!authorized() || !model.review || conflictPending) return;
  model = { ...model, review: false };
  dirty = true;
  emit({ status: "pending" });
  await flush();
}
async function retry() {
  if (authorized() && (dirty || hasPending(model))) await flush();
  else await refresh(true);
}

function downloadDraft() {
  if (!authorized()) return;
  const data = new Blob([JSON.stringify(model.local, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = "연구개발노트-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function resolveConflict() {
  if (!authorized()) return;
  if (!confirm("이 기기의 글을 파일로 내려받고 최신 공개 글을 열까요? 겹치는 수정은 내려받은 파일에서 확인할 수 있습니다.")) return;
  downloadDraft();
  try {
    const disk = await restore();
    const fresh = await current(token);
    if (!authorized()) return;
    const next = { ...discardSharedChanges(disk || model, fresh), review: false };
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
  return { ...state, updateTree, updateNote, create, flush, downloadDraft, approveLocal, disconnect, retry, resolveConflict };
}
