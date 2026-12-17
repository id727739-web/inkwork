/*
 * Flicker-free DOM/SVG chessboard.
 * - 64 square nodes + piece spans are created once and updated in place.
 * - Arrows are keyed SVG groups updated in place (never innerHTML-cleared),
 *   so the board never flashes on mobile or desktop when arrows refresh.
 */
(function (root) {
  "use strict";

  const FILES = "abcdefgh";
  const LIGHT_GLYPH = { k: "\u2654", q: "\u2655", r: "\u2656", b: "\u2657", n: "\u2658", p: "\u2659" };
  const DARK_GLYPH = { k: "\u265A", q: "\u265B", r: "\u265C", b: "\u265D", n: "\u265E", p: "\u265F" };
  const SVG_NS = "http://www.w3.org/2000/svg";

  function parseFenBoard(fen) {
    const placement = String(fen || "").trim().split(/\s+/)[0] || "8/8/8/8/8/8/8/8";
    const out = {};
    const ranks = placement.split("/");
    for (let r = 0; r < 8; r++) {
      const row = ranks[r] || "8";
      let file = 0;
      for (const ch of row) {
        if (ch >= "1" && ch <= "8") { file += parseInt(ch, 10); continue; }
        if (file < 8) {
          const rank = 8 - r;
          out[FILES[file] + rank] = ch;
          file++;
        }
      }
    }
    return out;
  }

  function displayColRow(square, orientation) {
    const file = FILES.indexOf(square[0]);
    const rank = parseInt(square[1], 10);
    if (orientation === "black") return { col: 7 - file, row: rank - 1 };
    return { col: file, row: 8 - rank };
  }

  function squareCenter(square, orientation, size) {
    const unit = (size || 100) / 8;
    const { col, row } = displayColRow(square, orientation);
    return { x: col * unit + unit / 2, y: row * unit + unit / 2 };
  }

  function parseUci(uci) {
    if (!uci || typeof uci !== "string" || uci.length < 4) return null;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    if (FILES.indexOf(from[0]) < 0 || FILES.indexOf(to[0]) < 0) return null;
    if (!(from[1] >= "1" && from[1] <= "8" && to[1] >= "1" && to[1] <= "8")) return null;
    return { from, to };
  }

  class BoardView {
    constructor(mount, options) {
      options = options || {};
      this.mount = mount;
      this.orientation = options.orientation === "black" ? "black" : "white";
      this.interactive = options.interactive !== false;
      this.showCoords = options.showCoords !== false;
      this.onSquareClick = options.onSquareClick || null;
      this.captionEl = options.captionEl || null;
      this.arrows = options.arrows !== false;

      this.wrap = document.createElement("div");
      this.wrap.className = "board-wrap" + (options.compact ? " compact" : "");
      this.grid = document.createElement("div");
      this.grid.className = "board-grid";
      this.grid.setAttribute("role", "grid");
      this.wrap.appendChild(this.grid);

      this.squares = {};
      const all = [];
      for (let r = 8; r >= 1; r--) {
        for (const f of FILES) all.push(f + r);
      }
      // Create all 64 square nodes once.
      for (const sq of all) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sq";
        btn.dataset.square = sq;
        btn.setAttribute("aria-label", sq);
        const piece = document.createElement("span");
        piece.className = "piece";
        btn.appendChild(piece);
        const coordFile = document.createElement("span");
        coordFile.className = "coord file";
        const coordRank = document.createElement("span");
        coordRank.className = "coord rank";
        btn.appendChild(coordFile);
        btn.appendChild(coordRank);
        btn.addEventListener("click", () => {
          if (this.interactive && this.onSquareClick) this.onSquareClick(sq);
        });
        this.squares[sq] = {
          el: btn, piece, coordFile, coordRank,
          file: FILES.indexOf(sq[0]), rank: parseInt(sq[1], 10),
          lastClass: "", pieceChar: null
        };
      }

      // Persistent SVG arrow layer.
      this.svg = document.createElementNS(SVG_NS, "svg");
      this.svg.setAttribute("class", "board-arrows");
      this.svg.setAttribute("viewBox", "0 0 800 800");
      this.svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      this.svg.setAttribute("aria-hidden", "true");
      this.arrowLayer = document.createElementNS(SVG_NS, "g");
      this.svg.appendChild(this.arrowLayer);
      this.arrowNodes = new Map();
      this.wrap.appendChild(this.svg);

      if (this.captionEl) {
        this.caption = document.createElement("div");
        this.caption.className = "board-caption";
        this.captionEl.appendChild(this.caption);
      }

      this.mount.appendChild(this.wrap);
      this.lastMove = null;
      this.checkSquare = null;
      this.selected = null;
      this.hints = new Map();
      this._pieceState = {};
      this._applyOrientation();
    }

    _applyOrientation() {
      const order = [];
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          let file, rank;
          if (this.orientation === "black") {
            file = 7 - col; rank = row + 1;
          } else {
            file = col; rank = 8 - row;
          }
          order.push(this.squares[FILES[file] + rank]);
        }
      }
      // Re-ordering existing nodes keeps them alive (no rebuild / flicker).
      for (const item of order) this.grid.appendChild(item.el);
      for (const sq of Object.keys(this.squares)) {
        const item = this.squares[sq];
        const { col, row } = displayColRow(sq, this.orientation);
        item.el.className = "sq " + ((item.file + item.rank) % 2 === 1 ? "light" : "dark") +
          (this.interactive ? " interactive" : "");
        item.lastBase = (item.file + item.rank) % 2 === 1 ? "light" : "dark";
        item.coordFile.textContent = this.showCoords && row === 7 ? sq[0] : "";
        item.coordRank.textContent = this.showCoords && col === 0 ? sq[1] : "";
      }
      this._refreshSquareClasses();
      this._refreshArrowGeometry();
    }

    _refreshSquareClasses() {
      for (const sq of Object.keys(this.squares)) {
        const item = this.squares[sq];
        let cls = "sq " + item.lastBase + (this.interactive ? " interactive" : "");
        if (this.selected === sq) cls += " selected";
        if (this.checkSquare === sq) cls += " check";
        const last = this.lastMove;
        if (last && (last.from === sq || last.to === sq)) cls += " last";
        const hint = this.hints.get(sq);
        if (hint) cls += " hint" + (hint.capture ? " capture" : "");
        item.el.className = cls;
      }
    }

    setOrientation(orientation) {
      const next = orientation === "black" ? "black" : "white";
      if (next === this.orientation) return;
      this.orientation = next;
      this._applyOrientation();
    }

    setInteractive(interactive) {
      this.interactive = !!interactive;
      for (const sq of Object.keys(this.squares)) {
        const item = this.squares[sq];
        item.lastBase = "sq " + item.lastBase.replace(/^sq\s+/, "").split(/\s+/)[0];
      }
      for (const sq of Object.keys(this.squares)) {
        const item = this.squares[sq];
        item.lastBase = (item.file + item.rank) % 2 === 1 ? "light" : "dark";
      }
      this._refreshSquareClasses();
    }

    setPosition(fen, opts) {
      opts = opts || {};
      const board = parseFenBoard(fen);
      const changed = [];
      for (const sq of Object.keys(this.squares)) {
        const item = this.squares[sq];
        const ch = board[sq] || null;
        if (item.pieceChar === ch) continue;
        item.pieceChar = ch;
        const lower = ch ? ch.toLowerCase() : "";
        if (!ch) {
          item.piece.textContent = "";
          item.piece.className = "piece";
        } else {
          const white = ch === ch.toUpperCase();
          item.piece.textContent = white ? LIGHT_GLYPH[lower] : DARK_GLYPH[lower];
          item.piece.className = "piece " + (white ? "w" : "b");
        }
        item.el.setAttribute("aria-label", (ch ? (ch === ch.toUpperCase() ? "White " : "Black ") + lower.toUpperCase() + " " : "") + sq);
        changed.push(sq);
      }
      if (Object.prototype.hasOwnProperty.call(opts, "lastMove")) {
        this.lastMove = opts.lastMove ? parseUci(opts.lastMove) : null;
      }
      if (Object.prototype.hasOwnProperty.call(opts, "check")) this.checkSquare = opts.check || null;
      this._refreshSquareClasses();
      if (this.caption && opts.caption !== undefined) this.caption.innerHTML = opts.caption;
      return changed.length;
    }

    setSelected(square) {
      this.selected = square || null;
      this._refreshSquareClasses();
    }

    setHints(targets) {
      this.hints.clear();
      if (targets) {
        if (Array.isArray(targets)) {
          for (const t of targets) this.hints.set(typeof t === "string" ? t : t.to, { capture: !!(t && t.capture) });
        } else {
          for (const key of Object.keys(targets)) this.hints.set(key, { capture: !!(targets[key] && targets[key].capture) });
        }
      }
      this._refreshSquareClasses();
    }

    clearSelection() {
      this.selected = null;
      this.hints.clear();
      this._refreshSquareClasses();
    }

    /**
     * Keyed arrow update. Accepts UCI strings or {from,to,color,width,opacity,id}.
     * Nodes are created/updated/removed in place; callers can call this on every
     * engine refresh with zero DOM teardown.
     */
    setArrows(arrows) {
      if (!this.arrows) return;
      const wanted = new Map();
      const list = Array.isArray(arrows) ? arrows : [];
      list.forEach((raw, index) => {
        let a;
        if (typeof raw === "string") a = parseUci(raw);
        else if (raw && raw.uci) a = parseUci(raw.uci);
        else if (raw && raw.from && raw.to) a = { from: raw.from, to: raw.to };
        if (!a) return;
        const key = (raw && raw.id) || (a.from + a.to);
        if (!wanted.has(key)) {
          wanted.set(key, {
            key,
            from: a.from,
            to: a.to,
            color: (raw && raw.color) || "#7c93ff",
            width: Math.max(4, Math.min(26, Number(raw && raw.width) || 15)),
            opacity: Math.max(0.12, Math.min(1, raw && raw.opacity !== undefined ? Number(raw.opacity) : 0.86)),
            order: index
          });
        }
      });

      // Remove stale arrows only.
      for (const [key, node] of Array.from(this.arrowNodes.entries())) {
        if (!wanted.has(key)) {
          if (node.g.parentNode) node.g.parentNode.removeChild(node.g);
          this.arrowNodes.delete(key);
        }
      }

      for (const [key, spec] of wanted) {
        let node = this.arrowNodes.get(key);
        if (!node) {
          const g = document.createElementNS(SVG_NS, "g");
          const line = document.createElementNS(SVG_NS, "line");
          line.setAttribute("stroke-linecap", "round");
          const poly = document.createElementNS(SVG_NS, "polygon");
          poly.setAttribute("stroke-linejoin", "round");
          g.appendChild(line);
          g.appendChild(poly);
          g.dataset.arrow = key;
          this.arrowLayer.appendChild(g);
          node = { g, line, poly, sig: "" };
          this.arrowNodes.set(key, node);
        }
        const sig = [spec.from, spec.to, spec.color, spec.width, spec.opacity, this.orientation].join("|");
        if (sig !== node.sig) {
          node.sig = sig;
          this._drawArrow(node, spec);
        }
      }
    }

    _drawArrow(node, spec) {
      const from = squareCenter(spec.from, this.orientation, 800);
      const to = squareCenter(spec.to, this.orientation, 800);
      let dx = to.x - from.x, dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const px = -uy, py = ux;
      const startOffset = 14;
      const headLen = Math.max(26, spec.width * 1.6);
      const headHalf = Math.max(15, spec.width * 0.9);
      const endX = to.x - ux * 10, endY = to.y - uy * 10;
      const sx = from.x + ux * startOffset, sy = from.y + uy * startOffset;
      const baseX = endX - ux * headLen, baseY = endY - uy * headLen;
      const p1 = `${(baseX + px * headHalf).toFixed(2)},${(baseY + py * headHalf).toFixed(2)}`;
      const p2 = `${(baseX - px * headHalf).toFixed(2)},${(baseY - py * headHalf).toFixed(2)}`;
      const tip = `${endX.toFixed(2)},${endY.toFixed(2)}`;
      node.line.setAttribute("x1", sx.toFixed(2));
      node.line.setAttribute("y1", sy.toFixed(2));
      node.line.setAttribute("x2", (baseX + ux * 2).toFixed(2));
      node.line.setAttribute("y2", (baseY + uy * 2).toFixed(2));
      node.line.setAttribute("stroke", spec.color);
      node.line.setAttribute("stroke-width", spec.width);
      node.line.setAttribute("stroke-opacity", spec.opacity);
      node.poly.setAttribute("points", `${tip} ${p1} ${p2}`);
      node.poly.setAttribute("fill", spec.color);
      node.poly.setAttribute("fill-opacity", spec.opacity);
      node.poly.setAttribute("stroke", spec.color);
      node.poly.setAttribute("stroke-width", "1");
    }

    _refreshArrowGeometry() {
      for (const node of this.arrowNodes.values()) node.sig = "";
      // Re-apply from current DOM dataset is not enough; re-draw at next setArrows.
      // Trigger a custom event so callers can re-supply their arrows on flip.
      if (this.onOrientationChange) this.onOrientationChange(this.orientation);
    }

    getArrowCount() { return this.arrowNodes.size; }
    getOrientation() { return this.orientation; }
    getSquareElement(square) { return this.squares[square] ? this.squares[square].el : null; }
  }

  root.BoardView = BoardView;
  root.ChessBoardUtil = { parseFenBoard, parseUci, displayColRow, squareCenter, FILES };
})(typeof window !== "undefined" ? window : this);
