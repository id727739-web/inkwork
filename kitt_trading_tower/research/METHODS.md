# Research notebook

[ECB data](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) © European Central Bank, Frankfurt. [Reuse conditions](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html). Stored USD and GBP per EUR, with JPY per USD calculated by dividing the yen reference rate by the dollar rate. Only EURUSD goes into this initial study. Returns, labels, scenarios and every statistic are KITT transformations. Rates are informational, unsuitable for transactions. No interpolation or invented OHLC. Coinbase data is excluded from learning and evaluation under its [market data terms](https://www.coinbase.com/legal/market_data).

Use tools/history.py to refresh. Record file hash and observation range. tools/train.py builds versions in training_results and maintains the current report. The initial EURUSD series was selected in advance for availability. It does not sample a historical equity universe. Avoid equity survivorship bias by requiring point-in-time listings and delistings before multi-stock studies. The historical screen is not Alpaca trading.

The hypotheses follow [time series momentum](https://fairmodel.econ.yale.edu/ec439/jpde.pdf), [relative-value pairs research](https://www.nber.org/papers/w7032), [predictive asset pricing](https://www.nber.org/papers/w25398) and the [contest audit](REVELIO.md). These motivate experiments, not replications. Strategy IDs are the rule names at version 1.0, with windows in backtesting/lab.py. Each chronological comparison starts at USD 10, flat. First 60% train, next 20% validate, final 20% evaluated. Boundaries may differ slightly for feature warmup. Once seen, a segment is no longer untouched. No automatic promotion.

| Hypothesis | Inputs and operation | Main failure case |
|---|---|---|
| trend, cross, momentum, slices | Close above 20-observation mean, mean of 5 above mean of 20, positive 19-interval change, or 50/150/200 slices | Sideways whipsaw, delayed entry |
| reversion, breakout | Below 20-point mean minus one population deviation, or above prior 19 highs of the reference series | Structural shift, premature exit |
| vol and regime | Limit trend exposure above 1% daily deviation. Switch to reversion in sideways windows. Shock above 1.2% deviation, rising or falling beyond ±2% over 20 intervals | Boundary sensitivity, few shock periods |
| ensemble | Equal votes of trend, crossover, momentum and reversion | Correlation and turnover erase diversification |
| logistic | Regularized probability of next positive move using 1, 5, 20, 60 observation log changes and 20-interval volatility. Fit normalization on train only | Weak signal, overlap and drift. Compare Brier to training prevalence |
| cash, hold | Flat or request full cash-only exposure with identical lag and frictions | Holding carries market risk. Cash earns no interest in this experiment |

Walk-forward uses expanding past blocks to select one window from 10/20/40 and evaluates each immediately following interval flat. The study also measures candidate correlations and conflicts, feature permutation on validation and a fixed-seed circular five-observation block bootstrap. These intervals do not establish significance. Cost model uses a half spread of 2 bp, fees of 2 bp and slippage of 3 bp per changed dollar with one observation lag and USD 1 minimum. Stress increases costs to 20 bp, lag to two and fill fraction to 60%. Mark remaining exposure at the last observation. Profit factor uses positive and negative exit returns, Sharpe assumes 252 observations/year and zero risk-free rate. Missing closed-trade statistics remain null.

Volume, spreads, gaps and opening ranges need real quote or bar data. Relative-value research needs synchronous series and borrow constraints. Sentiment requires timestamped, permitted releases with a frozen label policy. Keep these out of the ECB result. Record denied signals and failed variants. Require a new future evaluation period, sample-size review, regression and risk checks and human signoff for any change.

