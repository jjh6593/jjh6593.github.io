import { useState } from "react";
import { GitBranch } from "lucide-react";
import { owner, repo, tokenPage } from "@/lib/github";

export function Connection({ linked, pending, connect, disconnect, close }: {
  linked: boolean; pending: boolean; connect: (token: string) => Promise<void>;
  disconnect: () => Promise<void>; close: () => void;
}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  return <div className="connect">
    <a className="repo" href={"https://github.com/" + repo + "/tree/notes-data"} target="_blank" rel="noopener noreferrer">
      <GitBranch size={18}/>{repo}</a>
    {linked ? <>
      <p><b>{owner}</b> 계정과 연결했습니다. 공개 글을 고치면 GitHub에 자동 저장됩니다. 비공개 글은 이 기기에만 남습니다.</p>
      <p>창을 새로고침하거나 닫으면 연결이 해제됩니다. 공용 기기에서는 개인 글을 작성하지 마세요.</p>
      <div className="dialogActions">
        <button onClick={async () => { await disconnect(); close(); }}>연결 해제</button>
        <button className="primary" onClick={close}>닫기</button>
      </div>
    </> : <form onSubmit={async e => {
      e.preventDefault();
      const input = e.currentTarget.elements.namedItem("access") as HTMLInputElement;
      const value = input.value.trim();
      input.value = "";
      setBusy(true); setError("");
      try { await connect(value); close(); }
      catch(e) { setError(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "GitHub에 연결할 수 없습니다. 네트워크를 확인하세요."); }
      finally { setBusy(false); }
    }}>
      <p>블로그 소유자만 공개 글을 저장할 수 있습니다. 비공개 글은 브라우저에만 저장됩니다.</p>
      <ol>
        <li><a href={tokenPage} target="_blank" rel="noopener noreferrer">GitHub에서 전용 토큰 만들기</a>를 여세요.</li>
        <li><b>Only select repositories</b>에서 <b>jjh6593.github.io</b> 하나만 선택하세요.</li>
        <li><b>Contents</b>를 <b>Read and write</b>로 두고 <b>Generate token</b>을 누르세요.</li>
      </ol>
      <label>Fine-grained 토큰
        <input required name="access" disabled={busy} type="password" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="github_pat_…"/>
      </label>
      <p>토큰은 GitHub API에만 전송합니다. 파일이나 브라우저 저장소에 보관하지 않아 새로고침하면 다시 연결해야 합니다.</p>
      {pending && <p className="attention">연결하면 이 기기에서 바꾼 공개 글과 목차가 GitHub에 반영됩니다. 과거 공개본은 Git 기록에 남습니다.</p>}
      {error && <p className="attention" role="alert">{error}</p>}
      <div className="dialogActions"><button type="button" onClick={close}>취소</button>
        <button disabled={busy} type="submit" className="primary">{busy ? "연결 중" : pending ? "연결하고 반영" : "연결하기"}</button></div>
    </form>}
  </div>;
}
