import { DijkstraEngine } from './dijkstra.js';
import { GraphView } from './graph-view.js';
import { PRESETS, generateRandomGraph } from './presets.js';
import { LibraryBookStorageOptimizer } from './library-module.js';
import { CodeViewer } from './code-viewer.js';

class DijkstraApp {
  constructor() {
    this.graph = JSON.parse(JSON.stringify(PRESETS.pdfExercise));
    this.engine = null;
    this.simulationResult = null;
    this.currentStep = 0;
    this.isPlaying = false;
    this.playInterval = null;
    this.playSpeedMs = 1200;
    this.stopAtTarget = true;

    this.graphView = null;
    this.libraryOptimizer = new LibraryBookStorageOptimizer();
    this.codeViewer = new CodeViewer();

    this.init();
  }

  init() {
    const graphContainer = document.getElementById('graph-canvas-container');
    this.graphView = new GraphView(graphContainer, {
      onNodeClick: (node) => this.handleNodeSelect(node),
      onEdgeClick: (edge) => this.handleEdgeSelect(edge),
      onGraphChange: (newGraph) => this.handleGraphUpdated(newGraph),
      onNodeMoved: (newGraph) => this.syncNodePositionsFromView(newGraph),
      onSetStartNode: (nodeId) => {
        this.graph.startNode = nodeId;
        this.graphView.syncMeta({ startNode: nodeId });
        this.updateNodeDropdowns();
        this.runAlgorithm();
      },
      onSetTargetNode: (nodeId) => {
        this.graph.targetNode = nodeId;
        this.graphView.syncMeta({ targetNode: nodeId });
        this.updateNodeDropdowns();
        this.runAlgorithm();
      },
      onZoomChange: (zoom) => {
        const lbl = document.getElementById('zoom-level-label');
        if (lbl) lbl.textContent = `${Math.round(zoom * 100)}%`;
      }
    });

    this.bindDomEvents();
    this.codeViewer.init();
    this.loadPreset('pdfExercise');
  }

  getNodeLabel(nodeId) {
    if (nodeId === null || nodeId === undefined) return '-';
    const node = (this.graph.nodes || []).find(n => n.id === nodeId);
    return node?.name || nodeId;
  }

  updateDirectedUI(isDirected) {
    const dir = !!isDirected;
    this.graph.isDirected = dir;
    const dirToggle = document.getElementById('directed-toggle');
    if (dirToggle) dirToggle.checked = dir;
    const dirLabel = document.getElementById('directed-label');
    if (dirLabel) dirLabel.textContent = dir ? 'Mạng có hướng' : 'Mạng vô hướng';
  }

  setActivePresetButton(activeKey) {
    document.querySelectorAll('.preset-btn').forEach(btn => {
      const key = btn.getAttribute('data-preset');
      const isMatch = key === activeKey;
      btn.classList.toggle('bg-indigo-600', isMatch);
      btn.classList.toggle('text-white', isMatch);
      if (key === 'library') {
        btn.classList.toggle('text-amber-400', !isMatch);
      } else {
        btn.classList.toggle('text-slate-300', !isMatch);
      }
    });
  }

  syncGraphDataFromView(viewGraph) {
    if (!viewGraph) return;
    this.graph.nodes = JSON.parse(JSON.stringify(viewGraph.nodes || []));
    this.graph.edges = JSON.parse(JSON.stringify(viewGraph.edges || []));
  }

  syncNodePositionsFromView(viewGraph) {
    if (!viewGraph?.nodes) return;
    const posMap = new Map(viewGraph.nodes.map(n => [n.id, { x: n.x, y: n.y }]));
    for (const n of this.graph.nodes || []) {
      const p = posMap.get(n.id);
      if (p) {
        n.x = p.x;
        n.y = p.y;
      }
    }
  }

  bindDomEvents() {
    // Mode toggle: Directed vs Undirected
    const directedToggle = document.getElementById('directed-toggle');
    if (directedToggle) {
      directedToggle.addEventListener('change', (e) => {
        this.updateDirectedUI(e.target.checked);
        this.graphView.syncMeta({ isDirected: this.graph.isDirected });
        this.runAlgorithm();
      });
    }

    // Node selector dropdowns
    document.getElementById('select-start-node')?.addEventListener('change', (e) => {
      this.graph.startNode = e.target.value;
      this.graphView.syncMeta({ startNode: this.graph.startNode });
      this.runAlgorithm();
    });

    document.getElementById('select-target-node')?.addEventListener('change', (e) => {
      this.graph.targetNode = e.target.value;
      this.graphView.syncMeta({ targetNode: this.graph.targetNode });
      this.runAlgorithm();
    });

    // Stop at target option
    document.getElementById('check-stop-target')?.addEventListener('change', (e) => {
      this.stopAtTarget = e.target.checked;
      this.runAlgorithm();
    });

    // Primary action: Find shortest path (Dijkstra)
    document.getElementById('btn-run-dijkstra')?.addEventListener('click', () => {
      this.runAlgorithm();
    });

    // Clear canvas / Reset graph
    document.getElementById('btn-clear-canvas')?.addEventListener('click', () => {
      this.clearCurrentGraph();
    });

    // Zoom & Pan buttons
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => this.graphView.zoomIn());
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => this.graphView.zoomOut());
    document.getElementById('btn-zoom-reset')?.addEventListener('click', () => this.graphView.resetView());

    // Random Graph Modal open/close & quick chips
    document.getElementById('btn-preset-random')?.addEventListener('click', () => {
      this.openRandomModal();
    });
    document.getElementById('btn-close-random-modal')?.addEventListener('click', () => {
      this.closeRandomModal();
    });
    document.getElementById('btn-cancel-random-modal')?.addEventListener('click', () => {
      this.closeRandomModal();
    });
    document.querySelectorAll('.btn-quick-node').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const count = e.target.getAttribute('data-count');
        const input = document.getElementById('input-random-node-count');
        if (input && count) input.value = count;
      });
    });
    document.getElementById('btn-confirm-random-graph')?.addEventListener('click', () => {
      this.confirmRandomGraph();
    });

    // Presets buttons
    document.getElementById('btn-preset-pdf')?.addEventListener('click', () => this.loadPreset('pdfExercise'));
    document.getElementById('btn-preset-slide')?.addEventListener('click', () => this.loadPreset('slideChapter5'));
    document.getElementById('btn-modal-library')?.addEventListener('click', () => this.openLibraryModal());

    // Simulation controls
    document.getElementById('btn-step-first')?.addEventListener('click', () => this.goToStep(0));
    document.getElementById('btn-step-prev')?.addEventListener('click', () => this.goToStep(this.currentStep - 1));
    document.getElementById('btn-step-play')?.addEventListener('click', () => this.togglePlay());
    document.getElementById('btn-step-next')?.addEventListener('click', () => this.goToStep(this.currentStep + 1));
    document.getElementById('btn-step-last')?.addEventListener('click', () => {
      if (this.simulationResult?.snapshots) {
        this.goToStep(this.simulationResult.snapshots.length - 1);
      }
    });

    // Speed slider
    const speedSlider = document.getElementById('speed-slider');
    const speedLabel = document.getElementById('speed-label');
    if (speedSlider) {
      speedSlider.addEventListener('input', (e) => {
        this.playSpeedMs = Number(e.target.value);
        if (speedLabel) speedLabel.textContent = `${(this.playSpeedMs / 1000).toFixed(1)}s`;
        if (this.isPlaying) {
          this.pause();
          this.play();
        }
      });
    }

    // Canvas tools mode (Select, Add Node, Add Edge, Delete)
    const toolButtons = document.querySelectorAll('.canvas-tool-btn');
    toolButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        toolButtons.forEach(b => b.classList.remove('bg-indigo-600', 'text-white'));
        toolButtons.forEach(b => b.classList.add('bg-white', 'text-slate-700'));
        btn.classList.add('bg-indigo-600', 'text-white');
        btn.classList.remove('bg-white', 'text-slate-700');

        const mode = btn.getAttribute('data-mode');
        this.graphView.setMode(mode);
      });
    });

    // Left Sidebar Tabs (Inspector, Edge List, Matrix)
    const sidebarTabs = document.querySelectorAll('.sidebar-tab');
    sidebarTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        sidebarTabs.forEach(t => {
          t.classList.remove('border-indigo-600', 'text-indigo-600', 'font-bold');
          t.classList.add('border-transparent', 'text-slate-500');
        });
        tab.classList.add('border-indigo-600', 'text-indigo-600', 'font-bold');
        tab.classList.remove('border-transparent', 'text-slate-500');

        const targetPanel = tab.getAttribute('data-target');
        document.querySelectorAll('.sidebar-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById(targetPanel)?.classList.remove('hidden');

        if (targetPanel === 'panel-matrix') this.renderAdjacencyMatrix();
        if (targetPanel === 'panel-edgelist') this.syncEdgeListTextarea();
      });
    });

    // Edge list apply button
    document.getElementById('btn-apply-edgelist')?.addEventListener('click', () => this.applyEdgeListFromTextarea());

    // Matrix apply button
    document.getElementById('btn-apply-matrix')?.addEventListener('click', () => this.applyMatrixToGraph());

    // Bottom Results Tabs
    const resultTabs = document.querySelectorAll('.result-tab');
    resultTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        resultTabs.forEach(t => {
          t.classList.remove('border-blue-600', 'text-blue-600', 'font-bold');
          t.classList.add('border-transparent', 'text-slate-500');
        });
        tab.classList.add('border-blue-600', 'text-blue-600', 'font-bold');
        tab.classList.remove('border-transparent', 'text-slate-500');

        const targetPanel = tab.getAttribute('data-target');
        document.querySelectorAll('.result-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById(targetPanel)?.classList.remove('hidden');

        if (targetPanel === 'panel-tab-code') {
          this.codeViewer.scrollToActiveLiveLine();
        }
      });
    });

    // Export & Print buttons
    document.getElementById('btn-export-csv')?.addEventListener('click', () => this.exportTableToCSV());
    document.getElementById('btn-print-report')?.addEventListener('click', () => window.print());

    // Library Modal events
    this.bindLibraryModalEvents();
  }

  loadPreset(presetKey) {
    this.pause();
    const preset = PRESETS[presetKey];
    if (!preset) return;

    this.graph = JSON.parse(JSON.stringify(preset));
    this.updateDirectedUI(this.graph.isDirected);
    this.setActivePresetButton(presetKey);
    this.updateNodeDropdowns();
    this.graphView.resetView();
    this.graphView.setGraph(this.graph);
    this.syncEdgeListTextarea();
    this.runAlgorithm();
  }

  openRandomModal() {
    this.pause();
    const modal = document.getElementById('random-modal');
    if (modal) modal.classList.remove('hidden');
  }

  closeRandomModal() {
    const modal = document.getElementById('random-modal');
    if (modal) modal.classList.add('hidden');
  }

  confirmRandomGraph() {
    const inputCount = document.getElementById('input-random-node-count');
    const rawVal = parseInt(inputCount?.value);
    // Arbitrary number of nodes! Minimum 2, NO UPPER LIMIT!
    const n = isNaN(rawVal) ? 7 : Math.max(2, rawVal);

    const isDirected = document.getElementById('random-directed-toggle')?.checked ?? true;
    const densityRadio = document.querySelector('input[name="random-density"]:checked');
    const density = densityRadio ? densityRadio.value : 'medium';

    this.graph = generateRandomGraph(n, isDirected, density);
    this.updateDirectedUI(isDirected);
    this.setActivePresetButton('random');
    this.updateNodeDropdowns();
    this.graphView.resetView();
    this.graphView.setGraph(this.graph);
    this.syncEdgeListTextarea();
    this.runAlgorithm();
    this.closeRandomModal();
  }

  updateNodeDropdowns() {
    const startSelect = document.getElementById('select-start-node');
    const targetSelect = document.getElementById('select-target-node');
    if (!startSelect || !targetSelect) return;

    const nodes = this.graph.nodes || [];
    const nodeIds = new Set(nodes.map(n => n.id));

    if (!this.graph.startNode || !nodeIds.has(this.graph.startNode)) {
      this.graph.startNode = nodes[0]?.id || null;
    }
    if (!this.graph.targetNode || !nodeIds.has(this.graph.targetNode)) {
      this.graph.targetNode = nodes[nodes.length - 1]?.id || null;
    }

    startSelect.innerHTML = '';
    targetSelect.innerHTML = '';

    nodes.forEach(n => {
      const opt1 = document.createElement('option');
      opt1.value = n.id;
      opt1.textContent = `Nút ${n.name || n.id}`;
      if (n.id === this.graph.startNode) opt1.selected = true;
      startSelect.appendChild(opt1);

      const opt2 = document.createElement('option');
      opt2.value = n.id;
      opt2.textContent = `Nút ${n.name || n.id}`;
      if (n.id === this.graph.targetNode) opt2.selected = true;
      targetSelect.appendChild(opt2);
    });

    this.graphView?.syncMeta({
      startNode: this.graph.startNode,
      targetNode: this.graph.targetNode
    });
  }

  clearCurrentGraph() {
    if (confirm("Bạn có muốn xóa toàn bộ đồ thị hiện tại để tự do vẽ một bài toán mới từ đầu?")) {
      this.pause();
      const isDirected = document.getElementById('directed-toggle')?.checked ?? true;
      this.graph = {
        name: "Đồ thị tự vẽ",
        description: "Đồ thị được tự do vẽ bởi người dùng.",
        isDirected,
        startNode: null,
        targetNode: null,
        nodes: [],
        edges: []
      };
      this.simulationResult = null;
      this.currentStep = 0;
      this.setActivePresetButton(null);
      this.graphView.clearGraph();
      this.updateNodeDropdowns();
      this.syncEdgeListTextarea();

      const banner = document.getElementById('optimal-path-banner');
      if (banner) {
        banner.innerHTML = `
          <div class="p-3 bg-slate-50 border border-slate-200 text-slate-600 rounded text-xs flex items-center justify-between">
            <span>✨ <strong>Không gian vẽ tự do:</strong> Bạn có thể chọn công cụ <em>"Thêm Nút"</em> hoặc click đúp lên canvas để tạo đỉnh không giới hạn số lượng. Giữ <em>Shift</em> hoặc chọn <em>"Nối Cung"</em> để tạo cạnh. Sau khi vẽ xong, chọn điểm bắt đầu và đích rồi nhấn <strong>"TÌM ĐƯỜNG ĐI (DIJKSTRA)"</strong>.</span>
          </div>
        `;
      }
      const tableContainer = document.getElementById('table-assignment-container');
      if (tableContainer) tableContainer.innerHTML = `<div class="p-4 text-center text-xs text-slate-400 italic">Đồ thị đang trống. Vẽ xong nhấn "TÌM ĐƯỜNG ĐI" để xem bảng gán nhãn.</div>`;
      const vectorContainer = document.getElementById('vector-l-container');
      if (vectorContainer) vectorContainer.innerHTML = '';
      const mathLog = document.getElementById('step-math-log');
      if (mathLog) mathLog.innerHTML = `<div class="text-xs text-slate-400 italic">Chưa có dữ liệu bước lặp.</div>`;
      const backtrackContainer = document.getElementById('backtracking-log-container');
      if (backtrackContainer) backtrackContainer.innerHTML = `<p class="text-xs text-slate-400 italic">Chưa hoàn thành thuật toán.</p>`;
      const stepLabel = document.getElementById('current-step-label');
      if (stepLabel) stepLabel.textContent = `Bước 0 / 0`;
      const stepSummary = document.getElementById('step-summary-text');
      if (stepSummary) stepSummary.textContent = `Sẵn sàng vẽ đồ thị`;
    }
  }

  handleGraphUpdated(newGraph) {
    this.syncGraphDataFromView(newGraph);
    this.setActivePresetButton(null);
    this.updateNodeDropdowns();
    this.syncEdgeListTextarea();

    const autoRun = document.getElementById('check-auto-run')?.checked ?? false;
    if (autoRun && this.graph.nodes?.length >= 2 && this.graph.edges?.length > 0) {
      this.runAlgorithm();
    }
  }

  handleNodeSelect(node) {
    const inspector = document.getElementById('inspector-content');
    if (!inspector) return;

    if (!node) {
      inspector.innerHTML = `<p class="text-xs text-slate-400 italic">Chọn một nút hoặc cạnh trên đồ thị để xem chi tiết.</p>`;
      return;
    }

    inspector.innerHTML = `
      <div class="space-y-3 text-xs">
        <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
          <span class="w-3 h-3 rounded-full bg-indigo-500 inline-block"></span>
          Đỉnh: Nút ${node.name || node.id}
        </div>
        <div>
          <label class="block text-slate-500 font-semibold mb-1">Tên đỉnh:</label>
          <input type="text" id="edit-node-name" value="${node.name || node.id}" class="w-full px-2 py-1 border rounded text-xs">
        </div>
        <div class="flex gap-2">
          <button id="btn-set-start" class="flex-1 bg-sky-600 hover:bg-sky-700 text-white font-medium py-1 px-2 rounded">
            Đặt làm Nút Xuất phát (s)
          </button>
          <button id="btn-set-target" class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-1 px-2 rounded">
            Đặt làm Nút Đích (t)
          </button>
        </div>
        <button id="btn-delete-node" class="w-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-medium py-1 rounded">
          Xóa đỉnh này
        </button>
      </div>
    `;

    document.getElementById('edit-node-name')?.addEventListener('change', (e) => {
      const newName = e.target.value.trim() || node.id;
      node.name = newName;
      const appNode = (this.graph.nodes || []).find(n => n.id === node.id);
      if (appNode) appNode.name = newName;
      this.graphView.updateNodeName(node.id, newName);
      this.updateNodeDropdowns();
      if (this.simulationResult) {
        this.runAlgorithm();
      }
    });

    document.getElementById('btn-set-start')?.addEventListener('click', () => {
      this.graph.startNode = node.id;
      this.graphView.syncMeta({ startNode: node.id });
      this.updateNodeDropdowns();
      this.runAlgorithm();
    });

    document.getElementById('btn-set-target')?.addEventListener('click', () => {
      this.graph.targetNode = node.id;
      this.graphView.syncMeta({ targetNode: node.id });
      this.updateNodeDropdowns();
      this.runAlgorithm();
    });

    document.getElementById('btn-delete-node')?.addEventListener('click', () => {
      this.graphView.deleteNode(node.id);
    });
  }

  handleEdgeSelect(edge) {
    const inspector = document.getElementById('inspector-content');
    if (!inspector) return;

    if (!edge) {
      inspector.innerHTML = `<p class="text-xs text-slate-400 italic">Chọn một nút hoặc cạnh trên đồ thị để xem chi tiết.</p>`;
      return;
    }

    const fromLabel = this.getNodeLabel(edge.from);
    const toLabel = this.getNodeLabel(edge.to);

    inspector.innerHTML = `
      <div class="space-y-3 text-xs">
        <div class="font-bold text-slate-800 text-sm flex items-center gap-2">
          <span class="w-3 h-3 rounded-full bg-amber-500 inline-block"></span>
          Cạnh: ${fromLabel} ➔ ${toLabel}
        </div>
        <div>
          <label class="block text-slate-500 font-semibold mb-1">Trọng số (d_${fromLabel}${toLabel}):</label>
          <input type="number" step="any" min="0.01" id="edit-edge-weight" value="${edge.weight}" class="w-full px-2 py-1 border rounded text-xs font-bold text-indigo-700">
        </div>
        <div>
          <label class="block text-slate-500 font-semibold mb-1">Độ cong uốn lượn (Curve Offset):</label>
          <input type="range" min="-150" max="150" step="5" id="edit-edge-curve" value="${edge.curveOffset || 0}" class="w-full">
          <div class="text-[10px] text-slate-400 flex justify-between">
            <span>Uốn lên (-150)</span>
            <span>Thẳng (0)</span>
            <span>Uốn xuống (+150)</span>
          </div>
        </div>
        <button id="btn-delete-edge" class="w-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-medium py-1 rounded">
          Xóa cạnh này
        </button>
      </div>
    `;

    document.getElementById('edit-edge-weight')?.addEventListener('change', (e) => {
      const w = Number(e.target.value);
      if (!isNaN(w) && w > 0) {
        edge.weight = w;
        const appEdge = (this.graph.edges || []).find(ed => ed.id === edge.id);
        if (appEdge) appEdge.weight = w;
        this.graphView.updateEdgeProps(edge.id, { weight: w });
        this.syncEdgeListTextarea();
        this.runAlgorithm();
      } else {
        alert("Trọng số phải lớn hơn 0!");
        e.target.value = edge.weight;
      }
    });

    document.getElementById('edit-edge-curve')?.addEventListener('input', (e) => {
      const curveOffset = Number(e.target.value);
      edge.curveOffset = curveOffset;
      const appEdge = (this.graph.edges || []).find(ed => ed.id === edge.id);
      if (appEdge) appEdge.curveOffset = curveOffset;
      this.graphView.updateEdgeProps(edge.id, { curveOffset });
    });

    document.getElementById('btn-delete-edge')?.addEventListener('click', () => {
      this.graphView.deleteEdge(edge.id);
    });
  }

  runAlgorithm() {
    this.pause();

    if (!this.graph.nodes || this.graph.nodes.length < 2) {
      const banner = document.getElementById('optimal-path-banner');
      if (banner) {
        banner.innerHTML = `
          <div class="p-3 bg-amber-50 border border-amber-300 text-amber-800 rounded text-xs flex items-center gap-2">
            <span>ℹ️</span>
            <span>Đồ thị hiện chưa đủ đỉnh để tìm đường đi. Bạn hãy click thêm đỉnh trên Canvas, nhập danh sách cạnh, hoặc dùng nút <strong>"🎲 Ngẫu nhiên tùy ý"</strong>.</span>
          </div>
        `;
      }
      return;
    }

    const nodeIds = new Set(this.graph.nodes.map(n => n.id));
    if (!this.graph.startNode || !nodeIds.has(this.graph.startNode)) {
      this.graph.startNode = this.graph.nodes[0].id;
    }
    if (!this.graph.targetNode || !nodeIds.has(this.graph.targetNode)) {
      this.graph.targetNode = this.graph.nodes[this.graph.nodes.length - 1].id;
    }
    this.updateNodeDropdowns();

    try {
      this.engine = new DijkstraEngine(this.graph, {
        stopAtTarget: this.stopAtTarget
      });

      this.simulationResult = this.engine.solve(this.graph.startNode, this.graph.targetNode);
      this.currentStep = 0;
      this.updateStepView();
    } catch (err) {
      console.warn("Dijkstra solve note:", err.message);
      const banner = document.getElementById('optimal-path-banner');
      if (banner) {
        banner.innerHTML = `
          <div class="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded text-xs flex items-center gap-2">
            <span>⚠️</span>
            <span><strong>Thông báo:</strong> ${err.message}</span>
          </div>
        `;
      }
      const logArea = document.getElementById('step-math-log');
      if (logArea) {
        logArea.innerHTML = `
          <div class="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded text-xs">
            <strong>Thông báo thuật toán:</strong> ${err.message}
          </div>
        `;
      }
    }
  }

  goToStep(stepIndex) {
    if (!this.simulationResult?.snapshots || this.simulationResult.snapshots.length === 0) return;
    const maxStep = this.simulationResult.snapshots.length - 1;
    this.currentStep = Math.max(0, Math.min(maxStep, stepIndex));
    this.updateStepView();
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  play() {
    if (!this.simulationResult?.snapshots) return;
    this.isPlaying = true;
    const playBtn = document.getElementById('btn-step-play');
    if (playBtn) playBtn.innerHTML = `<span>⏸</span><span>Tạm dừng</span>`;

    if (this.currentStep >= this.simulationResult.snapshots.length - 1) {
      this.currentStep = 0;
      this.updateStepView();
    }

    this.playInterval = setInterval(() => {
      if (this.currentStep < this.simulationResult.snapshots.length - 1) {
        this.goToStep(this.currentStep + 1);
      } else {
        this.pause();
      }
    }, this.playSpeedMs);
  }

  pause() {
    this.isPlaying = false;
    clearInterval(this.playInterval);
    const playBtn = document.getElementById('btn-step-play');
    if (playBtn) playBtn.innerHTML = `<span>▶</span><span>Tự động</span>`;
  }

  updateStepView() {
    if (!this.simulationResult?.snapshots) return;
    const snapshots = this.simulationResult.snapshots;
    const snap = snapshots[this.currentStep];
    if (!snap) return;

    this.graphView.setSnapshot(snap);

    const stepLabel = document.getElementById('current-step-label');
    if (stepLabel) {
      stepLabel.textContent = `Bước ${this.currentStep} / ${snapshots.length - 1}`;
    }

    const stepSummary = document.getElementById('step-summary-text');
    if (stepSummary) {
      stepSummary.textContent = snap.title || `Bước ${this.currentStep}`;
    }

    this.renderAssignmentTable(snapshots, this.currentStep);
    this.renderVectorL(snapshots, this.currentStep);
    this.renderMathLog(snap);
    this.renderBacktracking();
    this.renderOptimalPathBanner();
    this.codeViewer.highlightForSnapshot(snap);
  }

  renderAssignmentTable(snapshots, currentStepIndex) {
    const container = document.getElementById('table-assignment-container');
    if (!container) return;

    const nodes = this.graph.nodes || [];
    let html = `
      <table class="academic-table w-full text-xs border-collapse">
        <thead>
          <tr>
            <th class="w-16">Bước k</th>
            <th class="w-24">Nút chốt</th>
            ${nodes.map(n => `<th>Nút ${n.name || n.id}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
    `;

    snapshots.forEach((snap, idx) => {
      const isCurrentRow = idx === currentStepIndex;
      const rowClass = isCurrentRow ? 'bg-indigo-50/70 border-l-4 border-l-indigo-600' : (idx > currentStepIndex ? 'opacity-40' : '');

      const lockedDisplay = snap.lockedNode
        ? `<span class="px-2 py-0.5 rounded text-white font-bold bg-rose-600">${this.getNodeLabel(snap.lockedNode)}*</span>`
        : '-';

      html += `<tr class="${rowClass}">`;
      html += `<td class="font-bold text-slate-700">${snap.step}</td>`;
      html += `<td>${lockedDisplay}</td>`;

      nodes.forEach(n => {
        const d = snap.distances?.[n.id];
        const p = snap.predecessors?.[n.id];
        const isPerm = snap.permanent?.[n.id];
        const isJustLockedHere = snap.lockedNode === n.id;

        const dStr = d === Infinity || d === undefined ? '∞' : d;
        const pStr = p ? this.getNodeLabel(p) : '-';
        const labelText = `[${dStr}, ${pStr}]${isPerm ? '*' : ''}`;

        let cellClass = '';
        if (isJustLockedHere) {
          cellClass = 'cell-permanent ring-2 ring-rose-500';
        } else if (isPerm) {
          cellClass = 'cell-permanent';
        } else if (d < Infinity) {
          cellClass = 'cell-updated';
        }

        html += `<td class="${cellClass}">${labelText}</td>`;
      });

      html += `</tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
  }

  renderVectorL(snapshots, currentStepIndex) {
    const container = document.getElementById('vector-l-container');
    if (!container) return;

    let html = `<div class="space-y-4 text-xs font-mono">`;

    snapshots.forEach((snap, idx) => {
      const isCurrent = idx === currentStepIndex;
      const opacityClass = idx > currentStepIndex ? 'opacity-40' : '';
      const borderClass = isCurrent ? 'border-l-4 border-blue-600 bg-blue-50/50 p-2 rounded' : 'p-2';

      html += `<div class="vector-line flex items-center gap-3 ${borderClass} ${opacityClass}">`;
      html += `<div class="font-bold text-slate-800 w-16 text-sm">L(${snap.step}) =</div>`;
      html += `<div class="flex items-center gap-2 flex-wrap">`;
      html += `<span>[</span>`;

      snap.vectorL.forEach((item, vIdx) => {
        const dStr = item.dist === Infinity ? '∞' : item.dist;
        let itemHtml = '';

        if (item.isJustLocked) {
          itemHtml = `
            <span class="vector-chosen">
              <span>${dStr}</span>
              <span class="vector-step-badge">[k=${snap.step}]</span>
            </span>
          `;
        } else if (item.isPermanent) {
          itemHtml = `<span class="vector-permanent">${dStr}*</span>`;
        } else {
          itemHtml = `<span class="text-slate-700">${dStr}</span>`;
        }

        html += itemHtml;
        if (vIdx < snap.vectorL.length - 1) html += `<span>,</span>`;
      });

      html += `<span>]</span>`;
      html += `</div>`;
      if (snap.lockedNode) {
        html += `<span class="text-[11px] text-slate-500 font-sans ml-auto">Chốt nút <strong>${this.getNodeLabel(snap.lockedNode)}</strong> (D=${snap.lockedDistance})</span>`;
      }
      html += `</div>`;
    });

    html += `</div>`;
    container.innerHTML = html;
  }

  renderMathLog(snap) {
    const container = document.getElementById('step-math-log');
    if (!container) return;
    container.innerHTML = `
      <div class="space-y-3 leading-relaxed text-slate-700 text-xs">
        ${snap.mathLog}
      </div>
    `;
  }

  renderBacktracking() {
    const container = document.getElementById('backtracking-log-container');
    if (!container) return;

    if (!this.simulationResult?.backtrackingLog) {
      container.innerHTML = `<p class="text-xs text-slate-400 italic">Chưa hoàn thành thuật toán.</p>`;
      return;
    }

    container.innerHTML = `
      <div class="space-y-2 text-xs leading-relaxed text-slate-800">
        ${this.simulationResult.backtrackingLog}
      </div>
    `;
  }

  renderOptimalPathBanner() {
    const banner = document.getElementById('optimal-path-banner');
    if (!banner) return;

    const res = this.simulationResult;
    if (!res || !res.success) {
      banner.innerHTML = `
        <div class="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded text-xs">
          <strong>Trạng thái:</strong> Không tồn tại đường đi từ nút ${this.getNodeLabel(this.graph.startNode)} tới nút ${this.getNodeLabel(this.graph.targetNode)}.
        </div>
      `;
      return;
    }

    const displayPath = res.pathLabels && res.pathLabels.length ? res.pathLabels : res.path;
    const annotationsHtml = res.pathAnnotations && res.pathAnnotations.length
      ? `
        <div class="w-full mt-2 pt-2 border-t border-emerald-200 text-[11px] text-emerald-900 flex flex-wrap gap-2">
          <span class="font-bold">📚 Phương án đóng gói giá sách:</span>
          ${res.pathAnnotations.map((note, idx) => `<span class="bg-white/90 border border-emerald-200 px-2 py-0.5 rounded">${idx + 1}. ${note}</span>`).join('')}
        </div>
      `
      : '';

    banner.innerHTML = `
      <div class="p-3 bg-emerald-50 border border-emerald-300 rounded text-xs flex items-center justify-between flex-wrap gap-2">
        <div class="flex items-center gap-2">
          <span class="w-6 h-6 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-xs">✓</span>
          <div>
            <span class="text-emerald-900 font-bold text-sm">Đường đi ngắn nhất:</span>
            <span class="font-bold text-emerald-800 ml-1 text-sm">${displayPath.join(' ➔ ')}</span>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <span class="bg-white border border-emerald-300 text-emerald-700 px-2.5 py-1 rounded font-bold">
            Tổng độ dài: ${res.totalDistance}
          </span>
          <span class="text-emerald-600 text-[11px]">
            (${res.snapshots.length - 1} bước lặp)
          </span>
        </div>
        ${annotationsHtml}
      </div>
    `;
  }

  syncEdgeListTextarea() {
    const textarea = document.getElementById('textarea-edgelist');
    if (!textarea) return;

    let text = `# Danh sách cạnh định dạng: u v w\n`;
    for (const e of this.graph.edges) {
      text += `${e.from} ${e.to} ${e.weight}\n`;
    }
    textarea.value = text;
  }

  applyEdgeListFromTextarea() {
    const textarea = document.getElementById('textarea-edgelist');
    if (!textarea) return;

    const lines = textarea.value.split('\n');
    const isDirected = !!this.graph.isDirected;
    const edgeMap = new Map();
    const nodeIds = new Set();
    let skippedCount = 0;

    for (let line of lines) {
      line = line.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;
      const parts = line.split(/\s+/);
      if (parts.length < 3) {
        skippedCount++;
        continue;
      }
      const u = parts[0];
      const v = parts[1];
      const w = Number(parts[2]);

      if (u === v || isNaN(w) || w <= 0) {
        skippedCount++;
        continue;
      }

      nodeIds.add(u);
      nodeIds.add(v);
      const key = isDirected ? `${u}->${v}` : (u < v ? `${u}<->${v}` : `${v}<->${u}`);
      const existing = edgeMap.get(key);
      if (!existing || w < existing.weight) {
        edgeMap.set(key, {
          id: `e_${u}_${v}_${edgeMap.size}`,
          from: u,
          to: v,
          weight: w
        });
      }
    }

    const newEdges = Array.from(edgeMap.values());
    if (newEdges.length === 0) {
      alert("Không tìm thấy cạnh hợp lệ! Mỗi dòng cần dạng: u v w (với u ≠ v và w > 0)");
      return;
    }

    const existingNodeMap = new Map(this.graph.nodes.map(n => [n.id, n]));
    const newNodes = [];
    const width = 900;
    const height = 500;
    const count = nodeIds.size;
    let idx = 0;

    for (const id of nodeIds) {
      if (existingNodeMap.has(id)) {
        newNodes.push(existingNodeMap.get(id));
      } else {
        const angle = (idx / count) * 2 * Math.PI;
        newNodes.push({
          id,
          name: id,
          x: Math.round(width / 2 + 240 * Math.cos(angle)),
          y: Math.round(height / 2 + 170 * Math.sin(angle))
        });
      }
      idx++;
    }

    this.graph.nodes = newNodes;
    this.graph.edges = newEdges;
    this.setActivePresetButton(null);
    this.updateNodeDropdowns();
    this.graphView.resetView();
    this.graphView.setGraph(this.graph);
    this.syncEdgeListTextarea();
    this.runAlgorithm();

    if (skippedCount > 0) {
      alert(`Đã cập nhật đồ thị (${newEdges.length} cạnh hợp lệ). Đã bỏ qua ${skippedCount} dòng không hợp lệ (trọng số ≤ 0, tự nối hoặc sai cú pháp).`);
    } else {
      alert("Đã cập nhật đồ thị từ danh sách cạnh thành công!");
    }
  }

  renderAdjacencyMatrix() {
    const container = document.getElementById('matrix-editor-container');
    if (!container) return;

    const nodes = this.graph.nodes || [];
    const isDirected = !!this.graph.isDirected;

    const weightMap = new Map();
    for (const e of this.graph.edges) {
      const existing = weightMap.get(`${e.from}->${e.to}`);
      if (existing === undefined || e.weight < existing) {
        weightMap.set(`${e.from}->${e.to}`, e.weight);
        if (!isDirected) {
          weightMap.set(`${e.to}->${e.from}`, e.weight);
        }
      }
    }

    let html = `
      <div class="overflow-x-auto max-h-64">
        <table class="academic-table w-full text-xs">
          <thead>
            <tr>
              <th class="sticky top-0 bg-slate-100">Từ \\ Đến</th>
              ${nodes.map(n => `<th class="sticky top-0 bg-slate-100 font-bold">${n.name || n.id}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
    `;

    nodes.forEach(u => {
      html += `<tr>`;
      html += `<td class="font-bold bg-slate-50">${u.name || u.id}</td>`;

      nodes.forEach(v => {
        if (u.id === v.id) {
          html += `<td class="bg-slate-100 text-slate-400 font-mono">0</td>`;
        } else {
          const w = weightMap.get(`${u.id}->${v.id}`);
          const val = w !== undefined ? w : '';
          html += `
            <td class="p-0">
              <input type="number" step="any" min="0.01" placeholder="∞"
                     data-from="${u.id}" data-to="${v.id}" value="${val}"
                     class="matrix-cell-input w-12 text-center py-1 text-xs font-mono font-semibold text-indigo-700 border-none focus:ring-1 focus:ring-indigo-500">
            </td>
          `;
        }
      });

      html += `</tr>`;
    });

    html += `</tbody></table></div>`;
    container.innerHTML = html;

    // In undirected mode, mirror cell (u, v) to (v, u) immediately on edit
    if (!isDirected) {
      container.querySelectorAll('.matrix-cell-input').forEach(input => {
        input.addEventListener('input', (e) => {
          const u = e.target.getAttribute('data-from');
          const v = e.target.getAttribute('data-to');
          const mirror = container.querySelector(`.matrix-cell-input[data-from="${CSS.escape(v)}"][data-to="${CSS.escape(u)}"]`);
          if (mirror) mirror.value = e.target.value;
        });
      });
    }
  }

  applyMatrixToGraph() {
    const inputs = document.querySelectorAll('.matrix-cell-input');
    const newEdges = [];
    const isDirected = !!this.graph.isDirected;
    const handledUndirected = new Set();
    let invalidCount = 0;

    inputs.forEach(input => {
      const u = input.getAttribute('data-from');
      const v = input.getAttribute('data-to');
      const val = input.value.trim();
      if (val === '') return;

      const w = Number(val);
      if (isNaN(w) || w <= 0) {
        invalidCount++;
        return;
      }

      const pairKey = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (!isDirected) {
        if (!handledUndirected.has(pairKey)) {
          handledUndirected.add(pairKey);
          newEdges.push({
            id: `e_${u}_${v}_${newEdges.length}`,
            from: u,
            to: v,
            weight: w
          });
        }
      } else {
        newEdges.push({
          id: `e_${u}_${v}_${newEdges.length}`,
          from: u,
          to: v,
          weight: w
        });
      }
    });

    if (invalidCount > 0) {
      alert("Có ô trọng số không hợp lệ (≤ 0 hoặc không phải số)! Vui lòng kiểm tra lại ma trận (ô trống = ∞).");
      return;
    }

    this.graph.edges = newEdges;
    this.setActivePresetButton(null);
    this.graphView.setGraph(this.graph);
    this.syncEdgeListTextarea();
    this.runAlgorithm();
    alert("Đã cập nhật trọng số từ ma trận khoảng cách!");
  }

  exportTableToCSV() {
    if (!this.simulationResult?.snapshots) return;

    const nodes = this.graph.nodes || [];
    let csvContent = '\uFEFF';

    const headers = ['Buoc lap k', 'Nut chot vinh vien', ...nodes.map(n => `Nut ${n.name || n.id}`)];
    csvContent += headers.join(',') + '\r\n';

    this.simulationResult.snapshots.forEach(snap => {
      const row = [
        snap.step,
        snap.lockedNode ? `${this.getNodeLabel(snap.lockedNode)}*` : '-'
      ];

      nodes.forEach(n => {
        const d = snap.distances?.[n.id];
        const p = snap.predecessors?.[n.id];
        const isPerm = snap.permanent?.[n.id];
        const dStr = d === Infinity || d === undefined ? 'INF' : d;
        const pStr = p ? this.getNodeLabel(p) : '-';
        row.push(`"[${dStr}; ${pStr}]${isPerm ? '*' : ''}"`);
      });

      csvContent += row.join(',') + '\r\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Dijkstra_BangGanNhan_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // --- LIBRARY BOOK STORAGE MODAL ---
  openLibraryModal() {
    const modal = document.getElementById('library-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    this.renderLibraryModalTable();
  }

  closeLibraryModal() {
    const modal = document.getElementById('library-modal');
    if (modal) modal.classList.add('hidden');
  }

  bindLibraryModalEvents() {
    document.getElementById('btn-close-modal')?.addEventListener('click', () => this.closeLibraryModal());
    document.getElementById('btn-add-book-row')?.addEventListener('click', () => {
      const nextId = this.libraryOptimizer.books.length + 1;
      const lastHeight = this.libraryOptimizer.books[this.libraryOptimizer.books.length - 1]?.height || 20;
      this.libraryOptimizer.books.push({
        id: nextId,
        name: `Loại ${nextId}`,
        height: lastHeight + 6,
        length: 100,
        fixedCost: 100 + nextId * 20,
        varCost: 0.03
      });
      this.renderLibraryModalTable();
    });

    document.getElementById('btn-apply-library-graph')?.addEventListener('click', () => {
      const validation = this.libraryOptimizer.validateBooks(this.libraryOptimizer.books);
      if (!validation.valid) {
        alert(`Dữ liệu loại sách chưa hợp lệ:\n• ${validation.errors.join('\n• ')}`);
        return;
      }

      const libGraph = this.libraryOptimizer.generateGraph(this.libraryOptimizer.books);
      this.graph = libGraph;
      this.updateDirectedUI(true);
      this.setActivePresetButton('library');
      this.updateNodeDropdowns();
      this.graphView.resetView();
      this.graphView.setGraph(this.graph);
      this.syncEdgeListTextarea();
      this.closeLibraryModal();
      this.runAlgorithm();
    });
  }

  renderLibraryModalTable() {
    const container = document.getElementById('library-table-body');
    if (!container) return;

    let html = '';
    this.libraryOptimizer.books.forEach((b, idx) => {
      b.id = idx + 1;
      html += `
        <tr class="border-b">
          <td class="p-2 text-center font-bold">${b.id}</td>
          <td class="p-2">
            <input type="text" value="${b.name}" data-idx="${idx}" data-field="name" class="lib-input w-full px-2 py-1 border rounded text-xs">
          </td>
          <td class="p-2">
            <input type="number" step="any" min="0.1" value="${b.height}" data-idx="${idx}" data-field="height" class="lib-input w-20 px-2 py-1 border rounded text-xs font-mono">
          </td>
          <td class="p-2">
            <input type="number" step="any" min="0.1" value="${b.length}" data-idx="${idx}" data-field="length" class="lib-input w-24 px-2 py-1 border rounded text-xs font-mono">
          </td>
          <td class="p-2">
            <input type="number" step="any" min="0" value="${b.fixedCost}" data-idx="${idx}" data-field="fixedCost" class="lib-input w-20 px-2 py-1 border rounded text-xs font-mono">
          </td>
          <td class="p-2">
            <input type="number" step="any" min="0" value="${b.varCost}" data-idx="${idx}" data-field="varCost" class="lib-input w-20 px-2 py-1 border rounded text-xs font-mono">
          </td>
          <td class="p-2 text-center">
            <button data-idx="${idx}" class="btn-del-book text-rose-600 hover:text-rose-800 font-bold">✕</button>
          </td>
        </tr>
      `;
    });

    container.innerHTML = html;

    container.querySelectorAll('.lib-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const idx = Number(e.target.getAttribute('data-idx'));
        const field = e.target.getAttribute('data-field');
        const val = field === 'name' ? e.target.value : Number(e.target.value);
        this.libraryOptimizer.books[idx][field] = val;
        this.updateLibraryPreview();
      });
    });

    container.querySelectorAll('.btn-del-book').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = Number(e.target.getAttribute('data-idx'));
        if (this.libraryOptimizer.books.length <= 2) {
          alert("Cần tối thiểu 2 loại sách!");
          return;
        }
        this.libraryOptimizer.books.splice(idx, 1);
        this.libraryOptimizer.books.forEach((book, i) => { book.id = i + 1; });
        this.renderLibraryModalTable();
      });
    });

    this.updateLibraryPreview();
  }

  updateLibraryPreview() {
    const valBox = document.getElementById('library-validation-box');
    const validation = this.libraryOptimizer.validateBooks(this.libraryOptimizer.books);

    if (valBox) {
      if (!validation.valid || validation.heightOrderInvalid) {
        let boxHtml = '';
        if (!validation.valid) {
          boxHtml += `
            <div class="p-3 bg-rose-50 border border-rose-300 rounded-lg text-rose-800 text-xs space-y-1">
              <div class="font-bold">⚠️ Dữ liệu không hợp lệ:</div>
              ${validation.errors.map(err => `<div>• ${err}</div>`).join('')}
            </div>
          `;
        }
        if (validation.heightOrderInvalid) {
          boxHtml += `
            <div class="p-3 bg-amber-50 border border-amber-300 rounded-lg text-amber-900 text-xs flex items-center justify-between gap-3">
              <span>⚠️ <strong>Lưu ý giả thiết mô hình:</strong> Chiều cao <code>H_j</code> nên tăng dần (<code>H_1 &lt; H_2 &lt; ... &lt; H_n</code>) để ngăn loại j chứa được toàn bộ sách từ i+1 đến j.</span>
              <button type="button" id="btn-sort-books-height" class="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0">
                ↕️ Sắp xếp theo chiều cao H tăng dần
              </button>
            </div>
          `;
        }
        valBox.innerHTML = boxHtml;
        valBox.classList.remove('hidden');

        document.getElementById('btn-sort-books-height')?.addEventListener('click', () => {
          this.libraryOptimizer.books.sort((a, b) => Number(a.height) - Number(b.height));
          this.libraryOptimizer.books.forEach((book, i) => { book.id = i + 1; });
          this.renderLibraryModalTable();
        });
      } else {
        valBox.innerHTML = '';
        valBox.classList.add('hidden');
      }
    }

    const previewContainer = document.getElementById('library-matrix-preview');
    if (!previewContainer) return;

    const { matrix, n } = this.libraryOptimizer.computeDistanceMatrix(this.libraryOptimizer.books);

    let html = `
      <div class="text-xs font-semibold text-slate-700 mb-2">Ma trận chi phí cung d_ij (0 ≤ i &lt; j ≤ ${n}):</div>
      <div class="overflow-x-auto">
        <table class="academic-table text-xs">
          <thead>
            <tr>
              <th>i \\ j</th>
              ${Array.from({ length: n + 1 }, (_, j) => `<th>Nút ${j}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
    `;

    for (let i = 0; i <= n; i++) {
      html += `<tr><td class="font-bold">${i}</td>`;
      for (let j = 0; j <= n; j++) {
        if (i === j) {
          html += `<td class="text-slate-300">0</td>`;
        } else if (matrix[i][j] !== null) {
          html += `<td class="font-bold text-indigo-700 bg-indigo-50/50">${matrix[i][j]}</td>`;
        } else {
          html += `<td class="text-slate-300">-</td>`;
        }
      }
      html += `</tr>`;
    }

    html += `</tbody></table></div>`;
    previewContainer.innerHTML = html;
  }
}

// Start application when DOM is loaded
window.addEventListener('DOMContentLoaded', () => {
  window.app = new DijkstraApp();
});
