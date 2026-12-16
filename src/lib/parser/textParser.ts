import type { Option } from '../../types';
import { isFixedOption, LETTERS, normalizeForCompare } from './normalize';

export interface ParsedQuestion {
  number?: number;
  text: string;
  options: Option[];
  correct: number[];
  explanation: string;
  tags: string[];
  errors: string[];
  /** Đáp án ghi dạng chữ/ký tự (chưa quy đổi) */
  answerRaw?: string;
}

interface Draft {
  number?: number;
  text: string;
  options: { text: string; marked: boolean }[];
  answerRaw?: string;
  explanation: string;
  tags: string[];
}

// "Câu 1:", "Câu hỏi 12.", "Question 3)", "Bài 2 -"
const Q_START = /^(?:câu|cau|question|bài|bai)\s*(?:hỏi\s*|hoi\s*)?(\d+)\s*[:.)\-–/]?\s*(.*)$/i;
// "1. ...", "1) ...", "1/ ...", "1: ..."
const Q_NUM = /^(\d{1,5})\s*[.):/]\s*(.+)$/;
// "A. ...", "a) ...", "(B) ...", "*C. ...", "**D. ...**"
const OPT = /^(?:[-•]\s+)?(\*{1,2}|✓|✔|\[x\]|\(x\))?\s*\(?([A-Ja-j])\s*[.):\]]\s*(.*)$/;
const ANS_LONG =
  /^(?:=>\s*)?(?:đáp\s*án(?:\s*đúng)?|dap\s*an(?:\s*dung)?|answer|correct\s*answer|đáp\s*số)\s*[:.\-–=]?\s*(.+)$/i;
const ANS_SHORT = /^(?:đa|da|ans|key|chọn|chon|kq|kết\s*quả)\s*[:=]\s*(.+)$/i;
const EXP =
  /^(?:giải\s*thích|giai\s*thich|lời\s*giải|loi\s*giai|gt|explanation|explain|hướng\s*dẫn|huong\s*dan)\s*[:.\-–]\s*(.*)$/i;
const TAGS = /^(?:tags?|chủ\s*đề|chu\s*de)\s*:\s*(.*)$/i;
const KEY_HEADER =
  /^(?:bảng\s*|bang\s*)?(?:đáp\s*án|dap\s*an|answer\s*key|answers|key)\s*(?:tham\s*khảo)?\s*:?\s*$/i;
const KEY_PAIR = /(\d{1,5})\s*[.\-:)=]?\s*([A-J](?:\s*,\s*[A-J])*)(?![A-Za-zÀ-ỹ])/g;
const POINTS = /^\(\s*[\d.,]+\s*(?:điểm|đ|points?|pts?)\s*\)\s*[:.]?\s*/i;
const SUFFIX_MARK = /\s*(\(\*\)|\*|✓|✔|\((?:đúng|dung|correct)\))\s*$/i;

function letterIndex(ch: string): number {
  return LETTERS.indexOf(ch.toUpperCase());
}

function cleanOptionText(raw: string, prefixMarker?: string): { text: string; marked: boolean } {
  let text = raw.trim();
  let marked = !!prefixMarker && prefixMarker !== '**';
  if (prefixMarker === '**' && text.endsWith('**')) {
    marked = true;
    text = text.slice(0, -2).trim();
  }
  const bold = text.match(/^\*\*(.+)\*\*$/);
  if (bold) {
    marked = true;
    text = bold[1].trim();
  }
  if (SUFFIX_MARK.test(text)) {
    marked = true;
    text = text.replace(SUFFIX_MARK, '').trim();
  }
  return { text, marked };
}

/** Tách dòng có nhiều lựa chọn: "A. 1   B. 2   C. 3" hoặc "Câu hỏi? A. x B. y" */
function splitInline(
  line: string,
  expected: number,
): { prefix: string; parts: { text: string; marked: boolean }[] } | null {
  const re = /(^|\s)(\*{1,2}|✓|✔)?\(?([A-Ja-j])[.)]\s+/g;
  const chain: { start: number; end: number; marker?: string }[] = [];
  let upper: boolean | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const idx = letterIndex(m[3]);
    const isUpper = m[3] === m[3].toUpperCase();
    const next = chain.length === 0 ? null : expected + chain.length;
    if (chain.length === 0) {
      const startExp = m.index === 0 ? expected : 0;
      if (idx !== startExp) continue;
      if (m.index > 0 && expected !== 0) continue;
      upper = isUpper;
    } else if (idx !== next || isUpper !== upper) {
      continue;
    }
    chain.push({ start: m.index + m[1].length, end: m.index + m[0].length, marker: m[2] });
  }
  if (chain.length < 2) return null;
  const prefix = line.slice(0, chain[0].start).trim();
  const parts = chain.map((c, i) => {
    const raw = line.slice(c.end, i + 1 < chain.length ? chain[i + 1].start : undefined);
    return cleanOptionText(raw, c.marker);
  });
  return { prefix, parts };
}

function parseKeyPairs(line: string): [number, string][] {
  const out: [number, string][] = [];
  for (const m of line.matchAll(KEY_PAIR)) out.push([Number(m[1]), m[2]]);
  return out;
}

/** Dòng chỉ gồm các cặp "1.A 2.B 3-C" (ít nhất 3 cặp) */
function isKeyLine(line: string): boolean {
  const pairs = parseKeyPairs(line);
  if (pairs.length < 3) return false;
  const rest = line.replace(KEY_PAIR, '').replace(/[\s,;|]+/g, '');
  return rest.length === 0;
}

/** Quy đổi giá trị đáp án ("B", "A, C", "A và C", "Hà Nội") sang chỉ số lựa chọn */
export function resolveAnswer(raw: string, options: { text: string }[]): number[] | null {
  const v = raw.trim().replace(/^[\s:=]+/, '');
  const m = v.match(
    /^\(?\s*([A-J](?:\s*(?:,|;|&|\+|\/|và|va|and|\s)\s*[A-J])*)\s*\)?(?=$|[\s.:,)\-–])/i,
  );
  if (m) {
    const letters = m[1].match(/(?<![A-Za-zÀ-ỹ])[A-J](?![A-Za-zÀ-ỹ])/gi) ?? [];
    const idx = [...new Set(letters.map(letterIndex))].sort((a, b) => a - b);
    if (idx.length) return idx;
  }
  const nv = normalizeForCompare(v);
  if (!nv) return null;
  const exact = options.findIndex((o) => normalizeForCompare(o.text) === nv);
  if (exact >= 0) return [exact];
  const partial = options.findIndex((o) => {
    const no = normalizeForCompare(o.text);
    return no.length > 0 && (nv.includes(no) || no.includes(nv));
  });
  return partial >= 0 ? [partial] : null;
}

function finalize(d: Draft): ParsedQuestion {
  const options: Option[] = d.options.map((o) => ({
    text: o.text.trim(),
    ...(isFixedOption(o.text) ? { fixed: true } : {}),
  }));
  const errors: string[] = [];
  let correct: number[] = [];
  if (d.answerRaw) {
    const r = resolveAnswer(d.answerRaw, options);
    if (!r) errors.push(`Không hiểu đáp án "${d.answerRaw}"`);
    else correct = r;
  }
  if (!correct.length) {
    correct = d.options.flatMap((o, i) => (o.marked ? [i] : []));
  }
  const text = d.text.trim();
  if (!text) errors.push('Thiếu nội dung câu hỏi');
  if (options.length < 2) errors.push('Cần ít nhất 2 lựa chọn');
  if (options.some((o) => !o.text)) errors.push('Có lựa chọn bị trống');
  if (!correct.length && !errors.some((e) => e.startsWith('Không hiểu'))) errors.push('Chưa có đáp án đúng');
  const bad = correct.filter((i) => i >= options.length);
  if (bad.length) errors.push(`Đáp án ${bad.map((i) => LETTERS[i]).join(', ')} không khớp lựa chọn nào`);
  return {
    number: d.number,
    text,
    options,
    correct,
    explanation: d.explanation.trim(),
    tags: d.tags,
    errors,
    answerRaw: d.answerRaw,
  };
}

/**
 * Phân tích văn bản thô thành danh sách câu hỏi trắc nghiệm.
 * Hỗ trợ: "Câu 1:", "1.", "Question 1"; lựa chọn A. / A) / a. / (A);
 * đáp án bằng dấu *, in đậm **...**, dòng "Đáp án: B", hoặc bảng đáp án cuối bài.
 */
export function parseText(input: string): ParsedQuestion[] {
  const lines = input.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').split('\n');
  const drafts: Draft[] = [];
  const key = new Map<number, string>();
  let cur: Draft | null = null;
  let last: 'text' | 'option' | 'answer' | 'explanation' = 'text';
  let blank = false;
  let keyMode = false;

  const start = (text: string, number?: number) => {
    cur = { number, text: text.replace(POINTS, ''), options: [], explanation: '', tags: [] };
    drafts.push(cur);
    last = 'text';
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/ /g, ' ').trim();
    if (!line) {
      blank = true;
      continue;
    }
    const wasBlank = blank;
    blank = false;

    if (keyMode) {
      const pairs = parseKeyPairs(line);
      if (pairs.length && !Q_START.test(line)) {
        for (const [n, a] of pairs) key.set(n, a);
        continue;
      }
      keyMode = false;
    }
    if (KEY_HEADER.test(line)) {
      keyMode = true;
      continue;
    }
    if (isKeyLine(line)) {
      for (const [n, a] of parseKeyPairs(line)) key.set(n, a);
      continue;
    }

    const c = cur as Draft | null;

    const qs = line.match(Q_START);
    const qn = !qs ? line.match(Q_NUM) : null;
    if (qs || (qn && (!c || c.options.length >= 2))) {
      const m = (qs ?? qn)!;
      start('', Number(m[1]));
      const rest = m[2] ?? '';
      const inl = splitInline(rest, 0);
      if (inl && inl.prefix) {
        cur!.text = inl.prefix.replace(POINTS, '');
        cur!.options.push(...inl.parts);
        last = 'option';
      } else {
        cur!.text = rest.replace(POINTS, '');
      }
      continue;
    }

    if (c && c.options.length > 0) {
      const a = line.match(ANS_LONG) ?? line.match(ANS_SHORT);
      if (a) {
        c.answerRaw = a[1].trim();
        last = 'answer';
        continue;
      }
      const e = line.match(EXP);
      if (e) {
        c.explanation = e[1];
        last = 'explanation';
        continue;
      }
      const t = line.match(TAGS);
      if (t) {
        c.tags = t[1].split(/[,;]/).map((s) => s.trim()).filter(Boolean);
        continue;
      }
    }

    // Lựa chọn (một hoặc nhiều trên cùng dòng)
    const expected = c ? c.options.length : 0;
    const inline = splitInline(line, expected);
    if (inline && (c || inline.prefix)) {
      if (inline.prefix) {
        if (!c || (c.options.length >= 2 && wasBlank)) start(inline.prefix);
        else cur!.text += (cur!.text ? '\n' : '') + inline.prefix;
      }
      cur!.options.push(...inline.parts);
      last = 'option';
      continue;
    }
    const om = line.match(OPT);
    if (om && c && letterIndex(om[2]) === c.options.length && !(wasBlank && c.options.length >= 2)) {
      c.options.push(cleanOptionText(om[3], om[1]));
      last = 'option';
      continue;
    }

    // Dòng văn bản thường
    if (!c || (wasBlank && c.options.length >= 2) || (last === 'answer' && c.options.length >= 2)) {
      start(line);
      continue;
    }
    if (last === 'text' || c.options.length === 0) {
      c.text += (c.text ? '\n' : '') + line;
    } else if (last === 'option') {
      const o = c.options[c.options.length - 1];
      const extra = cleanOptionText(line);
      o.text += ' ' + extra.text;
      o.marked ||= extra.marked;
    } else if (last === 'explanation') {
      c.explanation += '\n' + line;
    }
  }

  // Áp dụng bảng đáp án cuối bài
  if (key.size) {
    drafts.forEach((d, i) => {
      if (d.answerRaw || d.options.some((o) => o.marked)) return;
      const a = key.get(d.number ?? i + 1);
      if (a) d.answerRaw = a;
    });
  }
  return drafts.map(finalize);
}

/** Chuyển một câu hỏi đã phân tích về văn bản (dùng cho sửa tại chỗ và xuất mẫu) */
export function questionToText(q: { text: string; options: Option[]; correct: number[]; explanation?: string }, n?: number): string {
  const lines = [`${n ? `Câu ${n}: ` : ''}${q.text}`];
  q.options.forEach((o, i) => lines.push(`${LETTERS[i]}. ${o.text}`));
  lines.push(`Đáp án: ${q.correct.map((i) => LETTERS[i]).join(', ')}`);
  if (q.explanation) lines.push(`Giải thích: ${q.explanation}`);
  return lines.join('\n');
}
