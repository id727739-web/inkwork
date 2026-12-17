# Research provenance and boundaries

[Revelio-Trading / ai-trading-contest](https://github.com/Revelio-Trading/ai-trading-contest/tree/bdf40d952466ffe3e8c5e3dfae5415b045bd054f) cloned 2026-12-14 to research/external/revelio-trading. Copyright (c) 2026 Revelio-Trading, MIT. See the included LICENSE. Preserve the clean repository and the recovery bundle. The downloaded code was inspected statically and has no import path into execution. No external strategy was run against credentials.

The README, RESULTS, judge, markets.csv and all four sources were inspected. The judge exposes completed bars, fills market orders at a later opening bid plus spread for buys, includes gap-through stops and marks at 17:00 New York. Its file-specific spreads, currency conversions, interest and weekday financing differ from the KITT assumptions. QQQ is an ETF. DE40, US500 and JP225 are index simulations. XAUUSD is metal and the other inputs are FX. The published test was 2021-01-01 through 2026-11-27 after development on 2012–2020. Claude won on Calmar despite Gemini's larger reported gain. The price files are missing, so none of these numbers are a replication or a reason to promote a strategy.

| Independent module in strategies/contest.py | Reference rules and safety changes |
|---|---|
| grok | QQQ close above each of 50, 150 and 200 day averages earns a third. The original closes and reopens on slice changes. KITT returns an advisory target, subject to independent cash and weight limits. |
| gemini | US500 and JP225 close below 20% of range, reversed on gold above 80%. Midpoint or two-bar exit, 2.5 times 20-bar simple true range stop. Original 8.015% risk and 687% nominal cap checked before gap. KITT caps the advice at 25% with 1% risk and requires fresh fill validation. |
| claude | Tokyo settlement dates including preceding Friday. Original long 09:30–09:55, short through 10:30, weekday London EURUSD short 09:00–13:00. Prior 140 or 500 shadow results filter the trade after warmup. Inverse variability sizing, aggregate 2,260% limit, 0.5% or 1% stops. Only the long time filter survives. No FX execution. |
| chatgpt | Six M5 bars from 09:30 New York or 09:00 Berlin. Require 20 spreads, directional body at least half the range and relative width at least the previous 20-session median. First confirming close by minute 90, opposite edge stop, exit by 150. KITT rejects short, missing or future observations and caps target and risk. |

Use aware completed bars only, with the caller maintaining prior widths, shadow histories, expiry and exits. Long-only replacements are research signals. An ETF proxy requires its own data, session clock and broker approval. Never equate the ECB daily reference stream with open/high/low/close, ticks, or executable FX. The local simulation uses a separate synthetic instrument.

