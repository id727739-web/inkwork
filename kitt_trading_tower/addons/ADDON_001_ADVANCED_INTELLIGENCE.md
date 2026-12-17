# KITT TRADING TOWER — ADD-ON 001
## Advanced Quantitative Intelligence, Continuous Learning and Virtual Headquarters

### 1. Integration with the original master prompt

This document extends the existing KITT Trading Tower master prompt.

Preserve all existing functionality, architecture, security systems, project files and previously implemented features.

Do not restart the project from scratch.

Inspect the existing Desktop project and server installation before making modifications.

Implement the following improvements as actual working software, not placeholder interfaces, simulated intelligence or unimplemented feature descriptions.

Maintain compatibility with a budget Linux VPS with 2 vCPU and 4 GB RAM.

The platform must remain operational 24/7 independently of my Windows PC.

All initial trading operations must remain paper trading.

### 2. Mandatory external strategy research

Inspect and clone the following public repository:

https://github.com/Revelio-Trading/ai-trading-contest

Store an unmodified reference copy in:

research/external/revelio-trading/

Record the original commit hash, license, author attribution and retrieval date.

Inspect every relevant file, including:

- strategies/claude.py
- strategies/grok.py
- strategies/gemini.py
- strategies/chatgpt.py
- judge.py
- data/markets.csv
- README.md
- RESULTS.md
- LICENSE

Understand every calculation, entry condition, exit condition, market assumption, position-sizing rule and risk-management mechanism.

Preserve the original implementations for comparison.

Do not blindly execute downloaded code. Audit it in an isolated environment before use.

Research the published results and identify their limitations.

The original price dataset is not included. Obtain legally accessible historical datasets and clearly identify differences from the original testing environment.

### 3. Strategy fusion laboratory

Build an advanced quantitative strategy development laboratory.

Implement all four contest strategies as independent, reproducible research modules.

Develop compatible variations for supported Alpaca instruments.

Do not assume that forex, CFD, gold or international-index strategies can be traded directly through Alpaca. Research appropriate supported instruments and independently validate any adaptation.

Create experiments involving:

- Original strategies.
- Unleveraged adaptations.
- Trend-following and mean-reversion combinations.
- Opening range breakouts with trend confirmation.
- Momentum strategies with volatility filters.
- Time-based strategies with economic-event filters.
- Multiple-timeframe confirmation.
- Dynamic strategy weighting.
- Market regime classification.
- Adaptive exit models.
- Transaction-cost-aware execution.
- Ensemble forecasting.
- Strategies that explicitly choose not to trade.

Do not combine strategies merely because they individually performed well historically.

Measure correlation, overlapping exposure, contradictory signals and whether combinations genuinely improve out-of-sample results.

Maintain separate research branches for experimental variants.

Every strategy must have a unique ID, version, original source, parameter configuration, documented assumptions and complete performance history.

### 4. Exactly 100 controlled trading capabilities

Create a formal capability registry containing exactly 100 approved capabilities.

The AI workers may reason freely, propose research and combine permitted capabilities, but their interaction with the trading system must be limited to this registry.

Enforce restrictions in backend code, not just in prompts.

Organize the capabilities as follows.

#### Department A — Market intelligence

01. Retrieve current asset prices.
02. Retrieve historical candles.
03. Analyze trading volume.
04. Analyze bid-ask spreads.
05. Measure realized volatility.
06. Identify support zones.
07. Identify resistance zones.
08. Detect price gaps.
09. Analyze market liquidity.
10. Classify overall market conditions.

#### Department B — Technical analysis

11. Calculate simple moving averages.
12. Calculate exponential moving averages.
13. Calculate RSI.
14. Calculate MACD.
15. Calculate Bollinger Bands.
16. Calculate average true range.
17. Calculate VWAP.
18. Calculate momentum.
19. Analyze relative strength.
20. Detect price and indicator divergence.

#### Department C — Trend strategies

21. Moving average crossover.
22. Three-moving-average trend strategy.
23. Long-term trend following.
24. Short-term momentum.
25. Multi-timeframe trend confirmation.
26. Trend pullback detection.
27. Relative momentum ranking.
28. Volatility-adjusted trend signals.
29. Trend exhaustion detection.
30. Trend reversal confirmation.

#### Department D — Mean reversion and breakouts

31. Mean reversion detection.
32. Oversold recovery analysis.
33. Overbought condition analysis.
34. Opening range breakout.
35. Range-bound market detection.
36. Support rebound analysis.
37. Resistance breakout analysis.
38. False breakout detection.
39. Volatility compression detection.
40. Volatility expansion analysis.

#### Department E — Economic and news intelligence

41. Retrieve permitted market news.
42. Deduplicate news articles.
43. Identify assets mentioned in news.
44. Classify news sentiment.
45. Evaluate source reliability.
46. Detect economic calendar events.
47. Analyze earnings announcements.
48. Analyze interest-rate announcements.
49. Detect conflicting news information.
50. Estimate news relevance and uncertainty.

#### Department F — Quantitative learning

51. Historical strategy backtesting.
52. Walk-forward validation.
53. Parameter sensitivity testing.
54. Monte Carlo robustness testing.
55. Market regime evaluation.
56. Strategy correlation analysis.
57. Feature importance analysis.
58. Forecast calibration.
59. Strategy ensemble evaluation.
60. Model performance comparison.

#### Department G — Risk management

61. Position exposure calculation.
62. Maximum drawdown monitoring.
63. Daily loss monitoring.
64. Volatility risk assessment.
65. Portfolio concentration detection.
66. Correlated exposure detection.
67. Slippage estimation.
68. Transaction-cost estimation.
69. Stale market data detection.
70. Emergency trading suspension.

#### Department H — Paper-trading operations

71. Propose simulated buy.
72. Propose simulated sell.
73. Propose closing a position.
74. Propose reducing exposure.
75. Propose a permitted stop-loss order.
76. Propose a permitted take-profit order.
77. Request cancellation of a simulated order.
78. Retrieve simulated positions.
79. Retrieve simulated order status.
80. Abstain from trading.

#### Department I — Portfolio intelligence

81. Calculate realized profit or loss.
82. Calculate unrealized profit or loss.
83. Calculate portfolio returns.
84. Calculate risk-adjusted returns.
85. Compare benchmark performance.
86. Analyze asset allocation.
87. Evaluate available buying power.
88. Calculate average trade performance.
89. Analyze losing-trade characteristics.
90. Analyze winning-trade characteristics.

#### Department J — Research and maintenance

91. Retrieve verified strategy knowledge.
92. Create a research hypothesis.
93. Propose a strategy modification.
94. Record experimental results.
95. Identify software anomalies.
96. Generate a performance report.
97. Compare prediction and actual outcome.
98. Request advanced AI review.
99. Export verified knowledge.
100. Request human review.

Implement typed schemas, permission requirements, input validation, unit tests and audit logs for every capability.

The AI cannot create an unauthorized capability or bypass risk restrictions.

Only the deterministic, authorized paper-order gateway may submit validated orders.

### 5. Continuous training and learning system

Build a persistent learning environment around all 100 capabilities.

Create:

knowledge/capabilities/
knowledge/training_examples/
knowledge/market_cases/
knowledge/mistakes/
knowledge/validated_findings/
knowledge/predictions/
knowledge/research_papers/
knowledge/strategy_mutations/

For every capability, generate and collect representative training scenarios, correct examples, failure cases and evaluation tests.

Use historical market replay to evaluate the workers on thousands of scenarios where sufficient legitimate historical data is available.

Include rising markets, falling markets, sideways markets, crashes, news shocks, low-liquidity periods and misleading signals.

Train appropriate local quantitative models and strategy-selection models where useful.

Clearly distinguish:

- Actual machine-learning model training.
- Historical strategy optimization.
- Retrieval-augmented knowledge.
- Gemini prompt improvements.
- Statistical evaluation.
- Fine-tuning, only where genuinely supported and separately authorized.

Do not falsely claim that sending information to Gemini changes Google's underlying model weights.

Gemini should improve through validated memory, better tools, retrieved examples and refined instructions.

Implement lightweight local models that learn from historical features and outcomes.

Possible approaches include gradient-boosted trees, logistic regression, calibrated classifiers and market regime models.

Compare them against simple mathematical baselines.

Avoid unnecessarily expensive deep-learning methods unless measurements justify them.

### 6. Advanced strategy evolution

Create a controlled strategy evolution system.

Allow the research laboratory to generate experimental variations of existing strategies.

Variation mechanisms may include changing indicator combinations, entry thresholds, exit conditions, timeframe selection, market regime filters and portfolio weighting.

Use bounded optimization and maintain realistic economic assumptions.

Prevent excessive parameter fitting.

Maintain separate chronological training, validation and untouched test datasets.

Once a test dataset has influenced strategy modifications, mark it as validation data and do not describe it as untouched.

Maintain a champion-and-challenger system.

The current approved strategy remains the champion.

New experimental strategies become challengers and compete using identical market data, realistic costs and identical risk constraints.

Evaluate them in shadow mode without affecting the active paper portfolio.

Do not promote a challenger solely because it generated more profit in a short period.

Require statistically meaningful performance evidence, risk checks, regression tests and explicit approval before changing the active strategy.

### 7. Multi-model Gemini intelligence

Implement interchangeable AI model providers.

Candidate models:

- gemini-2.5-flash-lite
- gemini-3.1-flash-lite
- gemini-3.5-flash-lite
- Other supported low-cost successors
- Optional local AI models

Check actual availability, current prices, account eligibility and shutdown dates.

Never silently switch to a more expensive model.

Use the cheapest validated model for routine tasks.

Use a stronger model when an unusual event, conflicting strategy signal, complex news report or uncertain research result justifies escalation.

Initial target allocation:

90% inexpensive AI analysis.

10% advanced AI analysis.

Use one shared AI coordinator rather than separate paid Gemini requests for every worker.

Multiple visual workers may consume the results of one structured AI request.

Use Python for indicator calculations and time-sensitive decisions.

Gemini should receive compact numerical features, relevant strategy information, recent evidence and a bounded knowledge context.

Never send the entire historical dataset to Gemini on every request.

### 8. Gemini model competition

Create a dedicated AI evaluation department.

Allow Gemini models to receive identical historical or contemporaneous market scenarios.

Record their predictions, confidence, rationale summaries, suggested capabilities and risk warnings before outcomes become known.

Compare:

- Prediction accuracy.
- Forecast calibration.
- Simulated net returns.
- Maximum drawdown.
- False-positive signals.
- Missed opportunities.
- Invalid tool calls.
- Response latency.
- Token consumption.
- Actual API cost.
- Performance improvement relative to a no-AI baseline.

Identify whether the more expensive model adds measurable value after accounting for its additional costs.

Use shadow predictions so model comparisons do not interfere with the active paper-trading engine.

### 9. Strict API economics

My initial Gemini budget is $10.

Reserve at least $1 for billing uncertainty.

Implement persistent spending accounting across every worker and service.

Default AI analysis interval: five minutes, configurable according to budget.

The market engine must continue processing data between Gemini requests.

Use event-based analysis when justified, but never exceed the configured total spending ceiling.

Use bounded output lengths, compact structured responses, deduplication and efficient retrieval.

Use discounted batch processing for non-time-sensitive experiments where supported.

Do not use the paid Gemini API merely to generate office conversations, animations or coffee-break behavior.

Use local templates, browser speech synthesis and actual system events for these features.

If the credit balance is exhausted, preserve the knowledge system and deterministic market monitoring while disabling new paid requests.

### 10. Permanent learning memory

Implement a structured knowledge database.

Every important knowledge record should contain:

- Unique ID.
- Source.
- Creation timestamp.
- Market conditions.
- Relevant capability IDs.
- Relevant strategy version.
- Prediction or hypothesis.
- Supporting evidence.
- Observed outcome.
- Verification status.
- Confidence and uncertainty.
- Superseded-record references.

Build a lightweight retrieval system using SQLite full-text search and optional efficient vector retrieval.

Retrieve only relevant verified knowledge.

Keep contradictory findings rather than silently deleting them.

Identify outdated information and distinguish reusable knowledge from temporary market observations.

The system must become more knowledgeable over time without automatically assuming every previous AI output is correct.

### 11. Burj Khalifa — high-quality architectural recreation

Replace the simplified skyscraper concept with a highly detailed virtual recreation inspired by the actual Burj Khalifa in Dubai.

Research reliable architectural sources, public plans, exterior photography, scale references and legally usable 3D assets.

Recreate the exterior as close to the real building as the available reference information allows.

Pay particular attention to:

- Overall height and proportions.
- Y-shaped floor plan.
- Three-wing architectural structure.
- Stepped setbacks.
- Tower taper.
- Upper spire.
- Glass facade.
- Window divisions.
- Structural details.
- Base podium.
- Surrounding Dubai-inspired environment.

Create the architectural model in Blender.

Export optimized GLB or glTF assets for browser rendering.

Use physically based materials, realistic reflections, convincing glass, baked lighting, ambient occlusion and detailed textures.

Include recognizable architectural details instead of using a generic rectangular tower.

Where real interior plans are unavailable, create clearly identified fictional luxury trading offices.

Do not claim fictional interiors are exact reproductions of the real building.

The resulting headquarters should feel like a premium architectural visualization combined with an interactive simulation game.

### 12. Fully accessible virtual skyscraper

Build a floor and elevator system covering the publicly documented architectural floor structure.

Implement selected floors as individually designed, high-detail environments.

Generate additional accessible floors using modular office layouts, unique furniture placement, department identities and procedural details.

Do not load the entire skyscraper interior simultaneously.

Stream floors and assets as the player approaches them.

Include:

- Luxury entrance lobby.
- Reception.
- Security desk.
- Elevators.
- Trading offices.
- Meeting rooms.
- Research laboratories.
- Server rooms.
- Coffee kitchens.
- Cafeterias.
- Break rooms.
- Executive offices.
- Observation areas.
- Conference rooms.
- Penthouse control center.

Assign every operational department its own floor identity.

Include day-night cycles, panoramic Dubai-inspired views, elevators with animated doors and realistic interior lighting.

### 13. Intelligent Gemini workers

Populate operational floors with individual animated Gemini-inspired AI workers.

Give every worker:

- Unique name.
- Department.
- Job title.
- Desk.
- Computer.
- Headset or microphone.
- Current task.
- Assigned capabilities.
- Performance history.
- Communication channels.
- Individual visual appearance.

Design high-quality miniature robotic or humanoid workers with smooth animations and recognizable AI-inspired visual identities.

Do not imply official Google affiliation.

Create an animation state machine supporting:

- Walking.
- Sitting down.
- Standing up.
- Typing.
- Using a mouse.
- Looking at screens.
- Reading charts.
- Talking through a headset.
- Listening to another worker.
- Confirming a message.
- Attending meetings.
- Drinking coffee.
- Walking to a coffee machine.
- Using elevators.
- Returning to a desk.
- Discussing a research result.
- Celebrating a completed test.
- Responding to an alert.

Use sensible procedural schedules for cosmetic activity.

Backend services must continue operating even when their corresponding virtual characters are on a coffee break.

Cosmetic behavior must never influence trading decisions.

### 14. Live interdepartment communication

Implement a structured internal event bus connecting the departments.

Example paper-trading workflow:

The market worker detects a potential signal.

The strategy worker evaluates the matching approved strategy.

The news worker attaches relevant verified information.

The forecasting worker adds a prediction when requested.

The risk engine validates or rejects the proposed order.

The order gateway submits the approved simulated order.

The monitoring worker confirms the resulting order status.

All communication must be timestamped and connected by a unique trace ID.

Use efficient backend communication instead of unnecessarily expensive conversational exchanges between multiple language models.

Render short, accurate communication summaries through headset animations, speech bubbles, monitor notifications and optional local speech synthesis.

When two workers communicate, show their corresponding departments and message acknowledgments.

Allow me to inspect the full event record.

The backend should complete work independently of animation playback.

Never delay a trading decision because a virtual character needs to walk, speak or finish an animation.

### 15. Cinematic trade visualization

Create a visual replay of every important simulated trade event.

When a valid signal occurs, show the corresponding worker checking charts, using the headset and communicating with risk management.

When the simulated order is approved, animate the trader interacting with their computer.

Show:

- Asset.
- Direction.
- Strategy name.
- Strategy version.
- Signal strength.
- Relevant market data.
- Proposed position size.
- Expected transaction cost.
- Risk evaluation.
- Forecast uncertainty.
- Order status.
- Actual simulated fill price.
- Timestamp.
- Relevant news.
- Approval or rejection explanation.

Provide an upcoming trade proposals panel.

Clearly differentiate:

- Research idea.
- Unvalidated signal.
- Pending proposal.
- Risk-approved paper order.
- Submitted paper order.
- Filled paper order.
- Rejected or canceled order.

Animations may visually replay completed backend actions, but they must not present a completed order as if it were still awaiting actual approval.

Allow me to watch trades at normal speed, accelerated speed or in detailed replay mode.

### 16. Interactive virtual computers

Every meaningful office workstation should be inspectable.

Allow me to walk up to a monitor and open its corresponding functional dashboard.

Market department computers show live charts.

Research department computers show strategy experiments.

Gemini department computers show recent analysis, confidence and token costs.

Risk department computers show exposure, rejected orders and risk thresholds.

Codex department computers show commits, deployments, synchronization status and test results.

Use real data instead of random decorative financial numbers.

Provide a global search function to locate workers, strategies, research documents and simulated trades.

### 17. First-person exploration

Implement smooth first-person controls.

Support:

- WASD movement.
- Mouse camera.
- Sprint.
- Collision detection.
- Interactive doors.
- Elevators.
- Floor selection.
- Touch controls.
- Worker interaction.
- Monitor interaction.
- Free exterior camera.
- Cinematic tower overview.
- Fast teleportation between departments.

Add optional ambient office audio, footsteps, elevator sounds, keyboards and headset communications.

Provide graphics settings for low, medium, high and ultra quality.

Use desktop and mobile performance presets.

Provide a lightweight conventional dashboard as an alternative to the 3D environment.

### 18. High-quality graphics without VPS overload

Use Three.js or React Three Fiber with optimized assets.

Implement:

- Mesh instancing.
- Level-of-detail models.
- Frustum culling.
- Floor streaming.
- Texture atlases.
- Compressed textures.
- Compressed glTF geometry.
- Baked lighting.
- Reusable furniture.
- Reusable animation skeletons.
- Animation throttling for distant characters.

All rendering must occur in my browser.

Perform Blender modeling and asset preparation on my Windows computer.

The VPS should only serve optimized files, authentication, dashboard data and compact worker events.

Do not run a continuously rendering 3D engine on the VPS.

Support hundreds of visual workers through instancing and level-of-detail systems without creating hundreds of separate language-model processes.

Measure actual performance on my hardware instead of making unsupported FPS claims.

### 19. Permanent Desktop and VPS synchronization

The original Windows Desktop folder remains the permanent master development workspace:

KITT_TRADING_TOWER/

Add:

addons/
server_mirror/
deployment_history/
training_results/
model_evaluations/
strategy_versions/
knowledge_exports/
research_archive/
office_assets/
sync_manifests/
recovery_snapshots/

Store this add-on as:

addons/ADDON_001_ADVANCED_INTELLIGENCE.md

Every authorized server-side source-code modification must have a corresponding versioned copy in my Desktop workspace.

When Codex modifies the server while connected from my PC, synchronize the corresponding changes back to my Desktop.

When my PC is offline, queue versioned changes, reports and manifests on the server for retrieval at the next connection.

Use Git commits, file hashes, incremental synchronization and explicit conflict detection.

Never overwrite uncommitted local work without preserving it.

Do not blindly synchronize deletions.

Separate source code, generated data, logs, database backups and secrets.

Do not synchronize active database files during writes.

Use consistent database snapshots and incremental exports instead.

Exclude credentials and sensitive tokens from normal backups.

Keep encrypted recovery snapshots where necessary.

### 20. Simple Codex commands

Update AGENTS.md so the following natural-language commands are documented and recognized when working inside the project:

"Connect to my trader"

Connect through authorized SSH, inspect service status, retrieve new events and synchronize verified changes.

"Get the latest knowledge"

Retrieve research findings, strategy results, predictions and new knowledge records.

"Improve my trader"

Inspect measured weaknesses, develop proposed improvements, test them in isolation and produce a change report.

"Train all workers"

Run capability evaluations, historical simulations and supported local training workflows.

"Show me the best strategies"

Present independently evaluated strategies, risk metrics, costs and limitations.

"Update my tower"

Build and test the virtual headquarters and deploy approved frontend assets.

"Back up everything"

Create a consistent recovery snapshot and retrieve permitted project files.

"Install the latest addon"

Identify the requested add-on, validate compatibility and apply it with version control.

Provide actual PowerShell scripts for the underlying operations.

### 21. Continuous automatic research

Implement persistent scheduled research workers on the VPS.

They should collect permitted news, evaluate market events, record completed predictions and generate daily research summaries.

Queue computationally expensive experiments for my local PC.

When my PC connects, allow it to retrieve pending jobs, execute approved backtests and return results.

The VPS must continue its primary responsibilities without depending on the local PC.

Do not download unlimited data.

Implement storage quotas, retention rules, compression and archival policies.

Track research sources and licenses.

New information should improve the knowledge database rather than randomly expanding unrelated files.

### 22. System priority management

Assign highest priority to market data processing, order reconciliation, emergency controls and deterministic risk management.

Assign medium priority to AI analysis and relevant news ingestion.

Assign low priority to backtesting, research exports, file synchronization, backup compression and administrative reports.

The 3D website must never slow down the trading engine.

Use bounded queues, asynchronous services, caching, resource limits and process isolation.

Pause optional workloads when memory pressure or CPU load becomes excessive.

Never sacrifice risk checks to improve execution speed.

### 23. Final verification

Before declaring this add-on complete, verify:

- All 100 capabilities exist and are tested.
- Unauthorized capabilities are rejected.
- All four GitHub strategies have been inspected.
- Original and adapted strategy versions are preserved.
- Historical evaluation prevents future-data leakage.
- Gemini models can be compared under identical conditions.
- The API spending limit works.
- Continuous learning records actual measured results.
- No AI-generated strategy is silently deployed.
- The paper-order gateway works safely.
- The tower exterior reflects researched architectural references.
- Office interiors are functional and explorable.
- Workers have smooth animations and unique roles.
- Worker communications reflect real events.
- Trade replay shows genuine simulated order records.
- The entire platform operates within VPS resource constraints.
- Desktop synchronization correctly handles disconnected periods.
- Server modifications can be recovered on my PC.
- Secrets remain protected.
- The original master prompt requirements remain intact.

Maintain an implementation checklist containing completed, partially completed, blocked and unimplemented features.

Do not present mockups as completed systems.

Build incrementally, preserve working functionality and continuously test.

My final objective is a sophisticated, affordable, continuously improving quantitative research and paper-trading platform with a premium interactive Burj Khalifa-inspired AI headquarters, permanent knowledge accumulation and reliable synchronization between my Windows Desktop, Codex and Linux VPS.