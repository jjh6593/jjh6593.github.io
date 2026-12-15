import { createRoot } from "react-dom/client";
import Workspace from "./workspace";
import { Login } from "./connection";
import { editorRoute, ready } from "./use-notebook";
import "./globals.css";
import "./editor.css";
import "./github.css";

const root = createRoot(document.getElementById("root")!);
const query = new URLSearchParams(location.search);
const initialId = query.get("p") || "home";
function openNotebook() {
  root.render(<Workspace initialId={initialId}/>);
}
function login(message = "") {
  document.title = "작성자 로그인 · 연구·개발 노트";
  root.render(<Login current={initialId} message={message} onSuccess={openNotebook}/>);
}
async function start() {
  try {
    if (await ready()) openNotebook();
    else login(query.get("login") === "expired" ? "GitHub 인증이 해제됐습니다. 토큰과 권한을 확인하고 다시 로그인하세요." : "");
  } catch (error) {
    if (editorRoute) {
      login(error instanceof Error && /[가-힣]/.test(error.message) ? error.message :
        "저장한 로그인을 확인할 수 없습니다. 네트워크를 확인한 뒤 새로고침하세요.");
      return;
    }
    root.render(<div className="initError"><h1>노트를 불러올 수 없습니다</h1>
      <p>네트워크 연결을 확인한 뒤 다시 시도해 주세요.</p>
      <button className="primary" onClick={() => location.reload()}>다시 시도</button>
    </div>);
  }
}
void start();
