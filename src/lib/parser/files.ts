import { isNative, saveNative } from '../native';

export type FileContent =
  | { kind: 'text'; text: string }
  | { kind: 'rows'; rows: unknown[][]; sheetNames: string[]; sheets: Record<string, unknown[][]> }
  | { kind: 'json'; data: unknown };

/** Đọc .docx và đánh dấu các đoạn in đậm bằng **...** để nhận ra đáp án đúng */
async function readDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const buf = await file.arrayBuffer();
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: buf });
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const lines: string[] = [];
  doc.body.querySelectorAll('p, li, td, h1, h2, h3, h4').forEach((el) => {
    if (el.querySelector('p, li')) return; // tránh lặp nội dung lồng nhau
    const text = (el.textContent ?? '').trim();
    if (!text) {
      lines.push('');
      return;
    }
    const strong = Array.from(el.querySelectorAll('strong, b'))
      .map((s) => s.textContent ?? '')
      .join('')
      .trim();
    // Lựa chọn được in đậm (bỏ qua ký tự "A." ở đầu) => đáp án đúng
    const body = text.replace(/^\(?[A-Ja-j][.)]\s*/, '');
    const isOption = body !== text;
    if (isOption && strong && strong.length >= body.length * 0.6) {
      lines.push(`**${text}**`);
    } else {
      lines.push(text);
    }
    // Ảnh trong đoạn
    el.querySelectorAll('img').forEach((img) => lines.push(`![](${img.getAttribute('src')})`));
  });
  return lines.join('\n');
}

export async function readImportFile(file: File): Promise<FileContent> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.docx')) return { kind: 'text', text: await readDocx(file) };
  if (name.endsWith('.json')) return { kind: 'json', data: JSON.parse(await file.text()) };
  if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv') || name.endsWith('.ods')) {
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = name.endsWith('.csv')
      ? XLSX.read(new TextDecoder('utf-8').decode(buf), { type: 'string' })
      : XLSX.read(buf, { type: 'array' });
    const sheets: Record<string, unknown[][]> = {};
    for (const s of wb.SheetNames) {
      sheets[s] = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[s], { header: 1, defval: '', blankrows: false });
    }
    return { kind: 'rows', rows: sheets[wb.SheetNames[0]] ?? [], sheetNames: wb.SheetNames, sheets };
  }
  return { kind: 'text', text: await file.text() };
}

export async function downloadBlob(blob: Blob, filename: string) {
  if (isNative) return saveNative(blob, filename);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadText(text: string, filename: string, type = 'text/plain;charset=utf-8') {
  return downloadBlob(new Blob([text], { type }), filename);
}

export async function downloadXlsx(rows: unknown[][], filename: string, sheetName = 'CauHoi') {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = rows[0]?.map((_, i) => ({ wch: i === 0 ? 50 : 22 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  await downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
}

export const SAMPLE_TEXT = `Câu 1: Thủ đô của Việt Nam là?
A. Huế
B. Hà Nội
C. Đà Nẵng
D. TP. Hồ Chí Minh
Đáp án: B
Giải thích: Hà Nội là thủ đô từ năm 1945 (và chính thức của nước Việt Nam thống nhất từ 1976).

Câu 2: Những số nào là số nguyên tố?
A. 2
B. 4
C. 7
D. 9
Đáp án: A, C

Câu 3: Nước sôi ở bao nhiêu độ C (áp suất tiêu chuẩn)?
A. 90
*B. 100
C. 110
D. Tất cả các đáp án trên

Câu 4: Hành tinh lớn nhất Hệ Mặt Trời? A. Trái Đất B. Sao Mộc C. Sao Hỏa D. Sao Kim
Đáp án: B
`;

export const SAMPLE_SHEET: unknown[][] = [
  ['Câu hỏi', 'A', 'B', 'C', 'D', 'Đáp án', 'Giải thích', 'Tags'],
  ['Thủ đô của Việt Nam là?', 'Huế', 'Hà Nội', 'Đà Nẵng', 'TP. Hồ Chí Minh', 'B', 'Hà Nội là thủ đô.', 'địa lý'],
  ['Những số nào là số nguyên tố?', '2', '4', '7', '9', 'A, C', '', 'toán'],
  ['Hành tinh lớn nhất Hệ Mặt Trời?', 'Trái Đất', 'Sao Mộc', 'Sao Hỏa', 'Sao Kim', 'B', '', 'khoa học'],
];
