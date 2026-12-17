(() => {
	function findBoard() {
		return document.querySelector("wc-chess-board, chess-board");
	}

	function getGameState() {
		const board = findBoard();
		if (!board) return null;
		const g = board.game || null;
		const state = {
			isFlipped: board.classList?.contains("flipped") || false,
			fen: null,
			pgn: null,
			turn: null,
			playingAs: null
		};
		if (!g) return state;

		try {
			if (typeof g.getFEN === "function") state.fen = g.getFEN();
		} catch {}
		try {
			if (typeof g.getPGN === "function") state.pgn = g.getPGN();
		} catch {}
		try {
			if (typeof g.getTurn === "function") state.turn = g.getTurn();
		} catch {}
		try {
			if (typeof g.getPlayingAs === "function") state.playingAs = g.getPlayingAs();
		} catch {}
		try {
			if (typeof g.getOptions === "function") {
				const opts = g.getOptions();
				if (opts && typeof opts.flipped === "boolean") state.isFlipped = opts.flipped;
			}
		} catch {}
		try {
			if (typeof g.isGameOver === "function") state.isGameOver = !!g.isGameOver();
		} catch {}
		try {
			if (!state.isGameOver && typeof g.getPositionInfo === "function") {
				const pi = g.getPositionInfo();
				if (pi && pi.gameOver) state.isGameOver = true;
			}
		} catch {}
		try {
			if (typeof g.getMode === "function") {
				const m = g.getMode();
				state.mode = m?.name || m || null;
			}
		} catch {}

		return state;
	}

	document.addEventListener("cc-bridge-req", () => {
		try {
			const payload = {
				gameState: getGameState()
			};
			document.documentElement.setAttribute("data-cc-bridge-res", JSON.stringify(payload));
		} catch {
			document.documentElement.removeAttribute("data-cc-bridge-res");
		}
	});

	function getBoardRoot(board) {
		if (!board) return null;
		if (!board.querySelector(".piece") && board.shadowRoot && board.shadowRoot.querySelector(".piece")) {
			return board.shadowRoot;
		}
		return board;
	}

	function squareToNum(sq) {
		return `${sq.charCodeAt(0) - 96}${sq[1]}`;
	}

	function getMovePoints(board, root, from, to, flipped) {
		const numSq = squareToNum(from);
		const pieceEl = root.querySelector(`.piece.square-${numSq}`);
		const jitter = (size) => (Math.random() - 0.5) * size * 0.30;
		if (pieceEl) {
			const r = pieceEl.getBoundingClientRect();
			if (r.width > 0 && r.height > 0) {
				const baseFromX = r.left + r.width / 2;
				const baseFromY = r.top + r.height / 2;
				const df = (to.charCodeAt(0) - from.charCodeAt(0)) * (flipped ? -1 : 1);
				const dr = (parseInt(from[1], 10) - parseInt(to[1], 10)) * (flipped ? -1 : 1);
				return {
					pieceEl,
					fromX: baseFromX + jitter(r.width),
					fromY: baseFromY + jitter(r.height),
					toX: baseFromX + df * r.width + jitter(r.width),
					toY: baseFromY + dr * r.height + jitter(r.height)
				};
			}
		}

		const innerBoard = root.querySelector?.(".board") || board;
		const rect = innerBoard.getBoundingClientRect();
		if (!rect.width || !rect.height) return null;
		const sqW = rect.width / 8;
		const sqH = rect.height / 8;
		const file1 = from.charCodeAt(0) - 97;
		const rank1 = parseInt(from[1], 10);
		const file2 = to.charCodeAt(0) - 97;
		const rank2 = parseInt(to[1], 10);
		const nx1 = (file1 + 0.5) / 8;
		const ny1 = (8 - rank1 + 0.5) / 8;
		const nx2 = (file2 + 0.5) / 8;
		const ny2 = (8 - rank2 + 0.5) / 8;
		return {
			pieceEl: innerBoard,
			fromX: rect.left + (flipped ? 1 - nx1 : nx1) * rect.width + jitter(sqW),
			fromY: rect.top + (flipped ? 1 - ny1 : ny1) * rect.height + jitter(sqH),
			toX: rect.left + (flipped ? 1 - nx2 : nx2) * rect.width + jitter(sqW),
			toY: rect.top + (flipped ? 1 - ny2 : ny2) * rect.height + jitter(sqH)
		};
	}

	function makePointerOpts(x, y, buttons) {
		return {
			bubbles: true,
			cancelable: true,
			composed: true,
			view: window,
			clientX: x,
			clientY: y,
			button: 0,
			buttons,
			pointerId: 1,
			pointerType: "mouse",
			isPrimary: true
		};
	}

	function handlePromotionDialog(board, root, promoCode) {
		setTimeout(() => {
			const code = (promoCode || "q").toLowerCase();
			const sel = `.promotion-window .promotion-piece.w${code}, .promotion-window .promotion-piece.b${code}, .promotion-piece.w${code}, .promotion-piece.b${code}`;
			const promoEl = root.querySelector(sel) || board.querySelector(sel) || document.querySelector(sel);
			if (promoEl) promoEl.click();
		}, 90);
	}

	function didPositionChange(board, root, fromNum, beforeFen) {
		const g = board.game || null;
		try {
			if (beforeFen && typeof g?.getFEN === "function" && g.getFEN() !== beforeFen) {
				return true;
			}
		} catch {}
		return !root.querySelector(`.piece.square-${fromNum}`);
	}

	function tryGameMoveApi(board, from, to, promotion) {
		const g = board.game || null;
		if (!g || typeof g.move !== "function") return false;
		try {
			let legalMove = null;
			if (typeof g.getLegalMoves === "function") {
				const moves = g.getLegalMoves();
				if (Array.isArray(moves)) {
					legalMove = moves.find(
						(m) => m.from === from && m.to === to && (!m.promotion || m.promotion === (promotion || "q"))
					) || moves.find((m) => m.from === from && m.to === to);
				}
			}
			const payload = legalMove
				? { ...legalMove, animate: true, userGenerated: true }
				: { from, to, promotion: promotion || "q", animate: true, userGenerated: true };
			const beforeFen = typeof g.getFEN === "function" ? g.getFEN() : null;
			g.move(payload);
			if (beforeFen && typeof g.getFEN === "function") {
				return g.getFEN() !== beforeFen;
			}
			return true;
		} catch {
			return false;
		}
	}

	function dispatchMouseClick(target, x, y, done) {
		const overOpts = {
			bubbles: true,
			cancelable: true,
			composed: true,
			view: window,
			clientX: x,
			clientY: y,
			pointerId: 1,
			pointerType: "mouse",
			isPrimary: true
		};
		target.dispatchEvent(new PointerEvent("pointerover", overOpts));
		target.dispatchEvent(new MouseEvent("mouseover", overOpts));
		target.dispatchEvent(new PointerEvent("pointermove", makePointerOpts(x, y, 0)));
		target.dispatchEvent(new MouseEvent("mousemove", makePointerOpts(x, y, 0)));
		target.dispatchEvent(new PointerEvent("pointerdown", makePointerOpts(x, y, 1)));
		target.dispatchEvent(new MouseEvent("mousedown", makePointerOpts(x, y, 1)));
		const holdMs = 32 + Math.floor(Math.random() * 38);
		setTimeout(() => {
			target.dispatchEvent(new PointerEvent("pointerup", makePointerOpts(x, y, 0)));
			target.dispatchEvent(new MouseEvent("mouseup", makePointerOpts(x, y, 0)));
			target.dispatchEvent(new MouseEvent("click", makePointerOpts(x, y, 0)));
			if (done) done();
		}, holdMs);
	}

	document.addEventListener("cc-bridge-move", () => {
		try {
			const raw = document.documentElement.getAttribute("data-cc-bridge-move");
			document.documentElement.removeAttribute("data-cc-bridge-move");
			if (!raw) return;
			const { from, to, promotion, flipped } = JSON.parse(raw);
			const board = findBoard();
			if (!board || !from || !to) return;

			const root = getBoardRoot(board);
			const fromNum = squareToNum(from);
			const g = board.game || null;
			let beforeFen = null;
			try {
				if (typeof g?.getFEN === "function") beforeFen = g.getFEN();
			} catch {}

			// Strategy 1: Mirror human mouse clicks (jittered piece click -> travel pause -> target click)
			const pts = getMovePoints(board, root, from, to, !!flipped);
			if (pts) {
				const t1 =
					(root.elementFromPoint ? root.elementFromPoint(pts.fromX, pts.fromY) : null) ||
					document.elementFromPoint(pts.fromX, pts.fromY) ||
					pts.pieceEl ||
					board;
				dispatchMouseClick(t1, pts.fromX, pts.fromY, () => {
					const clickGap = 55 + Math.floor(Math.random() * 75);
					setTimeout(() => {
						const t2 =
							(root.elementFromPoint ? root.elementFromPoint(pts.toX, pts.toY) : null) ||
							document.elementFromPoint(pts.toX, pts.toY) ||
							board;
						dispatchMouseClick(t2, pts.toX, pts.toY, () => {
							handlePromotionDialog(board, root, promotion);

							// Strategy 2: Drag fallback if click-to-move isn't active
							setTimeout(() => {
								if (didPositionChange(board, root, fromNum, beforeFen)) return;
								const downTarget = pts.pieceEl || board;
								downTarget.dispatchEvent(new PointerEvent("pointerdown", makePointerOpts(pts.fromX, pts.fromY, 1)));
								downTarget.dispatchEvent(new MouseEvent("mousedown", makePointerOpts(pts.fromX, pts.fromY, 1)));
								const midX = (pts.fromX + pts.toX) / 2;
								const midY = (pts.fromY + pts.toY) / 2;
								setTimeout(() => {
									document.dispatchEvent(new PointerEvent("pointermove", makePointerOpts(midX, midY, 1)));
									document.dispatchEvent(new MouseEvent("mousemove", makePointerOpts(midX, midY, 1)));
									setTimeout(() => {
										document.dispatchEvent(new PointerEvent("pointermove", makePointerOpts(pts.toX, pts.toY, 1)));
										document.dispatchEvent(new MouseEvent("mousemove", makePointerOpts(pts.toX, pts.toY, 1)));
										const upTarget =
											(root.elementFromPoint ? root.elementFromPoint(pts.toX, pts.toY) : null) ||
											document.elementFromPoint(pts.toX, pts.toY) ||
											board;
										upTarget.dispatchEvent(new PointerEvent("pointerup", makePointerOpts(pts.toX, pts.toY, 0)));
										upTarget.dispatchEvent(new MouseEvent("mouseup", makePointerOpts(pts.toX, pts.toY, 0)));
										handlePromotionDialog(board, root, promotion);

										// Strategy 3: Last-resort board.game.move fallback so it never misses a move
										setTimeout(() => {
											if (didPositionChange(board, root, fromNum, beforeFen)) return;
											tryGameMoveApi(board, from, to, promotion);
										}, 120);
									}, 35);
								}, 30);
							}, 120);
						});
					}, clickGap);
				});
				return;
			}

			tryGameMoveApi(board, from, to, promotion);
		} catch {}
	});
})();
