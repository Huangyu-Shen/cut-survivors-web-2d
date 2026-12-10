# 平衡报告

**结论：G1–G8 全部通过，可以交付审查。**

数据指纹：`2c6b9dd4fb2fa04bf0462e23165f235b1a9f8f66ce3638a258160745b2a50e8d`

## 硬门槛

| 门槛 | 含义 | 实测 | 要求 | 结果 |
| --- | --- | --- | --- | --- |
| G1 | 第 1 层站桩必败 | 6/6 阵亡于第 1 层，最长 128 秒 | 全部 defeat 且第 1 层，存活 ≤ 240 秒 | 通过 |
| G2 | 双姿态与单流派通关率 | sword-precision 72% / sword-barrage 76%；差 4%；流派 precision 83% barrage 67% melee 67% element 67% summon 67% guard 100%；前两层通过 92%；后期败局 70% | 每姿态 55.00000000000001-95%，差 ≤ 15%，每流派 ≥ 50%，前两层 ≥ 90%，后期败局 ≥ 60% | 通过 |
| G3 | BOSS 战时长与单步爆发 | hunter 中位 53s/P90 89s/最短 14s (38 场)；prism 中位 56s/P90 82s/最短 23s (36 场)；core 中位 64s/P90 113s/最短 29s (29 场)；单步最大掉血 27% | 每 BOSS 中位 50-90s，P90 ≤ 120s，最短 ≥ 10s，单步 ≤ 40% | 通过 |
| G4 | 通关时长 | 29 胜；中位 1391s，P10 1325s，P90 1488s | 中位 1200-1500s，P10 ≥ 1020s，P90 ≤ 1680s | 通过 |
| G5 | 商店经济张力 | 336 次到访，平均购买 0.6 件；最高结余 217 金；刷新价 20/30/40/55/70；前两访收入达标 90%/92%（门槛 26/66 金） | 每访 ≤ 2 件，结余 ≤ 240 金，刷新价严格递增；到访1收入 ≥ 26 金、到访2 ≥ 66 金的局 ≥ 80%；6×新卡价 ≤ 240 金 | 通过 |
| G6 | 剪卡决策张力 | 平均剪 5.5/6；有剪卡胜率 74%，从不剪卡 17%；计数一致 | 平均 ≥ 3 次，胜率不退步超过 15%，遥测一致 | 通过 |
| G7 | 87 卡单卡审计 | 87/87 张探针；零增益 无；碾压 无；等级退化 无；豁免 17 条 | 全部卡覆盖；攻击与辅助卡无零增益/无 L5<L1；攻击卡无 >2.5× 碾压；豁免 ≤ 18 | 通过 |
| G8 | 可复现性 | 两次逐位一致 | 同种子同数据逐位一致 | 通过 |

## 双姿态

| 姿态 | 局数 | 胜 | 胜率 |
| --- | --- | --- | --- |
| sword-precision | 18 | 13 | 72% |
| sword-barrage | 21 | 16 | 76% |

## 流派采样

| 姿态 | 主流派 | 种子 | 结果 | 时长 | 层 | 等级 | 击杀 | 金币 | 剪卡 | 购买 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sword-precision | precision | 1 | victory | 1517s | 3 | 25 | 9922 | 38 | 6 | 3 |
| sword-precision | precision | 2 | victory | 1458s | 3 | 25 | 9774 | 154 | 5 | 4 |
| sword-precision | precision | 3 | victory | 1482s | 3 | 25 | 9925 | 72 | 6 | 2 |
| sword-barrage | precision | 1 | victory | 1286s | 3 | 25 | 9167 | 68 | 6 | 7 |
| sword-barrage | precision | 2 | defeat | 625s | 1 | 7 | 621 | 15 | 1 | 1 |
| sword-barrage | precision | 3 | victory | 1403s | 3 | 25 | 9749 | 94 | 6 | 4 |
| sword-precision | barrage | 11 | victory | 1358s | 3 | 25 | 9464 | 101 | 6 | 6 |
| sword-precision | barrage | 12 | victory | 1381s | 3 | 24 | 8817 | 84 | 6 | 4 |
| sword-precision | barrage | 13 | defeat | 1132s | 3 | 20 | 6199 | 10 | 6 | 5 |
| sword-barrage | barrage | 11 | victory | 1381s | 3 | 25 | 9777 | 80 | 5 | 3 |
| sword-barrage | barrage | 12 | defeat | 1443s | 3 | 24 | 9161 | 31 | 4 | 1 |
| sword-barrage | barrage | 13 | victory | 1433s | 3 | 25 | 9789 | 130 | 6 | 5 |
| sword-precision | melee | 21 | victory | 1341s | 3 | 26 | 9646 | 91 | 6 | 6 |
| sword-precision | melee | 22 | defeat | 1192s | 3 | 22 | 6174 | 68 | 6 | 2 |
| sword-precision | melee | 23 | defeat | 1474s | 3 | 26 | 9891 | 89 | 6 | 6 |
| sword-barrage | melee | 21 | victory | 1404s | 3 | 25 | 9364 | 155 | 6 | 7 |
| sword-barrage | melee | 22 | victory | 1365s | 3 | 25 | 9332 | 89 | 6 | 6 |
| sword-barrage | melee | 23 | victory | 1428s | 3 | 25 | 9832 | 72 | 6 | 5 |
| sword-precision | element | 31 | defeat | 1373s | 3 | 25 | 9565 | 46 | 6 | 7 |
| sword-precision | element | 32 | defeat | 815s | 2 | 17 | 3143 | 7 | 5 | 2 |
| sword-precision | element | 33 | victory | 1368s | 3 | 25 | 9330 | 106 | 6 | 7 |
| sword-barrage | element | 31 | victory | 1414s | 3 | 25 | 9349 | 103 | 5 | 6 |
| sword-barrage | element | 32 | victory | 1510s | 3 | 27 | 9800 | 93 | 6 | 7 |
| sword-barrage | element | 33 | victory | 1343s | 3 | 25 | 9237 | 143 | 6 | 6 |
| sword-precision | summon | 41 | victory | 1344s | 3 | 26 | 10962 | 85 | 6 | 4 |
| sword-precision | summon | 42 | victory | 1330s | 3 | 25 | 10443 | 85 | 6 | 7 |
| sword-precision | summon | 43 | victory | 1409s | 3 | 26 | 10018 | 128 | 6 | 7 |
| sword-barrage | summon | 41 | victory | 1374s | 3 | 26 | 9447 | 95 | 6 | 6 |
| sword-barrage | summon | 42 | defeat | 1032s | 2 | 18 | 3927 | 6 | 3 | 2 |
| sword-barrage | summon | 43 | defeat | 1339s | 3 | 20 | 6911 | 21 | 5 | 3 |
| sword-precision | guard | 51 | victory | 1305s | 3 | 24 | 8944 | 44 | 6 | 3 |
| sword-precision | guard | 52 | victory | 1378s | 3 | 25 | 9302 | 217 | 6 | 8 |
| sword-precision | guard | 53 | victory | 1407s | 3 | 25 | 10022 | 117 | 6 | 6 |
| sword-barrage | guard | 51 | victory | 1667s | 3 | 25 | 10269 | 53 | 6 | 3 |
| sword-barrage | guard | 52 | victory | 1399s | 3 | 24 | 9139 | 116 | 6 | 7 |
| sword-barrage | guard | 53 | victory | 1302s | 3 | 25 | 9319 | 70 | 6 | 6 |
| sword-barrage | barrage | 1 | defeat | 1149s | 3 | 20 | 5240 | 13 | 3 | 2 |
| sword-barrage | barrage | 2 | victory | 1391s | 3 | 25 | 9308 | 177 | 6 | 6 |
| sword-barrage | barrage | 3 | victory | 1414s | 3 | 24 | 9961 | 34 | 6 | 3 |

## BOSS

| BOSS | 场次 | 中位 | P90 | 最短 |
| --- | --- | --- | --- | --- |
| hunter | 38 | 53s | 89s | 14s |
| prism | 36 | 56s | 82s | 23s |
| core | 29 | 64s | 113s | 29s |

## 经济与剪卡

- 到访 336 次，购买 185 次，刷新 39 次，回血 142 次，花费 8730 金
- 平均每次到访购买 0.6 件，最高结余 217 金
- 刷新价 20 / 30 / 40 / 55 / 70
- 第 1 次到访结束累计收入（39 局）：P10 26.6，中位 37.0，P90 45.6 金
- 第 2 次到访结束累计收入（39 局）：P10 69.0，中位 85.0，P90 106.2 金
- 平均剪卡 5.5 次；有剪卡胜率 74%，从不剪卡 17%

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
| sword-precision 胜率 | 14% | 72% |
| sword-barrage 胜率 | 5% | 76% |
| hunter 中位时长 | 48s | 53s |
| prism 中位时长 | 97s | 56s |
| core 中位时长 | 49s | 64s |
| 通关中位时长 | 1382s | 1391s |
| 基线首胜种子 | 21 | — |

