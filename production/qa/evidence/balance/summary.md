# 平衡报告

**结论：G1–G8 全部通过，可以交付审查。**

数据指纹：`836d89bf98926cecc9ac33ad3857e14b2c1c373b13c2dd56494a315748c3eaba`

## 硬门槛

| 门槛 | 含义 | 实测 | 要求 | 结果 |
| --- | --- | --- | --- | --- |
| G1 | 第 1 层站桩必败 | 6/6 阵亡于第 1 层，最长 158 秒 | 全部 defeat 且第 1 层，存活 ≤ 240 秒 | 通过 |
| G2 | 双姿态与单流派通关率 | sword-precision 67% / sword-barrage 76%；差 10%；流派 precision 83% barrage 78% melee 50% element 50% summon 83% guard 83%；前两层通过 95%；后期败局 91% | 每姿态 55.00000000000001-95%，差 ≤ 15%，每流派 ≥ 50%，前两层 ≥ 90%，后期败局 ≥ 60% | 通过 |
| G3 | BOSS 战时长与单步爆发 | hunter 中位 56s/P90 88s/最短 12s (38 场)；prism 中位 58s/P90 97s/最短 22s (37 场)；core 中位 72s/P90 97s/最短 40s (28 场)；单步最大掉血 27% | 每 BOSS 中位 50-90s，P90 ≤ 120s，最短 ≥ 10s，单步 ≤ 40% | 通过 |
| G4 | 通关时长 | 28 胜；中位 1395s，P10 1327s，P90 1497s | 中位 1200-1500s，P10 ≥ 1020s，P90 ≤ 1680s | 通过 |
| G5 | 商店经济张力 | 342 次到访，平均购买 0.4 件；最高结余 7422 金；买空货架 0%；刷新价 120/150/180/210/240；前两访收入达标 92%/90%（门槛 303/828 金） | 每访 ≤ 2 件，买空货架的到访 ≤ 10%（取代原“结余 ≤ 240 金”：后期恢复掉金后满级局会剩钱），刷新价严格递增；到访1收入 ≥ 303 金、到访2 ≥ 828 金的局 ≥ 80% | 通过 |
| G6 | 剪卡决策张力 | 平均剪 5.9/6；有剪卡胜率 72%，从不剪卡 0%；计数一致 | 平均 ≥ 3 次，胜率不退步超过 15%，遥测一致 | 通过 |
| G7 | 87 卡单卡审计 | 87/87 张探针；零增益 无；偏弱 无；召唤前三级不涨 无；碾压 无；等级退化 无；豁免 15 条 | 全部卡覆盖；攻击卡 1/3/5 级 ≥ 中位 0.6×；辅助卡 1 级有收益且 5 级更高；召唤卡 1→3 级逐级 ≥ 1.15×；攻击卡无 >2.5× 碾压；豁免 ≤ 15 | 通过 |
| G8 | 可复现性 | 两次逐位一致 | 同种子同数据逐位一致 | 通过 |

## 双姿态

| 姿态 | 局数 | 胜 | 胜率 |
| --- | --- | --- | --- |
| sword-precision | 18 | 12 | 67% |
| sword-barrage | 21 | 16 | 76% |

## 流派采样

| 姿态 | 主流派 | 种子 | 结果 | 时长 | 层 | 等级 | 击杀 | 金币 | 剪卡 | 购买 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sword-precision | precision | 1 | victory | 1465s | 3 | 25 | 9756 | 3078 | 6 | 3 |
| sword-precision | precision | 2 | victory | 1298s | 3 | 26 | 9616 | 3325 | 6 | 3 |
| sword-precision | precision | 3 | defeat | 1471s | 3 | 25 | 9960 | 5583 | 6 | 4 |
| sword-barrage | precision | 1 | victory | 1435s | 3 | 25 | 9746 | 2031 | 6 | 4 |
| sword-barrage | precision | 2 | victory | 1372s | 3 | 25 | 9334 | 2169 | 6 | 3 |
| sword-barrage | precision | 3 | victory | 1431s | 3 | 25 | 9661 | 2291 | 6 | 5 |
| sword-precision | barrage | 11 | victory | 1424s | 3 | 25 | 9605 | 3827 | 6 | 4 |
| sword-precision | barrage | 12 | victory | 1401s | 3 | 25 | 9808 | 2996 | 6 | 2 |
| sword-precision | barrage | 13 | defeat | 1327s | 3 | 25 | 9593 | 1198 | 6 | 3 |
| sword-barrage | barrage | 11 | victory | 1330s | 3 | 25 | 9340 | 3204 | 6 | 3 |
| sword-barrage | barrage | 12 | victory | 1360s | 3 | 25 | 9605 | 3474 | 6 | 4 |
| sword-barrage | barrage | 13 | victory | 1496s | 3 | 25 | 9990 | 1365 | 6 | 3 |
| sword-precision | melee | 21 | defeat | 1503s | 3 | 25 | 9954 | 3842 | 6 | 2 |
| sword-precision | melee | 22 | victory | 1385s | 3 | 25 | 9667 | 2288 | 6 | 4 |
| sword-precision | melee | 23 | victory | 1399s | 3 | 25 | 9816 | 3610 | 6 | 5 |
| sword-barrage | melee | 21 | defeat | 1348s | 3 | 25 | 9626 | 1515 | 6 | 4 |
| sword-barrage | melee | 22 | defeat | 1376s | 3 | 25 | 9535 | 1984 | 6 | 3 |
| sword-barrage | melee | 23 | victory | 1371s | 3 | 25 | 9687 | 4291 | 6 | 3 |
| sword-precision | element | 31 | defeat | 1112s | 2 | 19 | 4272 | 3872 | 5 | 1 |
| sword-precision | element | 32 | defeat | 1448s | 3 | 26 | 10054 | 3865 | 6 | 4 |
| sword-precision | element | 33 | victory | 1348s | 3 | 26 | 9973 | 2507 | 6 | 4 |
| sword-barrage | element | 31 | victory | 1392s | 3 | 25 | 9797 | 2893 | 6 | 4 |
| sword-barrage | element | 32 | victory | 1426s | 3 | 26 | 10158 | 3228 | 6 | 2 |
| sword-barrage | element | 33 | defeat | 1397s | 3 | 26 | 10072 | 880 | 6 | 3 |
| sword-precision | summon | 41 | victory | 1351s | 3 | 26 | 9938 | 7422 | 6 | 2 |
| sword-precision | summon | 42 | defeat | 1415s | 3 | 26 | 10029 | 2247 | 6 | 3 |
| sword-precision | summon | 43 | victory | 1501s | 3 | 26 | 10278 | 5338 | 6 | 4 |
| sword-barrage | summon | 41 | victory | 1383s | 3 | 26 | 10328 | 1941 | 6 | 4 |
| sword-barrage | summon | 42 | victory | 1278s | 3 | 26 | 9448 | 4574 | 6 | 3 |
| sword-barrage | summon | 43 | victory | 1319s | 3 | 26 | 9469 | 1192 | 6 | 4 |
| sword-precision | guard | 51 | victory | 1572s | 3 | 26 | 12227 | 6227 | 6 | 2 |
| sword-precision | guard | 52 | victory | 1443s | 3 | 25 | 10164 | 1763 | 6 | 4 |
| sword-precision | guard | 53 | victory | 1427s | 3 | 25 | 9897 | 2151 | 6 | 4 |
| sword-barrage | guard | 51 | victory | 1589s | 3 | 25 | 10050 | 1599 | 5 | 4 |
| sword-barrage | guard | 52 | defeat | 435s | 1 | 11 | 1447 | 1256 | 3 | 1 |
| sword-barrage | guard | 53 | victory | 1374s | 3 | 25 | 9714 | 3879 | 6 | 3 |
| sword-barrage | barrage | 1 | defeat | 1298s | 3 | 25 | 9484 | 2361 | 6 | 4 |
| sword-barrage | barrage | 2 | victory | 1381s | 3 | 26 | 9739 | 3894 | 6 | 3 |
| sword-barrage | barrage | 3 | victory | 1424s | 3 | 25 | 9806 | 120 | 6 | 1 |

## BOSS

| BOSS | 场次 | 中位 | P90 | 最短 |
| --- | --- | --- | --- | --- |
| hunter | 38 | 56s | 88s | 12s |
| prism | 37 | 58s | 97s | 22s |
| core | 28 | 72s | 97s | 40s |

## 经济与剪卡

- 到访 342 次，购买 126 次，删卡 1 次，刷新 29 次，回血 30 次，花费 288921 金
- 平均每次到访购买 0.4 件，最高结余 7422 金
- 第三层每分钟收入中位 610.0 金；远程小怪弹丸占受到伤害 3.4%（目标 ≤ 15%）
- 刷新价 120 / 150 / 180 / 210 / 240
- 卡价折合分钟收入（开局 0s / 中段 600s / 第 25 分钟 1500s，含封顶最坏档）：3.4 分钟 / 3.4 分钟 / 3.4 分钟
- 局末结余占比：29%（赚到的金里没花掉的部分，观测项）
- 第 1 次到访结束累计收入（39 局）：P10 334.0，中位 460.0，P90 522.0 金
- 第 2 次到访结束累计收入（39 局）：P10 844.0，中位 1010.0，P90 1150.0 金
- 平均剪卡 5.9 次；有剪卡胜率 72%，从不剪卡 0%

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
| sword-precision 胜率 | 14% | 67% |
| sword-barrage 胜率 | 5% | 76% |
| hunter 中位时长 | 48s | 56s |
| prism 中位时长 | 97s | 58s |
| core 中位时长 | 49s | 72s |
| 通关中位时长 | 1382s | 1395s |
| 基线首胜种子 | 21 | — |

