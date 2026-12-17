(() => {
	"use strict";

	const Chess = window.__CC_Chess;
	if (!Chess) {
		console.error("[Board Assist] Chess library failed to load.");
		return;
	}

	const ACCENT = "#7286D3";
	const STOP_COLOR = "#D2001A";
	const UCI_COMMANDS = {
		id: ["name", "author"],
		uciok: [],
		readyok: [],
		copyprotection: ["main"],
		registration: ["main"],
		option: ["name", "type", "default", "min", "max", "var"],
		info: [
			"depth",
			"seldepth",
			"time",
			"nodes",
			"pv",
			"multipv",
			"score",
			"cp",
			"mate",
			"lowerbound",
			"upperbound",
			"currmove",
			"currmovenumber",
			"hashfull",
			"nps",
			"tbhits",
			"sbhits",
			"cpuload",
			"string",
			"refutation",
			"currline",
			"bmc"
		],
		bestmove: ["main", "ponder"]
	};

	// ---------- Toast & Clipboard ----------

	function ensureToastContainer() {
		let container = document.getElementById("cc-toast-container");
		if (container && container.isConnected) return container;
		container = document.createElement("div");
		container.id = "cc-toast-container";
		container.style.cssText =
			"position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;flex-direction:column;gap:8px;pointer-events:none;";
		(document.body || document.documentElement).appendChild(container);
		return container;
	}

	function toast(text, bg = "#F3654C", duration = 3000) {
		const container = ensureToastContainer();
		const el = document.createElement("div");
		el.textContent = text;
		el.style.cssText = `background:${bg};color:#fff;font-family:Verdana,sans-serif;font-size:13px;padding:10px 16px;border-radius:6px;box-shadow:0 8px 20px rgba(0,0,0,0.28);pointer-events:auto;cursor:pointer;opacity:0;transition:opacity 0.18s ease;`;
		el.addEventListener("click", () => el.remove());
		container.appendChild(el);
		requestAnimationFrame(() => {
			el.style.opacity = "1";
		});
		setTimeout(() => {
			el.style.opacity = "0";
			setTimeout(() => el.remove(), 200);
		}, duration);
	}

	async function copyText(text) {
		try {
			if (navigator.clipboard && navigator.clipboard.writeText) {
				await navigator.clipboard.writeText(text);
				return true;
			}
		} catch {}
		try {
			const ta = document.createElement("textarea");
			ta.value = text;
			ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
			document.body.appendChild(ta);
			ta.select();
			const ok = document.execCommand("copy");
			ta.remove();
			return ok;
		} catch {
			return false;
		}
	}

	function executeBoardMove(fromSq, toSq, promotion, flipped) {
		try {
			document.documentElement.setAttribute(
				"data-cc-bridge-move",
				JSON.stringify({
					from: fromSq,
					to: toSq,
					promotion: promotion || "q",
					flipped: !!flipped
				})
			);
			document.dispatchEvent(new CustomEvent("cc-bridge-move"));
		} catch {}
	}

	function getBottomClockSeconds() {
		try {
			const el = document.querySelector(
				".clock-bottom .clock-time-monospace, .clock-player-bottom .clock-time-monospace, [data-cy='clock-bottom']"
			);
			if (!el) return null;
			const txt = (el.textContent || "").trim();
			if (!txt) return null;
			if (txt.includes(":")) {
				const parts = txt.split(":").map((p) => parseFloat(p));
				if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
					return parts[0] * 60 + parts[1];
				}
			}
			const secs = parseFloat(txt);
			return Number.isFinite(secs) ? secs : null;
		} catch {
			return null;
		}
	}

	function isLikelyRecapture(boardInfo, toSq) {
		if (!boardInfo?.root || !toSq) return false;
		const numSq = squareToNumCoords(toSq);
		return !!boardInfo.root.querySelector(`.highlight.square-${numSq}`);
	}

	function getClockPanicLevel() {
		const secs = getBottomClockSeconds();
		if (secs === null) return { level: "normal", secs: null };
		if (secs < 6) return { level: "critical", secs };
		if (secs < 15) return { level: "panic", secs };
		if (secs < 35) return { level: "hurry", secs };
		return { level: "normal", secs };
	}

	function computeHumanThinkDelayMs(chess, boardInfo, uciMove) {
		const rand = (min, max) => min + Math.random() * (max - min);
		const { level } = getClockPanicLevel();
		if (level === "critical") return Math.round(rand(110, 300));
		if (level === "panic") return Math.round(rand(190, 520));
		if (level === "hurry") return Math.round(rand(380, 1150));

		const mc = getMoveCount();
		if (mc < 4) {
			return Math.round(rand(160, 460));
		}
		if (mc < 10) {
			return Math.round(rand(260, 760));
		}

		const legalMoves = chess ? chess.moves({ verbose: true }) : [];
		if (legalMoves.length <= 2) {
			return Math.round(rand(180, 440));
		}

		const toSq = uciMove ? uciMove.slice(2, 4) : "";
		if (toSq && isLikelyRecapture(boardInfo, toSq)) {
			return Math.round(rand(360, 950));
		}

		const tacticalCount = legalMoves.filter((m) => m.captured || m.san.includes("+")).length;
		const roll = Math.random();
		let rawMs;
		if (roll < 0.22) rawMs = rand(700, 1500);
		else if (tacticalCount >= 4 && roll > 0.80) rawMs = rand(3800, 6800);
		else if (roll > 0.90) rawMs = rand(3600, 5800);
		else rawMs = rand(1300, 3500);

		const remainingBudget = state.turnDeadlineAt ? state.turnDeadlineAt - Date.now() - 1200 : 14000;
		return Math.max(120, Math.round(Math.min(rawMs, remainingBudget)));
	}

	function isVisibleEl(el) {
		if (!el || !el.isConnected) return false;
		const rect = el.getBoundingClientRect();
		const cs = getComputedStyle(el);
		return rect.width > 0 && rect.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
	}

	function isSeekingMatch() {
		const seekEl = document.querySelector(
			'[data-cy*="cancel-seek"], [class*="seeking-game"], [class*="seek-cancel"]'
		);
		if (isVisibleEl(seekEl)) return true;
		const playBtns = document.querySelectorAll(
			'[class*="play-controller"] button, [class*="new-game"] button'
		);
		for (const btn of playBtns) {
			if (!isVisibleEl(btn)) continue;
			const txt = (btn.textContent || "").trim();
			if (/^(cancel|abbrechen|searching|suche)/i.test(txt)) return true;
		}
		return false;
	}

	function isPreGameLobby() {
		if (isSeekingMatch()) return false;
		const lobbyBtn = document.querySelector(
			'[data-cy="new-game-index-play"], button[data-cy*="new-game-index-play"], [class*="new-game-index"] button.ui_v5-button-component.primary'
		);
		return isVisibleEl(lobbyBtn) && !lobbyBtn.disabled;
	}

	function isGameOverState(gameState, chess) {
		if (gameState?.isGameOver) return true;
		if (chess && typeof chess.isGameOver === "function") {
			try {
				if (chess.isGameOver()) return true;
			} catch {}
		}
		const overSelectors = [
			".game-over-modal-content",
			".game-over-modal-component",
			".game-result-component",
			'[data-cy="game-over-modal"]',
			'[data-cy="game-result-modal"]',
			".game-over-buttons-component",
			".game-over-modal-buttons",
			".post-game-buttons",
			".game-over-header-component",
			'[data-cy="game-over-modal-new-game-button"]',
			'[data-cy="game-over-new-game-button"]'
		];
		for (const sel of overSelectors) {
			const el = document.querySelector(sel);
			if (isVisibleEl(el)) return true;
		}

		// Catch aborted / custom Chess.com modals (e.g. "Die Partie wurde abgebrochen" + "Neue 10 Minuten")
		const modalEls = document.querySelectorAll(
			'.board-modal-component, [class*="modal-container"], [class*="game-over"], [role="dialog"]'
		);
		for (const modal of modalEls) {
			if (!isVisibleEl(modal)) continue;
			const txt = (modal.textContent || "").trim();
			if (/(abgebrochen|aborted|checkmate|schachmatt|won|lost|draw|remis|gewonnen|verloren|timeout|aufgegeben|resigned)/i.test(txt)) {
				return true;
			}
			for (const btn of modal.querySelectorAll("button, a")) {
				if (!isVisibleEl(btn)) continue;
				const btxt = (btn.textContent || "").trim();
				if (/^(new\s+\d+|new\s+game|neues\s+spiel|neue\s+\d+|play\s+again|erneut\s+spielen|next\s+game)/i.test(btxt)) {
					return true;
				}
			}
		}

		// Direct check for visible "Neue 10 Minuten" / "New 10 min" primary button over the board
		for (const btn of document.querySelectorAll("button")) {
			if (!isVisibleEl(btn) || btn.disabled) continue;
			const btxt = (btn.textContent || "").trim();
			if (/^(neue\s+\d+\s+min|new\s+\d+\s+min)/i.test(btxt)) {
				return true;
			}
		}
		return false;
	}

	function isAbortedModalVisible() {
		const modalEls = document.querySelectorAll(
			'.board-modal-component, [class*="modal-container"], [class*="game-over"], [role="dialog"]'
		);
		for (const modal of modalEls) {
			if (!isVisibleEl(modal)) continue;
			const txt = modal.textContent || "";
			if (/(abgebrochen|aborted)/i.test(txt)) return true;
		}
		return false;
	}

	function findNewGameButton() {
		const blockedTextRe = /(cancel|abbrechen|abort|resign|aufgeben|draw|remis|review|auswertung|analy|share|teilen|close|schließen|werbung|rematch|revanche|neue\s+partie)/i;
		const preferredTextRe = /^(new(\s+game|\s+\d+.*)?|neues\s+spiel|neue\s+\d+.*|play(\s+again)?|erneut\s+spielen|spielen|next\s+game)$/i;

		// 1. Buttons inside visible game-over / abort modals first (e.g. "Neue 10 Minuten")
		const modalContainers = document.querySelectorAll(
			'.board-modal-component, [class*="modal-container"], [class*="game-over"], [role="dialog"]'
		);
		for (const modal of modalContainers) {
			if (!isVisibleEl(modal)) continue;
			for (const btn of modal.querySelectorAll("button, a")) {
				if (!isVisibleEl(btn) || btn.disabled) continue;
				const txt = (btn.textContent || "").trim();
				if (blockedTextRe.test(txt)) continue;
				const cy = btn.getAttribute("data-cy") || "";
				if (
					cy.includes("new-game") ||
					preferredTextRe.test(txt) ||
					/\b(new|neue|neues|play\s+again|erneut|next)\b/i.test(txt)
				) {
					return btn;
				}
			}
		}

		// 2. Explicit data-cy or lobby Play selectors
		const prioritySelectors = [
			'[data-cy="game-over-modal-new-game-button"]',
			'[data-cy="game-over-new-game-button"]',
			'[data-cy="new-game-button"]',
			'button[data-cy*="new-game"]:not([data-cy*="cancel"])',
			'[data-cy="new-game-index-play"]',
			'button[data-cy*="new-game-index-play"]',
			'[class*="new-game-index"] button.ui_v5-button-component.primary',
			'[class*="play-controller"] button.ui_v5-button-component.primary',
			'button[aria-label*="New Game"]',
			'button[aria-label*="Play"]'
		];

		for (const sel of prioritySelectors) {
			for (const el of document.querySelectorAll(sel)) {
				if (!isVisibleEl(el) || el.disabled) continue;
				const txt = (el.textContent || "").trim();
				if (blockedTextRe.test(txt)) continue;
				return el;
			}
		}

		// 3. Generic visible button text fallback
		for (const el of document.querySelectorAll("button")) {
			if (!isVisibleEl(el) || el.disabled) continue;
			const txt = (el.textContent || "").trim();
			if (blockedTextRe.test(txt)) continue;
			if (preferredTextRe.test(txt)) return el;
		}
		return null;
	}

	// ---------- MAIN-world Bridge ----------

	function queryBridge() {
		try {
			document.dispatchEvent(new CustomEvent("cc-bridge-req"));
			const raw = document.documentElement.getAttribute("data-cc-bridge-res");
			if (!raw) return null;
			document.documentElement.removeAttribute("data-cc-bridge-res");
			return JSON.parse(raw);
		} catch {
			return null;
		}
	}

	// ---------- Board & DOM Helpers ----------

	function getBoardInfo() {
		const boards = Array.from(document.querySelectorAll("wc-chess-board, chess-board"));
		if (!boards.length) return null;

		let best = null;
		let bestArea = -1;

		for (const board of boards) {
			let root = board;
			let overlayTarget = board;
			if (!board.querySelector(".piece") && board.shadowRoot) {
				const shadowPieces = board.shadowRoot.querySelector(".piece");
				if (shadowPieces) {
					root = board.shadowRoot;
					overlayTarget = board.shadowRoot.querySelector(".board") || board.shadowRoot;
				}
			}
			const hasPieces = !!root.querySelector(".piece");
			const rect = board.getBoundingClientRect();
			const area = rect.width * rect.height;
			const score = (hasPieces ? 1e9 : 0) + area;
			if (score > bestArea) {
				bestArea = score;
				best = { board, root, overlayTarget };
			}
		}
		return best;
	}

	function isBoardFlipped(boardInfo, gameState) {
		if (!boardInfo) return false;
		const { board, root } = boardInfo;
		if (board.classList?.contains("flipped")) return true;
		if (root !== board) {
			const innerBoard = root.querySelector?.(".board");
			if (innerBoard?.classList?.contains("flipped")) return true;
		}
		if (typeof gameState?.isFlipped === "boolean") return gameState.isFlipped;
		return false;
	}

	function detectPlayerColor(boardInfo, gameState) {
		if (gameState?.playingAs === 1 || gameState?.playingAs === "w") return "White";
		if (gameState?.playingAs === 2 || gameState?.playingAs === "b") return "Black";
		return isBoardFlipped(boardInfo, gameState) ? "Black" : "White";
	}

	function getBoardSignature(root) {
		if (!root) return "";
		const pieces = root.querySelectorAll(".piece");
		if (!pieces.length) return "";
		const tokens = [];
		for (const el of pieces) {
			let pieceCode = "";
			let sqCode = "";
			for (const cls of el.classList) {
				if (/^[wb][pnbrqk]$/.test(cls)) pieceCode = cls;
				else if (/^square-\d\d$/.test(cls)) sqCode = cls.slice(7);
			}
			if (pieceCode && sqCode) tokens.push(`${pieceCode}${sqCode}`);
		}
		tokens.sort();
		return tokens.join(",");
	}

	function getMoveElements() {
		let els = document.querySelectorAll("div[data-ply]:not(.time-white):not(.time-black)");
		if (els.length) return els;
		els = document.querySelectorAll("wc-simple-move-list [data-node], .move-list [data-ply], .node[data-node]");
		return els;
	}

	function getMoveCount() {
		return getMoveElements().length;
	}

	function buildDomBoardPlacement(root) {
		let placement = "";
		for (let rank = 8; rank >= 1; rank--) {
			if (rank < 8) placement += "/";
			let empty = 0;
			for (let file = 1; file <= 8; file++) {
				const pieceEl = root.querySelector(`.piece.square-${file}${rank}`);
				let pieceCode = null;
				if (pieceEl) {
					for (const cls of pieceEl.classList) {
						if (/^[wb][pnbrqk]$/.test(cls)) {
							pieceCode = cls;
							break;
						}
					}
				}
				if (!pieceCode) {
					empty++;
				} else {
					if (empty > 0) {
						placement += String(empty);
						empty = 0;
					}
					placement += pieceCode[0] === "b" ? pieceCode[1] : pieceCode[1].toUpperCase();
				}
			}
			if (empty > 0) placement += String(empty);
		}
		return placement;
	}

	function inferTurnFromDom(root, moveCount, gameState) {
		if (gameState?.turn === 1 || gameState?.turn === "w") return "w";
		if (gameState?.turn === 2 || gameState?.turn === "b") return "b";

		const highlights = root.querySelectorAll(".highlight");
		for (const hl of highlights) {
			for (const cls of hl.classList) {
				if (/^square-\d\d$/.test(cls)) {
					const pieceEl = root.querySelector(`.piece.${cls}`);
					if (pieceEl) {
						for (const pc of pieceEl.classList) {
							if (/^[wb][pnbrqk]$/.test(pc)) {
								return pc[0] === "w" ? "b" : "w";
							}
						}
					}
				}
			}
		}

		if (moveCount > 0) return moveCount % 2 === 0 ? "w" : "b";
		return "w";
	}

	function squareToNumCoords(sq) {
		const file = sq.charCodeAt(0) - 96;
		const rank = parseInt(sq[1], 10);
		return `${file}${rank}`;
	}

	function isLegalBoardMove(chess, root, fromSq, toSq) {
		if (!chess || !root || !fromSq || !toSq) return false;
		const turn = chess.turn();
		const numSq = squareToNumCoords(fromSq);
		const pieceEl = root.querySelector(`.piece.square-${numSq}`);
		if (!pieceEl) return false;

		let pieceColor = null;
		for (const cls of pieceEl.classList) {
			if (/^[wb][pnbrqk]$/.test(cls)) {
				pieceColor = cls[0];
				break;
			}
		}
		if (pieceColor !== turn) return false;

		const legalMoves = chess.moves({ verbose: true });
		return legalMoves.some((m) => m.from === fromSq && m.to === toSq);
	}

	function inferCastlingFromDom(root) {
		const hasPiece = (sq, code) => {
			const el = root.querySelector(`.piece.square-${sq}`);
			return el ? el.classList.contains(code) : false;
		};
		let c = "";
		if (hasPiece("51", "wk") && hasPiece("81", "wr")) c += "K";
		if (hasPiece("51", "wk") && hasPiece("11", "wr")) c += "Q";
		if (hasPiece("58", "bk") && hasPiece("88", "br")) c += "k";
		if (hasPiece("58", "bk") && hasPiece("18", "br")) c += "q";
		return c || "-";
	}

	function getDomFen(boardInfo, gameState) {
		const { root } = boardInfo;
		const placement = buildDomBoardPlacement(root);
		const moveCount = getMoveCount();
		const turn = inferTurnFromDom(root, moveCount, gameState);
		const castling = inferCastlingFromDom(root);
		const fullmove = Math.floor(moveCount / 2) + 1;
		return `${placement} ${turn} ${castling} - 0 ${fullmove}`;
	}

	function getChessPosition(gameMode) {
		const boardInfo = getBoardInfo();
		if (!boardInfo) throw new Error("No chess board found");
		const bridge = queryBridge();
		const gameState = bridge?.gameState || null;
		const domPlacement = buildDomBoardPlacement(boardInfo.root);

		if (gameMode === "Standard") {
			if (gameState?.pgn) {
				try {
					const c = new Chess();
					c.loadPgn(gameState.pgn);
					if (c.fen().split(" ")[0] === domPlacement) {
						return { chess: c, boardInfo, gameState, bridge };
					}
				} catch {}
			}

			const pgnEls = document.querySelectorAll("div[data-ply]:not(.time-white):not(.time-black)");
			if (pgnEls.length > 0) {
				try {
					const tokens = [];
					for (const el of pgnEls) {
						const fig = el.children[0]?.getAttribute("data-figurine") ?? "";
						const txt = el.textContent.trim();
						tokens.push(txt.endsWith("=") ? txt + fig : fig + txt);
					}
					const c = new Chess();
					c.loadPgn(tokens.join(" "));
					if (c.fen().split(" ")[0] === domPlacement) {
						return { chess: c, boardInfo, gameState, bridge };
					}
				} catch {}
			}
		}

		if (gameState?.fen) {
			try {
				const c = new Chess();
				c.load(gameState.fen);
				if (c.fen().split(" ")[0] === domPlacement) {
					return { chess: c, boardInfo, gameState, bridge };
				}
			} catch {}
		}

		const fen = getDomFen(boardInfo, gameState);
		const c = new Chess();
		c.load(fen);
		return { chess: c, boardInfo, gameState, bridge };
	}

	// ---------- SVG Arrow Overlay ----------

	const SVG_NS = "http://www.w3.org/2000/svg";
	let arrowSvg = null;
	let arrowBoardRef = null;

	function ensureArrowSvg(boardInfo) {
		if (!boardInfo) return null;
		const { board, overlayTarget } = boardInfo;
		if (arrowSvg && arrowSvg.isConnected && arrowBoardRef === overlayTarget) {
			return arrowSvg;
		}
		if (arrowSvg) arrowSvg.remove();

		if (overlayTarget instanceof HTMLElement) {
			const cs = getComputedStyle(overlayTarget);
			if (cs.position === "static") overlayTarget.style.position = "relative";
		} else if (board instanceof HTMLElement) {
			const cs = getComputedStyle(board);
			if (cs.position === "static") board.style.position = "relative";
		}

		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("id", "cc-arrow-svg");
		svg.setAttribute("viewBox", "0 0 100 100");
		svg.style.cssText =
			"position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:999;overflow:visible;";

		const defs = document.createElementNS(SVG_NS, "defs");
		defs.innerHTML = `
			<marker id="cc-arrow-best" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="2.4" orient="auto-start-reverse">
				<path d="M 0 0 L 10 5 L 0 10 z" fill="#22c55e" />
			</marker>
			<marker id="cc-arrow-alt" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.0" markerHeight="2.2" orient="auto-start-reverse">
				<path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
			</marker>
		`;
		svg.appendChild(defs);
		overlayTarget.appendChild(svg);

		arrowSvg = svg;
		arrowBoardRef = overlayTarget;
		return svg;
	}

	function clearArrows() {
		if (!arrowSvg) return;
		for (const child of Array.from(arrowSvg.children)) {
			if (child.tagName.toLowerCase() !== "defs") child.remove();
		}
	}

	function hideArrows() {
		if (arrowSvg) arrowSvg.style.display = "none";
	}

	function showArrows() {
		if (arrowSvg) arrowSvg.style.display = "block";
	}

	function squareToCoords(square, flipped) {
		const file = square.charCodeAt(0) - 97;
		const rank = parseInt(square[1], 10);
		const x = 12.5 * file + 6.25;
		const y = 12.5 * (8 - rank) + 6.25;
		return flipped ? [100 - x, 100 - y] : [x, y];
	}

	function shortenSegment(from, to, startOffset, endOffset) {
		const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
		return [
			[from[0] + Math.cos(angle) * startOffset, from[1] + Math.sin(angle) * startOffset],
			[to[0] - Math.cos(angle) * endOffset, to[1] - Math.sin(angle) * endOffset]
		];
	}

	function drawMoveLine(boardInfo, fromSq, toSq, opacity, isBest, flipped) {
		const svg = ensureArrowSvg(boardInfo);
		if (!svg) return;

		const fromCenter = squareToCoords(fromSq, flipped);
		const toCenter = squareToCoords(toSq, flipped);
		const [start, end] = shortenSegment(fromCenter, toCenter, 1.2, 2.8);

		const color = isBest ? "#22c55e" : "#64748b";
		const marker = isBest ? "url(#cc-arrow-best)" : "url(#cc-arrow-alt)";
		const strokeWidth = isBest ? "1.35" : "1.0";

		const g = document.createElementNS(SVG_NS, "g");
		g.setAttribute("opacity", String(opacity));

		const line = document.createElementNS(SVG_NS, "line");
		line.setAttribute("x1", String(start[0]));
		line.setAttribute("y1", String(start[1]));
		line.setAttribute("x2", String(end[0]));
		line.setAttribute("y2", String(end[1]));
		line.setAttribute("stroke", color);
		line.setAttribute("stroke-width", strokeWidth);
		line.setAttribute("stroke-linecap", "round");
		line.setAttribute("marker-end", marker);
		g.appendChild(line);

		svg.appendChild(g);
	}

	// ---------- UCI & Built-in Aurelia Self Engine Client ----------

	function parseUciLine(line) {
		if (!line || typeof line !== "string") return null;
		const parts = line.trim().split(/\s+/);
		const command = parts[0];
		const allowed = UCI_COMMANDS[command];
		if (!allowed) return null;
		if (allowed.length === 0) return { command, args: {} };

		const rest = parts.slice(1);
		const args = {};
		if (allowed.includes("main") && rest.length > 0) {
			args.main = rest.shift();
		}
		let currentKey = "";
		let currentVal = "";
		for (const token of rest) {
			if (token !== "main" && allowed.includes(token)) {
				if (currentKey) args[currentKey] = currentVal.trimEnd();
				currentKey = token;
				currentVal = "";
			} else {
				currentVal += token + " ";
			}
		}
		if (currentKey) args[currentKey] = currentVal.trimEnd();
		return { command, args };
	}

	let enginePort = null;
	let enginePortKind = null;
	let onUciMessageHandler = null;

	function resetEnginePort() {
		if (enginePort) {
			try {
				enginePort.disconnect();
			} catch {}
			enginePort = null;
			enginePortKind = null;
		}
	}

	async function ensureEnginePort() {
		if (enginePort) return enginePort;

		let useOffscreen = false;
		try {
			const res = await new Promise((resolve) => {
				chrome.runtime.sendMessage({ id: "ensureOffscreen" }, (r) => {
					if (chrome.runtime.lastError) {
						resolve({ ok: false });
						return;
					}
					resolve(r || { ok: false });
				});
			});
			useOffscreen = !!res?.ok;
		} catch {
			useOffscreen = false;
		}

		const portName = useOffscreen ? "aurelia-offscreen" : "aurelia-bg";
		const port = chrome.runtime.connect({ name: portName });
		enginePort = port;
		enginePortKind = portName;

		port.onMessage.addListener((msg) => {
			if (!msg) return;
			if (msg.type === "uci" && onUciMessageHandler) {
				onUciMessageHandler(msg.searchId, msg.line);
			} else if (msg.type === "error") {
				console.error("[Board Assist] Engine error:", msg.error);
				if (enginePortKind === "aurelia-offscreen") {
					resetEnginePort();
				}
			}
		});

		port.onDisconnect.addListener(() => {
			if (enginePort === port) {
				enginePort = null;
				enginePortKind = null;
			}
		});

		return port;
	}

	function stopEngineSearch(searchId) {
		if (!enginePort) return;
		try {
			const msg = { cmd: "stop" };
			if (searchId !== undefined) msg.searchId = searchId;
			enginePort.postMessage(msg);
		} catch {
			resetEnginePort();
		}
	}

	// ---------- State & Controller ----------

	const emptyLines = () =>
		Array.from({ length: 5 }, () => ({ moves: [], evaluation: "" }));

	const state = {
		running: false,
		generation: 0,
		observer: null,
		observedRoot: null,
		pollInterval: null,
		debounceTimer: null,
		autoMoveTimer: null,
		turnWatchdogTimer: null,
		turnStartedAt: 0,
		turnDeadlineAt: 0,
		turnRetriedPort: false,
		newGameTimer: null,
		breakTickTimer: null,
		breakUntilMs: 0,
		gamesPlayedInSession: 0,
		lastNewGameClickAt: 0,
		autoMoveScheduledSig: "",
		activeSignature: "",
		activeMoveCount: -1,
		maxDepth: -1,
		multiLines: 1,
		playStyle: "Natural",
		lineOpacity: 0.45,
		gameMode: "Standard",
		myColor: "White",
		manualColor: false,
		onlyMyTurn: true,
		autoPlay: false,
		loopGames: false,
		inLoopTransition: false,
		accTracker: {
			moves: 0,
			totalAcc: 0,
			lastSig: "",
			gameTargetAcc: 77
		},
		info: {
			game: null,
			depth: 0,
			evaluation: "",
			lines: emptyLines(),
			chosenBestMove: null,
			lockedLines: null
		}
	};

	function terminateWorker() {
		stopEngineSearch();
	}

	function stopWatchers() {
		if (state.observer) {
			state.observer.disconnect();
			state.observer = null;
			state.observedRoot = null;
		}
		if (state.pollInterval) {
			clearInterval(state.pollInterval);
			state.pollInterval = null;
		}
		if (state.debounceTimer) {
			clearTimeout(state.debounceTimer);
			state.debounceTimer = null;
		}
		if (state.autoMoveTimer) {
			clearTimeout(state.autoMoveTimer);
			state.autoMoveTimer = null;
		}
		if (state.turnWatchdogTimer) {
			clearInterval(state.turnWatchdogTimer);
			state.turnWatchdogTimer = null;
		}
		if (state.newGameTimer) {
			clearTimeout(state.newGameTimer);
			state.newGameTimer = null;
		}
		if (state.breakTickTimer) {
			clearInterval(state.breakTickTimer);
			state.breakTickTimer = null;
		}
		state.breakUntilMs = 0;
		state.autoMoveScheduledSig = "";
		state.inLoopTransition = false;
	}

	// ---------- In-Page Popup UI ----------

	const POPUP_HTML = `
<div class="cc-parent" id="cc-parent">
	<div class="cc-dragger" id="cc-dragger"></div>
	<div class="cc-content">
		<h1 class="cc-title">Board Assist</h1>
		<p class="cc-subtitle">Hide with shift+a</p>

		Game mode: <span id="cc-current-gamemode">Standard</span>
		<br />
		<button class="cc-button" id="cc-standard-mode-button">Standard</button>
		<button class="cc-button" id="cc-fen-mode-button">FEN Mode</button>

		<br />

		Style: <span id="cc-current-style">Natural</span>
		<br />
		<button class="cc-button" id="cc-style-natural-button">Human</button>
		<button class="cc-button" id="cc-style-strong-button">Strong</button>
		<button class="cc-button" id="cc-style-max-button">Max</button>

		<br />

		Engine: <span id="cc-current-engine">Aurelia Self</span>
		<br />

		Your color: <span id="cc-current-color">White</span>
		<br />
		<button class="cc-button" id="cc-white-button">White</button>
		<button class="cc-button" id="cc-black-button">Black</button>
		<button class="cc-button" id="cc-auto-color-button">Auto</button>

		<br />

		<label class="cc-checkbox-row">
			<input type="checkbox" id="cc-only-my-turn" checked />
			Only my turn
		</label>

		<label class="cc-checkbox-row">
			<input type="checkbox" id="cc-auto-play" />
			Auto play (human + panic)
		</label>

		<label class="cc-checkbox-row">
			<input type="checkbox" id="cc-loop-games" />
			Loop new games
		</label>

		Multi lines: <span id="cc-current-multiline">1</span>
		<button class="cc-button" style="padding-left: 6px; padding-right: 6px" id="cc-ml-plus-button">+</button>
		<button class="cc-button" style="padding-left: 8px; padding-right: 8px" id="cc-ml-minus-button">-</button>

		<br />

		<div class="cc-slide-container">
			Line opacity: <span id="cc-current-opacity">45%</span>
			<input type="range" min="15" max="100" value="45" class="cc-slider" id="cc-opacity-slider">
		</div>

		<div class="cc-slide-container">
			Max depth: <span id="cc-current-max-depth">∞</span>
			<input type="range" min="1" max="31" value="31" class="cc-slider" id="cc-max-depth-slider">
		</div>

		<br />

		<button class="cc-button" style="background-color: ${ACCENT}; width: 100%;" id="cc-start-button">Start</button>

		<br /><br />

		Move: <span id="cc-current-bm">N/A</span> <br />
		Eval: <span id="cc-current-eval">0</span> <br />
		Depth: <span id="cc-current-depth">0</span>

		<br /><br />

		<button class="cc-button" id="cc-fen-button">Copy FEN</button>
		<button class="cc-button" id="cc-pgn-button">Copy PGN</button>
	</div>
</div>
`;

	const POPUP_CSS = `
.cc-parent {
	display: flex;
	flex-direction: column;
	position: fixed;
	top: 100px;
	left: 50px;
	box-shadow: 0 10px 16px 0 rgba(0,0,0,0.2), 0 6px 20px 0 rgba(0,0,0,0.19);
	z-index: 2147483647;
	width: 245px;
}
.cc-dragger {
	height: 20px;
	background-color: #A59D95;
	cursor: grab;
}
.cc-content {
	background-color: #FAF9F6;
	box-sizing: border-box;
	padding: 10px;
	color: black;
	font-family: Verdana, sans-serif;
	font-size: 13px;
}
.cc-title {
	margin: 0;
	text-align: center;
	font-size: 18px;
}
.cc-subtitle {
	margin: 0 0 10px 0;
	text-align: center;
	font-size: 12px;
}
.cc-button {
	font-family: Verdana, sans-serif;
	background-color: #413931;
	border: none;
	color: white;
	padding: 5px 10px;
	text-align: center;
	text-decoration: none;
	display: inline-block;
	font-size: 13px;
	margin: 4px 0;
	cursor: pointer;
	transition: all 0.15s ease-in-out;
}
.cc-button:hover {
	background-color: #A59D95 !important;
}
.cc-checkbox-row {
	display: flex;
	align-items: center;
	gap: 6px;
	margin: 6px 0;
	cursor: pointer;
	user-select: none;
}
.cc-center-parent {
	display: flex;
	justify-content: center;
	align-items: center;
	width: 100%;
}
.cc-slide-container {
	margin-top: 3px;
}
.cc-slider {
	-webkit-appearance: none;
	width: 100%;
	height: 15px;
	margin-top: 7px;
	border-radius: 5px;
	background: #413931;
	outline: none;
	opacity: 0.7;
	transition: opacity 0.2s;
}
.cc-slider::-webkit-slider-thumb {
	-webkit-appearance: none;
	appearance: none;
	width: 22px;
	height: 22px;
	border-radius: 50%;
	background: black;
	cursor: pointer;
}
.cc-slider:hover {
	opacity: 1;
}
`;

	function loadPopup() {
		if (document.getElementById("cc-parent")) return;

		const style = document.createElement("style");
		style.textContent = POPUP_CSS;
		(document.head || document.documentElement).appendChild(style);

		const wrapper = document.createElement("div");
		wrapper.innerHTML = POPUP_HTML;
		document.body.appendChild(wrapper);

		const parent = document.getElementById("cc-parent");
		const dragger = document.getElementById("cc-dragger");
		const gamemodeEl = document.getElementById("cc-current-gamemode");
		const styleEl = document.getElementById("cc-current-style");
		const engineEl = document.getElementById("cc-current-engine");
		const colorEl = document.getElementById("cc-current-color");
		const onlyMyTurnEl = document.getElementById("cc-only-my-turn");
		const autoPlayEl = document.getElementById("cc-auto-play");
		const loopGamesEl = document.getElementById("cc-loop-games");
		const multilineEl = document.getElementById("cc-current-multiline");
		const opacityEl = document.getElementById("cc-current-opacity");
		const opacitySlider = document.getElementById("cc-opacity-slider");
		const maxDepthEl = document.getElementById("cc-current-max-depth");
		const maxDepthSlider = document.getElementById("cc-max-depth-slider");
		const startBtn = document.getElementById("cc-start-button");
		const bmEl = document.getElementById("cc-current-bm");
		const evalEl = document.getElementById("cc-current-eval");
		const depthEl = document.getElementById("cc-current-depth");

		let wakeLockSentinel = null;
		let keepAwakeHeartbeat = null;
		async function setKeepAwake(active) {
			try {
				chrome.runtime.sendMessage({ id: "keepAwake", active: !!active });
			} catch {}
			if (active) {
				if (!keepAwakeHeartbeat) {
					keepAwakeHeartbeat = setInterval(() => {
						if (!state.running) return;
						try {
							chrome.runtime.sendMessage({ id: "keepAwake", active: true });
						} catch {}
						if (!wakeLockSentinel && document.visibilityState === "visible" && navigator.wakeLock?.request) {
							navigator.wakeLock.request("screen").then((s) => {
								wakeLockSentinel = s;
								s.addEventListener("release", () => {
									wakeLockSentinel = null;
								});
							}).catch(() => {});
						}
					}, 18000);
				}
				if (!wakeLockSentinel && navigator.wakeLock?.request) {
					try {
						wakeLockSentinel = await navigator.wakeLock.request("screen");
						wakeLockSentinel.addEventListener("release", () => {
							wakeLockSentinel = null;
						});
					} catch {}
				}
			} else {
				if (keepAwakeHeartbeat) {
					clearInterval(keepAwakeHeartbeat);
					keepAwakeHeartbeat = null;
				}
				if (wakeLockSentinel) {
					try {
						await wakeLockSentinel.release();
					} catch {}
					wakeLockSentinel = null;
				}
			}
		}

		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === "visible" && state.running) {
				setKeepAwake(true);
			}
		});
		window.addEventListener("beforeunload", () => {
			if (state.running) setKeepAwake(false);
		});

		if (localStorage.getItem("cc-popup") === "false") {
			parent.style.display = "none";
			toast("Menu hidden. Press shift+a to show it.", "#413931");
		}
		document.addEventListener("keydown", (e) => {
			if (e.key.toLowerCase() === "a" && e.shiftKey) {
				if (parent.style.display === "none") {
					showArrows();
					parent.style.display = "flex";
					localStorage.setItem("cc-popup", "true");
					clampPopup();
				} else {
					hideArrows();
					parent.style.display = "none";
					localStorage.setItem("cc-popup", "false");
				}
			}
		});

		const savedX = localStorage.getItem("cc-popup-x");
		const savedY = localStorage.getItem("cc-popup-y");
		if (savedX && savedY) {
			parent.style.left = savedX;
			parent.style.top = savedY;
		}

		function clampPopup() {
			const rect = parent.getBoundingClientRect();
			if (rect.left < 0) parent.style.left = "0px";
			if (rect.top < 0) parent.style.top = "0px";
			if (rect.right > document.body.clientWidth) {
				parent.style.left = Math.max(0, document.body.clientWidth - rect.width) + "px";
			}
			if (rect.bottom > window.innerHeight) {
				parent.style.top = Math.max(0, window.innerHeight - rect.height) + "px";
			}
		}

		dragger.addEventListener("mousedown", (downEvt) => {
			window.getSelection()?.removeAllRanges();
			document.body.style.userSelect = "none";
			dragger.style.cursor = "grabbing";
			const offsetX = downEvt.clientX - parent.offsetLeft;
			const offsetY = downEvt.clientY - parent.offsetTop;
			const onMove = (moveEvt) => {
				parent.style.left = moveEvt.clientX - offsetX + "px";
				parent.style.top = moveEvt.clientY - offsetY + "px";
				clampPopup();
				localStorage.setItem("cc-popup-x", parent.style.left);
				localStorage.setItem("cc-popup-y", parent.style.top);
			};
			const onUp = () => {
				document.body.style.userSelect = "auto";
				dragger.style.cursor = "grab";
				document.removeEventListener("mousemove", onMove);
				document.removeEventListener("mouseup", onUp);
			};
			document.addEventListener("mousemove", onMove);
			document.addEventListener("mouseup", onUp);
		});
		window.addEventListener("resize", clampPopup);
		setTimeout(clampPopup, 500);

		// Restore settings
		const savedMode = localStorage.getItem("cc-popup-gamemode");
		state.gameMode = savedMode === "FEN" ? "FEN" : "Standard";
		gamemodeEl.innerText = state.gameMode;

		const savedStyle = localStorage.getItem("cc-popup-style");
		state.playStyle =
			savedStyle === "Strong" || savedStyle === "Max" ? savedStyle : "Natural";
		styleEl.innerText = state.playStyle === "Natural" ? "Human (~77%)" : state.playStyle;

		engineEl.innerText = "Aurelia Self";

		const savedColor = localStorage.getItem("cc-popup-color");
		if (savedColor === "White" || savedColor === "Black") {
			state.myColor = savedColor;
			state.manualColor = localStorage.getItem("cc-popup-color-manual") === "true";
		} else {
			state.manualColor = false;
		}
		colorEl.innerText = state.manualColor ? state.myColor : `${state.myColor} (Auto)`;

		const savedOnlyTurn = localStorage.getItem("cc-popup-only-my-turn");
		if (savedOnlyTurn !== null) {
			state.onlyMyTurn = savedOnlyTurn === "true";
		} else {
			state.onlyMyTurn = !location.pathname.startsWith("/analysis");
		}
		onlyMyTurnEl.checked = state.onlyMyTurn;

		state.autoPlay = localStorage.getItem("cc-popup-auto-play") === "true";
		autoPlayEl.checked = state.autoPlay;

		state.loopGames = localStorage.getItem("cc-popup-loop-games") === "true";
		loopGamesEl.checked = state.loopGames;
		if (state.loopGames && state.manualColor) {
			state.manualColor = false;
			localStorage.setItem("cc-popup-color-manual", "false");
			const bInfo = getBoardInfo();
			const gs = queryBridge()?.gameState || null;
			state.myColor = detectPlayerColor(bInfo, gs);
			colorEl.innerText = `${state.myColor} (Auto)`;
		}

		const savedMl = parseInt(localStorage.getItem("cc-popup-multilines") || "1", 10);
		state.multiLines = Number.isFinite(savedMl) ? Math.min(Math.max(savedMl, 1), 5) : 1;
		multilineEl.innerText = String(state.multiLines);

		const savedOpacity = parseInt(localStorage.getItem("cc-popup-opacity") || "45", 10);
		const clampedOpacity = Number.isFinite(savedOpacity) ? Math.min(Math.max(savedOpacity, 15), 100) : 45;
		state.lineOpacity = clampedOpacity / 100;
		opacityEl.innerText = `${clampedOpacity}%`;
		opacitySlider.value = String(clampedOpacity);

		const savedDepth = localStorage.getItem("cc-popup-max-depth");
		if (savedDepth && savedDepth !== "∞") {
			const d = parseInt(savedDepth, 10);
			if (Number.isFinite(d) && d >= 1 && d <= 30) {
				state.maxDepth = d;
				maxDepthEl.innerText = String(d);
				maxDepthSlider.value = String(d);
			}
		} else {
			state.maxDepth = -1;
			maxDepthEl.innerText = "∞";
			maxDepthSlider.value = "31";
		}

		// Controls
		document.getElementById("cc-standard-mode-button").addEventListener("click", () => {
			state.gameMode = "Standard";
			gamemodeEl.innerText = "Standard";
			localStorage.setItem("cc-popup-gamemode", "Standard");
			if (state.running) triggerMoveChangeReeval();
		});
		document.getElementById("cc-fen-mode-button").addEventListener("click", () => {
			state.gameMode = "FEN";
			gamemodeEl.innerText = "FEN";
			localStorage.setItem("cc-popup-gamemode", "FEN");
			if (state.running) triggerMoveChangeReeval();
		});

		const setStyle = (styleName) => {
			state.playStyle = styleName;
			styleEl.innerText = styleName === "Natural" ? "Human (~77%)" : styleName;
			localStorage.setItem("cc-popup-style", styleName);
			if (state.running) triggerMoveChangeReeval();
		};
		document.getElementById("cc-style-natural-button").addEventListener("click", () => setStyle("Natural"));
		document.getElementById("cc-style-strong-button").addEventListener("click", () => setStyle("Strong"));
		document.getElementById("cc-style-max-button").addEventListener("click", () => setStyle("Max"));

		document.getElementById("cc-white-button").addEventListener("click", () => {
			state.myColor = "White";
			state.manualColor = true;
			colorEl.innerText = "White";
			localStorage.setItem("cc-popup-color", "White");
			localStorage.setItem("cc-popup-color-manual", "true");
			if (state.running) triggerMoveChangeReeval();
		});
		document.getElementById("cc-black-button").addEventListener("click", () => {
			state.myColor = "Black";
			state.manualColor = true;
			colorEl.innerText = "Black";
			localStorage.setItem("cc-popup-color", "Black");
			localStorage.setItem("cc-popup-color-manual", "true");
			if (state.running) triggerMoveChangeReeval();
		});
		document.getElementById("cc-auto-color-button").addEventListener("click", () => {
			state.manualColor = false;
			localStorage.setItem("cc-popup-color-manual", "false");
			const bInfo = getBoardInfo();
			const gs = queryBridge()?.gameState || null;
			state.myColor = detectPlayerColor(bInfo, gs);
			colorEl.innerText = `${state.myColor} (Auto)`;
			if (state.running) triggerMoveChangeReeval();
		});

		onlyMyTurnEl.addEventListener("change", () => {
			state.onlyMyTurn = onlyMyTurnEl.checked;
			localStorage.setItem("cc-popup-only-my-turn", String(state.onlyMyTurn));
			if (state.running) triggerMoveChangeReeval();
		});

		autoPlayEl.addEventListener("change", () => {
			state.autoPlay = autoPlayEl.checked;
			localStorage.setItem("cc-popup-auto-play", String(state.autoPlay));
			if (!state.autoPlay && state.autoMoveTimer) {
				clearTimeout(state.autoMoveTimer);
				state.autoMoveTimer = null;
				state.autoMoveScheduledSig = "";
			} else if (state.autoPlay && state.running) {
				triggerMoveChangeReeval();
			}
		});

		loopGamesEl.addEventListener("change", () => {
			state.loopGames = loopGamesEl.checked;
			localStorage.setItem("cc-popup-loop-games", String(state.loopGames));
			if (state.loopGames && state.manualColor) {
				state.manualColor = false;
				localStorage.setItem("cc-popup-color-manual", "false");
				const bInfo = getBoardInfo();
				const gs = queryBridge()?.gameState || null;
				state.myColor = detectPlayerColor(bInfo, gs);
				colorEl.innerText = `${state.myColor} (Auto)`;
				if (state.running) triggerMoveChangeReeval();
			}
			if (!state.loopGames) {
				if (state.newGameTimer) {
					clearTimeout(state.newGameTimer);
					state.newGameTimer = null;
				}
				if (state.breakTickTimer) {
					clearInterval(state.breakTickTimer);
					state.breakTickTimer = null;
				}
				state.breakUntilMs = 0;
			}
		});

		const applyMultiLines = (val) => {
			state.multiLines = Math.min(Math.max(val, 1), 5);
			multilineEl.innerText = String(state.multiLines);
			localStorage.setItem("cc-popup-multilines", String(state.multiLines));
			if (state.running) triggerMoveChangeReeval();
		};
		document.getElementById("cc-ml-plus-button").addEventListener("click", () => {
			applyMultiLines(state.multiLines + 1);
		});
		document.getElementById("cc-ml-minus-button").addEventListener("click", () => {
			applyMultiLines(state.multiLines - 1);
		});

		opacitySlider.addEventListener("input", () => {
			const val = parseInt(opacitySlider.value, 10);
			state.lineOpacity = val / 100;
			opacityEl.innerText = `${val}%`;
			localStorage.setItem("cc-popup-opacity", String(val));
			if (arrowSvg) {
				for (const child of arrowSvg.children) {
					if (child.tagName.toLowerCase() === "g") {
						child.setAttribute("opacity", String(state.lineOpacity));
					}
				}
			}
		});

		let depthDebounce = null;
		maxDepthSlider.addEventListener("input", () => {
			const val = parseInt(maxDepthSlider.value, 10);
			const text = val === 31 ? "∞" : String(val);
			maxDepthEl.innerText = text;
			clearTimeout(depthDebounce);
			depthDebounce = setTimeout(() => {
				localStorage.setItem("cc-popup-max-depth", text);
				state.maxDepth = val === 31 ? -1 : val;
			}, 180);
		});

		// ---------- Evaluation & Accuracy-Calibrated Arrow Rendering ----------

		function evalStringToPlayerPerspective(str) {
			if (!str) return 0;
			const num = str.startsWith("M-") ? -100 : str.startsWith("M") ? 100 : parseFloat(str) || 0;
			return state.myColor === "White" ? num : -num;
		}

		function rollNewGameTargetAcc() {
			const r = Math.random();
			if (r < 0.15) return Math.round(70 + Math.random() * 4); // 70-74% softer game
			if (r > 0.82) return Math.round(81 + Math.random() * 4); // 81-85% sharp game
			return Math.round(74 + Math.random() * 7); // 74-81% strong human game
		}

		function resetAccTracker() {
			state.accTracker = {
				moves: 0,
				totalAcc: 0,
				lastSig: "",
				gameTargetAcc: rollNewGameTargetAcc()
			};
		}

		function getStyleConfig() {
			const { level } = getClockPanicLevel();
			const mc = getMoveCount();
			const openingCap = mc < 4 ? 6 : mc < 10 ? 7 : null;
			const panicCap = level === "critical" ? 4 : level === "panic" ? 5 : level === "hurry" ? 7 : null;
			const speedCap =
				panicCap !== null && openingCap !== null
					? Math.min(panicCap, openingCap)
					: panicCap ?? openingCap;

			if (state.playStyle === "Max") {
				const cap = speedCap !== null ? (state.maxDepth === -1 ? speedCap : Math.min(state.maxDepth, speedCap)) : state.maxDepth;
				return {
					skillLevel: 20,
					depthCap: cap,
					movetimeMs: state.autoPlay ? 3000 : -1,
					searchMultiPv: state.multiLines,
					targetAcc: 100,
					minInacc: 0,
					maxDrop: 0,
					maxWinLoss: 0,
					blunderChance: 0,
					allowThrowWin: false,
					waitBestMove: false
				};
			}
			if (state.playStyle === "Strong") {
				let cap = state.maxDepth === -1 ? 10 : Math.min(state.maxDepth, 10);
				if (speedCap !== null) cap = Math.min(cap, speedCap);
				return {
					skillLevel: 20,
					depthCap: cap,
					movetimeMs: speedCap !== null ? 900 : 1800,
					searchMultiPv: Math.max(state.multiLines, 4),
					targetAcc: level === "panic" || level === "critical" ? 80 : 87,
					minInacc: 0.08,
					maxDrop: level === "panic" || level === "critical" ? 0.90 : 0.48,
					maxWinLoss: level === "panic" || level === "critical" ? 11 : 7.0,
					blunderChance: 0.02,
					allowThrowWin: false,
					waitBestMove: true
				};
			}
			// Human (Natural) = ~74-82% solid human accuracy (converts wins, avoids hanging pieces)
			let cap = state.maxDepth === -1 ? 8 : Math.min(state.maxDepth, 8);
			if (speedCap !== null) cap = Math.min(cap, speedCap);
			const baseTarget = state.accTracker.gameTargetAcc || 77;
			return {
				skillLevel: 20,
				depthCap: cap,
				movetimeMs: speedCap !== null ? 750 : 1500,
				searchMultiPv: 5,
				targetAcc: level === "critical" ? Math.max(66, baseTarget - 8) : level === "panic" ? Math.max(70, baseTarget - 5) : baseTarget,
				minInacc: 0.10,
				maxDrop: level === "critical" || level === "panic" ? 1.25 : 0.95,
				maxWinLoss: level === "critical" || level === "panic" ? 14 : 11.5,
				blunderChance: level === "critical" || level === "panic" ? 0.08 : 0.04,
				allowThrowWin: false,
				waitBestMove: true
			};
		}

		function computeWinPct(scorePawns) {
			const clamped = Math.max(-15, Math.min(15, scorePawns));
			return 50 + 50 * (2 / (1 + Math.exp(-0.368208 * clamped)) - 1);
		}

		function computeMoveAcc(winLoss) {
			return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, winLoss)) - 3.1669));
		}

		function isQuietFlankPawnPush(chess, uciMove) {
			if (!chess || !uciMove || uciMove.length < 4) return false;
			const from = uciMove.slice(0, 2);
			const to = uciMove.slice(2, 4);
			const legal = chess.moves({ verbose: true }).find((m) => m.from === from && m.to === to);
			if (!legal) return false;
			if (legal.piece !== "p" || legal.captured || legal.san.includes("+") || legal.san.includes("#")) {
				return false;
			}
			return ["a", "g", "h"].includes(to[0]);
		}

		function isForcedMateSoon(evalStr) {
			if (!evalStr || !evalStr.startsWith("M") || evalStr.startsWith("M-")) return false;
			const n = parseInt(evalStr.slice(1), 10);
			return Number.isFinite(n) && n >= 1 && n <= 3;
		}

		function pickCalibratedLines(chess, boardInfo, validLines, styleCfg) {
			if (!validLines.length) return [];
			if (state.playStyle === "Max") {
				return validLines.slice(0, state.multiLines);
			}

			if (state.info.lockedLines) {
				return state.info.lockedLines;
			}

			if (styleCfg.waitBestMove && !state.info.chosenBestMove) {
				return [];
			}

			const legalCandidates = validLines.filter((l) => {
				const mv = l?.moves?.[0];
				if (!mv || mv.length < 4) return false;
				return isLegalBoardMove(chess, boardInfo.root, mv.slice(0, 2), mv.slice(2, 4));
			});
			const pool = legalCandidates.length ? legalCandidates : validLines;
			const bestLine = pool[0];
			const bestScore = evalStringToPlayerPerspective(bestLine.evaluation);
			const bestWinPct = computeWinPct(bestScore);

			let picked = bestLine;
			let chosenAcc = 100;

			// Always take forced mate in 1-3; tighten up when defending a worse position
			if (!isForcedMateSoon(bestLine.evaluation)) {
				const effectiveMaxDrop = bestScore <= -0.8 ? Math.min(styleCfg.maxDrop, 0.45) : styleCfg.maxDrop;
				const safeInacc = [];
				for (let i = 1; i < pool.length; i++) {
					const alt = pool[i];
					const altScore = evalStringToPlayerPerspective(alt.evaluation);
					const drop = Math.max(0, bestScore - altScore);
					const wLoss = Math.max(0, bestWinPct - computeWinPct(altScore));
					const acc = computeMoveAcc(wLoss);
					if (drop >= styleCfg.minInacc && drop <= effectiveMaxDrop && wLoss <= styleCfg.maxWinLoss) {
						if (!(bestScore >= 1.6 && altScore < 0.8)) {
							safeInacc.push({
								line: alt,
								drop,
								acc,
								flank: isQuietFlankPawnPush(chess, alt.moves[0])
							});
						}
					}
				}

				const nonFlankInacc = safeInacc.filter((c) => !c.flank);
				const inaccPool = nonFlankInacc.length ? nonFlankInacc : safeInacc;

				const curAcc =
					state.accTracker.moves > 0
						? state.accTracker.totalAcc / state.accTracker.moves
						: styleCfg.targetAcc;

				let wantInaccuracy = false;
				if (inaccPool.length > 0) {
					if (curAcc > styleCfg.targetAcc + 2) {
						wantInaccuracy = Math.random() < 0.82;
					} else if (curAcc < styleCfg.targetAcc - 2) {
						wantInaccuracy = Math.random() < 0.14;
					} else {
						wantInaccuracy = Math.random() < 0.50;
					}
				}

				if (wantInaccuracy && inaccPool.length > 0) {
					const wantSlip = curAcc > styleCfg.targetAcc && Math.random() < (styleCfg.blunderChance || 0);
					const idealMoveAcc = wantSlip
						? 58
						: curAcc > styleCfg.targetAcc
							? Math.max(60, styleCfg.targetAcc - 10)
							: Math.max(68, styleCfg.targetAcc - 3);
					const sorted = [...inaccPool].sort(
						(a, b) => Math.abs(a.acc - idealMoveAcc) - Math.abs(b.acc - idealMoveAcc)
					);
					const topIdx = sorted.length > 1 && Math.random() < 0.30 ? 1 : 0;
					picked = sorted[topIdx].line;
					chosenAcc = sorted[topIdx].acc;
				} else if (isQuietFlankPawnPush(chess, bestLine.moves[0]) && inaccPool.length > 0 && inaccPool[0].drop <= 0.35) {
					picked = inaccPool[0].line;
					chosenAcc = inaccPool[0].acc;
				}
			}

			if (state.accTracker.lastSig !== state.activeSignature) {
				state.accTracker.lastSig = state.activeSignature;
				state.accTracker.moves++;
				state.accTracker.totalAcc += chosenAcc;
			}

			const rest = pool.filter((l) => l !== picked);
			const result = [picked, ...rest].slice(0, state.multiLines);
			state.info.lockedLines = result;
			return result;
		}

		function renderCurrentInfo(boardInfo, gameState, generation) {
			if (!state.running || generation !== state.generation) return;

			const currentSig = getBoardSignature(boardInfo.root);
			if (currentSig !== state.activeSignature) {
				clearArrows();
				return;
			}

			const styleCfg = getStyleConfig();
			const validLines = state.info.lines.filter((l) => l?.moves?.[0]);
			const displayLines = pickCalibratedLines(state.info.game, boardInfo, validLines, styleCfg);
			if (!displayLines.length) return;

			const bestMove = displayLines[0]?.moves?.[0] ?? "N/A";
			bmEl.innerText = bestMove;
			evalEl.innerText = displayLines[0]?.evaluation || state.info.evaluation || "0";
			depthEl.innerText = String(state.info.depth);

			clearArrows();
			const bestScore = evalStringToPlayerPerspective(displayLines[0]?.evaluation || state.info.evaluation);
			const flipped = isBoardFlipped(boardInfo, gameState);

			for (let i = 0; i < displayLines.length && i < state.multiLines; i++) {
				const line = displayLines[i];
				const move = line?.moves?.[0];
				if (!move || move.length < 4) continue;
				const fromSq = move.slice(0, 2);
				const toSq = move.slice(2, 4);

				if (!isLegalBoardMove(state.info.game, boardInfo.root, fromSq, toSq)) {
					continue;
				}

				if (i === 0) {
					drawMoveLine(boardInfo, fromSq, toSq, state.lineOpacity, true, flipped);
					continue;
				}
				const score = evalStringToPlayerPerspective(line.evaluation);
				if (score === bestScore) {
					drawMoveLine(boardInfo, fromSq, toSq, state.lineOpacity * 0.85, false, flipped);
					continue;
				}
				const diff = Math.abs(score - bestScore);
				const factor = diff > 5 ? 0.2 : diff > 3 ? 0.3 : diff > 1 ? 0.45 : diff > 0.5 ? 0.65 : 0.8;
				drawMoveLine(boardInfo, fromSq, toSq, state.lineOpacity * factor, false, flipped);
			}

			// Schedule human-timed auto play once the move is finalized
			if (state.autoPlay && bestMove && bestMove.length >= 4) {
				const sideToMove = state.info.game?.turn() === "w" ? "White" : "Black";
				const canPlayTurn = !state.onlyMyTurn || sideToMove === state.myColor;
				const minReadyDepth = state.maxDepth !== -1 && state.maxDepth < 8 ? state.maxDepth : 8;
				const readyToPlay = styleCfg.waitBestMove
					? !!state.info.chosenBestMove || state.info.depth >= 6
					: state.info.depth >= minReadyDepth || !!state.info.chosenBestMove;
				if (canPlayTurn && readyToPlay && state.autoMoveScheduledSig !== state.activeSignature) {
					const fromSq = bestMove.slice(0, 2);
					const toSq = bestMove.slice(2, 4);
					const promo = bestMove.length > 4 ? bestMove[4] : "q";
					if (isLegalBoardMove(state.info.game, boardInfo.root, fromSq, toSq)) {
						state.autoMoveScheduledSig = state.activeSignature;
						const delayMs = state.autoMoveRetryFast
							? 140
							: computeHumanThinkDelayMs(state.info.game, boardInfo, bestMove);
						state.autoMoveRetryFast = false;
						clearTimeout(state.autoMoveTimer);
						state.autoMoveTimer = setTimeout(() => {
							state.autoMoveTimer = null;
							if (!state.running || !state.autoPlay || generation !== state.generation) return;
							const liveBoard = getBoardInfo();
							if (!liveBoard || getBoardSignature(liveBoard.root) !== state.activeSignature) return;
							if (!isLegalBoardMove(state.info.game, liveBoard.root, fromSq, toSq)) return;
							executeBoardMove(fromSq, toSq, promo, isBoardFlipped(liveBoard, gameState));

							// Fast safety retry if board state didn't advance after move execution
							const sentSig = state.activeSignature;
							setTimeout(() => {
								if (!state.running || !state.autoPlay || generation !== state.generation) return;
								const checkBoard = getBoardInfo();
								if (checkBoard && getBoardSignature(checkBoard.root) === sentSig && state.autoMoveScheduledSig === sentSig) {
									state.autoMoveScheduledSig = "";
									state.autoMoveRetryFast = true;
									renderCurrentInfo(checkBoard, gameState, generation);
								}
							}, 650);
						}, delayMs);
					}
				}
			}
		}

		async function startPositionEval(generation, isRetry = false) {
			if (!state.running || generation !== state.generation) return;

			let pos;
			try {
				pos = getChessPosition(state.gameMode);
			} catch {
				clearArrows();
				bmEl.innerText = "No board";
				return;
			}

			const { chess, boardInfo, gameState } = pos;
			state.info.game = chess;
			state.activeSignature = getBoardSignature(boardInfo.root);
			state.activeMoveCount = getMoveCount();

			if (!state.manualColor || ((state.autoPlay || state.loopGames) && (gameState?.playingAs === 1 || gameState?.playingAs === 2 || gameState?.playingAs === "w" || gameState?.playingAs === "b"))) {
				state.myColor = detectPlayerColor(boardInfo, gameState);
				colorEl.innerText = state.manualColor ? state.myColor : `${state.myColor} (Auto)`;
			}

			const sideToMove = chess.turn() === "w" ? "White" : "Black";
			if (state.onlyMyTurn && sideToMove !== state.myColor) {
				clearArrows();
				terminateWorker();
				bmEl.innerText = "Waiting...";
				evalEl.innerText = state.info.evaluation || "0";
				depthEl.innerText = "0";
				return;
			}

			ensureArrowSvg(boardInfo);
			clearArrows();
			state.info.lines = emptyLines();
			state.info.chosenBestMove = null;
			state.info.lockedLines = null;
			state.info.depth = 0;
			bmEl.innerText = "...";
			if (state.activeMoveCount <= 2 && state.accTracker.moves > 2) {
				resetAccTracker();
			}

			const fen = chess.fen();
			const styleCfg = getStyleConfig();
			if (!isRetry) {
				state.turnStartedAt = Date.now();
				state.turnDeadlineAt = state.turnStartedAt + 16500;
				state.turnRetriedPort = false;
				state.autoMoveRetryFast = false;
			}

			if (state.turnWatchdogTimer) {
				clearInterval(state.turnWatchdogTimer);
				state.turnWatchdogTimer = null;
			}
			state.turnWatchdogTimer = setInterval(() => {
				if (!state.running || generation !== state.generation) {
					clearInterval(state.turnWatchdogTimer);
					state.turnWatchdogTimer = null;
					return;
				}
				const elapsed = Date.now() - state.turnStartedAt;

				// 1. After 2.0s, accept whatever legal PV Aurelia has even if depth < 6
				if (elapsed >= 2000 && !state.info.chosenBestMove && state.info.lines[0]?.moves?.[0]) {
					state.info.chosenBestMove = state.info.lines[0].moves[0];
					renderCurrentInfo(boardInfo, gameState, generation);
				}

				// 2. After 4.5s with zero engine lines, reset port and re-query once
				if (elapsed >= 4500 && !state.info.lines[0]?.moves?.[0] && !state.turnRetriedPort) {
					state.turnRetriedPort = true;
					resetEnginePort();
					startPositionEval(generation, true);
					return;
				}

				// 3. Hard anti-timeout safety net at 15.0s (well under 20s warning)
				if (state.autoPlay && elapsed >= 15000) {
					const liveBoard = getBoardInfo();
					if (liveBoard && getBoardSignature(liveBoard.root) === state.activeSignature) {
						const pvMove = state.info.lockedLines?.[0]?.moves?.[0] || state.info.lines[0]?.moves?.[0];
						if (pvMove && pvMove.length >= 4 && isLegalBoardMove(chess, liveBoard.root, pvMove.slice(0, 2), pvMove.slice(2, 4))) {
							executeBoardMove(pvMove.slice(0, 2), pvMove.slice(2, 4), pvMove[4] || "q", isBoardFlipped(liveBoard, gameState));
						} else {
							const legal = chess.moves({ verbose: true });
							if (legal.length > 0) {
								const preferred =
									legal.find((m) => m.san.includes("#")) ||
									legal.find((m) => m.captured) ||
									legal.find((m) => m.san.includes("+")) ||
									legal[0];
								executeBoardMove(preferred.from, preferred.to, preferred.promotion || "q", isBoardFlipped(liveBoard, gameState));
							}
						}
					}
				}
			}, 750);

			let port;
			try {
				port = await ensureEnginePort();
			} catch (err) {
				console.error("[Board Assist] Engine connect error:", err);
				toast("Could not connect to built-in Aurelia Self Engine.", "#c0392b");
				return;
			}

			if (!state.running || generation !== state.generation) {
				stopEngineSearch(generation);
				return;
			}

			onUciMessageHandler = (searchId, rawLine) => {
				if (!state.running || searchId !== state.generation || searchId !== generation) return;
				const parsed = parseUciLine(rawLine);
				if (!parsed) return;

				if (parsed.command === "bestmove") {
					const bm = parsed.args.main;
					if (bm && bm !== "(none)") {
						state.info.chosenBestMove = bm;
						renderCurrentInfo(boardInfo, gameState, generation);
					}
					return;
				}
				if (parsed.command !== "info") return;

				const multipv = parseInt(parsed.args.multipv || "1", 10);
				const depth = parseInt(parsed.args.depth || "0", 10);
				const pvMoves = parsed.args.pv ? parsed.args.pv.split(/\s+/) : null;
				if (!pvMoves || !pvMoves.length) return;

				const mate = parsed.args.mate;
				const cp = parseInt(parsed.args.cp, 10);
				if (!mate && Number.isNaN(cp)) return;

				const evalStr = mate
					? chess.turn() === "w"
						? `M${mate}`
						: `M${-parseInt(mate, 10)}`
					: chess.turn() === "w"
						? String(cp / 100)
						: String(-cp / 100);

				state.info.depth = depth;
				if (multipv === 1) state.info.evaluation = evalStr;
				if (multipv >= 1 && multipv <= styleCfg.searchMultiPv) {
					state.info.lines[multipv - 1] = {
						moves: pvMoves,
						evaluation: evalStr
					};
				}

				if (styleCfg.depthCap !== -1 && depth >= styleCfg.depthCap && state.playStyle === "Max") {
					stopEngineSearch(generation);
				}
				renderCurrentInfo(boardInfo, gameState, generation);
			};

			try {
				port.postMessage({
					cmd: "start",
					fen,
					multiPv: styleCfg.searchMultiPv,
					skillLevel: styleCfg.skillLevel,
					depth: styleCfg.depthCap,
					movetime: styleCfg.movetimeMs,
					searchId: generation
				});
			} catch {
				resetEnginePort();
				setTimeout(() => {
					if (state.running && generation === state.generation) {
						startPositionEval(generation, true);
					}
				}, 180);
			}
		}

		function triggerMoveChangeReeval() {
			if (!state.running) return;
			clearArrows();
			state.info.game = null;
			if (state.autoMoveTimer) {
				clearTimeout(state.autoMoveTimer);
				state.autoMoveTimer = null;
			}
			if (state.turnWatchdogTimer) {
				clearInterval(state.turnWatchdogTimer);
				state.turnWatchdogTimer = null;
			}
			state.autoMoveScheduledSig = "";
			state.generation++;
			const gen = state.generation;
			terminateWorker();
			bmEl.innerText = "...";

			clearTimeout(state.debounceTimer);
			const debounceMs = getMoveCount() < 10 ? 35 : 80;
			state.debounceTimer = setTimeout(() => {
				if (state.running && gen === state.generation) {
					startPositionEval(gen);
				}
			}, debounceMs);
		}

		function computeBetweenGamesBreakMs(gameOver, aborted) {
			const rand = (min, max) => min + Math.random() * (max - min);
			if (!gameOver) return Math.round(rand(800, 2200));
			if (aborted) return Math.round(rand(1800, 4200));

			state.gamesPlayedInSession++;
			const roll = Math.random();
			// Occasionally take a ~1 minute + few seconds human break (or after 4-6 games)
			if (state.gamesPlayedInSession >= 4 && (state.gamesPlayedInSession >= 6 || roll < 0.35)) {
				state.gamesPlayedInSession = 0;
				return Math.round(rand(48000, 88000));
			}
			if (roll < 0.12) return Math.round(rand(45000, 78000));
			if (roll < 0.34) return Math.round(rand(14000, 32000));
			return Math.round(rand(3200, 12500));
		}

		function maybeHandleLoopNewGame(gameState) {
			if (!state.running || !state.loopGames) return false;

			if (isSeekingMatch()) {
				state.inLoopTransition = true;
				clearArrows();
				terminateWorker();
				if (state.autoMoveTimer) {
					clearTimeout(state.autoMoveTimer);
					state.autoMoveTimer = null;
				}
				state.autoMoveScheduledSig = "";
				bmEl.innerText = "Seeking...";
				return true;
			}

			const gameOver = isGameOverState(gameState, state.info.game);
			const preLobby = !gameOver && isPreGameLobby();
			if (!gameOver && !preLobby) {
				if (state.inLoopTransition) {
					state.inLoopTransition = false;
					if (state.breakTickTimer) {
						clearInterval(state.breakTickTimer);
						state.breakTickTimer = null;
					}
					state.breakUntilMs = 0;
					resetAccTracker();
					const bInfo = getBoardInfo();
					if (bInfo) {
						state.activeSignature = getBoardSignature(bInfo.root);
						state.activeMoveCount = getMoveCount();
					}
					triggerMoveChangeReeval();
				}
				return false;
			}

			state.inLoopTransition = true;
			clearArrows();
			terminateWorker();
			if (state.autoMoveTimer) {
				clearTimeout(state.autoMoveTimer);
				state.autoMoveTimer = null;
			}
			if (state.turnWatchdogTimer) {
				clearInterval(state.turnWatchdogTimer);
				state.turnWatchdogTimer = null;
			}
			state.autoMoveScheduledSig = "";

			const now = Date.now();
			if (state.newGameTimer && state.breakUntilMs > now) {
				const rem = Math.max(1, Math.ceil((state.breakUntilMs - now) / 1000));
				bmEl.innerText = rem >= 15 ? `Break: ${rem}s` : `Next in ${rem}s`;
			} else if (!state.newGameTimer) {
				bmEl.innerText = gameOver ? "Game over" : "Lobby...";
			}

			if (!state.newGameTimer && now - state.lastNewGameClickAt > 5000) {
				const aborted = gameOver && isAbortedModalVisible();
				const waitMs = computeBetweenGamesBreakMs(gameOver, aborted);
				state.breakUntilMs = now + waitMs;
				if (state.breakTickTimer) clearInterval(state.breakTickTimer);
				state.breakTickTimer = setInterval(() => {
					if (!state.running || !state.loopGames || !state.newGameTimer) {
						clearInterval(state.breakTickTimer);
						state.breakTickTimer = null;
						return;
					}
					const rem = Math.max(1, Math.ceil((state.breakUntilMs - Date.now()) / 1000));
					bmEl.innerText = rem >= 15 ? `Break: ${rem}s` : `Next in ${rem}s`;
				}, 500);

				state.newGameTimer = setTimeout(() => {
					state.newGameTimer = null;
					state.breakUntilMs = 0;
					if (state.breakTickTimer) {
						clearInterval(state.breakTickTimer);
						state.breakTickTimer = null;
					}
					if (!state.running || !state.loopGames || isSeekingMatch()) return;
					const btn = findNewGameButton();
					if (btn) {
						state.lastNewGameClickAt = Date.now();
						bmEl.innerText = "Starting new...";
						btn.click();
					}
				}, waitMs);
			}
			return true;
		}

		function checkBoardForMove() {
			if (!state.running) return;
			const gs = queryBridge()?.gameState || null;
			const boardInfo = getBoardInfo();
			if (!boardInfo) {
				state.info.game = null;
				maybeHandleLoopNewGame(gs);
				return;
			}

			if (state.observedRoot !== boardInfo.root) {
				attachObserver(boardInfo.root);
			}

			const sig = getBoardSignature(boardInfo.root);
			const mc = getMoveCount();
			const boardChanged = sig !== state.activeSignature || mc !== state.activeMoveCount;
			if (boardChanged) {
				state.activeSignature = sig;
				state.activeMoveCount = mc;
				state.info.game = null;
			}

			if (maybeHandleLoopNewGame(gs)) return;

			if (boardChanged) {
				triggerMoveChangeReeval();
			}
		}

		function attachObserver(root) {
			if (state.observer) state.observer.disconnect();
			state.observedRoot = root;
			state.observer = new MutationObserver(() => {
				checkBoardForMove();
			});
			state.observer.observe(root, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ["class"]
			});
		}

		function startHack() {
			let pos;
			try {
				pos = getChessPosition(state.gameMode);
			} catch {
				toast("You must be in a game or board view to start.");
				return;
			}
			state.running = true;
			state.generation++;
			state.activeSignature = getBoardSignature(pos.boardInfo.root);
			state.activeMoveCount = getMoveCount();
			if (state.activeMoveCount <= 2) {
				resetAccTracker();
			}

			startBtn.innerText = "Stop";
			startBtn.style.backgroundColor = STOP_COLOR;

			attachObserver(pos.boardInfo.root);
			if (state.pollInterval) clearInterval(state.pollInterval);
			state.pollInterval = setInterval(checkBoardForMove, 150);
			setKeepAwake(true);

			if (!maybeHandleLoopNewGame(pos.gameState)) {
				startPositionEval(state.generation);
			}
		}

		function stopHack() {
			state.running = false;
			state.generation++;
			stopWatchers();
			terminateWorker();
			clearArrows();
			setKeepAwake(false);
			bmEl.innerText = "N/A";
			startBtn.innerText = "Start";
			startBtn.style.backgroundColor = ACCENT;
		}

		startBtn.addEventListener("click", () => {
			if (state.running) stopHack();
			else startHack();
		});

		function ensureGameLoaded() {
			if (state.info.game) return true;
			try {
				state.info.game = getChessPosition(state.gameMode).chess;
				return true;
			} catch {
				toast("You must be on a chess board to use this feature.");
				return false;
			}
		}

		document.getElementById("cc-fen-button").addEventListener("click", async () => {
			if (!ensureGameLoaded()) return;
			if (await copyText(state.info.game.fen())) {
				toast("FEN copied to clipboard.", "#413931");
			}
		});
		document.getElementById("cc-pgn-button").addEventListener("click", async () => {
			if (!ensureGameLoaded()) return;
			if (await copyText(state.info.game.pgn())) {
				toast("PGN copied to clipboard.", "#413931");
			}
		});
	}

	console.log(
		"%c♔ Board Assist initialized (MV3) ♕",
		"color: #22c55e; background: #222; font-size: 16px; padding: 4px 8px;"
	);

	if (document.body) {
		loadPopup();
	} else {
		window.addEventListener("DOMContentLoaded", loadPopup);
	}
})();
