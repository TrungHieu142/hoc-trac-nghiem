import type { Option } from '../../types';

export function removeDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/** Chuẩn hóa để so sánh: chữ thường, gộp khoảng trắng, bỏ dấu câu (giữ dấu tiếng Việt) */
export function normalizeForCompare(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[*_`~"'“”‘’.,;:!?()[\]{}<>/\\|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Khóa phát hiện trùng: nội dung câu hỏi + tập lựa chọn (không phụ thuộc thứ tự) */
export function makeNormText(text: string, options: Option[]): string {
  const opts = options.map((o) => normalizeForCompare(o.text)).sort();
  return `${normalizeForCompare(text)}||${opts.join('|')}`.slice(0, 1000);
}

export function makeSearchText(text: string, options: Option[], explanation = ''): string {
  return removeDiacritics(
    [text, ...options.map((o) => o.text), explanation].join(' ').toLowerCase(),
  ).replace(/\s+/g, ' ');
}

const FIXED_RE =
  /(tất cả|tat ca|cả \w+ (đều|và)|ca \w+ (deu|va)|cả hai|cả ba|cả [a-j] (và|,)|không có (đáp án|câu|phương án|ý) nào|không (đáp án|câu|phương án) nào|đáp án khác|all of the above|none of the above|both [a-j] and|all are correct|^cả [a-j],? ?[a-j]|các (đáp án|câu|ý|phương án) trên)/i;

/** Lựa chọn kiểu "Tất cả các đáp án trên" phải giữ nguyên vị trí khi xáo */
export function isFixedOption(text: string): boolean {
  return FIXED_RE.test(text.trim());
}

export const LETTERS = 'ABCDEFGHIJ';

export function letterOf(i: number): string {
  return LETTERS[i] ?? String(i + 1);
}
