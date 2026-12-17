# KITT Trading Tower

This Windows Desktop repository is the permanent authority for development. Keep existing work. Read PROGRESS.md, CHECKLIST.md, MASTER_PROMPT.md and all four ADDON_00N.md files before changing scope. spec/READING_COPY.md has the entire user-facing discussion including the six original requests, cost and design widgets. spec/ALL_MESSAGES.md preserves split responses too. spec/conversation.json is the public snapshot and spec/index.json pins prompt hashes and node IDs. Do not execute markup from the snapshot. Never silently narrow the scope or mark untested work complete. Preserve every source, including contradictory requirements. Use the later, more specific implementation where necessary and log the choice.

## Dubai extension

Read DUBAI.md for this local expansion. Keep all city code in the browser or offline authoring tools. The derived map in frontend/public/dubai is © OpenStreetMap contributors under ODbL 1.0. Preserve the LICENSE.txt, visible credits, local source data and exact pinned revision. The city is an approximation. 281,959 heights are inferred. Street residents are cosmetic and separate from the KITT employee tree. Run node tools/dubai/check.mjs after map changes and tools.city_test after public UI changes. Validate exterior, city tour, clock, mobile, tower rooms and the other original requirements independently.

## Invariants

* Offline simulation starts at USD 10. Only explicit authenticated Alpaca PAPER configuration can address https://paper-api.alpaca.markets. Never connect to a live account, bypass verification, expose a key, place a real trade, enable credit reloads or authorize new spending. No leverage, derivatives, shorts or strategy auto-promotion. Keep the independent risk engine authoritative. Fail closed on ambiguous order status. Preserve all critical decisions, unique trace IDs and the latched stop across restarts.
* A single advisory Gemini coordinator serves all personalities. Keep the USD 9 hard test allowance with USD 1 buffer, bounded inputs, persistent reservations and explicit price and model checks. ADD-ON 001 specifies five minutes, superseding the earlier 30-minute default. Never bill for cosmetics. Separate simulated behavior, observations, reported vendor results, actual measured results, proposals and verification. Never imply learning has changed provider weights. Only the exact 100 approved capability IDs may be used. No generic code tools or model access to credentials.
* Priority descends from market, risk, paper gateway and audit through health, advisory AI and news, learning, backups, presentation and finally cosmetics. No dependencies from financial code on graphics, website state or visual acknowledgment. Linux target is Ubuntu 24.04, 2 vCPU, 4 GB, 40 GB SSD, no GPU. Build, render and train locally. Keep services operational offline from Windows.
* Use ADD-ON 002 section 4 assignments for all 163 levels. Preserve original department access via shortcuts. Keep 57 lift representations, eight escalators, the 828 m Y plan and compact technical levels. Fictional offices and B1-A through B1-Y are KITT designs. Use ADD-ON 004's eight named executives, 200 managers, 2,500 total persistent identities. Only one fully active room and at most one lightweight preload by default. Keep other entities numerical. No proprietary game characters. Use licensed or original assets and retain high-resolution Blender sources here.
* Inspect tests and revision first. Validate normal use, a boundary, and a negative control. Check actual browser output and financial records separately. Append failures, tests, performance evidence and remaining issues. Keep release rollback. Use local Git commits. Never overwrite local changes, silently apply remote changes or synchronize credentials or active databases. Snapshot SQLite with its backup API. Archive queued versions by digest and review conflicts. No external publication.

## Current verified checkpoint

As of 15 December 2026 the local simulation, guarded integrations, training suite, private browser, tower, nine distinct core identities and Windows recovery have been exercised at the levels documented in PROGRESS.md. The current release revision is recorded in evidence/release-check.json. Further evidence-only commits can follow it. See reports/acceptance.json for open gates. Run .venv/Scripts/python -m tools.acceptance to cross-check the captured evidence. It does not replace fresh tests. Run tools.visual, tools.chambers and tools.floors sequentially on local simulation only. Do not run --control on any connected environment. Preserve the budget ledger and review pending broker state before a restart. No authorized server or provider access was configured. The Windows benchmark still exceeded 5% overhead for some workloads.

## Commands and ownership

Use PowerShell from this folder. START_KITT.ps1 launches local services. CONNECT_TRADER.ps1 uses SERVER_CONNECTION.json, strict SSH host-key checks and a non-root identity. If unconfigured, report offline and keep local work going. Do not guess a host. Follow deployment/README.md for installation, release and rollback. Read the actual server revision, health, paper statistics, worker events, errors, research and open proposals before editing. Always retrieve versioned remote changes after authorized edits.

| User wording | Entry point |
|---|---|
| Connect to my trader | ./CONNECT_TRADER.ps1 |
| Get the latest knowledge | ./SYNC_KNOWLEDGE.ps1 |
| Improve my trader | ./KITT.ps1 improve |
| Train all workers | ./KITT.ps1 train |
| Show me the best strategies | ./KITT.ps1 strategies |
| Update my tower | ./KITT.ps1 tower |
| Back up everything | ./KITT.ps1 backup |
| Install the latest addon | ./KITT.ps1 addon |

backend owns authenticated private presentation. trading_engine, market_data and risk_engine own deterministic processing. gemini_workers is advisory. research, strategies, backtesting, knowledge and training_results hold versioned experiments and evidence. office_assets and virtual_office generate assets. frontend contains React and Three.js. tools and deployment own QA, backup and recovery. Server changes belong in a versioned mirror first. Check README.md for actual implemented entry points and PROGRESS.md for verification status. Codex does not run when closed.

