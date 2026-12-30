# AI Factor Audit — Pass 2

Dataset: 50573 checkpoints (train 40588 / validation 9985), every 8 plies from ply 12, deterministic 80/20 split.
Baseline `cp` is the current assessPosition score (top-6 factors, no explicit material term).

## Score variants on validation

| variant | Brier | LogLoss | sign accuracy (decisive) |
|---|---|---|---|
| top6 base (stored factors) | 0.1491 | 0.6854 | 57.2% |
| weak factors halved | 0.1494 | 0.6860 | 57.5% |
| weak factors zeroed | 0.1498 | 0.6868 | 58.0% |
| strong factors up-weighted | 0.1490 | 0.6854 | 57.4% |
| weak down + strong up | 0.1493 | 0.6859 | 57.5% |
| old (top-6 factors, no material) | 0.1490 | 0.6853 | 57.1% |
| old + material | 0.1566 | 0.7044 | 55.0% |
| old + 0.8×material | 0.1546 | 0.6986 | 55.1% |
| material only | 0.1596 | 0.7101 | 51.8% |
| 0.75×old + material | 0.1569 | 0.7049 | 54.9% |
| 1.25×old + material | 0.1565 | 0.7046 | 55.1% |
| 2×old + material | 0.1575 | 0.7082 | 55.5% |

Decisive checkpoints in validation: 5952.

## Per-factor outcome separation (validation)

For each factor: mean White score when the factor favours White (cp>0) vs Black (cp<0). Large positive separation = factor points the right way.

| factor | n | outcome if cp>0 | outcome if cp<0 | separation | corr |
|---|---|---|---|---|---|
| seventhRank | 290 | 66.5% | 50.4% | 16.1pp | 0.18 |
| kingAttack | 529 | 67.3% | 51.7% | 15.6pp | 0.18 |
| mobility | 5433 | 62.8% | 51.0% | 11.8pp | 0.16 |
| passedPawns | 1822 | 61.5% | 52.1% | 9.4pp | 0.14 |
| outpost | 1379 | 62.7% | 53.8% | 8.9pp | 0.08 |
| openFileRook | 2646 | 58.5% | 54.9% | 3.7pp | 0.07 |
| kingShelter | 12595 | 59.0% | 57.3% | 1.7pp | 0.03 |
| badBishop | 876 | 58.0% | 59.6% | -1.6pp | -0.04 |
| bishopPair | 11090 | 57.1% | 56.0% | 1.2pp | 0.01 |
| backwardPawns | 14383 | 58.2% | 57.3% | 0.9pp | 0.01 |
| pawnIslands | 7335 | 58.4% | 57.6% | 0.8pp | 0.03 |

## Reading

- If `old + material` dominates, the shipped score gains an explicit material factor and the sum uses all merged factors.
- Factors with near-zero or negative separation are candidates for down-weighting in Pass 2 hardening.
