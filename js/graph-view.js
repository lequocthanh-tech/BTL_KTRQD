/**
 * Interactive SVG Graph View with Bezier Curves, Dragging, Zoom/Pan, Trimming and Status Animations
 */

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export class GraphView {
  constructor(containerElement, options = {}) {
    this.container = containerElement;
    this.options = {
      nodeRadius: 24,
      onNodeClick: options.onNodeClick || null,
      onEdgeClick: options.onEdgeClick || null,
      onGraphChange: options.onGraphChange || null,
      onNodeMoved: options.onNodeMoved || null,
      onSetStartNode: options.onSetStartNode || null,
      onSetTargetNode: options.onSetTargetNode || null,
      onZoomChange: options.onZoomChange || null,
      ...options
    };

    this.graph = { nodes: [], edges: [], isDirected: true };
    this.currentSnapshot = null;
    this.mode = 'select'; // 'select' | 'addNode' | 'addEdge' | 'delete'
    this.selectedElement = null; // { type: 'node'|'edge', data: ... }
    this.edgeDraftSource = null; // Node id when drafting edge

    this.dragState = {
      isDragging: false,
      nodeId: null,
      startX: 0,
      startY: 0,
      moved: false
    };

    this.panState = {
      isPanning: false,
      startClientX: 0,
      startClientY: 0,
      startPanX: 0,
      startPanY: 0,
      moved: false
    };

    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.viewBox = { width: 1000, height: 600 };

    this.initSvg();
    this.bindEvents();
  }

  initSvg() {
    this.container.innerHTML = `
      <svg id="dijkstra-svg" class="w-full h-full select-none" viewBox="0 0 ${this.viewBox.width} ${this.viewBox.height}" preserveAspectRatio="xMidYMid meet">
        <defs>
          <!-- Grid Pattern -->
          <pattern id="graph-grid" width="30" height="30" patternUnits="userSpaceOnUse">
            <circle cx="15" cy="15" r="1" fill="#cbd5e1" />
          </pattern>

          <!-- Drop Shadows & Glow Filters -->
          <filter id="node-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.15" />
          </filter>

          <filter id="glow-gold" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id="glow-green" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
            <feColorMatrix type="matrix" values="0 0 0 0 0.08  0 0 0 0 0.64  0 0 0 0 0.29  0 0 0 0.8 0"/>
            <feMerge>
              <feMergeNode />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <!-- Marker Arrowheads -->
          <marker id="arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748b" />
          </marker>
          <marker id="arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#eab308" />
          </marker>
          <marker id="arrow-optimal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#16a34a" />
          </marker>
          <marker id="arrow-temporary" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#2563eb" />
          </marker>
          <marker id="arrow-draft" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#3b82f6" />
          </marker>
        </defs>

        <!-- Background Grid -->
        <rect id="graph-bg-rect" width="100%" height="100%" fill="url(#graph-grid)" class="cursor-grab" />

        <!-- Zoom/Pan Transform Group -->
        <g id="viewport-transform" transform="translate(0, 0) scale(1)">
          <g id="layer-edges"></g>
          <g id="layer-draft"></g>
          <g id="layer-nodes"></g>
        </g>
      </svg>
    `;

    this.svg = this.container.querySelector('#dijkstra-svg');
    this.bgRect = this.svg.querySelector('#graph-bg-rect');
    this.viewportGroup = this.svg.querySelector('#viewport-transform');
    this.edgesGroup = this.svg.querySelector('#layer-edges');
    this.draftGroup = this.svg.querySelector('#layer-draft');
    this.nodesGroup = this.svg.querySelector('#layer-nodes');
  }

  applyTransform() {
    if (!this.viewportGroup) return;
    this.viewportGroup.setAttribute('transform', `translate(${this.pan.x}, ${this.pan.y}) scale(${this.zoom})`);
    if (this.options.onZoomChange) {
      this.options.onZoomChange(this.zoom);
    }
  }

  zoomAt(factor, centerX = this.viewBox.width / 2, centerY = this.viewBox.height / 2) {
    const oldZoom = this.zoom;
    const newZoom = Math.max(0.4, Math.min(3.0, Math.round(oldZoom * factor * 1000) / 1000));
    if (newZoom === oldZoom) return;

    const worldX = (centerX - this.pan.x) / oldZoom;
    const worldY = (centerY - this.pan.y) / oldZoom;

    this.zoom = newZoom;
    this.pan.x = centerX - worldX * newZoom;
    this.pan.y = centerY - worldY * newZoom;
    this.applyTransform();
  }

  zoomIn() {
    this.zoomAt(1.2);
  }

  zoomOut() {
    this.zoomAt(1 / 1.2);
  }

  resetView() {
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.applyTransform();
  }

  getNodeRadius() {
    const count = this.graph?.nodes?.length || 0;
    if (count > 35) return 14;
    if (count > 18) return 18;
    return 24;
  }

  setGraph(graph) {
    this.graph = JSON.parse(JSON.stringify(graph));
    this.selectedElement = null;
    this.edgeDraftSource = null;
    this.render();
  }

  syncMeta({ isDirected, startNode, targetNode }) {
    if (isDirected !== undefined) this.graph.isDirected = !!isDirected;
    if (startNode !== undefined) this.graph.startNode = startNode;
    if (targetNode !== undefined) this.graph.targetNode = targetNode;
    this.render();
  }

  updateNodeName(nodeId, newName) {
    const node = this.graph.nodes.find(n => n.id === nodeId);
    if (!node) return;
    node.name = newName;
    if (this.selectedElement?.type === 'node' && this.selectedElement.data.id === nodeId) {
      this.selectedElement.data = node;
    }
    this.render();
  }

  updateEdgeProps(edgeId, { weight, curveOffset }) {
    const edge = this.graph.edges.find(e => e.id === edgeId);
    if (!edge) return;
    if (weight !== undefined) edge.weight = weight;
    if (curveOffset !== undefined) edge.curveOffset = curveOffset;
    if (this.selectedElement?.type === 'edge' && this.selectedElement.data.id === edgeId) {
      this.selectedElement.data = edge;
    }
    this.render();
  }

  setSnapshot(snapshot) {
    this.currentSnapshot = snapshot;
    this.render();
  }

  setMode(mode) {
    this.mode = mode;
    this.edgeDraftSource = null;
    this.draftGroup.innerHTML = '';
    if (this.bgRect) {
      this.bgRect.setAttribute('class', mode === 'select' ? 'cursor-grab' : 'cursor-crosshair');
    }
    this.render();
  }

  // Convert client mouse coordinates to SVG root viewBox coordinates
  getRootSvgPoint(event) {
    const pt = this.svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const svgPoint = pt.matrixTransform(ctm.inverse());
    return { x: svgPoint.x, y: svgPoint.y };
  }

  // Convert client mouse coordinates to transformed world coordinates inside viewport-transform
  getSvgPoint(event) {
    const pt = this.svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const targetEl = this.viewportGroup || this.svg;
    const ctm = targetEl.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const svgPoint = pt.matrixTransform(ctm.inverse());
    return {
      x: Math.round(svgPoint.x),
      y: Math.round(svgPoint.y)
    };
  }

  bindEvents() {
    // Mouse wheel zoom centered at pointer
    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rootPt = this.getRootSvgPoint(e);
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      this.zoomAt(factor, rootPt.x, rootPt.y);
    }, { passive: false });

    // Canvas double click to create node
    this.svg.addEventListener('dblclick', (e) => {
      if (e.target.closest('.graph-node') || e.target.closest('.graph-edge')) return;
      const pt = this.getSvgPoint(e);
      this.addNodeAt(pt.x, pt.y);
    });

    // Single click to add node when in 'addNode' mode
    this.svg.addEventListener('click', (e) => {
      if (this.mode === 'addNode') {
        if (e.target.closest('.graph-node') || e.target.closest('.graph-edge')) return;
        const pt = this.getSvgPoint(e);
        this.addNodeAt(pt.x, pt.y);
      }
    });

    // Dismiss context menu on click anywhere
    window.addEventListener('click', () => {
      this.hideContextMenu();
    });

    // Mouse down on canvas background (start pan in select mode, or deselect)
    this.svg.addEventListener('mousedown', (e) => {
      if (e.target === this.bgRect || (e.target.tagName === 'rect' && e.target.getAttribute('fill') === 'url(#graph-grid)')) {
        if (this.mode === 'select' && e.button === 0) {
          this.panState = {
            isPanning: true,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startPanX: this.pan.x,
            startPanY: this.pan.y,
            moved: false
          };
          if (this.bgRect) this.bgRect.setAttribute('class', 'cursor-grabbing');
        } else {
          this.deselectCanvas();
        }
      }
    });

    // Mouse move for node dragging, panning, and edge drafting
    window.addEventListener('mousemove', (e) => {
      if (this.dragState.isDragging && this.dragState.nodeId) {
        const pt = this.getSvgPoint(e);
        const node = this.graph.nodes.find(n => n.id === this.dragState.nodeId);
        if (node) {
          node.x = Math.max(30, Math.min(this.viewBox.width - 30, pt.x));
          node.y = Math.max(30, Math.min(this.viewBox.height - 30, pt.y));
          this.dragState.moved = true;
          this.render();
        }
      } else if (this.panState.isPanning) {
        const dxClient = e.clientX - this.panState.startClientX;
        const dyClient = e.clientY - this.panState.startClientY;
        if (Math.hypot(dxClient, dyClient) > 3) {
          this.panState.moved = true;
        }
        const ctm = this.svg.getScreenCTM();
        const scaleX = ctm ? ctm.a : 1;
        const scaleY = ctm ? ctm.d : 1;
        this.pan.x = this.panState.startPanX + dxClient / (scaleX || 1);
        this.pan.y = this.panState.startPanY + dyClient / (scaleY || 1);
        this.applyTransform();
      } else if (this.edgeDraftSource) {
        const pt = this.getSvgPoint(e);
        const sourceNode = this.graph.nodes.find(n => n.id === this.edgeDraftSource);
        if (sourceNode) {
          this.renderDraftEdge(sourceNode.x, sourceNode.y, pt.x, pt.y);
        }
      }
    });

    // Mouse up
    window.addEventListener('mouseup', () => {
      if (this.dragState.isDragging) {
        const didMove = this.dragState.moved;
        this.dragState.isDragging = false;
        this.dragState.nodeId = null;
        this.dragState.moved = false;
        if (didMove) {
          if (this.options.onNodeMoved) {
            this.options.onNodeMoved(this.graph);
          } else if (this.options.onGraphChange) {
            this.options.onGraphChange(this.graph);
          }
        }
      }
      if (this.panState.isPanning) {
        const didPan = this.panState.moved;
        this.panState.isPanning = false;
        this.panState.moved = false;
        if (this.bgRect) {
          this.bgRect.setAttribute('class', this.mode === 'select' ? 'cursor-grab' : 'cursor-crosshair');
        }
        if (!didPan) {
          this.deselectCanvas();
        }
      }
    });
  }

  deselectCanvas() {
    this.selectedElement = null;
    if (this.mode === 'addEdge' && this.edgeDraftSource) {
      this.edgeDraftSource = null;
      this.draftGroup.innerHTML = '';
    }
    if (this.options.onNodeClick) this.options.onNodeClick(null);
    if (this.options.onEdgeClick) this.options.onEdgeClick(null);
    this.render();
  }

  addNodeAt(x, y) {
    const existingIds = new Set(this.graph.nodes.map(n => n.id));
    let nextId = 1;
    while (existingIds.has(String(nextId))) {
      nextId++;
    }
    const newId = String(nextId);
    this.graph.nodes.push({
      id: newId,
      name: newId,
      x: Math.max(30, Math.min(this.viewBox.width - 30, x)),
      y: Math.max(30, Math.min(this.viewBox.height - 30, y))
    });

    this.render();
    if (this.options.onGraphChange) this.options.onGraphChange(this.graph);
  }

  renderDraftEdge(x1, y1, x2, y2) {
    const isDirected = !!this.graph.isDirected;
    this.draftGroup.innerHTML = `
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"
            stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="6,4"
            marker-end="${isDirected ? 'url(#arrow-draft)' : ''}" />
    `;
  }

  render() {
    this.renderEdges();
    this.renderNodes();
  }

  renderEdges() {
    const nodeMap = new Map(this.graph.nodes.map(n => [n.id, n]));
    const isDirected = !!this.graph.isDirected;
    const snap = this.currentSnapshot;
    const R = this.getNodeRadius();

    let edgesHtml = '';

    for (const edge of this.graph.edges) {
      const u = nodeMap.get(edge.from);
      const v = nodeMap.get(edge.to);
      if (!u || !v) continue;

      const isOptimal = snap?.optimalEdges?.includes(edge.id);
      const isActive = snap?.activeEdges?.includes(edge.id);
      const isSelected = this.selectedElement?.type === 'edge' && this.selectedElement.data.id === edge.id;

      // Curve offset calculation
      let curveOffset = edge.curveOffset || 0;
      if (curveOffset === 0 && isDirected) {
        const hasReverse = this.graph.edges.some(e => e.from === edge.to && e.to === edge.from);
        if (hasReverse) {
          curveOffset = -30; // Auto curve antiparallel edges
        }
      }

      const dx = v.x - u.x;
      const dy = v.y - u.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0) continue;

      const midX = (u.x + v.x) / 2;
      const midY = (u.y + v.y) / 2;
      const nx = -dy / dist;
      const ny = dx / dist;

      const cx = midX + nx * curveOffset;
      const cy = midY + ny * curveOffset;

      let startX, startY, endX, endY, labelX, labelY;

      if (curveOffset === 0) {
        startX = u.x + (dx / dist) * R;
        startY = u.y + (dy / dist) * R;
        endX = v.x - (dx / dist) * R;
        endY = v.y - (dy / dist) * R;
        labelX = midX;
        labelY = midY;
      } else {
        const dStart = Math.hypot(cx - u.x, cy - u.y) || 1;
        startX = u.x + ((cx - u.x) / dStart) * R;
        startY = u.y + ((cy - u.y) / dStart) * R;

        const dEnd = Math.hypot(v.x - cx, v.y - cy) || 1;
        endX = v.x - ((v.x - cx) / dEnd) * R;
        endY = v.y - ((v.y - cy) / dEnd) * R;

        labelX = 0.25 * u.x + 0.5 * cx + 0.25 * v.x;
        labelY = 0.25 * u.y + 0.5 * cy + 0.25 * v.y;
      }

      let markerEnd = '';
      if (isDirected) {
        if (isOptimal) markerEnd = 'url(#arrow-optimal)';
        else if (isActive) markerEnd = 'url(#arrow-active)';
        else markerEnd = 'url(#arrow-default)';
      }

      let strokeColor = '#94a3b8';
      let strokeWidth = 2.2;
      let strokeDash = '';
      let edgeClass = 'transition-all duration-300';

      if (isOptimal) {
        strokeColor = '#16a34a';
        strokeWidth = 4.5;
        edgeClass += ' optimal-path-edge';
      } else if (isActive) {
        strokeColor = '#eab308';
        strokeWidth = 3.5;
        strokeDash = 'stroke-dasharray="6,4"';
        edgeClass += ' active-edge-anim';
      } else if (isSelected) {
        strokeColor = '#3b82f6';
        strokeWidth = 3.5;
      }

      const pathData = curveOffset === 0
        ? `M ${startX} ${startY} L ${endX} ${endY}`
        : `M ${startX} ${startY} Q ${cx} ${cy} ${endX} ${endY}`;

      const weightStr = String(edge.weight);
      const pillW = Math.max(30, weightStr.length * 7.5 + 14);

      edgesHtml += `
        <g class="graph-edge cursor-pointer group" data-edge-id="${escapeHtml(edge.id)}">
          <!-- Transparent thick hit area for easy clicking -->
          <path d="${pathData}" fill="none" stroke="transparent" stroke-width="20" class="cursor-pointer" />

          <!-- Visible Path -->
          <path d="${pathData}" fill="none" stroke="${strokeColor}" stroke-width="${strokeWidth}"
                ${strokeDash} marker-end="${markerEnd}" class="${edgeClass}" />

          <!-- Weight Pill Badge -->
          <g transform="translate(${labelX}, ${labelY})" class="cursor-pointer hover:scale-110 transition-transform">
            <rect x="${-pillW / 2}" y="-11" width="${pillW}" height="22" rx="11"
                  fill="${isOptimal ? '#dcfce7' : (isActive ? '#fef9c3' : '#ffffff')}"
                  stroke="${isOptimal ? '#16a34a' : (isActive ? '#ca8a04' : (isSelected ? '#3b82f6' : '#cbd5e1'))}"
                  stroke-width="${isOptimal || isActive || isSelected ? 2 : 1.2}"
                  filter="url(#node-shadow)" />
            <text x="0" y="4" text-anchor="middle" font-size="12" font-weight="bold"
                  fill="${isOptimal ? '#15803d' : (isActive ? '#854d0e' : '#334155')}">
              ${escapeHtml(weightStr)}
            </text>
          </g>
        </g>
      `;
    }

    this.edgesGroup.innerHTML = edgesHtml;

    this.edgesGroup.querySelectorAll('.graph-edge').forEach(edgeElem => {
      edgeElem.addEventListener('click', (e) => {
        e.stopPropagation();
        const edgeId = edgeElem.getAttribute('data-edge-id');
        const edge = this.graph.edges.find(ed => ed.id === edgeId);
        if (!edge) return;

        if (this.mode === 'delete') {
          this.deleteEdge(edgeId);
        } else {
          this.selectedElement = { type: 'edge', data: edge };
          if (this.options.onEdgeClick) this.options.onEdgeClick(edge);
          this.render();
        }
      });
    });
  }

  renderNodes() {
    const snap = this.currentSnapshot;
    const R = this.getNodeRadius();
    const nodeMap = new Map(this.graph.nodes.map(n => [n.id, n]));
    let nodesHtml = '';

    for (const node of this.graph.nodes) {
      const isStart = node.id === this.graph.startNode;
      const isTarget = node.id === this.graph.targetNode;
      const isSelected = this.selectedElement?.type === 'node' && this.selectedElement.data.id === node.id;
      const isDraftSource = this.edgeDraftSource === node.id;

      const isPermanent = snap?.permanent?.[node.id] || false;
      const isJustLocked = snap?.lockedNode === node.id;
      const dist = snap?.distances?.[node.id];
      const prev = snap?.predecessors?.[node.id];
      const stepLocked = snap?.stepLocked?.[node.id];
      const isOptimal = snap?.optimalPath?.includes(node.id);

      let fillColor = '#ffffff';
      let strokeColor = '#94a3b8';
      let textColor = '#0f172a';
      let strokeWidth = 2.5;
      let auraHtml = '';

      if (isOptimal) {
        fillColor = '#16a34a';
        strokeColor = '#15803d';
        textColor = '#ffffff';
        strokeWidth = 3;
      } else if (isPermanent) {
        fillColor = '#dc2626';
        strokeColor = '#991b1b';
        textColor = '#ffffff';
        strokeWidth = 3;
      } else if (dist !== undefined && dist < Infinity) {
        fillColor = '#ffffff';
        strokeColor = '#2563eb';
        textColor = '#1e3a8a';
        strokeWidth = 3.5;
      } else {
        fillColor = '#f8fafc';
        strokeColor = '#cbd5e1';
        textColor = '#475569';
        strokeWidth = 2;
      }

      if (isJustLocked) {
        auraHtml = `
          <circle cx="${node.x}" cy="${node.y}" r="${R + 9}" fill="none"
                  stroke="#eab308" stroke-width="3.5" class="animate-pulse" filter="url(#glow-gold)" />
        `;
      } else if (isDraftSource) {
        auraHtml = `
          <circle cx="${node.x}" cy="${node.y}" r="${R + 7}" fill="none"
                  stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="4,3" class="animate-spin" />
        `;
      } else if (isSelected) {
        auraHtml = `
          <circle cx="${node.x}" cy="${node.y}" r="${R + 6}" fill="none"
                  stroke="#3b82f6" stroke-width="3" />
        `;
      }

      let labelBadgeHtml = '';
      if (snap) {
        const dStr = dist === Infinity || dist === undefined ? '∞' : dist;
        const prevLabel = prev ? (nodeMap.get(prev)?.name || prev) : '-';
        const isPerm = isPermanent ? '*' : '';
        const badgeText = `[${dStr}, ${prevLabel}]${isPerm}`;
        const stepText = (stepLocked !== null && stepLocked !== undefined) ? ` (k=${stepLocked})` : '';
        const boxW = Math.max(72, (badgeText + stepText).length * 6.6 + 16);

        const badgeBg = isPermanent ? '#fee2e2' : (dist < Infinity ? '#dbeafe' : '#f1f5f9');
        const badgeBorder = isPermanent ? '#f87171' : (dist < Infinity ? '#60a5fa' : '#cbd5e1');
        const badgeColor = isPermanent ? '#991b1b' : (dist < Infinity ? '#1e40af' : '#64748b');

        let stepBadge = '';
        if (stepLocked !== null && stepLocked !== undefined) {
          stepBadge = `<tspan font-weight="normal" fill="#dc2626">${escapeHtml(stepText)}</tspan>`;
        }

        labelBadgeHtml = `
          <g transform="translate(${node.x}, ${node.y + R + 18})">
            <rect x="${-boxW / 2}" y="-11" width="${boxW}" height="20" rx="5"
                  fill="${badgeBg}" stroke="${badgeBorder}" stroke-width="1.2" />
            <text x="0" y="3.5" text-anchor="middle" font-size="11" font-weight="bold" fill="${badgeColor}">
              ${escapeHtml(badgeText)}${stepBadge}
            </text>
          </g>
        `;
      }

      // Start/Target badges (both render if startNode === targetNode)
      let roleBadgeHtml = '';
      if (isStart) {
        roleBadgeHtml += `
          <g transform="translate(${node.x - R - 6}, ${node.y - R})">
            <rect x="-8" y="-9" width="22" height="18" rx="4" fill="#0284c7" />
            <text x="3" y="4" text-anchor="middle" font-size="10" font-weight="bold" fill="#ffffff">s</text>
          </g>
        `;
      }
      if (isTarget) {
        roleBadgeHtml += `
          <g transform="translate(${node.x + R + 6}, ${node.y - R})">
            <rect x="-8" y="-9" width="22" height="18" rx="4" fill="#15803d" />
            <text x="3" y="4" text-anchor="middle" font-size="10" font-weight="bold" fill="#ffffff">t</text>
          </g>
        `;
      }

      const displayName = String(node.name || node.id);
      const nameFontSize = displayName.length > 4 ? 11 : (displayName.length > 2 ? 13 : 16);

      nodesHtml += `
        <g class="graph-node cursor-pointer group" data-node-id="${escapeHtml(node.id)}">
          ${auraHtml}

          <!-- Node Circle -->
          <circle cx="${node.x}" cy="${node.y}" r="${R}"
                  fill="${fillColor}" stroke="${strokeColor}" stroke-width="${strokeWidth}"
                  filter="url(#node-shadow)" class="transition-all duration-300" />

          <!-- Node Name in Center -->
          <text x="${node.x}" y="${node.y + Math.round(nameFontSize * 0.36)}" text-anchor="middle"
                font-size="${nameFontSize}" font-weight="bold" fill="${textColor}" class="pointer-events-none">
            ${escapeHtml(displayName)}
          </text>

          <!-- Badges -->
          ${labelBadgeHtml}
          ${roleBadgeHtml}
        </g>
      `;
    }

    this.nodesGroup.innerHTML = nodesHtml;

    this.nodesGroup.querySelectorAll('.graph-node').forEach(nodeElem => {
      const nodeId = nodeElem.getAttribute('data-node-id');

      nodeElem.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.showNodeContextMenu(e, nodeId);
      });

      nodeElem.addEventListener('mousedown', (e) => {
        e.stopPropagation();

        if (this.mode === 'delete') {
          this.deleteNode(nodeId);
          return;
        }

        if (this.mode === 'addEdge' || e.shiftKey) {
          if (!this.edgeDraftSource) {
            this.edgeDraftSource = nodeId;
            this.render();
          } else if (this.edgeDraftSource !== nodeId) {
            this.promptAddEdge(this.edgeDraftSource, nodeId);
            this.edgeDraftSource = null;
            this.draftGroup.innerHTML = '';
          } else {
            this.edgeDraftSource = null;
            this.draftGroup.innerHTML = '';
            this.render();
          }
          return;
        }

        const node = this.graph.nodes.find(n => n.id === nodeId);
        this.selectedElement = { type: 'node', data: node };
        if (this.options.onNodeClick) this.options.onNodeClick(node);

        this.dragState = {
          isDragging: true,
          nodeId: nodeId,
          startX: e.clientX,
          startY: e.clientY,
          moved: false
        };

        this.render();
      });

      nodeElem.addEventListener('mouseup', (e) => {
        if (this.edgeDraftSource && this.edgeDraftSource !== nodeId) {
          e.stopPropagation();
          this.promptAddEdge(this.edgeDraftSource, nodeId);
          this.edgeDraftSource = null;
          this.draftGroup.innerHTML = '';
        }
      });
    });
  }

  promptAddEdge(fromId, toId) {
    if (fromId === toId) return;

    const isDirected = !!this.graph.isDirected;
    const existingEdge = this.graph.edges.find(e =>
      isDirected
        ? (e.from === fromId && e.to === toId)
        : ((e.from === fromId && e.to === toId) || (e.from === toId && e.to === fromId))
    );

    const fromNode = this.graph.nodes.find(n => n.id === fromId);
    const toNode = this.graph.nodes.find(n => n.id === toId);
    const fromLabel = fromNode?.name || fromId;
    const toLabel = toNode?.name || toId;

    const defaultWeight = existingEdge ? existingEdge.weight : 5;
    const input = window.prompt(`Nhập trọng số d_${fromLabel}${toLabel} (phải là số dương > 0):`, String(defaultWeight));
    if (input === null) return;

    const weight = Number(input.trim());
    if (isNaN(weight) || weight <= 0) {
      alert("Trọng số không hợp lệ! Thuật toán Dijkstra yêu cầu trọng số d_ij > 0.");
      return;
    }

    if (existingEdge) {
      existingEdge.weight = weight;
    } else {
      this.graph.edges.push({
        id: `e_${fromId}_${toId}_${Date.now()}`,
        from: fromId,
        to: toId,
        weight: weight
      });
    }

    this.render();
    if (this.options.onGraphChange) this.options.onGraphChange(this.graph);
  }

  deleteNode(nodeId) {
    this.graph.nodes = this.graph.nodes.filter(n => n.id !== nodeId);
    this.graph.edges = this.graph.edges.filter(e => e.from !== nodeId && e.to !== nodeId);
    if (this.selectedElement?.data?.id === nodeId) this.selectedElement = null;
    this.render();
    if (this.options.onGraphChange) this.options.onGraphChange(this.graph);
  }

  deleteEdge(edgeId) {
    this.graph.edges = this.graph.edges.filter(e => e.id !== edgeId);
    if (this.selectedElement?.data?.id === edgeId) this.selectedElement = null;
    this.render();
    if (this.options.onGraphChange) this.options.onGraphChange(this.graph);
  }

  clearGraph() {
    this.graph.nodes = [];
    this.graph.edges = [];
    this.selectedElement = null;
    this.edgeDraftSource = null;
    this.currentSnapshot = null;
    this.resetView();
    this.render();
    if (this.options.onGraphChange) this.options.onGraphChange(this.graph);
  }

  showNodeContextMenu(e, nodeId) {
    this.hideContextMenu();
    const node = this.graph.nodes.find(n => n.id === nodeId);
    if (!node) return;

    const menu = document.createElement('div');
    menu.id = 'graph-context-menu';
    menu.className = 'fixed bg-white border border-slate-200 rounded-lg shadow-xl py-1.5 z-50 text-xs w-48 text-slate-700 animate-in fade-in duration-150';
    menu.style.left = `${e.clientX}px`;
    menu.style.top = `${e.clientY}px`;

    menu.innerHTML = `
      <div class="px-3 py-1 font-bold text-slate-500 border-b border-slate-100 text-[11px]">
        Nút: ${escapeHtml(node.name || node.id)}
      </div>
      <button class="w-full text-left px-3 py-1.5 hover:bg-sky-50 hover:text-sky-700 font-medium flex items-center gap-2" id="ctx-set-start">
        <span class="w-2.5 h-2.5 rounded-full bg-sky-600"></span>
        <span>Đặt làm Nút Xuất phát (s)</span>
      </button>
      <button class="w-full text-left px-3 py-1.5 hover:bg-emerald-50 hover:text-emerald-700 font-medium flex items-center gap-2" id="ctx-set-target">
        <span class="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
        <span>Đặt làm Nút Đích (t)</span>
      </button>
      <button class="w-full text-left px-3 py-1.5 hover:bg-slate-100 font-medium flex items-center gap-2" id="ctx-rename">
        <span>✏️</span>
        <span>Đổi tên nút</span>
      </button>
      <div class="border-t border-slate-100 my-1"></div>
      <button class="w-full text-left px-3 py-1.5 hover:bg-rose-50 text-rose-600 font-medium flex items-center gap-2" id="ctx-delete">
        <span>🗑️</span>
        <span>Xóa nút này</span>
      </button>
    `;

    document.body.appendChild(menu);

    menu.querySelector('#ctx-set-start')?.addEventListener('click', () => {
      if (this.options.onSetStartNode) this.options.onSetStartNode(nodeId);
      this.hideContextMenu();
    });

    menu.querySelector('#ctx-set-target')?.addEventListener('click', () => {
      if (this.options.onSetTargetNode) this.options.onSetTargetNode(nodeId);
      this.hideContextMenu();
    });

    menu.querySelector('#ctx-rename')?.addEventListener('click', () => {
      const newName = prompt(`Nhập tên mới cho nút ${node.name || node.id}:`, node.name || node.id);
      if (newName && newName.trim()) {
        node.name = newName.trim();
        this.render();
        if (this.options.onGraphChange) this.options.onGraphChange(this.graph);
      }
      this.hideContextMenu();
    });

    menu.querySelector('#ctx-delete')?.addEventListener('click', () => {
      this.deleteNode(nodeId);
      this.hideContextMenu();
    });
  }

  hideContextMenu() {
    const existing = document.getElementById('graph-context-menu');
    if (existing) existing.remove();
  }
}
