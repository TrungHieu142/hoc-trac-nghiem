import type { Option } from '../../types';
import { isFixedOption, LETTERS, removeDiacritics } from './normalize';
import { resolveAnswer, type ParsedQuestion } from './textParser';

export type ColumnRole = 'question' | 'option' | 'answer' | 'explanation' | 'tags' | 'ignore';

export interface ColumnMapping {
  headerRow: boolean;
  roles: ColumnRole[];
}

function norm(h: unknown): string {
  return removeDiacritics(String(h ?? '')).toLowerCase().replace(/\s+/g, ' ').trim();
}

export function guessRole(header: unknown): ColumnRole {
  const h = norm(header);
  if (!h) return 'ignore';
  if (/^(cau hoi|noi dung|de bai|question|cau)$/.test(h) || /cau hoi|question|noi dung/.test(h)) return 'question';
  if (/^(dap an|dap an dung|answer|correct|key|da|ket qua)$/.test(h) || /dap an dung|correct answer/.test(h)) return 'answer';
  if (/^([a-j]|dap an [a-j]|lua chon [a-j]|phuong an [a-j]|option ?[a-j1-9]|lua chon ?\d|phuong an ?\d|choice ?[a-j1-9])$/.test(h)) return 'option';
  if (/giai thich|explanation|loi giai|huong dan/.test(h)) return 'explanation';
  if (/^(tags?|chu de|nhom|topic)$/.test(h)) return 'tags';
  return 'ignore';
}

/** Đoán cách ghép cột từ dòng đầu tiên */
export function guessMapping(rows: unknown[][]): ColumnMapping {
  const first = rows[0] ?? [];
  const roles = first.map(guessRole);
  const headerRow = roles.includes('question') || roles.filter((r) => r === 'option').length >= 2;
  if (headerRow) return { headerRow, roles };
  // Không có tiêu đề: cột 1 = câu hỏi, các cột giữa = lựa chọn, cột cuối = đáp án
  const width = Math.max(...rows.slice(0, 20).map((r) => r.length), 0);
  const guessed: ColumnRole[] = Array.from({ length: width }, (_, i) =>
    i === 0 ? 'question' : i === width - 1 ? 'answer' : 'option',
  );
  return { headerRow: false, roles: guessed };
}

export function parseRows(rows: unknown[][], mapping: ColumnMapping): ParsedQuestion[] {
  const data = mapping.headerRow ? rows.slice(1) : rows;
  const out: ParsedQuestion[] = [];
  data.forEach((row, r) => {
    if (!row || row.every((c) => String(c ?? '').trim() === '')) return;
    let text = '';
    let answer = '';
    let explanation = '';
    let tags: string[] = [];
    const options: Option[] = [];
    mapping.roles.forEach((role, i) => {
      const v = String(row[i] ?? '').trim();
      if (role === 'question') text += (text ? '\n' : '') + v;
      else if (role === 'option' && v) options.push({ text: v, ...(isFixedOption(v) ? { fixed: true } : {}) });
      else if (role === 'answer') answer = v;
      else if (role === 'explanation') explanation = v;
      else if (role === 'tags') tags = v.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
    });
    const errors: string[] = [];
    let correct: number[] = [];
    if (answer) {
      // "2" hoặc "1,3" (đánh số từ 1) cũng được chấp nhận
      if (/^\d+(\s*[,;]\s*\d+)*$/.test(answer)) correct = answer.split(/[,;]/).map((s) => Number(s.trim()) - 1);
      else correct = resolveAnswer(answer, options) ?? [];
      if (!correct.length) errors.push(`Không hiểu đáp án "${answer}"`);
    } else errors.push('Chưa có đáp án đúng');
    if (!text) errors.push('Thiếu nội dung câu hỏi');
    if (options.length < 2) errors.push('Cần ít nhất 2 lựa chọn');
    const bad = correct.filter((i) => i < 0 || i >= options.length);
    if (bad.length) errors.push(`Đáp án ${bad.map((i) => LETTERS[i] ?? i + 1).join(', ')} không khớp lựa chọn nào`);
    out.push({ number: r + 1, text, options, correct, explanation, tags, errors, answerRaw: answer });
  });
  return out;
}

/** JSON: mảng [{question|text, options: string[] | {A:..}, answer|correct, explanation, tags}] */
export function parseJsonQuestions(data: unknown): ParsedQuestion[] {
  const arr: unknown[] = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { questions?: unknown[] }).questions)
      ? (data as { questions: unknown[] }).questions
      : [];
  return arr.map((raw, i) => {
    const o = (raw ?? {}) as Record<string, unknown>;
    const text = String(o.question ?? o.text ?? o.cauHoi ?? '').trim();
    let opts: string[] = [];
    const rawOpts = o.options ?? o.choices ?? o.answers ?? o.luaChon;
    if (Array.isArray(rawOpts)) opts = rawOpts.map((x) => (typeof x === 'object' && x ? String((x as Option).text ?? '') : String(x)));
    else if (rawOpts && typeof rawOpts === 'object') opts = Object.values(rawOpts as Record<string, unknown>).map(String);
    const options: Option[] = opts.map((t) => ({ text: t.trim(), ...(isFixedOption(t) ? { fixed: true } : {}) }));
    const rawAns = o.correct ?? o.answer ?? o.dapAn;
    let correct: number[] = [];
    const toIdx = (v: unknown): number[] => {
      if (typeof v === 'number') return [v];
      if (typeof v === 'string') return resolveAnswer(v, options) ?? [];
      return [];
    };
    if (Array.isArray(rawAns)) correct = rawAns.flatMap(toIdx);
    else correct = toIdx(rawAns);
    const errors: string[] = [];
    if (!text) errors.push('Thiếu nội dung câu hỏi');
    if (options.length < 2) errors.push('Cần ít nhất 2 lựa chọn');
    if (!correct.length) errors.push('Chưa có đáp án đúng');
    if (correct.some((c) => c < 0 || c >= options.length)) errors.push('Đáp án không khớp lựa chọn nào');
    const tags = Array.isArray(o.tags) ? o.tags.map(String) : typeof o.tags === 'string' ? o.tags.split(',').map((s) => s.trim()).filter(Boolean) : [];
    return {
      number: i + 1,
      text,
      options,
      correct: [...new Set(correct)].sort((a, b) => a - b),
      explanation: String(o.explanation ?? o.giaiThich ?? ''),
      tags,
      errors,
    };
  });
}
