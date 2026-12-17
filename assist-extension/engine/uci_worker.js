/*
 * UCI-compatible host for the Aurelia Self Engine.
 *
 * Loaded as a dedicated Web Worker by offscreen.js (offscreen document) and
 * imported by background.js as a service-worker fallback. Speaks the small
 * UCI subset used by content.js:
 *
 *   -> uci | isready | setoption name X value Y | position fen F | go [depth N] [movetime N] | stop
 *   <- id ... / option ... / uciok | readyok | info depth D multipv P score cp|mate N pv ... | bestmove M
 *
 * The engine itself is self_engine.js (a copy of site/js/engine.js). No
 * third-party engine binary or network evaluation is involved.
 */
(function () {
	"use strict";

	// Resolve self_engine.js relative to either engine/ (dedicated worker) or
	// the extension root (service-worker importScripts).
	if (!self.AureliaEngine) {
		const inEngineDir = typeof location !== "undefined" && /\/engine\/[^/]*$/.test(location.href || "");
		const candidates = inEngineDir ? ["self_engine.js"] : ["engine/self_engine.js", "self_engine.js"];
		for (let i = 0; i < candidates.length; i++) {
			try {
				importScripts(candidates[i]);
				if (self.AureliaEngine) break;
			} catch (err) {
				/* try the next path */
			}
		}
	}

	const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
	// Keep per-move latency predictable inside the browser extension.
	const MAX_DEPTH = 4;
	const MAX_MOVETIME_MS = 1600;
	const MIN_MOVETIME_MS = 60;
	const STYLE_NAMES = { human: "Human", natural: "Human", strong: "Strong", max: "Max" };
	const STYLE_PRESETS = {
		Human: { depth: 3, movetime: 900 },
		Strong: { depth: 4, movetime: 1200 },
		Max: { depth: 4, movetime: 1400 }
	};

	function clampInt(value, lo, hi, fallback) {
		const n = parseInt(value, 10);
		if (!Number.isFinite(n)) return fallback;
		return Math.max(lo, Math.min(hi, n));
	}

	function createHost(post) {
		const Engine = self.AureliaEngine;
		if (!Engine) throw new Error("Aurelia Self Engine failed to load");

		const opts = {
			fen: START_FEN,
			style: "Max",
			multiPv: 3,
			depth: 4,
			movetime: 1400,
			profile: null,
			forcedLoss: false
		};
		let token = 0;

		function emit(line) {
			try {
				post(String(line));
			} catch (err) {
				/* port closed */
			}
		}

		function parsePosition(rest) {
			const tokens = String(rest || "").trim().split(/\s+/).filter(Boolean);
			let fen = START_FEN;
			let idx = 0;
			if (tokens[0] === "startpos") {
				fen = START_FEN;
				idx = 1;
			} else if (tokens[0] === "fen") {
				const parts = tokens.slice(1, 7);
				if (parts.length === 6) {
					fen = parts.join(" ");
					idx = 7;
				} else {
					idx = tokens.length;
				}
			}
			if (tokens[idx] === "moves") {
				const moves = tokens.slice(idx + 1);
				if (moves.length) {
					try {
						const pos = new Engine.Position(fen);
						for (const uci of moves) {
							if (!pos.pushUci(uci)) break;
						}
						fen = pos.fen();
					} catch (err) {
						/* keep base fen */
					}
				}
			}
			return fen;
		}

		function setOption(name, value) {
			const key = String(name || "").trim().toLowerCase();
			const val = String(value || "").trim();
			if (key === "multipv") opts.multiPv = clampInt(val, 1, 5, opts.multiPv);
			else if (key === "style") opts.style = STYLE_NAMES[val.toLowerCase()] || opts.style;
			else if (key === "depth") opts.depth = clampInt(val, 1, MAX_DEPTH, opts.depth);
			else if (key === "movetime") opts.movetime = clampInt(val, MIN_MOVETIME_MS, MAX_MOVETIME_MS, opts.movetime);
			else if (key === "forcedloss") opts.forcedLoss = val === "true" || val === "1";
			else if (key === "skill level" || key === "skilllevel") {
				// Skill 20 asks for full-strength analysis lines; lower values nudge the
				// engine towards its human-calibrated policy. content.js applies its own
				// accuracy calibration on top of the MultiPV lines either way.
				const skill = clampInt(val, 0, 20, 20);
				if (skill <= 8) opts.style = "Human";
			}
		}

		function parseGo(rest) {
			const tokens = String(rest || "").trim().split(/\s+/).filter(Boolean);
			let depth = -1;
			let movetime = -1;
			for (let i = 0; i < tokens.length; i++) {
				const t = tokens[i];
				if (t === "depth") {
					depth = clampInt(tokens[++i], 1, MAX_DEPTH, -1);
				} else if (t === "movetime") {
					movetime = clampInt(tokens[++i], MIN_MOVETIME_MS, MAX_MOVETIME_MS, -1);
				} else if (t === "infinite" || t === "ponder") {
					depth = -1;
					movetime = -1;
				}
			}
			const preset = STYLE_PRESETS[opts.style] || STYLE_PRESETS.Max;
			const finalDepth = depth > 0 ? depth : Math.min(MAX_DEPTH, preset.depth || MAX_DEPTH);
			const finalTime = movetime > 0 ? movetime : Math.min(MAX_MOVETIME_MS, preset.movetime || 1200);
			return { depth: finalDepth, movetime: finalTime };
		}

		function runSearch(rest) {
			const myToken = ++token;
			const go = parseGo(rest);
			let result = null;
			try {
				result = Engine.chooseMove(opts.fen, {
					style: opts.style,
					profile: opts.profile || undefined,
					maxDepth: go.depth,
					movetimeMs: go.movetime,
					multiPv: opts.multiPv,
					forcedLoss: opts.forcedLoss,
					useBook: false
				});
			} catch (err) {
				result = null;
			}
			if (myToken !== token) return;
			if (!result || !result.move) {
				emit("bestmove (none)");
				return;
			}
			const depth = Number(result.depth) || go.depth;
			const nodes = Number(result.nodes) || 0;
			const elapsed = Number(result.elapsedMs) || 0;
			const lines = Array.isArray(result.lines) ? result.lines : [];
			for (let i = 0; i < lines.length; i++) {
				const line = lines[i];
				if (!line || !Array.isArray(line.moves) || !line.moves.length) continue;
				const multipv = i + 1;
				let score;
				if (line.mate !== null && line.mate !== undefined) {
					score = `score mate ${line.mate}`;
				} else {
					const cp = Number.isFinite(Number(line.cp)) ? Math.round(Number(line.cp)) : 0;
					score = `score cp ${cp}`;
				}
				emit(
					`info depth ${depth} seldepth ${depth} multipv ${multipv} ${score} nodes ${nodes} time ${elapsed} pv ${line.moves.join(" ")}`
				);
			}
			emit(`bestmove ${result.move}`);
		}

		function handleMessage(raw) {
			const line = String(raw || "").trim();
			if (!line) return;
			const space = line.indexOf(" ");
			const cmd = (space === -1 ? line : line.slice(0, space)).toLowerCase();
			const rest = space === -1 ? "" : line.slice(space + 1).trim();

			if (cmd === "uci") {
				emit(`id name ${Engine.ENGINE_NAME} ${Engine.VERSION}`);
				emit("id author Universal Board Assist");
				emit("option name MultiPV type spin default 3 min 1 max 5");
				emit("option name Style type combo default Max var Human var Strong var Max");
				emit("option name ForcedLoss type check default false");
				emit("uciok");
				return;
			}
			if (cmd === "isready") {
				emit("readyok");
				return;
			}
			if (cmd === "setoption") {
				const m = /^name\s+(.+?)(?:\s+value\s+(.*))?$/i.exec(rest);
				if (m) setOption(m[1], m[2] === undefined ? "" : m[2]);
				return;
			}
			if (cmd === "position") {
				opts.fen = parsePosition(rest);
				return;
			}
			if (cmd === "go") {
				runSearch(rest);
				return;
			}
			if (cmd === "stop") {
				token += 1;
				return;
			}
			if (cmd === "ucinewgame") {
				token += 1;
				opts.fen = START_FEN;
				opts.forcedLoss = false;
				return;
			}
			if (cmd === "quit") {
				token += 1;
				return;
			}
		}

		return {
			handleMessage,
			getOptions() {
				return Object.assign({}, opts);
			}
		};
	}

	self.AureliaUci = { createHost };

	// Auto-bind only when this script is the dedicated Worker entry point.
	// DedicatedWorkerGlobalScope exists in workers; service workers expose
	// ServiceWorkerGlobalScope instead, so background.js uses AureliaUci directly.
	if (typeof DedicatedWorkerGlobalScope !== "undefined") {
		const host = createHost((line) => self.postMessage(line));
		self.onmessage = (evt) => {
			const data = evt && evt.data;
			host.handleMessage(typeof data === "string" ? data : data && data.line ? data.line : "");
		};
	}
})();
