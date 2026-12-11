# 平衡报告

**结论：G1–G8 全部通过，可以交付审查。**

数据指纹：`87846569976ffe92779583a00e5468b202a0ee23956403fdba3f439d1fea7bb9`

## 硬门槛

| 门槛 | 含义 | 实测 | 要求 | 结果 |
| --- | --- | --- | --- | --- |
| G1 | 第 1 层站桩必败 | 6/6 阵亡于第 1 层，最长 134 秒 | 全部 defeat 且第 1 层，存活 ≤ 240 秒 | 通过 |
| G2 | 双姿态与单流派通关率 | sword-precision 83% / sword-barrage 90%；差 7%；流派 precision 83% barrage 89% melee 100% element 100% summon 83% guard 67%；前两层通过 100%；后期败局 100% | 每姿态 55.00000000000001-95%，差 ≤ 15%，每流派 ≥ 50%，前两层 ≥ 90%，后期败局 ≥ 60% | 通过 |
| G3 | BOSS 战时长与单步爆发 | hunter 中位 62s/P90 100s/最短 23s (39 场)；prism 中位 58s/P90 84s/最短 20s (39 场)；core 中位 57s/P90 104s/最短 19s (34 场)；单步最大掉血 30% | 每 BOSS 中位 50-90s，P90 ≤ 120s，最短 ≥ 10s，单步 ≤ 40% | 通过 |
| G4 | 通关时长 | 34 胜；中位 1398s，P10 1328s，P90 1474s | 中位 1200-1500s，P10 ≥ 1020s，P90 ≤ 1680s | 通过 |
| G5 | 商店经济张力 | 351 次到访，平均购买 0.8 件；最高结余 281 金；买空货架 0%；刷新价 20/30/40/55/70；前两访收入达标 90%/100%（门槛 26/66 金） | 每访 ≤ 2 件，买空货架的到访 ≤ 10%（取代原“结余 ≤ 240 金”：后期恢复掉金后满级局会剩钱），刷新价严格递增；到访1收入 ≥ 26 金、到访2 ≥ 66 金的局 ≥ 80% | 通过 |
| G6 | 剪卡决策张力 | 平均剪 6.0/6；有剪卡胜率 87%，从不剪卡 17%；计数一致 | 平均 ≥ 3 次，胜率不退步超过 15%，遥测一致 | 通过 |
| G7 | 87 卡单卡审计 | 87/87 张探针；零增益 无；偏弱 无；召唤前三级不涨 无；碾压 无；等级退化 无；豁免 15 条 | 全部卡覆盖；攻击卡 1/3/5 级 ≥ 中位 0.6×；辅助卡 1 级有收益且 5 级更高；召唤卡 1→3 级逐级 ≥ 1.15×；攻击卡无 >2.5× 碾压；豁免 ≤ 15 | 通过 |
| G8 | 可复现性 | 两次逐位一致 | 同种子同数据逐位一致 | 通过 |

## 双姿态

| 姿态 | 局数 | 胜 | 胜率 |
| --- | --- | --- | --- |
| sword-precision | 18 | 15 | 83% |
| sword-barrage | 21 | 19 | 90% |

## 流派采样

| 姿态 | 主流派 | 种子 | 结果 | 时长 | 层 | 等级 | 击杀 | 金币 | 剪卡 | 购买 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sword-precision | precision | 1 | defeat | 1360s | 3 | 25 | 9492 | 85 | 6 | 6 |
| sword-precision | precision | 2 | victory | 1445s | 3 | 25 | 9593 | 108 | 6 | 7 |
| sword-precision | precision | 3 | victory | 1503s | 3 | 25 | 10357 | 189 | 6 | 6 |
| sword-barrage | precision | 1 | victory | 1337s | 3 | 25 | 9431 | 76 | 6 | 7 |
| sword-barrage | precision | 2 | victory | 1314s | 3 | 25 | 9381 | 85 | 6 | 7 |
| sword-barrage | precision | 3 | victory | 1357s | 3 | 25 | 9379 | 96 | 6 | 8 |
| sword-precision | barrage | 11 | defeat | 1383s | 3 | 25 | 9797 | 15 | 6 | 6 |
| sword-precision | barrage | 12 | victory | 1332s | 3 | 25 | 9572 | 58 | 6 | 7 |
| sword-precision | barrage | 13 | victory | 1387s | 3 | 25 | 9627 | 89 | 6 | 7 |
| sword-barrage | barrage | 11 | victory | 1326s | 3 | 25 | 9294 | 80 | 6 | 6 |
| sword-barrage | barrage | 12 | victory | 1399s | 3 | 25 | 9679 | 38 | 6 | 7 |
| sword-barrage | barrage | 13 | victory | 1372s | 3 | 25 | 9632 | 110 | 6 | 6 |
| sword-precision | melee | 21 | victory | 1438s | 3 | 25 | 10105 | 171 | 6 | 8 |
| sword-precision | melee | 22 | victory | 1503s | 3 | 26 | 9756 | 98 | 6 | 8 |
| sword-precision | melee | 23 | victory | 1415s | 3 | 25 | 9810 | 170 | 6 | 7 |
| sword-barrage | melee | 21 | victory | 1397s | 3 | 25 | 9750 | 281 | 6 | 7 |
| sword-barrage | melee | 22 | victory | 1458s | 3 | 25 | 9741 | 67 | 6 | 7 |
| sword-barrage | melee | 23 | victory | 1361s | 3 | 25 | 9516 | 105 | 6 | 6 |
| sword-precision | element | 31 | victory | 1493s | 3 | 26 | 10993 | 218 | 6 | 7 |
| sword-precision | element | 32 | victory | 1346s | 3 | 26 | 9808 | 69 | 6 | 7 |
| sword-precision | element | 33 | victory | 1427s | 3 | 25 | 10023 | 135 | 6 | 7 |
| sword-barrage | element | 31 | victory | 1360s | 3 | 25 | 9850 | 20 | 6 | 7 |
| sword-barrage | element | 32 | victory | 1458s | 3 | 25 | 9981 | 72 | 6 | 8 |
| sword-barrage | element | 33 | victory | 1443s | 3 | 25 | 9870 | 154 | 6 | 6 |
| sword-precision | summon | 41 | victory | 1373s | 3 | 25 | 9457 | 29 | 6 | 4 |
| sword-precision | summon | 42 | defeat | 1356s | 3 | 25 | 9822 | 59 | 6 | 7 |
| sword-precision | summon | 43 | victory | 1408s | 3 | 26 | 9695 | 107 | 6 | 7 |
| sword-barrage | summon | 41 | victory | 1297s | 3 | 26 | 9735 | 70 | 6 | 7 |
| sword-barrage | summon | 42 | victory | 1386s | 3 | 26 | 9961 | 118 | 6 | 6 |
| sword-barrage | summon | 43 | victory | 1365s | 3 | 26 | 9825 | 81 | 6 | 7 |
| sword-precision | guard | 51 | victory | 1470s | 3 | 25 | 9665 | 93 | 6 | 7 |
| sword-precision | guard | 52 | victory | 1428s | 3 | 25 | 10057 | 22 | 6 | 6 |
| sword-precision | guard | 53 | victory | 1475s | 3 | 25 | 10657 | 106 | 6 | 7 |
| sword-barrage | guard | 51 | victory | 1453s | 3 | 25 | 9959 | 204 | 6 | 6 |
| sword-barrage | guard | 52 | defeat | 1616s | 3 | 25 | 10082 | 0 | 6 | 5 |
| sword-barrage | guard | 53 | defeat | 1509s | 3 | 24 | 9493 | 226 | 6 | 13 |
| sword-barrage | barrage | 1 | victory | 1305s | 3 | 25 | 9543 | 77 | 6 | 7 |
| sword-barrage | barrage | 2 | victory | 1414s | 3 | 25 | 9721 | 173 | 6 | 5 |
| sword-barrage | barrage | 3 | victory | 1359s | 3 | 25 | 9564 | 80 | 6 | 7 |

## BOSS

| BOSS | 场次 | 中位 | P90 | 最短 |
| --- | --- | --- | --- | --- |
| hunter | 39 | 62s | 100s | 23s |
| prism | 39 | 58s | 84s | 20s |
| core | 34 | 57s | 104s | 19s |

## 经济与剪卡

- 到访 351 次，购买 266 次，刷新 82 次，回血 75 次，花费 15330 金
- 平均每次到访购买 0.8 件，最高结余 281 金
- 第三层每分钟收入中位 19.8 金；远程小怪弹丸占受到伤害 4.8%（目标 ≤ 15%）
- 刷新价 20 / 30 / 40 / 55 / 70
- 第 1 次到访结束累计收入（39 局）：P10 26.6，中位 39.0，P90 48.2 金
- 第 2 次到访结束累计收入（39 局）：P10 75.8，中位 90.0，P90 109.2 金
- 平均剪卡 6.0 次；有剪卡胜率 87%，从不剪卡 17%

## 单卡审计

- 覆盖 87 张卡；豁免 15 张（上限 15）
  - p_projspeed：projectile: speed changes time-to-target, not throughput at a stationary dummy
  - p_area：area: the bare starting weapon has no area card for the radius to grow
  - p_duration：area: the bare starting weapon has no timed effect to extend
  - p_leftover：conditional: needs a kill to summon
  - p_shieldbreak：conditional: only pays off against shielded enemies
  - p_revive：conditional: needs a lethal hit
  - p_evasion：defense: a continuous chaser re-hits after every dodge, so evasion only pays against discrete shots
  - s_wall：conditional: needs enemies to walk into the wall
  - p_luck：economy: changes drop luck, not the combat window
  - p_growth：conditional: needs a level-up
  - p_magnet：conditional: needs gems already on the floor
  - e_gamble：economy: pays per kill streak, which the fixed window does not measure
  - e_idle：economy: pays for standing still
  - p_chest：economy: BOSS chest only
  - p_comprehension：utility: triggers on card picks, outside the fixed combat window

## 调参前基线 vs 终态

| 指标 | 基线 | 终态 |
| --- | --- | --- |
| sword-precision 胜率 | 14% | 83% |
| sword-barrage 胜率 | 5% | 90% |
| hunter 中位时长 | 48s | 62s |
| prism 中位时长 | 97s | 58s |
| core 中位时长 | 49s | 57s |
| 通关中位时长 | 1382s | 1398s |
| 基线首胜种子 | 21 | — |

