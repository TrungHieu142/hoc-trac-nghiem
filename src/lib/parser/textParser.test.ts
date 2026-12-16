import { describe, expect, it } from 'vitest';
import { parseText, resolveAnswer } from './textParser';
import { guessMapping, parseJsonQuestions, parseRows } from './sheetParser';
import { isFixedOption, makeNormText } from './normalize';

const one = (s: string) => {
  const r = parseText(s);
  expect(r).toHaveLength(1);
  return r[0];
};

describe('parseText – nhận dạng câu hỏi', () => {
  it('1. Định dạng chuẩn "Câu 1:" + "Đáp án: B"', () => {
    const q = one(`Câu 1: Thủ đô của Việt Nam là?
A. Huế
B. Hà Nội
C. Đà Nẵng
D. TP.HCM
Đáp án: B`);
    expect(q.text).toBe('Thủ đô của Việt Nam là?');
    expect(q.options.map((o) => o.text)).toEqual(['Huế', 'Hà Nội', 'Đà Nẵng', 'TP.HCM']);
    expect(q.correct).toEqual([1]);
    expect(q.errors).toEqual([]);
  });

  it('2. Đánh dấu đáp án bằng dấu * ở đầu dòng', () => {
    const q = one(`Câu 2. 2 + 2 = ?
A. 3
*B. 4
C. 5`);
    expect(q.correct).toEqual([1]);
    expect(q.options[1].text).toBe('4');
  });

  it('3. Đánh dấu đáp án bằng in đậm **...**', () => {
    const q = one(`1. Màu của lá cây?
**A. Xanh**
B. Đỏ
C. Tím`);
    expect(q.correct).toEqual([0]);
    expect(q.options[0].text).toBe('Xanh');
  });

  it('4. In đậm phần nội dung lựa chọn "C. **text**"', () => {
    const q = one(`Câu 4: Chọn số chẵn
A. 1
B. 3
C. **8**`);
    expect(q.correct).toEqual([2]);
    expect(q.options[2].text).toBe('8');
  });

  it('5. Nhiều đáp án đúng "Đáp án: A, C"', () => {
    const q = one(`Câu 5: Số nguyên tố?
A. 2
B. 4
C. 7
D. 9
Đáp án: A, C`);
    expect(q.correct).toEqual([0, 2]);
  });

  it('6. Lựa chọn dạng A) và chữ thường a.', () => {
    const r = parseText(`Câu 1: X?
A) một
B) hai
ĐA: A

Câu 2: Y?
a. ba
b. bốn
Answer: b`);
    expect(r).toHaveLength(2);
    expect(r[0].correct).toEqual([0]);
    expect(r[1].options.map((o) => o.text)).toEqual(['ba', 'bốn']);
    expect(r[1].correct).toEqual([1]);
  });

  it('7. Lựa chọn dạng (A)', () => {
    const q = one(`Question 7: Pick one
(A) alpha
(B) beta
(C) gamma
Answer: C`);
    expect(q.text).toBe('Pick one');
    expect(q.options).toHaveLength(3);
    expect(q.correct).toEqual([2]);
  });

  it('8. Nhiều lựa chọn trên cùng một dòng', () => {
    const q = one(`Câu 8: Hành tinh lớn nhất?
A. Trái Đất   B. Sao Mộc   C. Sao Hỏa   D. Sao Kim
Đáp án: B`);
    expect(q.options.map((o) => o.text)).toEqual(['Trái Đất', 'Sao Mộc', 'Sao Hỏa', 'Sao Kim']);
    expect(q.correct).toEqual([1]);
  });

  it('9. Câu hỏi và lựa chọn chung một dòng', () => {
    const q = one(`Câu 9: 3 x 3 = ? A. 6 B. 9 C. 12
Đáp án: B`);
    expect(q.text).toBe('3 x 3 = ?');
    expect(q.options.map((o) => o.text)).toEqual(['6', '9', '12']);
    expect(q.correct).toEqual([1]);
  });

  it('10. Bảng đáp án ở cuối bài', () => {
    const r = parseText(`Câu 1: A?
A. x
B. y
Câu 2: B?
A. x
B. y
Câu 3: C?
A. x
B. y

ĐÁP ÁN
1.B 2.A 3-B`);
    expect(r).toHaveLength(3);
    expect(r.map((q) => q.correct)).toEqual([[1], [0], [1]]);
  });

  it('11. Dòng bảng đáp án không có tiêu đề "1A 2B 3A"', () => {
    const r = parseText(`1. P?
A. x
B. y
2. Q?
A. x
B. y
3. R?
A. x
B. y
1A 2B 3A`);
    expect(r.map((q) => q.correct)).toEqual([[0], [1], [0]]);
  });

  it('12. Câu không đánh số, ngăn cách bằng dòng trống', () => {
    const r = parseText(`Thủ đô Pháp?
A. Paris
*B. Lyon

Thủ đô Nhật?
*A. Tokyo
B. Osaka`);
    expect(r).toHaveLength(2);
    expect(r[1].text).toBe('Thủ đô Nhật?');
    expect(r[1].correct).toEqual([0]);
  });

  it('13. Giải thích nhiều dòng và tags', () => {
    const q = one(`Câu 13: H2O là gì?
A. Nước
B. Muối
Đáp án: A
Giải thích: Hai nguyên tử H
và một nguyên tử O.
Tags: hóa học, cơ bản`);
    expect(q.explanation).toBe('Hai nguyên tử H\nvà một nguyên tử O.');
    expect(q.tags).toEqual(['hóa học', 'cơ bản']);
  });

  it('14. Câu hỏi nhiều dòng', () => {
    const q = one(`Câu 14: Cho đoạn code sau:
let x = 1;
x++;
Giá trị của x là?
A. 1
B. 2
Đáp án: B`);
    expect(q.text.split('\n')).toHaveLength(4);
    expect(q.correct).toEqual([1]);
  });

  it('15. Đáp án ghi bằng nội dung thay vì chữ cái', () => {
    const q = one(`Câu 15: Thủ đô Việt Nam?
A. Huế
B. Hà Nội
Đáp án: Hà Nội`);
    expect(q.correct).toEqual([1]);
  });

  it('16. Đánh dấu đáp án ở cuối dòng bằng (*)', () => {
    const q = one(`Câu 16: Chọn đúng
A. Sai
B. Đúng (*)`);
    expect(q.correct).toEqual([1]);
    expect(q.options[1].text).toBe('Đúng');
  });

  it('17. Báo lỗi thiếu đáp án và thiếu lựa chọn', () => {
    const r = parseText(`Câu 1: Không có đáp án
A. x
B. y

Câu 2: Chỉ một lựa chọn
A. x
Đáp án: A`);
    expect(r[0].errors).toContain('Chưa có đáp án đúng');
    expect(r[1].errors).toContain('Cần ít nhất 2 lựa chọn');
  });

  it('18. Báo lỗi đáp án không khớp lựa chọn', () => {
    const q = one(`Câu 1: X?
A. 1
B. 2
Đáp án: D`);
    expect(q.errors.join()).toMatch(/không khớp/);
  });

  it('19. Bỏ điểm số "(0.25 điểm)" và "Câu hỏi 3:"', () => {
    const q = one(`Câu hỏi 3 (0.25 điểm): Một cộng một?
A. 1
B. 2
Đáp án: B`);
    expect(q.text).toBe('Một cộng một?');
  });

  it('20. Đánh dấu "Tất cả các đáp án trên" là cố định', () => {
    const q = one(`Câu 1: X?
A. a
B. b
C. Tất cả các đáp án trên
Đáp án: C`);
    expect(q.options[2].fixed).toBe(true);
    expect(q.options[0].fixed).toBeUndefined();
  });

  it('21. Không nhầm "Đa số" là dòng đáp án', () => {
    const q = one(`Câu 1: Câu nào đúng?
A. Đa số người dân
B. Thiểu số
Đáp án: A`);
    expect(q.options[0].text).toBe('Đa số người dân');
    expect(q.correct).toEqual([0]);
  });

  it('22. Nhiều câu liên tiếp đánh số 1. 2. 3.', () => {
    const r = parseText(`1. A?
A. x
B. y
Đáp án: A
2. B?
A. x
B. y
Đáp án: B`);
    expect(r).toHaveLength(2);
    expect(r[1].correct).toEqual([1]);
  });
});

describe('resolveAnswer', () => {
  const opts = [{ text: 'Huế' }, { text: 'Hà Nội' }, { text: 'Đà Nẵng' }];
  it('hiểu "A và C", "b", "(B)", "B. Hà Nội"', () => {
    expect(resolveAnswer('A và C', opts)).toEqual([0, 2]);
    expect(resolveAnswer('b', opts)).toEqual([1]);
    expect(resolveAnswer('(B)', opts)).toEqual([1]);
    expect(resolveAnswer('B. Hà Nội', opts)).toEqual([1]);
    expect(resolveAnswer('Không biết', opts)).toBeNull();
  });
});

describe('sheet / json', () => {
  it('đoán cột theo tiêu đề và đọc dòng', () => {
    const rows = [
      ['Câu hỏi', 'A', 'B', 'C', 'Đáp án', 'Giải thích'],
      ['1+1?', '1', '2', '3', 'B', 'dễ'],
      ['Số chẵn?', '2', '3', '4', 'A,C', ''],
    ];
    const m = guessMapping(rows);
    expect(m.headerRow).toBe(true);
    const r = parseRows(rows, m);
    expect(r).toHaveLength(2);
    expect(r[0].correct).toEqual([1]);
    expect(r[0].explanation).toBe('dễ');
    expect(r[1].correct).toEqual([0, 2]);
  });

  it('đọc JSON với options dạng mảng hoặc object', () => {
    const r = parseJsonQuestions([
      { question: 'X?', options: ['a', 'b'], answer: 'B' },
      { text: 'Y?', options: { A: 'c', B: 'd' }, correct: [0] },
    ]);
    expect(r[0].correct).toEqual([1]);
    expect(r[1].correct).toEqual([0]);
    expect(r.every((q) => q.errors.length === 0)).toBe(true);
  });
});

describe('normalize', () => {
  it('khóa trùng không phụ thuộc thứ tự lựa chọn và khoảng trắng', () => {
    const a = makeNormText('Thủ đô  Việt Nam?', [{ text: 'Huế' }, { text: 'Hà Nội' }]);
    const b = makeNormText('thủ đô Việt Nam', [{ text: 'Hà Nội' }, { text: 'Huế' }]);
    expect(a).toBe(b);
  });
  it('nhận ra lựa chọn cố định', () => {
    expect(isFixedOption('Cả A và B đều đúng')).toBe(true);
    expect(isFixedOption('None of the above')).toBe(true);
    expect(isFixedOption('Hà Nội')).toBe(false);
  });
});
