# KITT Trading Tower

**Local development build · simulation by default · private access.** Open **START_KITT.bat** in this folder. It starts the separate engine, research and presentation processes and opens a short-lived sign-in link on this PC. Keep the supervisor running for local service. Close the browser whenever you wish. Reopen START_KITT.bat to renew access. Do not copy the sign-in link into chat, screenshots or logs.

This is an early working implementation of the [master prompt](MASTER_PROMPT.md) and [four add-ons](addons). [Progress](PROGRESS.md) describes the actual boundaries. [The checklist](CHECKLIST.md) preserves requirements and verification work. [The public conversation](spec/READING_COPY.md) and [archive notes](spec/SOURCE.md) identify missing source material.

## First use

* **Dubai** opens from Tower. See [the city guide](DUBAI.md) for all 18 views, a guided tour, map search, sun controls and walking and flying modes. Try Boulevard, Fountain walk and Palm Jumeirah. Press Escape to leave the full-screen tour.

* **Overview** shows a synthetic instrument, cash-only simulation, actual simulation orders and recent activity. KITT-SIM uses a deterministic synthetic sequence, one bar per second and an initial 120-bar warmup. The fake-money account now starts at **USD 15** for new ledgers; an existing USD 10 ledger receives a logged USD 5 capital allocation rather than a reset. The initial amount can still be configured before the first run with `KITT_INITIAL_USD`. Restarting preserves the ledger. Historical charts may cross downtime. No gains in this demonstration represent actual trading performance.
* **Accounts** is the CEO console. Choose **Fake money** to see the fake-money simulation balance, start or pause trading, stop it, and review orders. Start is an idempotent resume while running or paused; a stop latches, does not liquidate holdings and requires an explicit reset first. **Real money** is intentionally locked: KITT never connects to a live Alpaca account or places live orders.
* **Alpaca Paper fake money.** Run **CONNECT_ALPACA.bat** in this folder (or `.\CONNECT_ALPACA.ps1`) to save dedicated Alpaca Paper API keys locally. Input is hidden, passes only to the local git-ignored `.env`, and never enters the browser. Then restart KITT. KITT loads `.env`, starts the read-only Alpaca IEX real-time market-data WebSocket and the Alpaca Paper gateway, and the Fake money account shows the Alpaca Paper account equity, cash, buying power, positions and recent orders. The gateway trades only on `https://paper-api.alpaca.markets` when `KITT_ALLOW_PAPER=YES`; live keys and live endpoints are rejected. Alpaca paper fills are simulated against real-time quotes, not routed to an exchange. KITT's deterministic risk engine remains authoritative and sizes orders from the local **USD 15** risk allocation; Alpaca Paper keeps its own broker balance (default USD 100,000, configurable in the Alpaca dashboard). The local KITT-SIM ledger stays separate. Without paper configuration, Fake money stays on the local synthetic simulation and explains how to connect Alpaca Paper. The Accounts page shows configuration and freshness, never keys.
* **Market** expands the price view, volume and six-bar mean. Select any journal entry for a timed replay of recorded events. Step forward or change playback speed. An event records its source, trace and payload. The separate paper book is shown only when present. The synthetic and broker accounts never share balances.
* **Tower** lets you drag, zoom and select a level or search the Directory. Choose Fast travel or Ride lift. Trading is 112, Executive is 152 and Reactor is B1-D. Choose AI cores, then select an identity near Reset to change chambers. B1-E shows a model city with service signals. Staff and Map locate workstations. Adjust quality, clock, weather and interface sounds in Settings.
* **Navigation** uses WASD, drag to look, Shift to sprint, Ctrl to crouch, C to sit or stand, E or click to inspect and R to reset. Touch screens have a directional pad. The current level is built on demand. One adjacent JSON package can be prefetched. No background 3D service runs on Linux.
* **People** filters 2,500 fictional staff by name, ID, department, manager or level. Inspect a profile for its drill, manager chain and workstation. The Solace button opens local reports and a limited keyword-based chat. It does not use or require an LLM. A simulated staff gesture never represents a confirmed human action or successful AI call.
* **Research** separates historical studies, online synthetic evaluation, capability checks, provider forecasts and news. A study request writes a pending item in runtime/outbox. These records are for review. Approved heavy studies run locally through the train and improve commands. There is no unattended remote approval.
* **Risk** exposes the policy, proposal state and financial log. Pause prevents new approvals. Stop latches and does not liquidate holdings. Reset to paused, inspect open orders and explicitly resume. A pending broker order may already be in flight. Check cancellation with the broker directly. The optional paper gateway reconciles its own outstanding client ID. Use Services for load, latency of advisory requests, recent issues and activity.

## Windows commands

Run PowerShell here. Dependencies for this machine were installed in .venv and node_modules. A fresh copy requires Python 3.13 or uv. A production frontend is included. Install Node and run npm.cmd ci to rebuild it. Blender 5.2 is used only for source regeneration.

| Command | Effect |
|---|---|
| .\SETUP.ps1 | Install the locked Python packages, build a missing web bundle and run unit tests |
| .\SETUP.ps1 -QA | Also install the pinned Playwright client and browser |
| .\START_KITT.ps1 -NoBrowser | Run the private local services without opening a browser |
| .\START_KITT.ps1 -Stop | Stop only this project's local supervisor and its workers |
| .\KITT.ps1 test | Offline test suite in isolated databases |
| .\KITT.ps1 train | Rerun the chronological study, academy and 2,500 role drills |
| .\KITT.ps1 strategies | Rank by validation result with evaluation and stress columns |
| .\KITT.ps1 improve | Run regressions, historical study and 27 bounded shadow variations |
| .\KITT.ps1 tower | Rebuild deterministic staff, the floor registry and production site |
| .\KITT.ps1 backup | Encrypt committed Git history, SQLite snapshots and versioned queues |
| .\KITT.ps1 addon | Verify the existing specifications and rebuild the checklist, then show hashes. New instructions still require review |
| .\CONNECT_TRADER.ps1 or .\SYNC_KNOWLEDGE.ps1 | Read health and mirror pending revisions from a configured SSH target |
| .\KITT.ps1 release | Build a Linux package from the current commit without uploading |

Use .venv\Scripts\python.exe -m tools.visual with local services running for browser evidence. Run tools.chambers to verify the identity of every deep-core model and tools.floors for all destinations. These tests issue a new one-time link. The additional --control option in tools.visual is for an isolated, running simulation only. It changes the stop latch. Never use it on a broker-connected instance. The separate tools.bench harness uses a disposable state folder and an ephemeral local port.

## Recovery

Commit the reviewed source and assets first. The backup includes Git history and database snapshots, not uncommitted source, external secrets, virtual environments or credentials. The read-only external repository can be recreated with git clone research/revelio.bundle research/external/revelio-trading and verified against research/REVELIO.md. A Windows encrypted snapshot uses the current user's DPAPI-protected key at runtime/backup.dpapi unless a separate private KITT_BACKUP_KEYFILE is configured. A lost Windows profile or protected key can make backups unreadable. Keep protected recovery material separately. Never put it in Git or supply it to a model.

Use .venv\Scripts\python.exe -m deployment.backup verify PATH or restore PATH. Restore writes to a new recovery_snapshots folder for inspection. Clone the extracted source.bundle into a new directory, run setup, then check database integrity there before considering any state change. Never copy a live SQLite file, reset the spending ledger or replace the active database during recovery. The portable ZIP is a clean code and evidence snapshot. It deliberately omits live state, Git metadata, SSH details, API tokens, credentials and recovery keys.

## Optional integrations

The [server runbook](deployment/README.md) defines the staged Linux procedure, private access, application boundaries and rollback. No server alias is configured. The local simulation stops with the PC. An authorized VPS deployment is needed for independent 24-hour operation.

.env.example documents process variables. KITT loads only the local git-ignored `.env` if present, and existing process environment variables take precedence. Never commit `.env` or copy keys into chat, screenshots or logs.

* **CONNECT_ALPACA.bat / CONNECT_ALPACA.ps1** prompts for a dedicated Alpaca Paper key and secret (hidden input), rejects likely live `AK...` keys, validates the symbol, and writes `KITT_ALLOW_PAPER=YES`, `KITT_MARKET_DATA=alpaca`, the paper keys and the paper-only endpoint URLs to `.env`. Restart KITT afterwards. When `KITT_ALLOW_PAPER=YES` and both paper keys are present, the supervisor automatically starts the Alpaca IEX real-time feed and the Alpaca Paper gateway; `--paper` remains available for explicit process-environment runs. The gateway requires fresh quotes and 25 contiguous completed minute bars, uses a dedicated paper account and has not yet been exercised against a connected Alpaca account. Live endpoints, redirects and live keys are rejected, and no live order code exists.
* The Google SDK adapter requires the configured key, model, approved processing of market data, a current feed, KITT_ALLOW_PAID=YES and KITT_ALLOW_DATA_TO_GEMINI=YES. The checked price table allows gemini-3.1-flash-lite only. Model prices, eligibility, retirement and external billing need confirmation before enabling. The local ledger limits test reservations to USD 9 with a USD 1 buffer, USD 0.115 daily and USD 3 monthly. A timeout retains its reservation. A billing discrepancy blocks further approvals. Only a separate provider budget can constrain other clients. Never run two independent paid ledgers against the same allowance.
* KITT_NEWS=YES enables the fixed-source news poller. Verify applicable licenses before using any account data. See research/METHODS.md, research/REVELIO.md and reference_images/README.md for provenance. Browser dependencies and fonts are credited in office_assets/licenses/THIRD_PARTY.txt.

See AGENTS.md before modifying any component.
