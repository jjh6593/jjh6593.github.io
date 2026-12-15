import { useState } from "react";
import { parseKeywords } from "@/lib/search";

export function Keywords({ tags, editable, select, change }: {
  tags: string[]; editable: boolean; select: (value: string) => void; change: (tags: string[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  if (!editable && !tags.length) return null;
  return <div className="keywords" aria-label="키워드">
    {editing && editable ? <input autoFocus aria-label="키워드 편집" defaultValue={tags.join(", ")}
      placeholder="쉼표나 공백으로 구분하고 Enter를 누르세요"
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.currentTarget.value = tags.join(", ");
          e.currentTarget.blur();
        }
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={e => {
        const next = parseKeywords(e.target.value);
        if (next.join(",") !== tags.join(",")) change(next);
        setEditing(false);
      }}/> : <>
      {tags.map(tag => <button key={tag} title={"같은 키워드로 검색 · " + tag}
        onClick={() => select("#" + tag)}>#{tag}</button>)}
      {editable && <button className="changeKeywords" onClick={() => setEditing(true)}>
        {tags.length ? "키워드 수정" : "＋ 키워드 추가"}
      </button>}
    </>}
  </div>;
}
