# AI Pass-2 Experiments

## Honest calibration (buckets refit on train split only)

Validation checkpoints: 4461; train checkpoints: 18127.

| predictor | Brier |
|---|---|
| raw heuristic (logistic cp/400) | 0.1492 |
| shipped catalog buckets (trained on all games) | 0.1436 |
| buckets refit on train split only | 0.1436 |

Reading: if the refit is close to the shipped buckets, calibration generalizes and is not leakage-driven.

## Book scoreRate on validation

- Covered positions (train book, total>=2): 22413
- Actual move is top-1 by count: 67.6%
- Actual move is top-1 by scoreRate: 33.8%
- Played move in top-5: 95.1%
- Mean catalog scoreRate of played top-5 moves: 0.503 vs actual mover outcome 0.503 (n=21322)

Reading: count-based top-1 is the stronger book signal; scoreRate is shown in the UI as context, not as a recommendation engine.
