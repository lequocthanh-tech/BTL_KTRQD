/**
 * Dijkstra's Algorithm Engine for Academic Simulation & Optimization
 * Conforming strictly to Operations Research curriculum standards.
 */

const EPS = 1e-9;
const roundNum = (v) => Math.round(v * 1e9) / 1e9;

export class DijkstraEngine {
  constructor(graph, options = {}) {
    this.graph = graph; // { nodes: [{id, name, ...}], edges: [{id, from, to, weight, ...}], isDirected: boolean }
    this.options = {
      stopAtTarget: options.stopAtTarget !== false, // Default true: stop when target node is permanently labeled
      ...options
    };
    this.snapshots = [];
    this.currentStepIndex = 0;
  }

  /**
   * Validate the graph and all edge weights
   */
  validate(startNodeId, targetNodeId) {
    if (!this.graph.nodes || this.graph.nodes.length === 0) {
      throw new Error("Đồ thị chưa có đỉnh nào! Vui lòng thêm đỉnh.");
    }
    const nodeIds = new Set(this.graph.nodes.map(n => n.id));
    if (!nodeIds.has(startNodeId)) {
      throw new Error(`Đỉnh xuất phát (${startNodeId}) không tồn tại trong đồ thị!`);
    }
    if (targetNodeId && !nodeIds.has(targetNodeId)) {
      throw new Error(`Đỉnh đích (${targetNodeId}) không tồn tại trong đồ thị!`);
    }

    // Validate that all edge weights are > 0
    for (const edge of this.graph.edges) {
      const weight = Number(edge.weight);
      if (isNaN(weight) || weight <= 0) {
        throw new Error(
          `Trọng số cung/cạnh (${edge.from} -> ${edge.to}) là ${edge.weight} không hợp lệ! Thuật toán Dijkstra yêu cầu mọi trọng số d_ij > 0.`
        );
      }
    }
  }

  /**
   * Run full Dijkstra algorithm and record all state snapshots
   */
  solve(startNodeId, targetNodeId) {
    this.validate(startNodeId, targetNodeId);
    this.snapshots = [];

    const nodes = [...this.graph.nodes];
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const getLabel = (id) => nodeMap.get(id)?.name || id;
    const isDirected = !!this.graph.isDirected;

    // Helper to get adjacency (ignores self-loops)
    // Returns array of { to, weight, edgeId }
    const getNeighbors = (uId) => {
      const neighbors = [];
      for (const e of this.graph.edges) {
        if (e.from === e.to) continue;
        const w = Number(e.weight);
        if (e.from === uId) {
          neighbors.push({ to: e.to, weight: w, edgeId: e.id });
        } else if (!isDirected && e.to === uId) {
          neighbors.push({ to: e.from, weight: w, edgeId: e.id });
        }
      }
      return neighbors;
    };

    // State tables
    const D = {};             // Current shortest distance estimate
    const prev = {};          // Predecessor node ID
    const prevEdgeId = {};    // Winning edge ID to reach node
    const prevEdgeWeight = {};// Winning edge weight to reach node
    const perm = {};          // Is permanent? boolean
    const stepLocked = {};    // Which step index was this node permanently locked?

    // Initialize all nodes
    for (const n of nodes) {
      D[n.id] = Infinity;
      prev[n.id] = null;
      prevEdgeId[n.id] = null;
      prevEdgeWeight[n.id] = null;
      perm[n.id] = false;
      stepLocked[n.id] = null;
    }

    // --- BƯỚC 1: KHỞI TẠO (Step 0) ---
    D[startNodeId] = 0;
    perm[startNodeId] = true;
    stepLocked[startNodeId] = 0;

    // Set initial temporary labels by direct distances from startNodeId
    const startNeighbors = getNeighbors(startNodeId);
    const initUpdateMap = new Map();

    for (const nbr of startNeighbors) {
      if (nbr.weight + EPS < D[nbr.to]) {
        D[nbr.to] = roundNum(nbr.weight);
        prev[nbr.to] = startNodeId;
        prevEdgeId[nbr.to] = nbr.edgeId;
        prevEdgeWeight[nbr.to] = nbr.weight;
        initUpdateMap.set(nbr.to, {
          to: nbr.to,
          weight: D[nbr.to],
          via: startNodeId,
          edgeId: nbr.edgeId
        });
      }
    }
    const initDirectUpdates = Array.from(initUpdateMap.values());

    // Generate math log for Step 0
    const startLabel = getLabel(startNodeId);
    let initLog = `<strong>Bước 1 (Khởi tạo - Bước 0):</strong><br/>`;
    initLog += `• Gán nhãn vĩnh viễn cho nút xuất phát <strong>${startLabel}</strong>: <code>D(${startLabel}) = 0</code>.<br/>`;
    initLog += `• Gán nhãn tạm thời ban đầu cho các nút còn lại bằng khoảng cách trực tiếp từ nút <strong>${startLabel}</strong> (hoặc ∞ nếu không có cạnh nối trực tiếp):<br/>`;

    for (const n of nodes) {
      if (n.id === startNodeId) continue;
      const nLabel = getLabel(n.id);
      if (D[n.id] < Infinity) {
        initLog += `&nbsp;&nbsp;+ Nút <strong>${nLabel}</strong>: <code>D(${nLabel}) = d_${startLabel}${nLabel} = ${D[n.id]}</code> (đi trực tiếp từ ${startLabel})<br/>`;
      } else {
        initLog += `&nbsp;&nbsp;+ Nút <strong>${nLabel}</strong>: <code>D(${nLabel}) = ∞</code> (không có cạnh nối trực tiếp từ ${startLabel})<br/>`;
      }
    }

    const initVector = nodes.map(n => ({
      nodeId: n.id,
      dist: D[n.id],
      prev: prev[n.id],
      isPermanent: perm[n.id],
      isJustLocked: n.id === startNodeId,
      stepLocked: stepLocked[n.id]
    }));

    this.snapshots.push({
      step: 0,
      phase: 'init',
      codeSection: 'init',
      title: 'Khởi tạo (Bước 0)',
      lockedNode: startNodeId,
      lockedDistance: 0,
      candidates: [],
      chosenCandidate: { id: startNodeId, dist: 0 },
      isTieArbitrary: false,
      relaxationList: initDirectUpdates.map(u => ({
        target: u.to,
        oldD: Infinity,
        newD: u.weight,
        formula: `D(${getLabel(u.to)}) = d_${startLabel}${getLabel(u.to)} = ${u.weight}`,
        updated: true
      })),
      distances: { ...D },
      predecessors: { ...prev },
      permanent: { ...perm },
      stepLocked: { ...stepLocked },
      vectorL: initVector,
      mathLog: initLog,
      activeEdges: initDirectUpdates.map(u => u.edgeId).filter(Boolean),
      isFinished: startNodeId === targetNodeId
    });

    if (startNodeId === targetNodeId) {
      this.currentStepIndex = 0;
      return this.finalizePath(startNodeId, targetNodeId, D, prev, prevEdgeId, prevEdgeWeight, getLabel);
    }

    // --- VÒNG LẶP CÁC BƯỚC TIẾP THEO ---
    let stepCount = 1;

    while (true) {
      // BƯỚC 2: CHỌN NÚT (Trong các nút chưa có nhãn vĩnh viễn, chọn nút i có D(i) nhỏ nhất)
      const temporaryNodes = nodes.filter(n => !perm[n.id]);
      if (temporaryNodes.length === 0) {
        break; // Tất cả các nút đã chốt
      }

      // Chụp danh sách ứng viên trước khi thư giãn ở Bước 3
      const candidatesBeforeUpdate = temporaryNodes.map(n => ({ id: n.id, dist: D[n.id] }));

      // Sắp xếp tìm khoảng cách nhỏ nhất
      let minVal = Infinity;
      for (const n of temporaryNodes) {
        if (D[n.id] < minVal) {
          minVal = D[n.id];
        }
      }

      // Nếu tất cả các nút tạm thời còn lại đều là vô cùng, không thể đến được nữa
      if (minVal === Infinity) {
        this.snapshots.push({
          step: stepCount,
          phase: 'unreachable',
          codeSection: 'unreachable',
          title: `Bước ${stepCount}: Dừng sớm`,
          lockedNode: null,
          lockedDistance: null,
          candidates: candidatesBeforeUpdate,
          chosenCandidate: null,
          isTieArbitrary: false,
          relaxationList: [],
          distances: { ...D },
          predecessors: { ...prev },
          permanent: { ...perm },
          stepLocked: { ...stepLocked },
          vectorL: nodes.map(n => ({
            nodeId: n.id,
            dist: D[n.id],
            prev: prev[n.id],
            isPermanent: perm[n.id],
            isJustLocked: false,
            stepLocked: stepLocked[n.id]
          })),
          mathLog: `<strong>Bước ${stepCount}:</strong> Tất cả các đỉnh chưa chốt còn lại đều có khoảng cách <code>D = ∞</code> (không có đường đi từ đỉnh nguồn). Thuật toán kết thúc!`,
          activeEdges: [],
          isFinished: true
        });
        break;
      }

      // Các ứng viên đạt giá trị nhỏ nhất (xét sai số số thực EPS)
      const minCandidates = temporaryNodes.filter(n => Math.abs(D[n.id] - minVal) <= EPS);
      // Sắp xếp theo thứ tự từ điển/chỉ số để chọn nhất quán
      minCandidates.sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));

      const chosenNode = minCandidates[0];
      const chosenLabel = getLabel(chosenNode.id);
      const isTieArbitrary = minCandidates.length > 1;

      // Chuyển nhãn thành VĨNH VIỄN
      perm[chosenNode.id] = true;
      stepLocked[chosenNode.id] = stepCount;

      // BƯỚC 3: CẬP NHẬT NHÃN CÁC NÚT KỀ
      const chosenNeighbors = getNeighbors(chosenNode.id);
      const relaxationList = [];
      const updatedEdgeSet = new Set();

      let stepLog = `<strong>Bước ${stepCount}:</strong><br/>`;
      stepLog += `• Xét tập các nút chưa chốt vĩnh viễn: { ${temporaryNodes.map(n => `${getLabel(n.id)}: ${D[n.id] === Infinity ? '∞' : D[n.id]}`).join(', ')} }.<br/>`;

      if (isTieArbitrary) {
        stepLog += `• Có ${minCandidates.length} nút cùng đạt giá trị nhỏ nhất <code>D = ${minVal}</code> (${minCandidates.map(c => getLabel(c.id)).join(', ')}). Theo quy ước, <em>lựa chọn tùy ý</em> nút có chỉ số nhỏ hơn: <strong>${chosenLabel}</strong>.<br/>`;
      } else {
        stepLog += `• Nút có nhãn tạm thời nhỏ nhất là <strong>${chosenLabel}</strong> với <code>D(${chosenLabel}) = ${minVal}</code>.<br/>`;
      }
      stepLog += `➔ Chuyển nhãn nút <strong>${chosenLabel}</strong> thành <strong>NHÃN VĨNH VIỄN</strong> (chốt tại bước ${stepCount}).<br/>`;

      // Lọc các nút kề chưa có nhãn vĩnh viễn
      const validNeighbors = chosenNeighbors.filter(nbr => !perm[nbr.to]);

      if (validNeighbors.length === 0) {
        stepLog += `• Nút <strong>${chosenLabel}</strong> không có cung nối đến nút chưa chốt nào. Không có nhãn nào được cập nhật.<br/>`;
      } else {
        const uniqueNeighborLabels = [...new Set(validNeighbors.map(n => getLabel(n.to)))];
        stepLog += `• Cập nhật các nút kề với <strong>${chosenLabel}</strong> chưa có nhãn vĩnh viễn (${uniqueNeighborLabels.join(', ')}):<br/>`;

        for (const nbr of validNeighbors) {
          const j = nbr.to;
          const jLabel = getLabel(j);
          const oldDist = D[j];
          const newDistCandidate = roundNum(D[chosenNode.id] + nbr.weight);
          const oldDistStr = oldDist === Infinity ? '∞' : oldDist;

          let updated = false;
          let formula = `D(${jLabel}) = min{ D(${jLabel}), D(${chosenLabel}) + d_${chosenLabel}${jLabel} } = min{ ${oldDistStr}, ${D[chosenNode.id]} + ${nbr.weight} }`;

          if (newDistCandidate + EPS < oldDist) {
            D[j] = newDistCandidate;
            prev[j] = chosenNode.id;
            prevEdgeId[j] = nbr.edgeId;
            prevEdgeWeight[j] = nbr.weight;
            updated = true;
            formula += ` = ${newDistCandidate} (Cập nhật từ ${oldDistStr} ➔ ${newDistCandidate}, đi qua đỉnh ${chosenLabel})`;
            stepLog += `&nbsp;&nbsp;+ Nút <strong>${jLabel}</strong>: <code>${formula}</code><br/>`;
            if (nbr.edgeId) updatedEdgeSet.add(nbr.edgeId);
          } else {
            formula += ` = ${oldDistStr} (Giữ nguyên không đổi)`;
            stepLog += `&nbsp;&nbsp;+ Nút <strong>${jLabel}</strong>: <code>${formula}</code><br/>`;
          }

          relaxationList.push({
            target: j,
            oldD: oldDist,
            newD: D[j],
            edgeWeight: nbr.weight,
            formula,
            updated
          });
        }
      }

      // BƯỚC 4: KIỂM TRA DỪNG
      const isTargetLocked = Boolean(targetNodeId && perm[targetNodeId]);
      const allLocked = nodes.every(n => perm[n.id]);
      let shouldStop = false;

      if (isTargetLocked) {
        const targetLabel = getLabel(targetNodeId);
        stepLog += `• <strong>Kiểm tra dừng:</strong> Nút đích <strong>${targetLabel}</strong> đã được gán nhãn vĩnh viễn (<code>D(${targetLabel}) = ${D[targetNodeId]}</code>).<br/>`;
        if (this.options.stopAtTarget) {
          stepLog += `➔ <strong>Thuật toán kết thúc!</strong> Tiến hành truy vết đường đi ngắn nhất.<br/>`;
          shouldStop = true;
        } else if (allLocked) {
          stepLog += `➔ Đã chốt toàn bộ các đỉnh trên đồ thị. <strong>Thuật toán kết thúc!</strong><br/>`;
          shouldStop = true;
        } else {
          stepLog += `➔ Tùy chọn chạy tiếp cho đến khi chốt hết toàn bộ đồ thị.<br/>`;
        }
      } else if (allLocked) {
        stepLog += `• <strong>Kiểm tra dừng:</strong> Toàn bộ các đỉnh đã được gán nhãn vĩnh viễn. <strong>Thuật toán kết thúc!</strong><br/>`;
        shouldStop = true;
      }

      const currentVector = nodes.map(n => ({
        nodeId: n.id,
        dist: D[n.id],
        prev: prev[n.id],
        isPermanent: perm[n.id],
        isJustLocked: n.id === chosenNode.id,
        stepLocked: stepLocked[n.id]
      }));

      this.snapshots.push({
        step: stepCount,
        phase: 'step',
        codeSection: shouldStop ? 'finish' : 'step',
        title: `Bước ${stepCount}: Chốt nút ${chosenLabel}`,
        lockedNode: chosenNode.id,
        lockedDistance: minVal,
        candidates: candidatesBeforeUpdate,
        chosenCandidate: { id: chosenNode.id, dist: minVal },
        isTieArbitrary,
        relaxationList,
        distances: { ...D },
        predecessors: { ...prev },
        permanent: { ...perm },
        stepLocked: { ...stepLocked },
        vectorL: currentVector,
        mathLog: stepLog,
        activeEdges: Array.from(updatedEdgeSet),
        isFinished: shouldStop
      });

      if (shouldStop) {
        break;
      }

      stepCount++;
    }

    return this.finalizePath(startNodeId, targetNodeId, D, prev, prevEdgeId, prevEdgeWeight, getLabel);
  }

  /**
   * Backtracking step conforming to OR standard:
   * Equation: D_perm(j) + d_ju = D_perm(u)
   */
  finalizePath(startNodeId, targetNodeId, D, prev, prevEdgeId = {}, prevEdgeWeight = {}, getLabel = (id) => id) {
    const startLabel = getLabel(startNodeId);
    const targetLabel = getLabel(targetNodeId);

    if (!targetNodeId || D[targetNodeId] === Infinity) {
      return {
        success: false,
        path: [],
        pathLabels: [],
        pathEdges: [],
        pathAnnotations: [],
        totalDistance: Infinity,
        backtrackingLog: `Không tồn tại đường đi từ nút ${startLabel} đến nút ${targetLabel}.`,
        snapshots: this.snapshots
      };
    }

    const pathReversed = [targetNodeId];
    const pathEdges = [];
    const pathAnnotationsReversed = [];
    const isDirected = !!this.graph.isDirected;
    let curr = targetNodeId;
    let traceLog = `<strong>Sơ đồ Truy vết ngược (Backtracking):</strong><br/>`;
    traceLog += `Bắt đầu từ nút đích <strong>${targetLabel}</strong> lần ngược về nút xuất phát <strong>${startLabel}</strong> theo hệ thức:<br/>`;
    traceLog += `<div class="p-2 bg-slate-50 border rounded my-2 font-mono text-xs text-slate-800">D(j) + d_ju = D(u)  (với j là nút đứng liền trước nút u)</div>`;

    while (curr !== startNodeId) {
      const p = prev[curr];
      const currLabel = getLabel(curr);

      if (!p) {
        // Fallback search based on equation if prev is not explicitly set
        let found = null;
        for (const e of this.graph.edges) {
          if (e.from === e.to) continue;
          const w = Number(e.weight);
          if (e.to === curr && D[e.from] < Infinity && Math.abs(roundNum(D[e.from] + w) - D[curr]) < EPS) {
            if (!found || w < found.weight) {
              found = { prevNode: e.from, edgeId: e.id, weight: w, edge: e };
            }
          }
          if (!isDirected && e.from === curr && D[e.to] < Infinity && Math.abs(roundNum(D[e.to] + w) - D[curr]) < EPS) {
            if (!found || w < found.weight) {
              found = { prevNode: e.to, edgeId: e.id, weight: w, edge: e };
            }
          }
        }
        if (!found) break;
        const pLabel = getLabel(found.prevNode);
        traceLog += `• Tại nút <strong>${currLabel}</strong> (D=${D[curr]}): Nút liền trước thỏa mãn là <strong>${pLabel}</strong> vì <code>D(${pLabel}) + d_${pLabel}${currLabel} = ${D[found.prevNode]} + ${found.weight} = ${D[curr]}</code> (Thỏa mãn)<br/>`;
        pathEdges.push(found.edgeId);
        if (found.edge?.annotation) pathAnnotationsReversed.push(found.edge.annotation);
        curr = found.prevNode;
        pathReversed.push(curr);
      } else {
        // Find exact winning edge recorded during relaxation (handles parallel edges accurately)
        let edge = prevEdgeId[curr]
          ? this.graph.edges.find(e => e.id === prevEdgeId[curr])
          : null;
        if (!edge) {
          const matchingEdges = this.graph.edges.filter(e =>
            (e.from === p && e.to === curr) ||
            (!isDirected && e.to === p && e.from === curr)
          );
          matchingEdges.sort((a, b) => Number(a.weight) - Number(b.weight));
          edge = matchingEdges[0] || null;
        }
        const w = edge ? Number(edge.weight) : (prevEdgeWeight[curr] ?? roundNum(D[curr] - D[p]));
        const pLabel = getLabel(p);
        traceLog += `• Tại nút <strong>${currLabel}</strong> (D=${D[curr]}): Chọn nút đứng trước là <strong>${pLabel}</strong> vì <code>D(${pLabel}) + d_${pLabel}${currLabel} = ${D[p]} + ${w} = ${D[curr]}</code> (Chính xác)<br/>`;
        if (edge) {
          pathEdges.push(edge.id);
          if (edge.annotation) pathAnnotationsReversed.push(edge.annotation);
        }
        curr = p;
        pathReversed.push(curr);
      }
    }

    const path = pathReversed.reverse();
    const pathLabels = path.map(id => getLabel(id));
    pathEdges.reverse();
    const pathAnnotations = pathAnnotationsReversed.reverse();

    traceLog += `➔ Đảo ngược thứ tự để có đường đi thuận từ ${startLabel} đến ${targetLabel}:<br/>`;
    traceLog += `<div class="p-2 bg-emerald-50 border border-emerald-300 rounded text-emerald-800 font-bold my-2 text-sm">`;
    traceLog += `Đường đi ngắn nhất: ${pathLabels.join(' ➔ ')} &nbsp;|&nbsp; Tổng khoảng cách: <strong>${D[targetNodeId]}</strong>`;
    traceLog += `</div>`;

    if (pathAnnotations.length > 0) {
      traceLog += `<div class="p-3 bg-amber-50 border border-amber-300 rounded text-amber-950 my-2 text-xs space-y-1">`;
      traceLog += `<div class="font-bold text-amber-900">📚 Diễn giải phương án đóng gói giá sách tối ưu:</div>`;
      pathAnnotations.forEach((note, idx) => {
        traceLog += `<div>• Ngăn ${idx + 1}: ${note}</div>`;
      });
      traceLog += `</div>`;
    }

    // Mark the last snapshot with the optimal path and edges
    if (this.snapshots.length > 0) {
      const lastSnap = this.snapshots[this.snapshots.length - 1];
      lastSnap.optimalPath = path;
      lastSnap.optimalPathLabels = pathLabels;
      lastSnap.optimalEdges = pathEdges;
      lastSnap.pathAnnotations = pathAnnotations;
      lastSnap.totalDistance = D[targetNodeId];
      lastSnap.backtrackingLog = traceLog;
    }

    return {
      success: true,
      path,
      pathLabels,
      pathEdges,
      pathAnnotations,
      totalDistance: D[targetNodeId],
      backtrackingLog: traceLog,
      snapshots: this.snapshots
    };
  }
}
