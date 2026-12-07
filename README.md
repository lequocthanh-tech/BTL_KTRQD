# Mô Phỏng Thuật Toán Dijkstra & Tối Ưu Hóa Mạng Lưới

Ứng dụng Web mô phỏng trực quan thuật toán tìm đường đi ngắn nhất **Dijkstra** theo chuẩn giáo trình môn **Kỹ thuật ra quyết định** (*Operations Research*), hỗ trợ trình bày từng bước giải, biểu diễn học thuật và minh họa mã nguồn trực tiếp phục vụ báo cáo, giảng dạy và thuyết trình.

---

## 1. Tính năng nổi bật

### Mô phỏng thuật toán từng bước chuẩn giáo trình
- Trực quan hóa trạng thái các nút trên đồ thị theo màu sắc: **Chưa xét ($\infty$)**, **Nhãn tạm thời**, **Nhãn vĩnh viễn (`*`)**, **Đang chốt**, và **Đường đi tối ưu**.
- Thanh điều khiển mô phỏng đầy đủ: về bước đầu (`|◀◀`), lùi (`◀ Lùi`), chạy tự động / tạm dừng (`▶ Tự động`) kèm thanh trượt điều chỉnh tốc độ (`0.3s` – `2.5s`), tiến tới (`Tiếp ▶`), đến bước cuối (`▶▶|`).
- Hỗ trợ tùy chọn **Dừng khi chốt `t`** (dừng ngay khi đỉnh đích nhận nhãn vĩnh viễn) và **Tự giải khi vẽ**.
- Kiểm tra tính hợp lệ của dữ liệu đầu vào: yêu cầu toàn bộ trọng số cung/cạnh $d_{ij} > 0$ theo đúng điều kiện áp dụng của thuật toán Dijkstra.

### Hệ thống kết quả học thuật (5 tab phân tích)
1. **Bảng Gán Nhãn Tổng Hợp (File PDF):** Hiển thị giá trị nhãn và nút tiền nhiệm qua từng bước lặp, làm nổi bật nhãn vĩnh viễn và nhãn vừa được cập nhật.
2. **Vector Nhãn $L(k)$ (Slide Giáo trình):** Biểu diễn dãy vector nhãn theo quy ước giáo trình (`d*` cho nhãn vĩnh viễn, `d[k]` cho nhãn tạm thời nhỏ nhất được chốt ở bước $k$).
3. **Diễn giải Chi tiết Từng Bước:** Ghi lại phép so sánh, công thức cập nhật khoảng cách và lý do chọn nút chốt nhãn tại mỗi bước.
4. **Sơ đồ Truy vết (Backtracking):** Truy vết ngược đường đi tối ưu từ nút đích $t$ về nút xuất phát $s$ theo hệ thức:
   $$D(j) + d_{ju} = D(u)$$
5. **Code Xử Lý (Live):** Tự động đồng bộ và tô sáng đoạn mã đang thực thi trong [`js/dijkstra.js`](js/dijkstra.js) theo đúng bước mô phỏng hiện tại.

### Bộ dữ liệu mẫu & Bài toán ứng dụng
- **Bài tập PDF (7 nút):** Mạng có hướng 7 nút (tìm đường đi ngắn nhất từ nút `1` đến nút `7`).
- **Slide Ch.5 (6 nút):** Mạng vô hướng 6 nút (tìm đường đi ngắn nhất từ nút `1` đến nút `6`).
- **Bài toán Lưu trữ sách trong Thư viện:** Cho phép nhập danh sách các loại sách ($H_j, L_j, s_j, c_j$), kiểm tra thứ tự chiều cao tăng dần, xem trước ma trận chi phí và chuyển đổi thành đồ thị có hướng không chu trình (DAG) từ nút `0` đến `n` với công thức:
  $$d_{ij} = s_j + c_j \cdot H_j \cdot \sum_{k=i+1}^{j} L_k \quad (0 \le i < j \le n)$$
- **Sinh đồ thị ngẫu nhiên tùy ý:** Không giới hạn số đỉnh ($n \ge 2$), tùy chọn mật độ cung (*Thưa / Vừa phải / Dày đặc*) và loại mạng (*Có hướng / Vô hướng*).

### Tương tác đồ thị, Nhập/Xuất & Trình chiếu
- **Vẽ và chỉnh sửa trực tiếp trên Canvas SVG:** Chọn/Kéo thả đỉnh, Thêm nút (hoặc click đúp), Nối cung (hoặc giữ `Shift`), Xóa phần tử, Phóng to/Thu nhỏ (`+` / `−` / lăn chuột / Reset `⟲`) và kéo nền để di chuyển góc nhìn (Pan).
- **Nhập liệu linh hoạt:** Chỉnh sửa từng phần tử trong tab **Phần tử**, nhập nhanh theo **Danh sách cạnh** (`u v w`), hoặc chỉnh sửa trực tiếp trên **Ma trận khoảng cách**.
- **Chế độ Trình chiếu Mã nguồn (*💻 Xem Code*):** Mở hộp thoại toàn màn hình xem [`js/dijkstra.js`](js/dijkstra.js) và [`js/library-module.js`](js/library-module.js) với nút nhảy nhanh tới từng bước thuật toán, tăng/giảm cỡ chữ (`A+` / `A-`) và sao chép mã nguồn.
- **Xuất CSV & In Báo Cáo:** Xuất bảng gán nhãn ra tệp `.csv` hoặc mở giao diện in / xuất PDF của trình duyệt.

---

## 2. Cấu trúc thư mục

```text
.
├── index.html               # Giao diện chính, vùng vẽ SVG, bảng kết quả & các hộp thoại
├── README.md                # Tài liệu giới thiệu và hướng dẫn sử dụng dự án
├── css/
│   └── styles.css           # Định dạng bảng học thuật, vector L(k), highlight code & chế độ in
└── js/
    ├── app.js               # Điều phối giao diện, sự kiện người dùng, xuất CSV và in báo cáo
    ├── dijkstra.js          # Lõi thuật toán Dijkstra (DijkstraEngine) & ghi nhận snapshot từng bước
    ├── library-module.js    # Mô hình hóa bài toán Lưu trữ sách trong Thư viện thành đồ thị DAG
    ├── presets.js           # Bộ dữ liệu mẫu (Bài tập PDF, Slide Ch.5) & hàm sinh đồ thị ngẫu nhiên
    ├── graph-view.js        # Hiển thị đồ thị SVG tương tác, kéo thả, Zoom/Pan & hiệu ứng nhãn
    └── code-viewer.js       # Đồng bộ highlight mã nguồn theo bước (Live) và Modal trình chiếu
```

---

## 3. Công nghệ sử dụng

- **HTML5 & CSS3** kết hợp **Tailwind CSS** (qua CDN) và **Google Fonts** (`Inter`, `JetBrains Mono`).
- **JavaScript ES6+ (ES Modules):** Kiến trúc mô-đun hóa thuần trình duyệt, không yêu cầu cài đặt Node.js hay công cụ build.
- **SVG (Scalable Vector Graphics):** Dựng đồ thị tương tác sắc nét ở mọi mức thu phóng.

---

## 4. Hướng dẫn cài đặt và chạy ứng dụng

> **Lưu ý quan trọng:** Ứng dụng sử dụng **ES Modules** (`<script type="module">`) và `fetch()` để đọc nội dung mã nguồn hiển thị trong mục *Code Xử Lý*. Do cơ chế bảo mật CORS của trình duyệt, **không mở trực tiếp `index.html` bằng giao thức `file://`**. Vui lòng chạy qua một máy chủ HTTP cục bộ theo một trong các cách sau:

### Cách 1: Dùng Python (khuyên dùng)
Mở Terminal / PowerShell tại thư mục gốc của dự án và chạy:
```bash
python -m http.server 8080
```
Sau đó truy cập trình duyệt tại địa chỉ:
```text
http://localhost:8080
```

### Cách 2: Dùng VS Code Live Server
1. Mở thư mục dự án bằng **Visual Studio Code**.
2. Cài đặt extension **Live Server** (nếu chưa có).
3. Nhấn chuột phải vào [`index.html`](index.html) và chọn **Open with Live Server**.

### Cách 3: Dùng Node.js (`npx`)
```bash
npx serve .
```

*(Lưu ý: Cần kết nối Internet ở lần tải đầu tiên để trình duyệt tải Tailwind CSS và phông chữ từ CDN.)*

---

## 5. Thông tin liên kết

- **Kho lưu trữ GitHub:** https://github.com/lequocthanh-tech/BTL_KTRQD
- **Môn học:** Kỹ thuật ra quyết định (*Operations Research*)
