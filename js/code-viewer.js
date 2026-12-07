/**
 * Module hiển thị mã nguồn thuật toán (Live Sync + Modal Trình Chiếu Thuyết Trình)
 */

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

const KEYWORDS = new Set([
  'import', 'export', 'from', 'class', 'extends', 'constructor', 'return',
  'if', 'else', 'for', 'while', 'break', 'continue', 'const', 'let', 'var',
  'new', 'true', 'false', 'null', 'undefined', 'throw', 'try', 'catch',
  'typeof', 'of', 'in', 'Infinity', 'NaN', 'Number', 'String', 'Boolean',
  'Math', 'Array', 'Set', 'Map', 'Error', 'this'
]);

const TOKEN_REGEX = /(\/\/.*$|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b[A-Za-z_$][\w$]*\b|\b\d+(?:\.\d+)?\b)/gm;

export class CodeViewer {
  constructor() {
    this.sources = {
      dijkstra: {
        path: './js/dijkstra.js',
        label: 'js/dijkstra.js (Lõi Dijkstra)',
        text: null,
        lines: [],
        sections: {}
      },
      library: {
        path: './js/library-module.js',
        label: 'js/library-module.js (Lưu trữ sách)',
        text: null,
        lines: [],
        sections: {}
      }
    };

    this.activeFile = 'dijkstra';
    this.activeRanges = [];
    this.modalActiveRanges = [];
    this.fontSize = 15;
    this.currentSnapshot = null;
    this.liveRendered = false;
    this.modalRendered = false;
    this.loadError = null;
  }

  async init() {
    this.bindEvents();
    await this.loadAllSources();
    this.renderLiveCode();
    if (this.currentSnapshot) {
      this.highlightForSnapshot(this.currentSnapshot);
    }
  }

  async loadAllSources() {
    this.loadError = null;
    try {
      await Promise.all([
        this.loadSource('dijkstra'),
        this.loadSource('library')
      ]);
    } catch (err) {
      this.loadError = err.message || 'Không thể tải mã nguồn.';
    }
  }

  async loadSource(key) {
    const entry = this.sources[key];
    if (!entry) return;
    if (entry.text !== null) return;

    const res = await fetch(entry.path, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} khi tải ${entry.path}`);
    }
    const text = await res.text();
    entry.text = text;
    entry.lines = text.replace(/\r\n/g, '\n').split('\n');
    entry.sections = this.detectSections(key, entry.lines);
  }

  detectSections(key, lines) {
    const findLine = (pattern, fromIdx = 0) => {
      for (let i = fromIdx; i < lines.length; i++) {
        if (typeof pattern === 'string' ? lines[i].includes(pattern) : pattern.test(lines[i])) {
          return i + 1; // 1-indexed
        }
      }
      return null;
    };

    const findBlockEnd = (startLine1) => {
      if (!startLine1) return null;
      let depth = 0;
      let started = false;
      for (let i = startLine1 - 1; i < lines.length; i++) {
        const line = lines[i];
        for (const ch of line) {
          if (ch === '{') {
            depth++;
            started = true;
          } else if (ch === '}') {
            depth--;
          }
        }
        if (started && depth <= 0) {
          return i + 1;
        }
      }
      return lines.length;
    };

    if (key === 'dijkstra') {
      const validateStart = findLine('validate(startNodeId');
      const validateEnd = findBlockEnd(validateStart);

      const initStart = findLine('--- BƯỚC 1:') || findLine('D[startNodeId] = 0');
      const initIfStart = findLine('if (startNodeId === targetNodeId)', (initStart || 1) - 1);
      const initEnd = findBlockEnd(initIfStart) || (initStart ? initStart + 40 : null);

      const selectStart = findLine('// BƯỚC 2:');
      const stepLockedLine = findLine('stepLocked[chosenNode.id] =', (selectStart || 1) - 1);

      const unreachableStart = findLine('if (minVal === Infinity)');
      const unreachableEnd = findBlockEnd(unreachableStart);

      const relaxStart = findLine('// BƯỚC 3:');
      const stopStart = findLine('// BƯỚC 4:');
      const relaxEnd = stopStart ? stopStart - 1 : findBlockEnd(relaxStart);

      const whileStart = findLine('while (true)');
      const whileEnd = findBlockEnd(whileStart);

      const backtrackStart = findLine('finalizePath(');
      const backtrackEnd = findBlockEnd(backtrackStart);

      return {
        validate: validateStart && validateEnd ? { start: validateStart, end: validateEnd } : null,
        init: initStart && initEnd ? { start: initStart, end: initEnd } : null,
        select: selectStart && stepLockedLine ? { start: selectStart, end: stepLockedLine } : null,
        unreachable: unreachableStart && unreachableEnd ? { start: unreachableStart, end: unreachableEnd } : null,
        relax: relaxStart && relaxEnd ? { start: relaxStart, end: relaxEnd } : null,
        stop: stopStart && whileEnd ? { start: stopStart, end: whileEnd } : null,
        backtrack: backtrackStart && backtrackEnd ? { start: backtrackStart, end: backtrackEnd } : null
      };
    }

    if (key === 'library') {
      const valStart = findLine('validateBooks(');
      const valEnd = findBlockEnd(valStart);
      const matStart = findLine('computeDistanceMatrix(');
      const matEnd = findBlockEnd(matStart);
      const genStart = findLine('generateGraph(');
      const genEnd = findBlockEnd(genStart);

      return {
        validateBooks: valStart && valEnd ? { start: valStart, end: valEnd } : null,
        computeDistanceMatrix: matStart && matEnd ? { start: matStart, end: matEnd } : null,
        generateGraph: genStart && genEnd ? { start: genStart, end: genEnd } : null
      };
    }

    return {};
  }

  highlightJSLine(line, inBlockComment = false) {
    let stillInComment = inBlockComment;

    if (stillInComment) {
      const endIdx = line.indexOf('*/');
      if (endIdx === -1) {
        return {
          html: `<span class="tok-comment">${escapeHtml(line)}</span>`,
          inBlockComment: true
        };
      }
      const commentPart = line.slice(0, endIdx + 2);
      const restPart = line.slice(endIdx + 2);
      const restRes = this.highlightJSLine(restPart, false);
      return {
        html: `<span class="tok-comment">${escapeHtml(commentPart)}</span>${restRes.html}`,
        inBlockComment: restRes.inBlockComment
      };
    }

    // Check if an unclosed /* starts outside quotes/line-comments
    let result = '';
    let lastIndex = 0;
    TOKEN_REGEX.lastIndex = 0;
    let match;

    while ((match = TOKEN_REGEX.exec(line)) !== null) {
      const idx = match.index;
      if (idx > lastIndex) {
        const plain = line.slice(lastIndex, idx);
        const blockOpenIdx = plain.indexOf('/*');
        if (blockOpenIdx !== -1) {
          result += escapeHtml(plain.slice(0, blockOpenIdx));
          result += `<span class="tok-comment">${escapeHtml(line.slice(lastIndex + blockOpenIdx))}</span>`;
          return { html: result, inBlockComment: true };
        }
        result += escapeHtml(plain);
      }

      const token = match[0];
      const nextChar = line[idx + token.length] || '';

      if (token.startsWith('//') || token.startsWith('/*')) {
        result += `<span class="tok-comment">${escapeHtml(token)}</span>`;
      } else if (token.startsWith("'") || token.startsWith('"') || token.startsWith('`')) {
        result += `<span class="tok-string">${escapeHtml(token)}</span>`;
      } else if (/^\d/.test(token)) {
        result += `<span class="tok-number">${escapeHtml(token)}</span>`;
      } else if (KEYWORDS.has(token)) {
        result += `<span class="tok-keyword">${escapeHtml(token)}</span>`;
      } else if (nextChar === '(') {
        result += `<span class="tok-function">${escapeHtml(token)}</span>`;
      } else {
        result += escapeHtml(token);
      }

      lastIndex = idx + token.length;
    }

    if (lastIndex < line.length) {
      const tail = line.slice(lastIndex);
      const blockOpenIdx = tail.indexOf('/*');
      if (blockOpenIdx !== -1) {
        result += escapeHtml(tail.slice(0, blockOpenIdx));
        result += `<span class="tok-comment">${escapeHtml(tail.slice(blockOpenIdx))}</span>`;
        stillInComment = true;
      } else {
        result += escapeHtml(tail);
      }
    }

    return { html: result || '&nbsp;', inBlockComment: stillInComment };
  }

  buildHighlightedLinesHtml(lines, ranges = [], prefix = 'live') {
    let inComment = false;
    const isLineActive = (lineNum) =>
      ranges.some(r => r && lineNum >= r.start && lineNum <= r.end);

    return lines.map((line, idx) => {
      const lineNum = idx + 1;
      const { html, inBlockComment } = this.highlightJSLine(line, inComment);
      inComment = inBlockComment;
      const active = isLineActive(lineNum);
      const activeCls = active ? 'code-line-active' : '';
      return `<div id="${prefix}-code-line-${lineNum}" data-line="${lineNum}" class="code-line ${activeCls}"><span class="code-ln">${lineNum}</span><span class="code-src">${html}</span></div>`;
    }).join('');
  }

  renderErrorHtml() {
    return `
      <div class="p-4 bg-amber-50 border border-amber-300 rounded-lg text-amber-900 text-xs space-y-2">
        <div class="font-bold text-sm">⚠️ Không thể đọc trực tiếp tệp mã nguồn JS</div>
        <p>Trình duyệt đang chặn <code>fetch()</code> (thường gặp khi mở <code>index.html</code> trực tiếp bằng giao thức <code>file://</code>).</p>
        <p>Hãy chạy qua máy chủ cục bộ bằng lệnh: <code class="bg-white px-2 py-0.5 rounded border">python -m http.server 8080</code> hoặc VS Code Live Server rồi truy cập <code>http://localhost:8080</code>.</p>
      </div>
    `;
  }

  renderLiveCode() {
    const container = document.getElementById('live-code-container');
    if (!container) return;

    if (this.loadError) {
      container.innerHTML = this.renderErrorHtml();
      return;
    }

    const src = this.sources.dijkstra;
    if (!src.lines.length) return;

    container.innerHTML = `<div class="code-block font-mono text-xs leading-relaxed">${this.buildHighlightedLinesHtml(src.lines, this.activeRanges, 'live')}</div>`;
    this.liveRendered = true;
  }

  getRangesForSnapshot(snap) {
    const sections = this.sources.dijkstra.sections;
    if (!snap) return [];

    switch (snap.codeSection) {
      case 'init':
        return [sections.init].filter(Boolean);
      case 'unreachable':
        return [sections.unreachable].filter(Boolean);
      case 'finish':
        return [sections.stop, sections.backtrack].filter(Boolean);
      case 'step':
      default:
        return [sections.select, sections.relax].filter(Boolean);
    }
  }

  getSectionBadgeInfo(snap) {
    if (!snap) return { label: 'Chưa có bước chạy', desc: '' };
    switch (snap.codeSection) {
      case 'init':
        return { label: 'Bước 1 (Khởi tạo — Bước 0)', desc: 'Đang thực thi: Gán D(s)=0 và nhãn tạm thời ban đầu' };
      case 'unreachable':
        return { label: 'Dừng sớm (Không liên thông)', desc: 'Đang thực thi: minVal === Infinity, kết thúc vòng lặp' };
      case 'finish':
        return { label: 'Bước 4 & Truy vết ngược', desc: 'Đang thực thi: Kiểm tra dừng tại đích & finalizePath()' };
      case 'step':
      default:
        return { label: `Bước 2 & 3 (Bước ${snap.step})`, desc: 'Đang thực thi: Chọn nút nhỏ nhất & Thư giãn các đỉnh kề' };
    }
  }

  highlightForSnapshot(snap) {
    this.currentSnapshot = snap;
    this.activeRanges = this.getRangesForSnapshot(snap);

    const badge = document.getElementById('live-code-section-badge');
    const desc = document.getElementById('live-code-section-desc');
    const info = this.getSectionBadgeInfo(snap);
    if (badge) badge.textContent = info.label;
    if (desc) desc.textContent = info.desc;

    const container = document.getElementById('live-code-container');
    if (!container) return;

    if (!this.liveRendered) {
      this.renderLiveCode();
    } else {
      const lines = container.querySelectorAll('.code-line');
      lines.forEach(el => {
        const ln = Number(el.getAttribute('data-line'));
        const active = this.activeRanges.some(r => ln >= r.start && ln <= r.end);
        el.classList.toggle('code-line-active', active);
      });
    }

    this.scrollToActiveLiveLine();
  }

  scrollToActiveLiveLine() {
    const panel = document.getElementById('panel-tab-code');
    if (!panel || panel.classList.contains('hidden')) return;
    if (!this.activeRanges.length) return;
    const firstLine = this.activeRanges[0].start;
    const target = document.getElementById(`live-code-line-${firstLine}`);
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  // --- MODAL TRÌNH CHIẾU CODE ---
  async openModal(fileKey = 'dijkstra', jumpSectionKey = null) {
    const dialog = document.getElementById('code-modal');
    if (!dialog) return;

    if (!this.sources.dijkstra.text) {
      await this.loadAllSources();
    }

    this.activeFile = fileKey;
    if (!dialog.open) {
      dialog.showModal();
    }

    this.renderModalContent();

    if (jumpSectionKey) {
      this.jumpToModalSection(jumpSectionKey);
    } else if (fileKey === 'dijkstra' && this.activeRanges.length > 0) {
      this.modalActiveRanges = [...this.activeRanges];
      this.applyModalHighlights();
      const target = document.getElementById(`modal-code-line-${this.modalActiveRanges[0].start}`);
      target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  closeModal() {
    const dialog = document.getElementById('code-modal');
    if (dialog && dialog.open) {
      dialog.close();
    }
  }

  renderModalContent() {
    const fileTabs = document.querySelectorAll('.code-file-tab');
    fileTabs.forEach(tab => {
      const key = tab.getAttribute('data-file');
      const isActive = key === this.activeFile;
      tab.classList.toggle('bg-indigo-600', isActive);
      tab.classList.toggle('text-white', isActive);
      tab.classList.toggle('bg-slate-800', !isActive);
      tab.classList.toggle('text-slate-300', !isActive);
    });

    this.renderJumpButtons();

    const codeBody = document.getElementById('modal-code-container');
    if (!codeBody) return;

    if (this.loadError) {
      codeBody.innerHTML = this.renderErrorHtml();
      return;
    }

    const src = this.sources[this.activeFile];
    if (!src || !src.lines.length) return;

    if (this.activeFile === 'dijkstra' && this.modalActiveRanges.length === 0) {
      this.modalActiveRanges = [...this.activeRanges];
    } else if (this.activeFile !== 'dijkstra') {
      this.modalActiveRanges = [];
    }

    codeBody.innerHTML = `<div class="code-block font-mono leading-relaxed" style="font-size: ${this.fontSize}px;">${this.buildHighlightedLinesHtml(src.lines, this.modalActiveRanges, 'modal')}</div>`;
    this.modalRendered = true;
    this.updateFontLabel();
  }

  renderJumpButtons() {
    const jumpBar = document.getElementById('code-jump-buttons');
    if (!jumpBar) return;

    const buttons = this.activeFile === 'dijkstra'
      ? [
          { key: 'validate', label: '1. Validate' },
          { key: 'init', label: '2. Bước 0: Khởi tạo' },
          { key: 'select', label: '3. Bước 2: Chọn nút' },
          { key: 'relax', label: '4. Bước 3: Cập nhật' },
          { key: 'stop', label: '5. Bước 4: Dừng' },
          { key: 'backtrack', label: '6. Truy vết ngược' }
        ]
      : [
          { key: 'validateBooks', label: '1. Kiểm tra dữ liệu' },
          { key: 'computeDistanceMatrix', label: '2. Ma trận chi phí d_ij' },
          { key: 'generateGraph', label: '3. Sinh đồ thị DAG' }
        ];

    jumpBar.innerHTML = buttons.map(b => `
      <button type="button" data-jump="${b.key}" class="code-jump-btn px-2.5 py-1 rounded bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-700 text-[11px] font-medium transition-colors">
        ${b.label}
      </button>
    `).join('');

    jumpBar.querySelectorAll('.code-jump-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-jump');
        this.jumpToModalSection(key);
      });
    });
  }

  jumpToModalSection(sectionKey) {
    const sections = this.sources[this.activeFile]?.sections;
    const range = sections?.[sectionKey];
    if (!range) return;

    this.modalActiveRanges = [range];
    this.applyModalHighlights();

    document.querySelectorAll('.code-jump-btn').forEach(btn => {
      const isCurr = btn.getAttribute('data-jump') === sectionKey;
      btn.classList.toggle('bg-indigo-600', isCurr);
      btn.classList.toggle('text-white', isCurr);
      btn.classList.toggle('bg-slate-800', !isCurr);
      btn.classList.toggle('text-slate-200', !isCurr);
    });

    const lineEl = document.getElementById(`modal-code-line-${range.start}`);
    if (lineEl) {
      lineEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }

  applyModalHighlights() {
    const codeBody = document.getElementById('modal-code-container');
    if (!codeBody) return;
    codeBody.querySelectorAll('.code-line').forEach(el => {
      const ln = Number(el.getAttribute('data-line'));
      const active = this.modalActiveRanges.some(r => ln >= r.start && ln <= r.end);
      el.classList.toggle('code-line-active', active);
    });
  }

  updateFontLabel() {
    const lbl = document.getElementById('code-font-label');
    if (lbl) lbl.textContent = `${this.fontSize}px`;
    const block = document.querySelector('#modal-code-container .code-block');
    if (block) block.style.fontSize = `${this.fontSize}px`;
  }

  async copyCurrentCode() {
    const src = this.sources[this.activeFile];
    if (!src?.text) return;
    const btn = document.getElementById('btn-copy-code');
    try {
      await navigator.clipboard.writeText(src.text);
      if (btn) {
        const orig = btn.innerHTML;
        btn.innerHTML = '<span>✓</span><span>Đã Copy</span>';
        setTimeout(() => { btn.innerHTML = orig; }, 1600);
      }
    } catch {
      alert('Không thể copy tự động trên trình duyệt này.');
    }
  }

  bindEvents() {
    document.getElementById('btn-open-code-modal')?.addEventListener('click', () => {
      this.openModal('dijkstra');
    });

    document.getElementById('btn-expand-live-code')?.addEventListener('click', () => {
      this.openModal('dijkstra');
    });

    document.getElementById('btn-close-code-modal')?.addEventListener('click', () => {
      this.closeModal();
    });

    document.querySelectorAll('.code-file-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.activeFile = tab.getAttribute('data-file');
        this.modalActiveRanges = [];
        this.renderModalContent();
      });
    });

    document.getElementById('btn-code-font-dec')?.addEventListener('click', () => {
      this.fontSize = Math.max(12, this.fontSize - 1);
      this.updateFontLabel();
    });

    document.getElementById('btn-code-font-inc')?.addEventListener('click', () => {
      this.fontSize = Math.min(22, this.fontSize + 1);
      this.updateFontLabel();
    });

    document.getElementById('btn-copy-code')?.addEventListener('click', () => {
      this.copyCurrentCode();
    });

    // Fallback light-dismiss cho trình duyệt chưa hỗ trợ <dialog closedby="any">
    const dialog = document.getElementById('code-modal');
    if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      });
    }
  }
}
