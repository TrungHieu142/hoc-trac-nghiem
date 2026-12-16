import { db, getMeta, setMeta } from './db';
import { createDeck, importQuestions } from './repo';
import { parseText } from '../lib/parser/textParser';

const SAMPLE = `Câu 1: Thủ đô của Việt Nam là thành phố nào?
A. Huế
B. Hà Nội
C. Đà Nẵng
D. TP. Hồ Chí Minh
Đáp án: B
Giải thích: Hà Nội là thủ đô của nước Việt Nam thống nhất từ năm 1976.

Câu 2: Sông nào dài nhất thế giới (theo cách đo phổ biến)?
A. Sông Amazon
B. Sông Dương Tử
C. Sông Nin
D. Sông Mê Kông
Đáp án: C

Câu 3: Hành tinh nào lớn nhất trong Hệ Mặt Trời?
A. Sao Thổ
B. Sao Mộc
C. Trái Đất
D. Sao Hải Vương
Đáp án: B
Giải thích: Sao Mộc có khối lượng gấp khoảng 318 lần Trái Đất.

Câu 4: Công thức hóa học của nước là gì?
A. H2O
B. CO2
C. O2
D. NaCl
Đáp án: A

Câu 5: Những số nào sau đây là số nguyên tố?
A. 2
B. 9
C. 11
D. 15
Đáp án: A, C
Giải thích: Câu có nhiều đáp án đúng — hãy chọn tất cả rồi bấm "Kiểm tra".

Câu 6: Đỉnh núi cao nhất Việt Nam là?
A. Pu Ta Leng
B. Fansipan
C. Bạch Mộc Lương Tử
D. Tây Côn Lĩnh
Đáp án: B

Câu 7: Ai là tác giả của "Truyện Kiều"?
A. Nguyễn Trãi
B. Hồ Xuân Hương
C. Nguyễn Du
D. Nguyễn Đình Chiểu
Đáp án: C

Câu 8: 1 byte bằng bao nhiêu bit?
A. 4
B. 8
C. 16
D. 32
Đáp án: B

Câu 9: Khí nào chiếm tỉ lệ lớn nhất trong khí quyển Trái Đất?
A. Oxy
B. Cacbon điôxít
C. Nitơ
D. Argon
Đáp án: C
Giải thích: Nitơ chiếm khoảng 78% thể tích khí quyển.

Câu 10: Đơn vị đo cường độ dòng điện trong hệ SI là?
A. Vôn
B. Oát
C. Ôm
D. Ampe
Đáp án: D

Câu 11: Đại dương nào lớn nhất thế giới?
A. Đại Tây Dương
B. Ấn Độ Dương
C. Thái Bình Dương
D. Bắc Băng Dương
Đáp án: C

Câu 12: Kết quả của 7 × 8 là?
A. 54
B. 56
C. 58
D. 64
Đáp án: B

Câu 13: Ngôn ngữ nào dùng để tạo kiểu (giao diện) cho trang web?
A. HTML
B. CSS
C. SQL
D. Python
Đáp án: B

Câu 14: Loài vật nào sau đây là động vật có vú?
A. Cá mập
B. Cá heo
C. Chim cánh cụt
D. Cá sấu
Đáp án: B
Giải thích: Cá heo thở bằng phổi và nuôi con bằng sữa.

Câu 15: Chiến thắng Điện Biên Phủ diễn ra vào năm nào?
A. 1945
B. 1954
C. 1968
D. 1975
Đáp án: B

Câu 16: Tốc độ ánh sáng trong chân không xấp xỉ bao nhiêu?
A. 300.000 km/s
B. 150.000 km/s
C. 30.000 km/s
D. 3.000.000 km/s
Đáp án: A

Câu 17: Bộ phận nào của tế bào thực vật thực hiện quang hợp?
A. Ti thể
B. Nhân tế bào
C. Lục lạp
D. Không bào
Đáp án: C

Câu 18: Phương pháp học nào giúp ghi nhớ lâu nhất theo nghiên cứu?
A. Đọc đi đọc lại nhiều lần
B. Tô đậm, gạch chân tài liệu
C. Tự kiểm tra và ôn lại ngắt quãng
D. Tất cả các đáp án trên
Đáp án: C
Giải thích: Tự kiểm tra (active recall) kết hợp ôn ngắt quãng (spaced repetition) hiệu quả hơn hẳn đọc lại. Lựa chọn "Tất cả..." luôn giữ ở cuối khi xáo.

Câu 19: Châu lục nào có diện tích lớn nhất?
A. Châu Phi
B. Châu Á
C. Châu Mỹ
D. Châu Âu
Đáp án: B

Câu 20: Số Pi (π) xấp xỉ bằng?
A. 2,71
B. 1,41
C. 3,14
D. 1,61
Đáp án: C
`;

let running: Promise<void> | null = null;

/** Tạo bộ đề mẫu ở lần mở đầu tiên */
export function seedIfFirstRun() {
  running ??= seed();
  return running;
}

async function seed() {
  if (await getMeta('seeded', false)) return;
  await setMeta('seeded', true);
  if ((await db.decks.count()) > 0) return;
  const deckId = await createDeck('Bộ đề mẫu – Kiến thức chung', 'Bộ đề thử để làm quen với ứng dụng', '#4f46e5');
  await importQuestions(deckId, parseText(SAMPLE), 'keep');
}
