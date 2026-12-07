/**
 * Module chuyển đổi "Bài toán Lưu trữ sách trong Thư viện"
 * Mô hình hóa bài toán Quy hoạch động / Vận trù học thành mạng đồ thị có hướng (DAG)
 * Công thức: d_ij = s_j + c_j * H_j * sum_{k=i+1..j}(L_k) với mọi j > i
 */

export class LibraryBookStorageOptimizer {
  constructor() {
    // Dữ liệu mẫu ban đầu (4 loại sách)
    this.books = [
      { id: 1, name: "Loại 1 (Khổ nhỏ - A5)", height: 16, length: 120, fixedCost: 80, varCost: 0.05 },
      { id: 2, name: "Loại 2 (Khổ vừa - A4)", height: 24, length: 180, fixedCost: 110, varCost: 0.04 },
      { id: 3, name: "Loại 3 (Sách chuyên khảo)", height: 30, length: 90, fixedCost: 150, varCost: 0.03 },
      { id: 4, name: "Loại 4 (Atlas / Tranh ảnh)", height: 38, length: 140, fixedCost: 200, varCost: 0.025 }
    ];
  }

  /**
   * Kiểm tra tính hợp lệ và điều kiện chiều cao tăng dần của danh sách loại sách
   */
  validateBooks(books) {
    const errors = [];
    let heightOrderInvalid = false;

    if (!Array.isArray(books) || books.length < 2) {
      errors.push("Cần tối thiểu 2 loại sách để lập mô hình phân ngăn giá sách.");
      return { valid: false, errors, heightOrderInvalid };
    }

    for (let i = 0; i < books.length; i++) {
      const b = books[i];
      const idx = i + 1;
      const h = Number(b.height);
      const l = Number(b.length);
      const s = Number(b.fixedCost);
      const c = Number(b.varCost);

      if (!Number.isFinite(h) || h <= 0) {
        errors.push(`Loại ${idx}: Chiều cao H_${idx} phải > 0.`);
      }
      if (!Number.isFinite(l) || l <= 0) {
        errors.push(`Loại ${idx}: Tổng độ dài L_${idx} phải > 0.`);
      }
      if (!Number.isFinite(s) || s < 0) {
        errors.push(`Loại ${idx}: Chi phí cố định s_${idx} phải ≥ 0.`);
      }
      if (!Number.isFinite(c) || c < 0) {
        errors.push(`Loại ${idx}: Hệ số chi phí c_${idx} phải ≥ 0.`);
      }
      if (Number.isFinite(s) && Number.isFinite(c) && Number.isFinite(h) && Number.isFinite(l) && s === 0 && c === 0) {
        errors.push(`Loại ${idx}: s_${idx} và c_${idx} không thể đồng thời bằng 0 (cần d_ij > 0 cho Dijkstra).`);
      }
    }

    for (let i = 0; i < books.length - 1; i++) {
      const hCurr = Number(books[i].height);
      const hNext = Number(books[i + 1].height);
      if (Number.isFinite(hCurr) && Number.isFinite(hNext) && hCurr >= hNext) {
        heightOrderInvalid = true;
        break;
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      heightOrderInvalid
    };
  }

  /**
   * Tính toán ma trận khoảng cách d_ij cho tất cả 0 <= i < j <= n
   * @param {Array} books Danh sách các loại sách [{id, height, length, fixedCost, varCost}]
   */
  computeDistanceMatrix(books) {
    const n = books.length;
    const matrix = []; // matrix[i][j] với 0 <= i, j <= n
    const details = []; // Lời giải chi tiết cho từng cung

    // Khởi tạo ma trận (n+1) x (n+1)
    for (let i = 0; i <= n; i++) {
      matrix[i] = new Array(n + 1).fill(null);
    }

    // Tính d_ij cho mọi 0 <= i < j <= n
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j <= n; j++) {
        // Loại sách thiết kế cho ngăn này là loại j (sách chỉ số j-1 trong mảng 0-indexed)
        const shelfBook = books[j - 1];
        const Hj = Number(shelfBook.height);
        const sj = Number(shelfBook.fixedCost);
        const cj = Number(shelfBook.varCost);

        // Tổng độ dài các loại sách từ i+1 đến j: sum_{k=i+1..j} L_k
        let totalLength = 0;
        const lengthBreakdown = [];
        for (let k = i + 1; k <= j; k++) {
          const lk = Number(books[k - 1].length);
          totalLength += lk;
          lengthBreakdown.push(`L_${k}(${lk})`);
        }

        // d_ij = s_j + c_j * H_j * sum(L_k)
        const variablePart = cj * Hj * totalLength;
        const dij = Math.round((sj + variablePart) * 100) / 100; // Làm tròn tối đa 2 chữ số thập phân
        matrix[i][j] = dij;

        details.push({
          from: i,
          to: j,
          shelfCategory: j,
          Hj,
          sj,
          cj,
          totalLength,
          lengthFormula: lengthBreakdown.join(" + "),
          variablePart: Math.round(variablePart * 100) / 100,
          dij
        });
      }
    }

    return { matrix, details, n };
  }

  /**
   * Tự động sinh đồ thị mạng có hướng (DAG) từ 0 đến n
   */
  generateGraph(books, canvasWidth = 950, canvasHeight = 520) {
    const { matrix, details, n } = this.computeDistanceMatrix(books);
    const nodes = [];
    const edges = [];

    // Tọa độ các đỉnh 0, 1, ..., n bố trí ngang đẹp mắt
    const paddingX = 80;
    const paddingY = Math.round(canvasHeight / 2); // Trục giữa canvas
    const stepX = (canvasWidth - 2 * paddingX) / n;

    for (let i = 0; i <= n; i++) {
      nodes.push({
        id: String(i),
        name: String(i),
        x: Math.round(paddingX + i * stepX),
        y: paddingY
      });
    }

    // Tạo các cung i -> j với đường cong Bezier tính theo span (j - i)
    // Các cung ngắn (span=1) đi thẳng hoặc uốn nhẹ
    // Các cung dài (span>1) uốn cong lên/xuống tỷ lệ thuận với span
    for (const d of details) {
      const span = d.to - d.from;
      let curveOffset = 0;

      if (span === 1) {
        curveOffset = 0; // Cạnh liền kề đi thẳng
      } else if (span % 2 === 0) {
        // Cung chẵn uốn lên trên
        curveOffset = -35 * span;
      } else {
        // Cung lẻ uốn xuống dưới
        curveOffset = 35 * span;
      }

      edges.push({
        id: `e_lib_${d.from}_${d.to}`,
        from: String(d.from),
        to: String(d.to),
        weight: d.dij,
        curveOffset,
        annotation: `Ngăn cỡ Loại ${d.to} (H=${d.Hj}cm): xếp sách từ Loại ${d.from + 1} đến Loại ${d.to} (chi phí ${d.dij})`
      });
    }

    return {
      name: `Mạng Lưu Trữ Sách Thư Viện (${n} loại sách, Đồ thị từ 0 đến ${n})`,
      description: `Mô hình hóa bài toán phân loại giá sách tối ưu chi phí thành tìm đường đi ngắn nhất từ 0 đến ${n}.`,
      isDirected: true,
      startNode: "0",
      targetNode: String(n),
      nodes,
      edges,
      libraryDetails: details
    };
  }
}
