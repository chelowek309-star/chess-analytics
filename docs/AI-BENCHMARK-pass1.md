# AI Benchmark — Pass 1 (audit)

Split: deterministic 80/20 by game hash. Train: 6757 games. Validation: 1667 games.
Knowledge in the app: 8424 games / 631293 plies (trained on the full catalog; book metrics below are rebuilt from the train split only, so they are honest held-out estimates).

## Opening book (held-out)

Threshold: position seen at least 2 times in train split (11101 positions).

| bucket | positions | coverage | top1 | top5 | top1 covered | top5 covered |
|---|---|---|---|---|---|---|
| 33202 | 67.5% | 45.6% | 64.2% | 67.6% | 95.1% |
| 10002 | 98.6% | 60.8% | 96.7% | 61.7% | 98.1% |
| 9997 | 77.9% | 56.4% | 73.5% | 72.3% | 94.3% |
| 13203 | 36.1% | 26.0% | 32.6% | 72.1% | 90.3% |

Threshold: at least 3 times (5698 positions).

| bucket | positions | coverage | top1 | top5 | top1 covered | top5 covered |
|---|---|---|---|---|---|---|
| 33202 | 63.1% | 42.7% | 60.8% | 67.7% | 96.3% |
| 10002 | 97.9% | 60.3% | 96.2% | 61.6% | 98.2% |
| 9997 | 73.3% | 53.3% | 70.0% | 72.8% | 95.5% |
| 13203 | 29.0% | 21.3% | 27.0% | 73.3% | 93.2% |

## Positional calibration (validation checkpoints)

- Checkpoints: 4461 (plies 16/32/48)
- Brier (raw heuristic cp/400 logistic): 0.1492
- Brier (catalog-calibrated expected score): 0.1439
- Log loss (raw): 0.6871
- Sign accuracy on decisive games: 56.5% (2590 decisive checkpoints)

Validation empirical White score by heuristic bucket:

| bucket cp | games | white score |
|---|---|---|
| -500 | 2 | 25.0% |
| -400 | 7 | 21.4% |
| -300 | 34 | 45.6% |
| -200 | 109 | 45.4% |
| -100 | 601 | 53.8% |
| 0 | 2578 | 57.3% |
| 100 | 952 | 61.0% |
| 200 | 112 | 71.9% |
| 300 | 42 | 79.8% |
| 400 | 18 | 75.0% |
| 500 | 4 | 62.5% |
| 600 | 1 | 50.0% |
| 900 | 1 | 50.0% |

## Player profiles

- Distinct validation players: 807
- With a catalog profile (≥4 games, variants merged): 554 (68.6%)
