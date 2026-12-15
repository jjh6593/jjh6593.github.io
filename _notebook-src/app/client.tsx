import { createRoot } from "react-dom/client";
import Workspace from "./workspace";
import { ready } from "./use-notebook";
import "./globals.css";
import "./editor.css";
import "./github.css";

const root = createRoot(document.getElementById("root")!);
ready().then(() => {
  root.render(<Workspace initialId={new URLSearchParams(location.search).get("p") || "home"}/>);
}).catch(() => {
  root.render(<div className="initError"><h1>노트를 불러올 수 없습니다</h1>
    <p>네트워크와 브라우저의 사이트 데이터 설정을 확인한 뒤 다시 시도해 주세요.</p>
    <button className="primary" onClick={() => location.reload()}>다시 시도</button>
  </div>);
});
