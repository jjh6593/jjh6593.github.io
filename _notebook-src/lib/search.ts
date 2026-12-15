import { pageTitle, plainText, type Note, type PageItem } from "./notes";

function normalized(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s_·-]+/g, "");
}

export function parseKeywords(input: string): string[] {
  const tags = new Map<string, string>();
  for (const raw of input.split(/[\s,，#]+/)) {
    const key = normalized(raw);
    if (key && !tags.has(key)) tags.set(key, raw);
  }
  return [...tags.values()];
}

// Only search the pages already visible to the current reader.
export function findPages(tree: PageItem[], docs: Record<string, Note>, query: string) {
  const tokens = query.trim().split(/[\s,，]+/).filter(Boolean).map(raw => ({
    exact: raw.startsWith("#"),
    term: normalized(raw.replace(/^#/, "")),
  })).filter(token => token.term);
  if (!tokens.length) return tree;
  const hits: { item: PageItem; score: number }[] = [];
  for (const item of tree) {
    const doc = docs[item.id];
    const title = normalized(pageTitle(doc));
    const tags = (doc.keywords ?? []).map(normalized);
    let body: string | undefined;
    let score = 0;
    const match = tokens.every(({ exact, term }) => {
      if (tags.includes(term)) score += 6;
      else if (exact) return false;
      else if (title.includes(term)) score += 4;
      else if (tags.some(tag => tag.includes(term))) score += 2;
      else if (!(body ??= normalized(plainText(doc.body))).includes(term)) return false;
      return true;
    });
    if (match) hits.push({ item, score });
  }
  return hits.sort((a, b) => b.score - a.score).map(hit => hit.item);
}
