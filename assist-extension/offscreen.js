/*
 * Offscreen document host for the Aurelia Self Engine worker.
 *
 * content.js talks to this document through a long-lived port named
 * "aurelia-offscreen". Each search is forwarded to engine/uci_worker.js as
 * UCI commands; worker output lines (info / bestmove) are relayed back with
 * the originating searchId.
 */
(() => {
	"use strict";

	const WORKER_SCRIPT = "engine/uci_worker.js";

	let worker = null;
	let workerReady = false;
	let readyPending = 0;
	let activePort = null;
	let activeSearchId = null;
	let pendingSearch = null;

	function postToPort(payload) {
		if (!activePort) return;
		try {
			activePort.postMessage(payload);
		} catch {}
	}

	function goCommand(search) {
		const parts = [];
		if (search.depth && search.depth > 0) parts.push(`depth ${search.depth}`);
		if (search.movetime && search.movetime > 0) parts.push(`movetime ${search.movetime}`);
		return parts.length ? `go ${parts.join(" ")}` : "go infinite";
	}

	function launchSearch(search) {
		if (!worker || !search) return;
		activeSearchId = search.searchId;
		const skill = typeof search.skillLevel === "number" ? search.skillLevel : 20;
		worker.postMessage(`setoption name MultiPV value ${search.multiPv}`);
		worker.postMessage(`setoption name Skill Level value ${skill}`);
		worker.postMessage(`position fen ${search.fen}`);
		worker.postMessage(goCommand(search));
	}

	function spawnWorker() {
		if (worker) {
			try {
				worker.terminate();
			} catch {}
			worker = null;
		}
		workerReady = false;
		readyPending = 0;
		activeSearchId = null;

		worker = new Worker(chrome.runtime.getURL(WORKER_SCRIPT));

		worker.onmessage = (evt) => {
			const line = typeof evt.data === "string" ? evt.data : String(evt.data || "");
			if (!line) return;

			if (line === "uciok") {
				workerReady = true;
				if (pendingSearch) {
					const s = pendingSearch;
					pendingSearch = null;
					launchSearch(s);
				}
				return;
			}

			if (line === "readyok") {
				readyPending = Math.max(0, readyPending - 1);
				if (readyPending === 0 && pendingSearch) {
					const s = pendingSearch;
					pendingSearch = null;
					launchSearch(s);
				}
				return;
			}

			if (activeSearchId !== null && (line.startsWith("info ") || line.startsWith("bestmove "))) {
				postToPort({
					type: "uci",
					searchId: activeSearchId,
					line
				});
			}
		};

		worker.onerror = (err) => {
			console.error("[Offscreen Aurelia] Worker error:", err);
			postToPort({
				type: "error",
				searchId: activeSearchId,
				error: err?.message || "Worker error"
			});
		};

		worker.postMessage("uci");
	}

	chrome.runtime.onConnect.addListener((port) => {
		if (port.name !== "aurelia-offscreen") return;

		activePort = port;
		port.onMessage.addListener((msg) => {
			if (!msg || !msg.cmd) return;

			if (msg.cmd === "start") {
				const search = {
					fen: msg.fen,
					multiPv: msg.multiPv || 1,
					skillLevel: typeof msg.skillLevel === "number" ? msg.skillLevel : 20,
					depth: typeof msg.depth === "number" ? msg.depth : -1,
					movetime: typeof msg.movetime === "number" ? msg.movetime : -1,
					searchId: msg.searchId
				};

				if (!worker) {
					pendingSearch = search;
					spawnWorker();
					return;
				}

				if (!workerReady) {
					pendingSearch = search;
					return;
				}

				// Flush any in-flight search, then start the newest request once readyok arrives.
				activeSearchId = null;
				pendingSearch = search;
				readyPending++;
				worker.postMessage("stop");
				worker.postMessage("isready");
			} else if (msg.cmd === "stop") {
				if (msg.searchId === undefined || msg.searchId === activeSearchId || msg.searchId === pendingSearch?.searchId) {
					activeSearchId = null;
					pendingSearch = null;
					if (worker && workerReady) {
						worker.postMessage("stop");
					}
				}
			}
		});

		port.onDisconnect.addListener(() => {
			if (activePort === port) {
				activePort = null;
				activeSearchId = null;
				pendingSearch = null;
				if (worker && workerReady) {
					try {
						worker.postMessage("stop");
					} catch {}
				}
			}
		});
	});
})();
