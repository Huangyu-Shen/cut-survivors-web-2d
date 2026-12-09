# 平衡报告

**结论：G1–G8 全部通过，可以交付审查。**

数据指纹：`c38f1b13b2daa377caa442d1ab71c1e1d3fb7fdd5e730a7cbc47dd2f6c577b08`

## 硬门槛

| 门槛 | 含义 | 实测 | 要求 | 结果 |
| --- | --- | --- | --- | --- |
| G1 | 第 1 层站桩必败 | 6/6 阵亡于第 1 层，最长 128 秒 | 全部 defeat 且第 1 层，存活 ≤ 240 秒 | 通过 |
| G2 | 双姿态与单流派通关率 | sword-precision 89% / sword-barrage 86%；差 3%；流派 precision 100% barrage 89% melee 100% element 83% summon 67% guard 83%；前两层通过 100%；后期败局 100% | 每姿态 55.00000000000001-95%，差 ≤ 15%，每流派 ≥ 50%，前两层 ≥ 90%，后期败局 ≥ 60% | 通过 |
| G3 | BOSS 战时长与单步爆发 | hunter 中位 59s/P90 102s/最短 18s (39 场)；prism 中位 53s/P90 96s/最短 27s (39 场)；core 中位 61s/P90 113s/最短 28s (34 场)；单步最大掉血 29% | 每 BOSS 中位 50-90s，P90 ≤ 120s，最短 ≥ 10s，单步 ≤ 40% | 通过 |
| G4 | 通关时长 | 34 胜；中位 1388s，P10 1334s，P90 1551s | 中位 1200-1500s，P10 ≥ 1020s，P90 ≤ 1680s | 通过 |
| G5 | 商店经济张力 | 350 次到访，平均购买 0.4 件；最高结余 238 金；刷新价 20/30/40/55/70 | 每访 ≤ 2 件，结余 ≤ 240 金，刷新价严格递增 | 通过 |
| G6 | 剪卡决策张力 | 平均剪 5.5/6；有剪卡胜率 87%，从不剪卡 0%；计数一致 | 平均 ≥ 3 次，胜率不退步超过 15%，遥测一致 | 通过 |
| G7 | 87 卡单卡审计 | 87/87 张探针；零增益 无；碾压 无；等级退化 无；豁免 17 条 | 全部卡覆盖；攻击与辅助卡无零增益/无 L5<L1；攻击卡无 >2.5× 碾压；豁免 ≤ 18 | 通过 |
| G8 | 可复现性 | 两次逐位一致 | 同种子同数据逐位一致 | 通过 |

## 双姿态

| 姿态 | 局数 | 胜 | 胜率 |
| --- | --- | --- | --- |
| sword-precision | 18 | 16 | 89% |
| sword-barrage | 21 | 18 | 86% |

## 流派采样

| 姿态 | 主流派 | 种子 | 结果 | 时长 | 层 | 等级 | 击杀 | 金币 | 剪卡 | 购买 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sword-precision | precision | 1 | victory | 1571s | 3 | 26 | 11434 | 59 | 6 | 4 |
| sword-precision | precision | 2 | victory | 1372s | 3 | 25 | 9650 | 97 | 6 | 4 |
| sword-precision | precision | 3 | victory | 1366s | 3 | 25 | 9740 | 152 | 6 | 2 |
| sword-barrage | precision | 1 | victory | 1387s | 3 | 25 | 9257 | 45 | 4 | 3 |
| sword-barrage | precision | 2 | victory | 1542s | 3 | 24 | 9638 | 78 | 5 | 3 |
| sword-barrage | precision | 3 | victory | 1382s | 3 | 25 | 9549 | 187 | 4 | 5 |
| sword-precision | barrage | 11 | victory | 1446s | 3 | 22 | 7545 | 21 | 6 | 0 |
| sword-precision | barrage | 12 | victory | 1392s | 3 | 25 | 9437 | 185 | 4 | 5 |
| sword-precision | barrage | 13 | victory | 1570s | 3 | 24 | 9380 | 176 | 6 | 0 |
| sword-barrage | barrage | 11 | victory | 1353s | 3 | 25 | 9497 | 102 | 5 | 3 |
| sword-barrage | barrage | 12 | victory | 1391s | 3 | 25 | 9489 | 114 | 5 | 2 |
| sword-barrage | barrage | 13 | victory | 1555s | 3 | 26 | 12385 | 167 | 6 | 2 |
| sword-precision | melee | 21 | victory | 1531s | 3 | 25 | 9674 | 202 | 6 | 3 |
| sword-precision | melee | 22 | victory | 1566s | 3 | 25 | 10467 | 98 | 6 | 4 |
| sword-precision | melee | 23 | victory | 1346s | 3 | 25 | 9857 | 50 | 6 | 5 |
| sword-barrage | melee | 21 | victory | 1456s | 3 | 25 | 9327 | 63 | 6 | 3 |
| sword-barrage | melee | 22 | victory | 1392s | 3 | 25 | 9141 | 98 | 6 | 4 |
| sword-barrage | melee | 23 | victory | 1355s | 3 | 25 | 9343 | 114 | 6 | 3 |
| sword-precision | element | 31 | victory | 1389s | 3 | 25 | 9421 | 146 | 6 | 3 |
| sword-precision | element | 32 | victory | 1463s | 3 | 25 | 10043 | 147 | 6 | 4 |
| sword-precision | element | 33 | victory | 1381s | 3 | 25 | 9354 | 233 | 6 | 5 |
| sword-barrage | element | 31 | victory | 1428s | 3 | 25 | 9528 | 111 | 5 | 2 |
| sword-barrage | element | 32 | victory | 1440s | 3 | 25 | 9668 | 100 | 6 | 5 |
| sword-barrage | element | 33 | defeat | 1369s | 3 | 25 | 9712 | 168 | 6 | 2 |
| sword-precision | summon | 41 | victory | 1451s | 3 | 24 | 7822 | 115 | 6 | 5 |
| sword-precision | summon | 42 | victory | 1289s | 3 | 26 | 9535 | 90 | 6 | 6 |
| sword-precision | summon | 43 | defeat | 1253s | 3 | 23 | 7230 | 37 | 3 | 0 |
| sword-barrage | summon | 41 | victory | 1315s | 3 | 26 | 9395 | 200 | 6 | 8 |
| sword-barrage | summon | 42 | defeat | 1506s | 3 | 16 | 3596 | 2 | 2 | 0 |
| sword-barrage | summon | 43 | victory | 1446s | 3 | 25 | 9327 | 111 | 6 | 4 |
| sword-precision | guard | 51 | victory | 1383s | 3 | 25 | 9785 | 128 | 6 | 1 |
| sword-precision | guard | 52 | defeat | 1253s | 3 | 21 | 7800 | 20 | 6 | 0 |
| sword-precision | guard | 53 | victory | 1315s | 3 | 26 | 9101 | 238 | 6 | 8 |
| sword-barrage | guard | 51 | victory | 1346s | 3 | 24 | 9228 | 121 | 6 | 3 |
| sword-barrage | guard | 52 | victory | 1340s | 3 | 24 | 9076 | 88 | 6 | 4 |
| sword-barrage | guard | 53 | victory | 1332s | 3 | 25 | 9702 | 121 | 6 | 6 |
| sword-barrage | barrage | 1 | victory | 1341s | 3 | 25 | 9562 | 67 | 5 | 4 |
| sword-barrage | barrage | 2 | defeat | 1443s | 3 | 24 | 9824 | 93 | 4 | 0 |
| sword-barrage | barrage | 3 | victory | 1367s | 3 | 24 | 9452 | 50 | 5 | 1 |

## BOSS

| BOSS | 场次 | 中位 | P90 | 最短 |
| --- | --- | --- | --- | --- |
| hunter | 39 | 59s | 102s | 18s |
| prism | 39 | 53s | 96s | 27s |
| core | 34 | 61s | 113s | 28s |

## 经济与剪卡

- 到访 350 次，购买 126 次，刷新 22 次，回血 131 次，花费 5993 金
- 平均每次到访购买 0.4 件，最高结余 238 金
- 刷新价 20 / 30 / 40 / 55 / 70
- 平均剪卡 5.5 次；有剪卡胜率 87%，从不剪卡 0%

## 单卡审计

- 覆盖 87 张卡；豁免 17 张（上限 18）
  - p_projspeed：projectile: speed changes time-to-target, not throughput at a stationary dummy
  - p_area：area: the bare starting weapon has no area card for the radius to grow
  - p_duration：area: the bare starting weapon has no timed effect to extend
  - p_leftover：conditional: needs a kill to summon
  - p_shieldbreak：conditional: only pays off against shielded enemies
  - p_revive：conditional: needs a lethal hit
  - p_evasion：defense: a continuous chaser re-hits after every dodge, so evasion only pays against discrete shots
  - s_wall：conditional: needs enemies to walk into the wall
  - w_retaliate：trigger: only fires after the hero is hit
  - p_luck：economy: changes drop luck, not the combat window
  - p_growth：conditional: needs a level-up
  - p_magnet：conditional: needs gems already on the floor
  - e_gamble：economy: pays per kill streak, judged by the purse instead
  - e_idle：economy: pays for standing still
  - e_debtblade：conditional: scales with debt, not with the window
  - p_chest：economy: BOSS chest only
  - p_comprehension：utility: triggers on card picks, outside the fixed combat window

## 调参前基线 vs 终态

| 指标 | 基线 | 终态 |
| --- | --- | --- |
| sword-precision 胜率 | 14% | 89% |
| sword-barrage 胜率 | 5% | 86% |
| hunter 中位时长 | 48s | 59s |
| prism 中位时长 | 97s | 53s |
| core 中位时长 | 49s | 61s |
| 通关中位时长 | 1382s | 1388s |
| 基线首胜种子 | 21 | — |

