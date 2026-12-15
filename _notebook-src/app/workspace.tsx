"use client";

import {
  useEffect, useRef, useState, type MouseEvent, type ReactNode,
} from "react";
import {
  Check, ChevronRight, CloudCheck, Copy, HardDrive, Ellipsis, Eye, FilePlus2, FolderInput,
  Globe2, House, Link2, LoaderCircle, LockKeyhole, Menu, PanelLeftOpen, PencilLine,
  Plus, RotateCcw, Search, Share2, Star, Trash2, X,
} from "lucide-react";
import {
  publicUrl, formatDate, iconNames, maxDepth, movePage, noteUrl, pageTitle, pathTo,
  visibleTree, type PageItem, type Placement,
} from "@/lib/notes";
import { findPages } from "@/lib/search";
import { Keywords } from "./keywords";
import { useNotebook } from "./use-notebook";
import { iconLabels, LibraryHome, NoteList, PageIcon, PageLink, Sidebar } from "./library";
import Composer from "./composer";

import { Connection } from "./connection";

type Popup = { kind: "search" | "help" | "connect" } | { kind: "move" | "share" | "icons" | "trash"; id: string };
type MenuAt = { id: string; top: number; left: number };

function Modal({ close, title, children }: { close: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector("input")?.focus();
    return () => el.close();
  }, []);
  return <dialog ref={ref} aria-label={title} onCancel={close}
    onClick={event => { if (event.target === ref.current) close(); }}>
    <div className="dialogBody">
      <div className="dialogHead"><h2>{title}</h2><button onClick={close} aria-label="닫기" className="iconButton"><X size={18}/></button></div>
      {children}
    </div>
  </dialog>;
}

function EditableTitle({ value, focus, change }: { value: string; focus: boolean; change: (title: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current!;
    function fit() {
      el.style.height = "0px";
      el.style.height = el.scrollHeight + "px";
    }
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);
  useEffect(() => { if (focus) ref.current?.focus(); }, [focus]);
  return <textarea ref={ref} rows={1} className="editTitle" placeholder="제목 없음" aria-label="페이지 제목"
    maxLength={250} value={value} onChange={event => change(event.target.value.replace(/[\r\n]+/g, " "))}
    onKeyDown={event => {
      if (!event.nativeEvent.isComposing && event.key === "Enter") {
        event.preventDefault();
        document.querySelector<HTMLElement>(".prose[contenteditable=true]")?.focus();
      }
    }}/>;
}

export default function Workspace({ initialId }: { initialId: string }) {
  const { book, status, message, refresh, updateTree, updateNote, create, flush, downloadDraft,
    remembered, needsReview, approveLocal, disconnect, unsynced, retry, resolveConflict } = useNotebook();
  const connection = () => { setSmallOpen(false); setPopup({ kind: "connect" }); };
  const { docs, editable } = book;
  const tree = visibleTree(book.tree);
  const [current, setCurrent] = useState(initialId);
  const [expanded, setExpanded] = useState(() => new Set([
    "agent", "dev-notes", ...pathTo(book.tree, initialId).map(p => p.id),
  ]));
  const [smallOpen, setSmallOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const initialSearch = new URLSearchParams(location.search).get("q") || "";
  const [popup, setPopup] = useState<Popup | null>(initialSearch ? { kind: "search" } : null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const [notice, setNotice] = useState("");
  const [readMode, setReadMode] = useState(false);
  const [newId, setNewId] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const page = tree.find(item => item.id === current);
  const doc = page && docs[page.id];
  const path = pathTo(tree, current);
  const inTrash = current === "trash" && editable;
  const home = current === "home";
  const visitedTitle = home ? "홈" : inTrash ? "휴지통" : doc ? pageTitle(doc) : "페이지를 찾을 수 없습니다";
  const writing = editable && !readMode;
  const children = tree.filter(item => item.parent === current);

  function notify(text: string) {
    setNotice(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setNotice(""), 3000);
  }
  function close() {
    setMenu(null); setPopup(null); setSearch("");
    if (initialSearch) {
      const url = new URL(location.href);
      url.searchParams.delete("q");
      history.replaceState(null, "", url);
    }
  }
  function expand(id: string) {
    setExpanded(old => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function go(id: string, push = true) {
    close();
    void flush();
    if (push && current !== id) history.pushState(null, "", noteUrl(id));
    setSmallOpen(false);
    setNewId("");
    setCurrent(id);
    const ancestors = pathTo(book.tree, id).map(p => p.id);
    setExpanded(prev => new Set([...prev, ...ancestors]));
    window.scrollTo(0, 0);
  }
  function add(parent: string | null) {
    if (!editable) return;
    if (pathTo(tree, parent).length >= maxDepth) return notify("최대 24단계까지 페이지를 만들 수 있습니다.");
    const id = create(parent);
    go(id);
    setNewId(id);
    setReadMode(false);
    if (parent) setExpanded(prev => new Set([...prev, parent]));
  }
  function changeItem(id: string, changes: Partial<PageItem>) {
    updateTree(book.tree.map(item => item.id === id ? { ...item, ...changes } : item));
  }
  function move(id: string, target: string | null, where: Placement) {
    const next = movePage(book.tree, id, target, where);
    if (next === book.tree) return notify("선택한 위치로 이동할 수 없습니다.");
    const wasPublic = visibleTree(book.tree, true).some(item => item.id === id);
    if (!wasPublic && visibleTree(next, true).some(item => item.id === id)) {
      next.find(item => item.id === id)!.published = false;
    }
    updateTree(next);
    setExpanded(prev => new Set([...prev, ...pathTo(next, id).map(p => p.id)]));
    close();
    notify("페이지를 옮겼습니다.");
  }
  function more(id: string, event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setMenu({
      id,
      left: Math.min(window.innerWidth - 226, Math.max(8, box.right - 215)),
      top: Math.max(8, box.bottom + 250 > window.innerHeight ? box.top - 249 : box.bottom + 5),
    });
  }
  function openSearch() {
    setSearch("");
    setSmallOpen(false);
    setPopup({ kind: "search" });
  }
  useEffect(() => {
    document.title = (home ? "" : visitedTitle + " · ") + "연구·개발 노트";
  }, [home, visitedTitle]);
  useEffect(() => {
    const pop = () => go(new URLSearchParams(location.search).get("p") || "home", false);
    const key = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === "Escape" && !popup) {
        setMenu(null);
        setSmallOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !popup) {
        if (document.querySelector(".prose")?.contains(document.activeElement)) return;
        e.preventDefault();
        openSearch();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && editable) {
        e.preventDefault();
        void flush();
      }
    };
    window.addEventListener("popstate", pop);
    document.addEventListener("keydown", key);
    return () => { window.removeEventListener("popstate", pop); document.removeEventListener("keydown", key); };
  });
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(null); };
    const dismiss = () => setMenu(null);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [menu]);

  async function copyLink(id: string) {
    const url = new URL(publicUrl(id), location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      close();
      notify("링크를 복사했습니다.");
    } catch {
      window.prompt("아래 주소를 복사하세요.", url);
    }
  }
  function trash(id: string) {
    changeItem(id, { trashed: true, published: false });
    if (path.some(p => p.id === id)) go(tree.find(p => p.id === id)?.parent ?? "home");
    close();
    notify("휴지통으로 옮겼습니다.");
  }

  const library = { tree, book, current, go, add, more };
  const menuItem = menu && tree.find(p => p.id === menu.id);
  const targetId = popup && "id" in popup ? popup.id : null;
  const target = targetId && tree.find(p => p.id === targetId);
  const targetPath = pathTo(tree, targetId);
  const hiddenParent = targetPath.slice(0, -1).find(p => !p.published);
  const sharedItem = targetId || "home";
  const matches = popup?.kind === "search" ? findPages(tree, docs, search)
    : popup?.kind === "move" ? tree.filter(item =>
      !pathTo(tree, item.id).some(p => p.id === popup.id) &&
      pageTitle(docs[item.id]).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) : [];
  const bin = book.tree.filter(p => p.trashed);
  const toggleSidebar = () => {
    if (window.matchMedia("(max-width: 840px)").matches) setSmallOpen(open => !open);
    else setCollapsed(prev => !prev);
  };

  return <div className={"workspace" + (collapsed ? " collapsed" : "") + (smallOpen ? " mobileOpen" : "")}>
    {smallOpen && <button aria-label="목차 닫기" className="shade" onClick={() => setSmallOpen(false)}/>}
    <aside className="side">
      <Sidebar {...library} expand={expand} expanded={expanded} move={move} openSearch={openSearch}
          openHelp={() => { setSmallOpen(false); setPopup({ kind: "help" }); }}
        toggle={toggleSidebar} connection={connection}/>
    </aside>
    <div className="center">
      <header className="topbar">
        <button className="iconButton sidebarButton" title="목차 열기" aria-label="목차 열기" onClick={toggleSidebar}>
          <Menu size={20}/><PanelLeftOpen size={18}/>
        </button>
        <nav className="crumbs" aria-label="현재 위치">
          <PageLink className="crumbHome" go={go} id="home"><House size={16}/><span>홈</span></PageLink>
          {!home && path.slice(0, -1).map(item =>
            <span className="crumb" key={item.id}><ChevronRight size={13}/>
              <PageLink className="truncate" id={item.id} go={go}>{pageTitle(docs[item.id])}</PageLink>
            </span>)}
          {!home && <span className="crumb current"><ChevronRight size={13}/><span className="truncate">{visitedTitle}</span></span>}
        </nav>
        <div className="actions">
          {editable && !needsReview && status !== "error" && status !== "conflict" && <span className="saveStatus" aria-live="polite" title={status==="pending" ? "저장 중" : !book.signedIn || !page?.published && !home ? "현재 브라우저에 저장" : "GitHub에 저장"}>
            {status === "pending" ? <><LoaderCircle size={16} className="spin"/>저장 중</> : book.signedIn && (home || page && path.every(p => p.published)) ? <><CloudCheck size={16}/>GitHub 저장됨</> : <><HardDrive size={16}/>이 기기에 저장됨</>}
          </span>}
          <button className="iconButton mobileSearch" onClick={openSearch} aria-label="페이지 검색"><Search size={18}/></button>
          {editable && page && <>
            <button className="iconButton" title={readMode ? "편집하기" : "읽기 모드"}
              aria-label={readMode ? "편집하기" : "읽기 모드"} onClick={() => { void flush(); setReadMode(!readMode); }}>
              {readMode ? <PencilLine size={17}/> : <Eye size={18}/>}</button>
            <button className="iconButton topStar" aria-label={page.favorite ? "즐겨찾기 해제" : "즐겨찾기 추가"} title="즐겨찾기"
              onClick={() => changeItem(current, { favorite: !page.favorite })}><Star size={18} className={page.favorite ? "starred" : ""}/></button>
          </>}
          {(page || home) && <button className="shareButton" onClick={() => setPopup({ kind: "share", id: current })}>
            <Share2 size={15}/><span>공유</span>
          </button>}
          {editable && page && <button aria-label="현재 페이지 메뉴" className="iconButton" onClick={event => more(current, event)}><Ellipsis size={19}/></button>}
          {editable && home && <button className="primary" onClick={() => add(null)}><Plus size={17}/>새 페이지</button>}
          
        </div>
      </header>
      {editable && needsReview && <div className="alert" role="alert">
        <span>로그인 도입 전에 이 브라우저에서 바꾼 공개 글이 있습니다. 검토 전까지 자동 게시가 중지됩니다.</span>
        <button onClick={() => void approveLocal()}>GitHub에 반영</button>
        <button onClick={() => void resolveConflict()}>백업 후 최신본 열기</button>
      </div>}
      {(status === "error" || status === "conflict") && <div className="alert" role="alert">
        <span>{message}</span>
        {editable && <button onClick={downloadDraft}>작성본 내려받기</button>}
        {status === "error" ? <button onClick={() => void retry()}>다시 시도</button> :
          <button onClick={() => void resolveConflict()}>백업 후 최신본 열기</button>}
      </div>}
      <main>
        {home ? <LibraryHome {...library}/> : inTrash ? <div className="article">
          <h1>휴지통</h1>
          {bin.length ? bin.map(item => <div className="binRow" key={item.id}>
            <PageIcon icon={item.icon}/><span className="truncate">{pageTitle(docs[item.id])}</span>
            <button className="subtle" onClick={() => {
              const parentHidden = pathTo(book.tree, item.parent).some(p => p.trashed);
              changeItem(item.id, { trashed: false, parent: parentHidden ? null : item.parent });
              notify("비공개 페이지로 복원했습니다.");
            }}><RotateCcw size={16}/>복원</button>
          </div>) : <p className="empty">휴지통이 비어 있습니다.</p>}
        </div> : page && doc ? <article className="article" key={current}>
          <div className="pageIntro">
            {writing ? <button className={"pageSymbol tone-" + page.icon} title="아이콘 변경" aria-label="아이콘 변경"
              onClick={() => setPopup({ kind: "icons", id: current })}><PageIcon icon={page.icon} size={27}/></button>
              : <span className={"pageSymbol tone-" + page.icon}><PageIcon icon={page.icon} size={27}/></span>}
            <div className="details">
              {editable && <button onClick={() => setPopup({ kind: "share", id: current })}>
                {path.every(p => p.published) ? <><Globe2 size={14}/>공개</> : <><LockKeyhole size={14}/>비공개</>}
              </button>}
              {doc.modified > 0 && <span>{formatDate(doc.modified)} 수정</span>}
            </div>
          </div>
          {writing ? <EditableTitle value={doc.title} focus={current === newId}
            change={title => updateNote(current, { title })}/> : <h1>{pageTitle(doc)}</h1>}
          <Keywords key={current + "-" + refresh + "-" + writing} tags={doc.keywords ?? []} editable={writing}
            select={tag => { openSearch(); setSearch(tag); }} change={keywords => updateNote(current, { keywords })}/>
          <Composer key={current + "-" + refresh + "-" + writing} id={current} editable={writing}
            body={doc.body} onChange={body => updateNote(current, { body })} flush={flush}
            onChild={() => add(current)} notify={notify}/>
          {(writing || children.length > 0) && <section className="children">
            <div className="sectionHeading">
              <h2>하위 페이지{children.length > 0 && <span>{children.length}</span>}</h2>
              {writing && <button className="subtle" onClick={() => add(current)}><Plus size={16}/>하위 페이지 추가</button>}
            </div>
            <NoteList {...library} items={children}/>
          </section>}
        </article> : <div className="article"><h1>페이지를 열 수 없습니다</h1>
          <p className="empty">비공개이거나 휴지통으로 이동한 페이지입니다.</p>
          <button className="primary" onClick={() => go("home")}>홈으로</button></div>}
      </main>
    </div>
    {menu && menuItem && editable && <div ref={menuRef} className="floating contextMenu"
      style={{ left: menu.left, top: menu.top }}>
      <button onClick={() => add(menu.id)}><FilePlus2 size={16}/>하위 페이지 추가</button>
      <button onClick={() => { changeItem(menu.id, { favorite: !menuItem.favorite }); close(); }}>
        <Star size={16}/>{menuItem.favorite ? "즐겨찾기 해제" : "즐겨찾기 추가"}</button>
      <button onClick={() => { setPopup({ kind: "move", id: menu.id }); setMenu(null); }}>
        <FolderInput size={16}/>다른 위치로 이동</button>
      <button onClick={() => { setPopup({ kind: "share", id: menu.id }); setMenu(null); }}><Share2 size={16}/>공유 설정</button>
      <button onClick={() => { setPopup({ kind: "icons", id: menu.id }); setMenu(null); }}><PageIcon icon={menuItem.icon}/>아이콘 변경</button>
      <button className="danger" onClick={() => { setPopup({ kind: "trash", id: menu.id }); setMenu(null); }}>
        <Trash2 size={16}/>휴지통으로</button>
    </div>}
    {popup?.kind === "connect" && editable && <Modal close={close} title="GitHub 연결 관리">
      <Connection remembered={remembered} pending={unsynced} disconnect={disconnect} close={close}/>
    </Modal>}
    {popup?.kind === "help" && editable && <Modal close={close} title="연구·개발 노트 사용 방법">
      <div className="guide">
        <h3>첫 글 쓰기</h3>
        <p>‘Agent 공부’에서 ‘혼자 해보는 실습 with GPT’를 열고 <b>하위 페이지 추가</b>를 누르세요. 제목을 쓰고 Enter를 누르면 본문으로 이동합니다.</p>
        <p>무엇을 해 볼지 한 문장으로 적고, 빈 줄에 <b>/</b>를 입력해 코드 블록을 고르세요. 명령어, 예상 결과, 실제로 달랐던 점을 차례로 적으면 다음에 그대로 따라 할 수 있습니다. 화면 캡처도 붙여넣을 수 있어요.</p>
        <h3>폴더처럼 정리하기</h3>
        <p><b>새 페이지</b>로 큰 주제를 만들고, 그 안에 하위 페이지를 계속 추가하세요. 제목이나 아이콘을 누르면 바꿀 수 있습니다. 왼쪽 목차에서 글을 다른 제목 위로 끌면 그 아래로 들어갑니다. 휴대폰에서는 <b>⋯ → 다른 위치로 이동</b>을 선택하세요.</p>
        <h3>저장하고 공유하기</h3>
        <p>비공개 글은 이 브라우저에 저장됩니다. 브라우저 데이터를 삭제하기 전에 전체 글을 내려받으세요. 개인 기기에서는 <b>이 브라우저에서 로그인 유지</b>를 켜세요. 해제하려면 왼쪽 아래 <b>연결 관리 → 로그아웃</b>을 누르세요.</p>
        <p><b>공유 → 웹에 공개 → 링크 복사</b> 순서로 글을 공유하세요. 상위 페이지가 비공개이면 그 안의 글도 보이지 않습니다. 연결 후 공개 글을 수정하면 GitHub에 자동 반영됩니다. 공개된 이전 버전은 Git 기록에 남습니다.</p>
        <h3>복원과 백업</h3>
        <p>잘못 지운 글은 왼쪽 휴지통에서 비공개로 복원하세요. 아래 버튼으로 전체 글과 목차를 JSON 파일로 보관할 수 있습니다. 공개한 이미지는 주소로 포함됩니다.</p>
      </div>
      <div className="dialogActions"><button onClick={downloadDraft}>전체 글 내려받기</button>
        <button className="primary" onClick={close}>닫기</button></div>
    </Modal>}
    {popup && (popup.kind === "search" || popup.kind === "move") && <Modal close={close}
      title={popup.kind === "search" ? "페이지 검색" : "다른 위치로 이동"}>
      <div className="modalSearch"><Search size={18}/>
        <input placeholder={popup.kind === "search" ? "제목, 본문, #키워드 검색" : "상위 페이지 찾기"} value={search}
          onChange={e => setSearch(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && matches[0] && popup.kind === "search") go(matches[0].id);
          }}/>
      </div>
      {popup.kind === "search" && <div className="searchHint">
        <span role="status">{matches.length}개 페이지</span>
        <span>여러 단어를 함께 검색할 수 있어요. 예) #TTA 엔트로피</span>
      </div>}
      <div className="results" key={search}>
        {popup.kind === "move" && <button onClick={() => move(popup.id, null, "inside")}><House size={17}/>최상위로 이동</button>}
        {matches.map(item => <button key={item.id} onClick={() => popup.kind === "move" ? move(popup.id, item.id, "inside") : go(item.id)}>
          <PageIcon icon={item.icon}/><span className="resultText"><span className="truncate">{pageTitle(docs[item.id])}</span>
            {item.parent && <small className="truncate">{pathTo(tree, item.parent).map(p => pageTitle(docs[p.id])).join(" / ")}</small>}
            {popup.kind === "search" && !!docs[item.id].keywords?.length &&
              <small className="resultTags truncate">{docs[item.id].keywords!.map(tag => "#" + tag).join("  ")}</small>}
          </span>
        </button>)}
        {!matches.length && <p className="empty">일치하는 페이지가 없습니다.</p>}
      </div>
    </Modal>}
    {popup?.kind === "icons" && target && <Modal title="아이콘 변경" close={close}>
      <div className="iconsGrid">{iconNames.map(icon => <button key={icon} title={iconLabels[icon]} aria-label={iconLabels[icon]}
        onClick={() => { changeItem(target.id, { icon }); close(); }} className={icon === target.icon ? "selected" : ""}>
        <PageIcon icon={icon} size={24}/>
      </button>)}</div>
    </Modal>}
    {popup?.kind === "trash" && target && <Modal title="휴지통으로 이동" close={close}>
      <p>‘{pageTitle(docs[target.id])}’ 페이지와 그 아래의 글을 함께 옮깁니다. 휴지통에서 복원할 수 있습니다.</p>
      <div className="dialogActions"><button onClick={close}>취소</button><button className="remove" onClick={() => trash(target.id)}>이동</button></div>
    </Modal>}
    {popup?.kind === "share" && <Modal title={target ? pageTitle(docs[target.id]) : "연구·개발 노트"} close={close}>
      {editable && target && <div className="publish">
        <Globe2 size={19}/><span>웹에 공개</span>
        <button role="switch" aria-label="웹에 공개" aria-checked={target.published} disabled={!!hiddenParent || status !== "saved" || !book.signedIn}
          onClick={() => changeItem(target.id, { published: !target.published })}><i/></button>
      </div>}
      {editable && target && book.signedIn && <p>공개했던 글과 이미지는 이후 숨겨도 Git 기록에 남습니다.</p>}
      {hiddenParent ? <p>‘{pageTitle(docs[hiddenParent.id])}’ 상위 페이지를 먼저 공개하면 공유할 수 있습니다.</p> :
        target && !target.published ? <p>비공개 초안은 현재 브라우저에만 저장됩니다. 공개를 켜면 이 글과 공개로 설정한 하위 글이 함께 올라갑니다.</p> :
          <p>{target ? "링크를 가진 누구나 이 페이지를 읽을 수 있습니다." : "방문자는 공개한 페이지만 읽을 수 있습니다."}</p>}
      {!hiddenParent && (!target || target.published) && <div className="copyBox">
        <Link2 size={16}/><span className="truncate">{new URL(publicUrl(sharedItem), window.location.origin).href}</span>
        <button className="primary" disabled={status !== "saved"} onClick={() => void copyLink(sharedItem)}><Copy size={15}/>링크 복사</button>
      </div>}
      <div className="dialogActions"><button onClick={close}>닫기</button></div>
    </Modal>}
    {notice && <div role="status" className="toast"><Check size={16}/>{notice}</div>}
  </div>;
}
