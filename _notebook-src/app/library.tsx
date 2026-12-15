"use client";

import { useRef, useState, type MouseEvent, type DragEvent, type ReactNode } from "react";
import {
  BookOpen, Bot, Braces, ChevronDown, ChevronRight, ClipboardList, CircleHelp,
  Ellipsis, FileText, FlaskConical, Folder, FolderKanban, Folders, House, Lightbulb,
  LockKeyhole, Network, NotebookText, PanelLeftClose, Plus, Search,
  SquareTerminal, Star, Trash2, X, HardDrive, PencilLine, GitBranch, Clock3, FilePlus2,
} from "lucide-react";
import {
  editUrl, publicUrl, formatDate, noteUrl, pageTitle, pathTo, type IconName, type Notebook,
  type PageItem, type Placement,
} from "@/lib/notes";

const symbols = {
  paper: BookOpen, agent: Bot, terminal: SquareTerminal, project: FolderKanban,
  note: FileText, network: Network, book: NotebookText, code: Braces, flask: FlaskConical,
  ideas: Lightbulb, folder: Folder, list: ClipboardList,
};
export const iconLabels: Record<IconName, string> = {
  paper: "논문", agent: "에이전트", terminal: "터미널", project: "프로젝트", note: "문서",
  network: "연결", book: "책", code: "코드", flask: "실험", ideas: "아이디어", folder: "폴더", list: "목록",
};
export function PageIcon({ icon, size = 17 }: { icon: IconName; size?: number }) {
  const Symbol = symbols[icon] || FileText;
  return <Symbol size={size} strokeWidth={1.8} aria-hidden="true"/>;
}

export interface LibraryProps {
  tree: PageItem[];
  book: Notebook;
  current: string;
  go: (id: string) => void;
  add: (parent: string | null) => void;
  more: (id: string, event: MouseEvent<HTMLButtonElement>) => void;
}

export function PageLink({ id, go, children, className, ...props }: {
  id: string; go: (id: string) => void; children: ReactNode; className?: string;
} & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} href={noteUrl(id)} className={className} draggable={false}
    onClick={event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      go(id);
    }}>{children}</a>;
}

type SidebarProps = LibraryProps & {
  toggle: () => void;
  openSearch: () => void;
  openHelp: () => void;
  move: (id: string, target: string | null, placement: Placement) => void;
  expanded: Set<string>;
  expand: (id: string) => void;
  connection: () => void;
};

export function Sidebar({ book, current, tree, go, add, more, openSearch, openHelp, toggle, move, expanded, expand, connection }: SidebarProps) {
  const dragging = useRef("");
  const [drop, setDrop] = useState<{ id: string; where: Placement } | null>(null);
  const { editable, docs } = book;
  const favorites = tree.filter(p => p.favorite);
  function dragOver(event: DragEvent, id: string) {
    if (!dragging.current || !editable || dragging.current === id) return;
    event.preventDefault();
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientY - top) / height;
    const where = fraction < .26 ? "before" : fraction > .74 ? "after" : "inside";
    event.dataTransfer.dropEffect = "move";
    if (drop?.id !== id || drop?.where !== where) setDrop({ id, where });
  }
  function branch(parent: string | null, depth: number): ReactNode {
    return tree.filter(p => p.parent === parent).map(page => {
      const { id } = page;
      const children = tree.some(item => item.parent === id);
      const show = expanded.has(id) && children;
      const title = pageTitle(docs[id]);
      const selected = current === id;
      return <div key={id} className="branch">
        <div className={"treeRow" + (selected ? " selected" : "") + (drop?.id === id ? " drop-" + drop.where : "")}
          style={{ paddingLeft: 4 + Math.min(7, depth) * 15 }}
          draggable={editable}
          onDragStart={event => {
            dragging.current = id;
            event.dataTransfer.setData("text/plain", id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => { dragging.current = ""; setDrop(null); }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDrop(null); }}
          onDragOver={event => dragOver(event, id)}
          onDrop={event => {
            event.preventDefault();
            if (dragging.current && drop?.id === id) move(dragging.current, id, drop.where);
            setDrop(null);
            dragging.current = "";
          }}>
          {children ? <button className="treeToggle" onClick={() => expand(id)}
            aria-expanded={show} title={show ? "접기" : "펼치기"} aria-label={title + (show ? " 접기" : " 펼치기")}>
            {show ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
          </button> : <span className="treeToggle"/>}
          <PageLink id={id} go={go} title={title} className={"treeLink" + (depth === 0 ? " rootLink" : "")}
            aria-current={selected ? "page" : undefined}>
            <span className={depth === 0 ? "tone-" + page.icon : "mutedIcon"}><PageIcon icon={page.icon}/></span>
            <span className="truncate">{title}</span>
            {!page.published && <LockKeyhole className="lock" size={12}/>}
          </PageLink>
          {editable && <div className="sideActions">
            <button onClick={event => more(id, event)} title="페이지 메뉴" aria-label={title + " 메뉴"}><Ellipsis size={16}/></button>
            <button onClick={() => add(id)} title="하위 페이지 추가" aria-label={title + " 하위 페이지 추가"}><Plus size={16}/></button>
          </div>}
        </div>
        {show && branch(id, depth + 1)}
      </div>;
    });
  }
  return <>
    <div className="identity">
      <PageLink id="home" go={go} className="brand">
        <span className="brandMark"><NotebookText size={20} strokeWidth={2}/></span>
        <span>연구·개발 노트</span>
      </PageLink>
      <button className="iconButton fold" title="사이드바 닫기" aria-label="사이드바 닫기" onClick={toggle}>
        <PanelLeftClose size={18}/><X size={19}/>
      </button>
    </div>
    <div className="quick">
      <button className="searchBox" onClick={openSearch}><Search size={17}/>검색<kbd>Ctrl K</kbd></button>
      <PageLink id="home" go={go} className={"sideNav" + (current === "home" ? " selected" : "")}>
        <House size={17}/>홈
      </PageLink>
      {editable && <button className="sideNav" onClick={() => add(null)}><FilePlus2 size={17}/>새 페이지</button>}
    </div>
    <nav className="tree" aria-label="노트 목차">
      {favorites.length > 0 && <div className="favorites">
        <div className="sideHeading">즐겨찾기</div>
        {favorites.map(page => <PageLink key={page.id} id={page.id} go={go} className="sideNav">
          <Star size={15} className="starred"/><span className="truncate">{pageTitle(docs[page.id])}</span>
        </PageLink>)}
      </div>}
      <div className="sideHeading">페이지
        {editable && <button title="최상위 페이지 추가" aria-label="최상위 페이지 추가" onClick={() => add(null)}><Plus size={17}/></button>}
      </div>
      {branch(null, 0)}
    </nav>
    <div className="sideFoot">
      {editable && <button className="sideNav" onClick={openHelp}><CircleHelp size={16}/>사용 방법</button>}
      {editable && <PageLink id="trash" go={go} className={"sideNav" + (current === "trash" ? " selected" : "")}>
        <Trash2 size={16}/>휴지통</PageLink>}
      {editable ? <>
        <a href={publicUrl(current === 'trash' || !pathTo(tree,current).every(p=>p.published) ? 'home' : current)}
          className="sideNav" target="_blank" rel="noreferrer"><BookOpen size={16}/>공개 화면 보기</a>
        <button onClick={connection} className="account accountButton">
          {book.signedIn ? <><GitBranch size={19}/>jjh6593 <small>연결 관리</small></> :
            <><HardDrive size={18}/>이 기기에서 편집 중</>}
        </button>
      </> : <a className="sideNav" href={editUrl(current)}><PencilLine size={16}/>편집 화면 열기</a>}
    </div>
  </>;
}

export function NoteList({ items, book, tree, go, more, locations = false }: LibraryProps & { items: PageItem[]; locations?: boolean }) {
  return <div className="noteList">
    {items.map(page => {
      const doc = book.docs[page.id];
      const path = pathTo(tree, page.parent);
      return <div className="noteRow" key={page.id}>
        <PageLink className="noteLink" id={page.id} go={go}>
          <span className="noteGlyph"><PageIcon icon={page.icon} size={18}/></span>
          <span className="noteLabel">
            <span className="rowTitle"><span className="truncate">{pageTitle(doc)}</span>
              {page.favorite && <Star className="starred" size={13}/>}
              {!page.published && <LockKeyhole className="lock" size={13}/>}
            </span>
            {locations && path.length > 0 && <span className="rowPath truncate">{path.map(p => pageTitle(book.docs[p.id])).join("  /  ")}</span>}
          </span>
          {doc.modified > 0 && <time dateTime={new Date(doc.modified).toISOString()}>{formatDate(doc.modified)}</time>}
        </PageLink>
        {book.editable && <button className="iconButton" onClick={event => more(page.id, event)} aria-label={pageTitle(doc) + " 페이지 메뉴"}>
          <Ellipsis size={18}/>
        </button>}
      </div>;
    })}
  </div>;
}

export function LibraryHome(props: LibraryProps) {
  const { tree, book, add, go } = props;
  const [showAll, setShowAll] = useState(false);
  const recent = tree.filter(page => page.parent || !tree.some(child => child.parent === page.id))
    .sort((a,b) => book.docs[b.id].modified - book.docs[a.id].modified);
  return <div className="homeContent">
    <div className="cover">
      <div className="coverText">
        <h1>연구·개발 노트</h1>
        <p>논문을 읽고, 직접 해보며 배운 기록</p>
      </div>
    </div>
    <section className="subjects">
      <div className="sectionHeading"><h2><Folders size={20}/>주제별 노트</h2>
        {book.editable && <button className="subtle" onClick={() => add(null)}><Plus size={16}/>페이지 추가</button>}
      </div>
      <div className="folders">
        {tree.filter(p => !p.parent).map(page => {
          const count = tree.filter(child => child.parent === page.id).length;
          return <PageLink key={page.id} id={page.id} go={go} className={"folder tone-" + page.icon}>
            <span className="folderIcon"><PageIcon icon={page.icon} size={24}/></span>
            <strong className="truncate">{pageTitle(book.docs[page.id])}</strong>
            <span className="count">{count > 0 ? "하위 페이지 " + count + "개" : "단일 페이지"}
              {!page.published && <LockKeyhole size={12}/>}</span>
          </PageLink>;
        })}
      </div>
      {!tree.length && <p className="empty">{book.editable ? "첫 페이지를 추가해 보세요." : "공개된 페이지가 없습니다."}</p>}
    </section>
    {recent.length > 0 && <section className="recent">
      <div className="sectionHeading"><h2><Clock3 size={19}/>최근 수정한 페이지</h2>
        {recent.length > 5 && <button className="subtle" onClick={() => setShowAll(!showAll)}>
          {showAll ? "접기" : "전체 보기"}<ChevronDown size={15} className={showAll ? "flip" : ""}/>
        </button>}
      </div>
      <NoteList {...props} items={showAll ? recent : recent.slice(0,5)} locations/>
    </section>}
  </div>;
}
