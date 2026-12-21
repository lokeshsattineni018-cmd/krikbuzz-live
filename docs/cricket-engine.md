# Simulation rules

Two fictional XIs play two innings of up to 30 legal deliveries. India bats first and Australia chases one more than India's total. Ten wickets ends an innings. A chase can end on a wide or no-ball. An equal final total is a tie. The resulting score stays visible until the next normal tick, which starts the chase or the next cycle. The public ID and seq continue through both transitions.

The random outcome generator is a pure function of the seed, delivery sequence and weights. Default weights sum to 100. Change them in the simulator module or pass a distribution to choose in tests. The two API instances should share one seed.

| Outcome | Relative weight |
| --- | ---: |
| Dot | 26 |
| Single | 33 |
| Two | 11 |
| Three | 1 |
| Four | 13 |
| Six | 7 |
| Bowled | 5 |
| Wide | 2 |
| No-ball | 1 |
| No-ball and four | 1 |

Only bowled dismissals are simulated. An attempted bowled dismissal on a free hit becomes a dot. A wide preserves a pending free hit. A no-ball awards one extra in addition to bat runs and creates another free hit. The bowler is charged both. Only wides are excluded from the simulated batter balls faced count. The generator does not produce byes, run-outs or other dismissal types.

Odd completed bat runs swap ends. Completing an over swaps ends again when the innings continues. Each bowling side uses five different bowlers. After a wicket the next batter replaces the dismissed striker before any over-end swap.

Overs are displayed as complete groups of six followed by the remainder. At 15 legal balls that is 2.3 overs. At 32 runs, 32 × 6 ÷ 15 gives a current rate of 12.80. Before the first legal ball the displayed rate is zero. Required rate is null outside a chase or with no legal balls left. Delivery over and ball are one-based positions, so extras can share a position. Use seq as the delivery identity.
