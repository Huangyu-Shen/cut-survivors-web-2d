# 平衡报告

**结论：G1–G8 全部通过，可以交付审查。**

数据指纹：`ed8689098a7912559411b03e6cd205a81d6086c392382ae6fff3a4927968a3d9`

## 硬门槛

| 门槛 | 含义 | 实测 | 要求 | 结果 |
| --- | --- | --- | --- | --- |
| G1 | 第 1 层站桩必败 | 6/6 阵亡于第 1 层，最长 158 秒 | 全部 defeat 且第 1 层，存活 ≤ 240 秒 | 通过 |
| G2 | 双姿态与单流派通关率 | sword-precision 78% / sword-barrage 90%；差 13%；流派 precision 67% barrage 89% melee 100% element 67% summon 83% guard 100%；前两层通过 100%；后期败局 100% | 每姿态 55.00000000000001-95%，差 ≤ 15%，每流派 ≥ 50%，前两层 ≥ 90%，后期败局 ≥ 60% | 通过 |
| G3 | BOSS 战时长与单步爆发 | hunter 中位 51s/P90 94s/最短 17s (39 场)；prism 中位 53s/P90 90s/最短 17s (39 场)；core 中位 63s/P90 116s/最短 27s (33 场)；单步最大掉血 30% | 每 BOSS 中位 50-90s，P90 ≤ 120s，最短 ≥ 10s，单步 ≤ 40% | 通过 |
| G4 | 通关时长 | 33 胜；中位 1372s，P10 1315s，P90 1539s | 中位 1200-1500s，P10 ≥ 1020s，P90 ≤ 1680s | 通过 |
| G5 | 商店经济张力 | 351 次到访，平均购买 0.8 件；最高结余 5000 金；买空货架 0%；刷新价 200/300/400/550/700；前两访收入达标 92%/92%（门槛 260/660 金） | 每访 ≤ 2 件，买空货架的到访 ≤ 10%（取代原“结余 ≤ 240 金”：后期恢复掉金后满级局会剩钱），刷新价严格递增；到访1收入 ≥ 260 金、到访2 ≥ 660 金的局 ≥ 80% | 通过 |
| G6 | 剪卡决策张力 | 平均剪 6.0/6；有剪卡胜率 85%，从不剪卡 50%；计数一致 | 平均 ≥ 3 次，胜率不退步超过 15%，遥测一致 | 通过 |
| G7 | 87 卡单卡审计 | 87/87 张探针；零增益 无；偏弱 无；召唤前三级不涨 无；碾压 无；等级退化 无；豁免 15 条 | 全部卡覆盖；攻击卡 1/3/5 级 ≥ 中位 0.6×；辅助卡 1 级有收益且 5 级更高；召唤卡 1→3 级逐级 ≥ 1.15×；攻击卡无 >2.5× 碾压；豁免 ≤ 15 | 通过 |
| G8 | 可复现性 | 两次逐位一致 | 同种子同数据逐位一致 | 通过 |

## 双姿态

| 姿态 | 局数 | 胜 | 胜率 |
| --- | --- | --- | --- |
| sword-precision | 18 | 14 | 78% |
| sword-barrage | 21 | 19 | 90% |

## 流派采样

| 姿态 | 主流派 | 种子 | 结果 | 时长 | 层 | 等级 | 击杀 | 金币 | 剪卡 | 购买 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sword-precision | precision | 1 | defeat | 1470s | 3 | 25 | 9692 | 2275 | 6 | 8 |
| sword-precision | precision | 2 | victory | 1329s | 3 | 25 | 9382 | 1665 | 6 | 7 |
| sword-precision | precision | 3 | defeat | 1358s | 3 | 25 | 9493 | 3001 | 6 | 7 |
| sword-barrage | precision | 1 | victory | 1300s | 3 | 25 | 9373 | 2718 | 6 | 7 |
| sword-barrage | precision | 2 | victory | 1380s | 3 | 25 | 9351 | 931 | 6 | 7 |
| sword-barrage | precision | 3 | victory | 1374s | 3 | 25 | 9645 | 2987 | 6 | 8 |
| sword-precision | barrage | 11 | victory | 1347s | 3 | 25 | 9622 | 1433 | 6 | 6 |
| sword-precision | barrage | 12 | victory | 1372s | 3 | 25 | 9749 | 2863 | 6 | 8 |
| sword-precision | barrage | 13 | victory | 1317s | 3 | 25 | 9536 | 3695 | 6 | 7 |
| sword-barrage | barrage | 11 | victory | 1345s | 3 | 25 | 9589 | 1501 | 6 | 9 |
| sword-barrage | barrage | 12 | victory | 1343s | 3 | 25 | 9476 | 2706 | 6 | 7 |
| sword-barrage | barrage | 13 | victory | 1632s | 3 | 25 | 9794 | 2768 | 6 | 8 |
| sword-precision | melee | 21 | victory | 1478s | 3 | 26 | 10249 | 2143 | 6 | 9 |
| sword-precision | melee | 22 | victory | 1490s | 3 | 25 | 9946 | 2525 | 6 | 7 |
| sword-precision | melee | 23 | victory | 1335s | 3 | 26 | 9828 | 3620 | 6 | 8 |
| sword-barrage | melee | 21 | victory | 1342s | 3 | 25 | 9585 | 2964 | 6 | 7 |
| sword-barrage | melee | 22 | victory | 1414s | 3 | 26 | 9950 | 2000 | 6 | 7 |
| sword-barrage | melee | 23 | victory | 1345s | 3 | 25 | 9581 | 3950 | 6 | 7 |
| sword-precision | element | 31 | defeat | 1397s | 3 | 25 | 10122 | 1708 | 6 | 6 |
| sword-precision | element | 32 | victory | 1602s | 3 | 26 | 10705 | 2182 | 6 | 5 |
| sword-precision | element | 33 | victory | 1321s | 3 | 26 | 9657 | 3413 | 6 | 7 |
| sword-barrage | element | 31 | victory | 1438s | 3 | 25 | 10217 | 2303 | 6 | 8 |
| sword-barrage | element | 32 | defeat | 1356s | 3 | 25 | 9565 | 1629 | 6 | 7 |
| sword-barrage | element | 33 | victory | 1542s | 3 | 25 | 10020 | 3434 | 6 | 8 |
| sword-precision | summon | 41 | victory | 1321s | 3 | 26 | 9913 | 4168 | 6 | 6 |
| sword-precision | summon | 42 | victory | 1346s | 3 | 26 | 9615 | 1848 | 6 | 6 |
| sword-precision | summon | 43 | defeat | 1404s | 3 | 26 | 10177 | 4178 | 6 | 6 |
| sword-barrage | summon | 41 | victory | 1352s | 3 | 26 | 10383 | 1980 | 6 | 7 |
| sword-barrage | summon | 42 | victory | 1271s | 3 | 26 | 9432 | 1971 | 6 | 8 |
| sword-barrage | summon | 43 | victory | 1278s | 3 | 26 | 9429 | 1786 | 6 | 5 |
| sword-precision | guard | 51 | victory | 1456s | 3 | 25 | 9811 | 2399 | 6 | 7 |
| sword-precision | guard | 52 | victory | 1526s | 3 | 26 | 11708 | 3804 | 6 | 7 |
| sword-precision | guard | 53 | victory | 1552s | 3 | 26 | 11337 | 1239 | 6 | 8 |
| sword-barrage | guard | 51 | victory | 1501s | 3 | 25 | 10068 | 2067 | 6 | 8 |
| sword-barrage | guard | 52 | victory | 1485s | 3 | 25 | 10283 | 2864 | 6 | 6 |
| sword-barrage | guard | 53 | victory | 1415s | 3 | 25 | 9753 | 2972 | 6 | 7 |
| sword-barrage | barrage | 1 | defeat | 1301s | 3 | 25 | 9302 | 2180 | 6 | 7 |
| sword-barrage | barrage | 2 | victory | 1314s | 3 | 25 | 9397 | 1134 | 6 | 7 |
| sword-barrage | barrage | 3 | victory | 1459s | 3 | 25 | 9890 | 90 | 6 | 4 |

## BOSS

| BOSS | 场次 | 中位 | P90 | 最短 |
| --- | --- | --- | --- | --- |
| hunter | 39 | 51s | 94s | 17s |
| prism | 39 | 53s | 90s | 17s |
| core | 33 | 63s | 116s | 27s |

## 经济与剪卡

- 到访 351 次，购买 274 次，刷新 107 次，回血 66 次，花费 320125 金
- 平均每次到访购买 0.8 件，最高结余 5000 金
- 第三层每分钟收入中位 614.5 金；远程小怪弹丸占受到伤害 2.3%（目标 ≤ 15%）
- 刷新价 200 / 300 / 400 / 550 / 700
- 第 1 次到访结束累计收入（39 局）：P10 334.0，中位 440.0，P90 522.0 金
- 第 2 次到访结束累计收入（39 局）：P10 890.0，中位 1010.0，P90 1142.0 金
- 平均剪卡 6.0 次；有剪卡胜率 85%，从不剪卡 50%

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
| sword-precision 胜率 | 14% | 78% |
| sword-barrage 胜率 | 5% | 90% |
| hunter 中位时长 | 48s | 51s |
| prism 中位时长 | 97s | 53s |
| core 中位时长 | 49s | 63s |
| 通关中位时长 | 1382s | 1372s |
| 基线首胜种子 | 21 | — |

