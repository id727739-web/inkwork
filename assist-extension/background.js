/*
 * Service worker for the Board Assist browser extension.
 *
 * Responsibilities:
 *   - keep the screen awake while a tab is actively using the assistant;
 *   - create the offscreen document that hosts the Aurelia Self Engine worker;
 *   - provide a service-worker fallback host ("aurelia-bg" port) around the same
 *     self engine in case chrome.offscreen is unavailable.
 *
 * No external engine binaries or remote evaluation endpoints are used.
 */
importScripts("engine/uci_worker.js");

let creatingOffscreen = null;

async function ensureOffscreen() {
	if (!chrome.offscreen) {
		return { ok: false, error: "chrome.offscreen API unavailable" };
	}
	try {
		if (typeof chrome.offscreen.hasDocument === "function") {
			const has = await chrome.offscreen.hasDocument();
			if (has) return { ok: true };
		}
	} catch {}

	if (creatingOffscreen) {
		try {
			await creatingOffscreen;
			return { ok: true };
		} catch (err) {
			return { ok: false, error: String(err) };
		}
	}

	creatingOffscreen = chrome.offscreen.createDocument({
		url: "offscreen.html",
		reasons: ["WORKERS"],
		justification: "Run the built-in Aurelia Self Engine chess engine in a dedicated Web Worker"
	});

	try {
		await creatingOffscreen;
		return { ok: true };
	} catch (err) {
		const msg = String(err || "");
		if (msg.includes("Only a single offscreen")) {
			return { ok: true };
		}
		return { ok: false, error: msg };
	} finally {
		creatingOffscreen = null;
	}
}

const awakeTabIds = new Set();

function syncKeepAwake() {
	if (!chrome.power) return;
	try {
		if (awakeTabIds.size > 0) {
			chrome.power.requestKeepAwake("display");
		} else {
			chrome.power.releaseKeepAwake();
		}
	} catch {}
}

if (chrome.tabs && chrome.tabs.onRemoved) {
	chrome.tabs.onRemoved.addListener((tabId) => {
		if (awakeTabIds.delete(tabId)) {
			syncKeepAwake();
		}
	});
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
	if (!msg) return;

	if (msg.id === "keepAwake") {
		const key = sender?.tab?.id ?? "global";
		if (msg.active) awakeTabIds.add(key);
		else awakeTabIds.delete(key);
		syncKeepAwake();
		sendResponse({ ok: true, active: awakeTabIds.size > 0 });
		return;
	}

	if (msg.id === "ensureOffscreen") {
		ensureOffscreen().then(sendResponse);
		return true;
	}
});

// ---------- Service-worker fallback engine host (port "aurelia-bg") ----------

let bgPort = null;
let bgHost = null;
let bgReady = false;
let bgReadyPending = 0;
let bgActiveSearchId = null;
let bgPendingSearch = null;

function bgPost(line) {
	if (line === "uciok") {
		bgReady = true;
		if (bgPendingSearch) {
			const s = bgPendingSearch;
			bgPendingSearch = null;
			launchBgSearch(s);
		}
		return;
	}
	if (line === "readyok") {
		bgReadyPending = Math.max(0, bgReadyPending - 1);
		if (bgReadyPending === 0 && bgPendingSearch) {
			const s = bgPendingSearch;
			bgPendingSearch = null;
			launchBgSearch(s);
		}
		return;
	}
	if (bgPort && bgActiveSearchId !== null && (line.startsWith("info ") || line.startsWith("bestmove "))) {
		try {
			bgPort.postMessage({ type: "uci", searchId: bgActiveSearchId, line });
		} catch {}
	}
}

function ensureBgHost() {
	if (bgHost) return bgHost;
	if (!self.AureliaUci || typeof self.AureliaUci.createHost !== "function") {
		throw new Error("Aurelia Self Engine host unavailable in service worker");
	}
	bgHost = self.AureliaUci.createHost(bgPost);
	bgHost.handleMessage("uci");
	return bgHost;
}

function launchBgSearch(s) {
	const host = ensureBgHost();
	bgActiveSearchId = s.searchId;
	try {
		host.handleMessage(`setoption name MultiPV value ${s.multiPv}`);
		host.handleMessage(`setoption name Skill Level value ${s.skillLevel}`);
		host.handleMessage(`position fen ${s.fen}`);
		const parts = [];
		if (s.depth && s.depth > 0) parts.push(`depth ${s.depth}`);
		if (s.movetime && s.movetime > 0) parts.push(`movetime ${s.movetime}`);
		host.handleMessage(parts.length ? `go ${parts.join(" ")}` : "go infinite");
	} finally {
		bgActiveSearchId = null;
	}
}

chrome.runtime.onConnect.addListener((port) => {
	if (port.name !== "aurelia-bg") return;
	bgPort = port;
	port.onMessage.addListener((msg) => {
		if (!msg || !msg.cmd) return;
		if (msg.cmd === "start") {
			try {
				ensureBgHost();
			} catch (err) {
				try {
					port.postMessage({ type: "error", searchId: msg.searchId, error: String(err) });
				} catch {}
				return;
			}
			const search = {
				fen: msg.fen,
				multiPv: msg.multiPv || 1,
				skillLevel: typeof msg.skillLevel === "number" ? msg.skillLevel : 20,
				depth: typeof msg.depth === "number" ? msg.depth : -1,
				movetime: typeof msg.movetime === "number" ? msg.movetime : -1,
				searchId: msg.searchId
			};
			if (!bgReady) {
				bgPendingSearch = search;
				return;
			}
			bgActiveSearchId = null;
			bgPendingSearch = search;
			bgReadyPending++;
			bgHost.handleMessage("stop");
			bgHost.handleMessage("isready");
		} else if (msg.cmd === "stop") {
			if (msg.searchId === undefined || msg.searchId === bgActiveSearchId || msg.searchId === bgPendingSearch?.searchId) {
				bgActiveSearchId = null;
				bgPendingSearch = null;
				if (bgHost && bgReady) bgHost.handleMessage("stop");
			}
		}
	});
	port.onDisconnect.addListener(() => {
		if (bgPort === port) {
			bgPort = null;
			bgActiveSearchId = null;
			bgPendingSearch = null;
			if (bgHost && bgReady) {
				try {
					bgHost.handleMessage("stop");
				} catch {}
			}
		}
	});
});
