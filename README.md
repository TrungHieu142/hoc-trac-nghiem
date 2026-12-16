# 📚 Học Trắc Nghiệm

Ứng dụng web giúp **học thuộc câu hỏi trắc nghiệm không giới hạn số lượng**, dựa trên các phương pháp học đã được khoa học chứng minh:

| Phương pháp | Trong ứng dụng |
|---|---|
| Lặp lại ngắt quãng (Spaced Repetition) | Thuật toán **FSRS** lên lịch ôn từng câu đúng lúc sắp quên |
| Truy xuất chủ động (Active Recall) | Chế độ **Nghĩ trước**: ẩn lựa chọn, tự nhớ đáp án rồi mới xem |
| Phản hồi ngay | Hiện đúng/sai + giải thích ngay sau khi chọn |
| Đánh giá mức tự tin | Chắc chắn / Phân vân / Đoán bừa → điều chỉnh lịch ôn |
| Hiệu ứng sửa sai (hypercorrection) | Câu "chắc chắn nhưng sai" được đánh dấu và ưu tiên ôn |
| Học xen kẽ (Interleaving) | Chế độ **Ôn xen kẽ** trộn câu từ nhiều bộ đề |
| Chống học vẹt vị trí | Xáo thứ tự đáp án mỗi lần (giữ cố định "Tất cả các đáp án trên") |
| Chia nhỏ (Chunking) | Mỗi lượt 10–20 câu mới, đúng 2 lần liên tiếp mới tính là thuộc |

Toàn bộ chạy trong trình duyệt (không cần máy chủ, không cần đăng nhập), dữ liệu lưu bằng **IndexedDB** — chứa được hàng trăm nghìn câu. Cài được như ứng dụng trên điện thoại (PWA) và **học được khi không có mạng**.

---

## 1. Chạy trên máy của bạn

1. Cài **Node.js** bản 20 trở lên tại https://nodejs.org (chọn bản LTS, cứ bấm Next).
2. Mở thư mục dự án, mở cửa sổ dòng lệnh (Terminal / PowerShell) tại đó và chạy:

```bash
npm install
npm run dev
```

3. Mở địa chỉ hiện ra (thường là http://localhost:5173).

Các lệnh khác:

| Lệnh | Tác dụng |
|---|---|
| `npm test` | Chạy kiểm thử (bộ nhận dạng câu hỏi, ánh xạ điểm FSRS) |
| `npm run build` | Tạo bản chạy thật trong thư mục `dist/` |
| `npm run preview` | Xem thử bản `dist/` |
| `node scripts/gen-icons.mjs` | Tạo lại icon PWA |

---

## 2. Deploy miễn phí

### Cách A – GitHub Pages (tự động mỗi lần đẩy code)

1. Tạo tài khoản https://github.com, bấm **New repository**, đặt tên (vd. `hoc-trac-nghiem`), chọn **Public**.
2. Đẩy code lên (thay `TEN_BAN`):
   ```bash
   git init
   git add .
   git commit -m "Khởi tạo"
   git branch -M main
   git remote add origin https://github.com/TEN_BAN/hoc-trac-nghiem.git
   git push -u origin main
   ```
3. Trên GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Vào tab **Actions**, đợi workflow "Deploy lên GitHub Pages" chạy xong (~1–2 phút).
5. Trang web ở: `https://TEN_BAN.github.io/hoc-trac-nghiem/`

File `.github/workflows/deploy.yml` đã cấu hình sẵn đường dẫn con (`BASE_PATH`) theo tên repo.

### Cách B – Netlify (kéo thả, không cần Git)

1. Chạy `npm run build` trên máy.
2. Vào https://app.netlify.com/drop và **kéo thả thư mục `dist`** vào trang. Xong!

Hoặc kết nối repo GitHub: Build command `npm run build`, Publish directory `dist`.

### Cách C – Vercel

https://vercel.com → **Add New → Project** → chọn repo → Framework: **Vite** → Deploy (mặc định đã đúng: `npm run build`, thư mục `dist`).

### Cách D – Cloudflare Pages

https://dash.cloudflare.com → **Workers & Pages → Create → Pages** → kết nối repo (hoặc **Upload assets** và tải thư mục `dist`). Build command `npm run build`, output `dist`.

> Ứng dụng dùng HashRouter (`/#/...`) nên không cần cấu hình chuyển hướng trên bất kỳ dịch vụ nào.

---

## 3. Nhập câu hỏi

Vào mục **Nhập**, dán văn bản hoặc chọn file `.docx`, `.xlsx`, `.csv`, `.json`, `.txt`. Ứng dụng luôn cho **xem trước**, tô đỏ câu lỗi (thiếu đáp án, đáp án không khớp…) và tô vàng câu trùng để bạn sửa trước khi lưu.

```
Câu 1: Thủ đô của Việt Nam là?
A. Huế
B. Hà Nội
C. Đà Nẵng
D. TP.HCM
Đáp án: B
Giải thích: ...
Tags: địa lý
```

Hỗ trợ thêm:
- Đánh dấu đáp án bằng `*B. ...`, in đậm `**B. ...**` (kể cả in đậm trong Word), `B. ... (*)`.
- Nhiều đáp án: `Đáp án: A, C`. Đáp án ghi bằng chữ: `Đáp án: Hà Nội`.
- Lựa chọn `A.` `A)` `a.` `(A)`, nhiều lựa chọn trên một dòng: `A. 1   B. 2   C. 3`.
- Bảng đáp án cuối bài: `ĐÁP ÁN` rồi `1.A 2.B 3.C ...`.
- Câu không đánh số, cách nhau bằng dòng trống. Markdown và ảnh `![](url)`.
- Excel/CSV: `Câu hỏi | A | B | C | D | Đáp án | Giải thích | Tags` — nếu tên cột khác, ghép cột thủ công.

Có nút tải **file mẫu** văn bản và Excel ngay trên trang Nhập.

---

## 4. Sao lưu

Dữ liệu nằm **trong trình duyệt**. Xóa dữ liệu duyệt web / đổi máy sẽ mất nếu không sao lưu.
**Cài đặt → Xuất toàn bộ** để tải file `.json` (câu hỏi + tiến độ), và **Khôi phục** để nạp lại (gộp hoặc thay thế). Ứng dụng nhắc sao lưu nếu đã quá 7 ngày.

---

## 5. Cấu trúc mã nguồn

```
src/
  db/            Dexie (IndexedDB): lược đồ, thao tác dữ liệu, bộ đề mẫu
  lib/parser/    Nhận dạng văn bản, Excel/CSV, JSON, Word + test
  lib/scheduler/ FSRS (ts-fsrs), ánh xạ đúng/sai + mức tự tin → điểm + test
  lib/           Cài đặt, sao lưu, markdown
  features/study   Học, Nghĩ trước, Ôn câu sai, Xen kẽ, Thi thử, Duyệt nhanh
  features/import  Nhập & xem trước
  features/manage  Danh sách câu hỏi (ảo hóa), bộ đề
  features/stats   Thống kê, biểu đồ
  components/    Giao diện dùng chung
```

Công nghệ: Vite · React · TypeScript · TailwindCSS · Dexie.js · ts-fsrs · SheetJS · mammoth.js · vite-plugin-pwa · @tanstack/react-virtual.
