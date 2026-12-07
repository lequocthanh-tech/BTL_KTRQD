/**
 * Presets module for Dijkstra Simulator
 * Contains standard textbook & curriculum sample networks
 */

export const PRESETS = {
  // Preset 1: Bài tập trong file PDF "Thuật toán Dijkstra.pdf"
  pdfExercise: {
    name: "Bài tập File PDF (Có hướng, 7 nút)",
    description: "Bài toán tìm đường đi ngắn nhất từ nút 1 đến nút 7 trong tài liệu PDF đính kèm.",
    isDirected: true,
    startNode: "1",
    targetNode: "7",
    nodes: [
      { id: "1", name: "1", x: 100, y: 300 },
      { id: "2", name: "2", x: 280, y: 150 },
      { id: "3", name: "3", x: 280, y: 450 },
      { id: "4", name: "4", x: 500, y: 150 },
      { id: "5", name: "5", x: 500, y: 450 },
      { id: "6", name: "6", x: 700, y: 300 },
      { id: "7", name: "7", x: 880, y: 300 }
    ],
    edges: [
      { id: "e1_2", from: "1", to: "2", weight: 5 },
      { id: "e1_3", from: "1", to: "3", weight: 2 },
      { id: "e3_2", from: "3", to: "2", weight: 1 },
      { id: "e2_4", from: "2", to: "4", weight: 4 },
      { id: "e3_4", from: "3", to: "4", weight: 7 },
      { id: "e3_5", from: "3", to: "5", weight: 6 },
      { id: "e4_5", from: "4", to: "5", weight: 2 },
      { id: "e4_6", from: "4", to: "6", weight: 5 },
      // 4->7: đường vòng cong lên trên tránh nút 6
      { id: "e4_7", from: "4", to: "7", weight: 10, curveOffset: -90 },
      { id: "e5_6", from: "5", to: "6", weight: 1 },
      // 5->7: đường vòng cong xuống dưới tránh nút 6
      { id: "e5_7", from: "5", to: "7", weight: 8, curveOffset: 90 },
      { id: "e6_7", from: "6", to: "7", weight: 3 }
    ]
  },

  // Preset 2: Ví dụ Slide Chương 5 (Mạng vô hướng 6 nút)
  slideChapter5: {
    name: "Ví dụ Slide Chương 5 (Vô hướng, 6 nút)",
    description: "Ví dụ kinh điển trong giáo trình Tối ưu hóa Mạng lưới / Vận trù học với mạng vô hướng 6 nút.",
    isDirected: false,
    startNode: "1",
    targetNode: "6",
    nodes: [
      { id: "1", name: "1", x: 120, y: 300 },
      { id: "2", name: "2", x: 420, y: 120 },
      { id: "3", name: "3", x: 420, y: 300 },
      { id: "4", name: "4", x: 420, y: 480 },
      { id: "5", name: "5", x: 780, y: 480 },
      { id: "6", name: "6", x: 780, y: 120 }
    ],
    edges: [
      { id: "e1_2", from: "1", to: "2", weight: 3 },
      { id: "e1_3", from: "1", to: "3", weight: 7 },
      { id: "e1_4", from: "1", to: "4", weight: 4 },
      { id: "e2_3", from: "2", to: "3", weight: 2 },
      { id: "e2_6", from: "2", to: "6", weight: 9 },
      { id: "e3_4", from: "3", to: "4", weight: 1 },
      { id: "e3_5", from: "3", to: "5", weight: 3 },
      { id: "e3_6", from: "3", to: "6", weight: 6 },
      { id: "e4_5", from: "4", to: "5", weight: 3 },
      { id: "e5_6", from: "5", to: "6", weight: 3 }
    ]
  }
};

/**
 * Generate a random connected graph with NO upper limit on nodes
 * Supports arbitrary number of nodes (from 2 up to 50, 100 or more)
 * @param {number} n Number of nodes (Arbitrary, e.g. 5, 10, 20, 30, 50...)
 * @param {boolean} isDirected Whether the network is directed
 * @param {string} density 'sparse' | 'medium' | 'dense'
 * @param {number} width Canvas width
 * @param {number} height Canvas height
 */
export function generateRandomGraph(n = 7, isDirected = true, density = 'medium', width = 950, height = 550) {
  // Ensure n is at least 2, NO UPPER BOUND!
  const nodeCount = Math.max(2, parseInt(n) || 6);
  const nodes = [];
  const edges = [];
  const padding = 70;

  // Adaptive layout based on nodeCount
  if (nodeCount <= 12) {
    // Column/Row grid distribution for small to medium graphs
    const cols = Math.ceil(Math.sqrt(nodeCount * 1.5));
    const rows = Math.ceil(nodeCount / cols);
    const cellW = (width - 2 * padding) / cols;
    const cellH = (height - 2 * padding) / rows;

    for (let i = 1; i <= nodeCount; i++) {
      const col = (i - 1) % cols;
      const row = Math.floor((i - 1) / cols);
      const jitterX = (Math.random() - 0.5) * (cellW * 0.35);
      const jitterY = (Math.random() - 0.5) * (cellH * 0.35);

      nodes.push({
        id: String(i),
        name: String(i),
        x: Math.round(padding + (col + 0.5) * cellW + jitterX),
        y: Math.round(padding + (row + 0.5) * cellH + jitterY)
      });
    }
  } else {
    // Multi-tier layered layout with organic jitter for large graphs (n > 12)
    const layers = Math.ceil(Math.sqrt(nodeCount * 1.8));
    const nodesPerLayer = Math.ceil(nodeCount / layers);
    const layerWidth = (width - 2 * padding) / (layers - 1 || 1);

    for (let i = 1; i <= nodeCount; i++) {
      const layerIdx = Math.floor((i - 1) / nodesPerLayer);
      const posInLayer = (i - 1) % nodesPerLayer;
      const layerCount = Math.min(nodesPerLayer, nodeCount - layerIdx * nodesPerLayer);
      const layerHeight = (height - 2 * padding) / (layerCount + 1 || 1);

      const jitterX = (Math.random() - 0.5) * 30;
      const jitterY = (Math.random() - 0.5) * 25;

      const x = Math.round(padding + layerIdx * layerWidth + jitterX);
      const y = Math.round(padding + (posInLayer + 1) * layerHeight + jitterY);

      nodes.push({
        id: String(i),
        name: String(i),
        x: Math.max(30, Math.min(width - 30, x)),
        y: Math.max(30, Math.min(height - 30, y))
      });
    }
  }

  // Ensure connectivity by building a backbone tree/chain from node 1
  const connected = new Set(["1"]);
  const remaining = new Set(nodes.slice(1).map(n => n.id));

  while (remaining.size > 0) {
    const connArr = Array.from(connected);
    const remArr = Array.from(remaining);
    const u = connArr[Math.floor(Math.random() * connArr.length)];
    const v = remArr[Math.floor(Math.random() * remArr.length)];
    const w = Math.floor(Math.random() * 9) + 1; // 1 to 10

    edges.push({
      id: `e_${u}_${v}`,
      from: u,
      to: v,
      weight: w
    });

    connected.add(v);
    remaining.delete(v);
  }

  // Calculate target edge count according to requested density
  let multiplier = 1.6;
  if (density === 'sparse') multiplier = 1.2;
  else if (density === 'dense') multiplier = 2.4;

  const maxPossibleEdges = (nodeCount * (nodeCount - 1)) / (isDirected ? 1 : 2);
  const targetEdgeCount = Math.min(maxPossibleEdges, Math.round(nodeCount * multiplier));

  const edgeSet = new Set(edges.map(e => `${e.from}->${e.to}`));
  let attempts = 0;
  const maxAttempts = targetEdgeCount * 12;

  while (edges.length < targetEdgeCount && attempts < maxAttempts) {
    attempts++;
    const uIdx = Math.floor(Math.random() * nodeCount);
    let vIdx = Math.floor(Math.random() * nodeCount);
    if (uIdx === vIdx) continue;

    let u = nodes[Math.min(uIdx, vIdx)].id;
    let v = nodes[Math.max(uIdx, vIdx)].id;

    // In directed graphs, allow backwards edges
    if (Math.random() > 0.65 && isDirected) {
      [u, v] = [v, u];
    }

    const key = `${u}->${v}`;
    const revKey = `${v}->${u}`;
    if (!edgeSet.has(key) && (isDirected || !edgeSet.has(revKey))) {
      edgeSet.add(key);
      const w = Math.floor(Math.random() * 12) + 2;
      edges.push({
        id: `e_${u}_${v}_${edges.length}`,
        from: u,
        to: v,
        weight: w
      });
    }
  }

  return {
    name: `Mạng ngẫu nhiên (${nodeCount} nút, ${isDirected ? 'Có hướng' : 'Vô hướng'})`,
    description: `Đồ thị ngẫu nhiên ${nodeCount} nút được sinh tự động đảm bảo tính liên thông.`,
    isDirected,
    startNode: "1",
    targetNode: String(nodeCount),
    nodes,
    edges
  };
}
