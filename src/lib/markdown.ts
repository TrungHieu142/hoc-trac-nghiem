import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({ breaks: true, gfm: true });

const cache = new Map<string, string>();

export function renderMarkdown(src: string, inline = false): string {
  const key = (inline ? 'i:' : 'b:') + src;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const html = DOMPurify.sanitize(
    (inline ? marked.parseInline(src, { async: false }) : marked.parse(src, { async: false })) as string,
  );
  if (cache.size > 500) cache.clear();
  cache.set(key, html);
  return html;
}
