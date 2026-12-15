import { repo } from "./github";

// Keep the device credential in its own DB, separate from note state and exports.
// A browser profile with this key can act as the owner. Only enable on a personal profile.
type Entry = { id: string; key: CryptoKey; iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };
const database = "jeon-notes-login";
const store = "connections";
const aad = new TextEncoder().encode(location.origin + "/edit/:" + repo);

async function access<T>(mode: IDBTransactionMode, action: (data: IDBObjectStore, result: (v: T) => void) => void) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(database, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(store);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(store, mode);
      let result: T;
      tx.oncomplete = () => { db.close(); resolve(result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
      try { action(tx.objectStore(store), v => { result = v; }); }
      catch (error) { tx.abort(); reject(error); }
    };
  });
}
export async function keepLogin(value: string) {
  try {
    const id = crypto.randomUUID();
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key,
      new TextEncoder().encode(value));
    await access<void>("readwrite", data => data.put({ id, key, iv, ciphertext } satisfies Entry, repo));
    return id;
  } catch {
    throw new Error("이 브라우저에 로그인을 저장할 수 없습니다. 로그인 유지를 끄고 다시 시도하세요.");
  }
}
export async function forgetLogin(expected?: string) {
  return access<void>("readwrite", data => {
    if (!expected) { data.delete(repo); return; }
    const read = data.get(repo);
    read.onsuccess = () => { if (read.result?.id === expected) data.delete(repo); };
  });
}
export async function savedLogin() {
  const item = await access<Entry | undefined>("readonly", (data, result) => {
    const read = data.get(repo);
    read.onsuccess = () => result(read.result);
  });
  if (!item) return;
  try {
    const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: item.iv, additionalData: aad }, item.key, item.ciphertext);
    return { id: item.id, value: new TextDecoder().decode(bytes) };
  } catch {
    await forgetLogin(item.id);
    throw new Error("저장된 연결을 읽을 수 없습니다. 토큰으로 다시 로그인하세요.");
  }
}
