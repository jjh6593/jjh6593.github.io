import { useState } from "react";
import { BookOpen, GitBranch, KeyRound, LoaderCircle, LogOut, NotebookText } from "lucide-react";
import { owner, repo, tokenPage } from "@/lib/github";
import { publicUrl } from "@/lib/notes";
import { signIn } from "./use-notebook";

export function Login({ current, message, onSuccess }: { current: string; message: string; onSuccess: () => void }) {
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState(message);
  return <main className="authPage">
    <section className="authCard" aria-labelledby="auth-title">
      <div className="authCover"><a className="brand" href="/">
        <span className="brandMark"><NotebookText size={20}/></span>연구·개발 노트
      </a></div>
      <div className="authInner">
        <h1 id="auth-title">작성자 로그인</h1>
        <p>GitHub 계정 <b>{owner}</b>만 글을 작성하고 수정할 수 있습니다.</p>
        <form onSubmit={async event => {
          event.preventDefault();
          if (busy) return;
          const field = event.currentTarget.elements.namedItem("access") as HTMLInputElement;
          const value = field.value.trim();
          field.value = "";
          setBusy(true); setError("");
          try { await signIn(value, remember); onSuccess(); }
          catch (e) {
            setError(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "GitHub에 연결할 수 없습니다. 네트워크를 확인하세요.");
            setBusy(false);
          }
        }}>
          <label className="tokenLabel" htmlFor="token">GitHub 액세스 토큰</label>
          <div className="tokenInput"><KeyRound size={17}/>
            <input required id="token" name="access" type="password" disabled={busy}
              autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="github_pat_…"/>
          </div>
          <label className="remember"><input type="checkbox" disabled={busy} checked={remember}
            onChange={e => setRemember(e.target.checked)}/>이 브라우저에서 로그인 유지</label>
          <p className="authHint">{remember
            ? "같은 브라우저 프로필을 쓰는 사람도 편집할 수 있습니다. 개인 기기에서만 사용하세요."
            : "이 탭을 닫거나 새로고침하면 로그아웃됩니다."}</p>
          {error && <p className="authError" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="spin" size={17}/>권한 확인 중</> : "로그인"}
          </button>
        </form>
        <details>
          <summary>처음이라면 토큰 만들기</summary>
          <ol>
            <li><a href={tokenPage} target="_blank" rel="noopener noreferrer">GitHub에서 전용 토큰 만들기</a>를 여세요.</li>
            <li><b>Only select repositories</b>에서 <b>jjh6593.github.io</b> 하나만 고르세요.</li>
            <li><b>Contents</b>에 <b>Read and write</b> 권한을 주고 유효 기간을 선택하세요.</li>
            <li><b>Generate token</b>을 누른 뒤 토큰을 위 입력란에 붙여 넣으세요. 채팅이나 글에 적지 마세요.</li>
          </ol>
        </details>
        <a className="toReader" href={publicUrl(current === "trash" ? "home" : current)}><BookOpen size={16}/>공개 글 읽기</a>
      </div>
    </section>
  </main>;
}

export function Connection({ remembered, pending, disconnect, close }: {
  remembered: boolean; pending: boolean; disconnect: () => Promise<void>; close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return <div className="connect">
    <a className="repo" href={"https://github.com/" + repo + "/tree/notes-data"} target="_blank" rel="noopener noreferrer">
      <GitBranch size={18}/>{repo}</a>
    <p><b>{owner}</b> 계정으로 로그인했습니다. 공개 글은 GitHub에 자동 저장되고 비공개 글은 이 브라우저에만 남습니다.</p>
    <p>{remembered ? "로그인 유지가 켜져 있습니다. 다음에 편집 화면을 열 때 자동으로 로그인합니다." :
      "이번 탭에서만 로그인했습니다. 새로고침하면 다시 로그인해야 합니다."}</p>
    <p>로그아웃하면 이 브라우저의 저장된 연결이 지워지고 다른 편집 탭도 잠깁니다. 작성한 글은 그대로 남습니다.</p>
    {pending && <p className="attention">아직 GitHub에 반영하지 않은 수정이 있습니다. 로그아웃 전에 저장 상태를 확인하세요.</p>}
    <div className="dialogActions">
      <button disabled={busy} onClick={async () => { setBusy(true); await disconnect(); }}><LogOut size={15}/>{busy ? "로그아웃 중" : "로그아웃"}</button>
      <button className="primary" disabled={busy} onClick={close}>닫기</button>
    </div>
  </div>;
}
