/* Web Worker host for the Aurelia Self Engine. */
/* global importScripts, AureliaEngine */
importScripts("engine.js");

let currentJob = 0;
let activeProfile = null;

function post(msg) {
  self.postMessage(msg);
}

self.onmessage = function (event) {
  const data = event.data || {};
  const jobId = data.jobId || 0;

  try {
    if (data.cmd === "profile") {
      activeProfile = data.profile || null;
      post({ type: "profile-ack", jobId });
      return;
    }

    if (data.cmd === "perft") {
      const nodes = AureliaEngine.perft(data.fen || AureliaEngine.START_FEN, data.depth || 1);
      post({ type: "perft", jobId, nodes });
      return;
    }

    if (data.cmd === "cancel") {
      currentJob = jobId;
      return;
    }

    if (data.cmd === "analyze") {
      const myJob = ++currentJob;
      const profile = data.profile || activeProfile || undefined;
      const onProgress = data.stream
        ? function (p) {
            if (myJob !== currentJob) return;
            post({ type: "progress", jobId, depth: p.depth, nodes: p.nodes, lines: p.lines });
          }
        : null;
      let result;
      if (data.choose) {
        result = AureliaEngine.chooseMove(data.fen, {
          style: data.style || "Human",
          profile,
          maxDepth: data.maxDepth || undefined,
          movetimeMs: data.movetimeMs || undefined,
          multiPv: data.multiPv || undefined,
          forcedLoss: !!data.forcedLoss,
          useBook: data.useBook !== false,
          onProgress
        });
      } else {
        result = AureliaEngine.analyze(data.fen, {
          style: data.style || "Strong",
          profile,
          maxDepth: data.maxDepth || undefined,
          movetimeMs: data.movetimeMs || undefined,
          multiPv: data.multiPv || 3
        });
      }
      post({ type: "result", jobId, choose: !!data.choose, result });
      return;
    }

    post({ type: "error", jobId, error: "Unknown command: " + String(data.cmd) });
  } catch (err) {
    post({ type: "error", jobId, error: String(err && err.stack ? err.stack : err) });
  }
};

post({ type: "ready", engine: AureliaEngine.ENGINE_NAME, version: AureliaEngine.VERSION });
