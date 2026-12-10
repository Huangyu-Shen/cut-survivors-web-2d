<div align="center">

# Cut Survivor

> 一款电脑浏览器上玩的剪纸风割草肉鸽：把卡牌剪下来，贴到每一层 BOSS 身上。

[![GitHub Repo](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Huangyu-Shen/cut-survivors-web-2d)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![PixiJS](https://img.shields.io/badge/PixiJS-E91E63?style=for-the-badge)

<br />

[现状与目标](#-features) · [快速开始](#-quick-start) · [使用](#-usage) · [许可](#-license)

</div>

---

## ✨ Features

**现状（2026-12-09）：** Area A–E 已全部交付，可以发给朋友了。87 张卡（六流派 + 通用）全部做完，追锋 / 连射双姿态强度已对齐；三层三个 BOSS 会用被剪下来的卡出招；有传送门、商人、图鉴、设置、剪卡、升级选卡；飞剑真飞、真穿透；敌人有预警（远程、冲锋、守卫、自爆）；刷怪从几十只涨到上千只，2000 怪主战场在 Mac 上压测流畅。

**2026-12-10：** 后期大战的可读性做完了：主角常驻描边，自己的特效不再盖住主角和敌方预警，满屏爆炸时自动变淡。版本记录见 [CHANGELOG.md](CHANGELOG.md)。

**还差什么、按什么顺序做：** 见 [继续开发说明](docs/continue-on-new-machine.md)。发给朋友试玩、收回战报和体感反馈后，再决定难度分级、主动禁卡与套装、特殊事件、新角色这些长期扩展的顺序。

**目标：**
- 同屏上千只怪，集成显卡的笔记本上保持流畅
- 剪纸风“裁纸台”画面，怪再多也能一眼找到主角、危险和收获

## 🚀 Quick Start

```bash
git clone https://github.com/Huangyu-Shen/cut-survivors-web-2d.git
cd cut-survivors-web-2d
npm ci
npm run dev
```

## 📦 Installation

需要 Node.js 22.12 或更高版本（推荐 24）。依赖用 `npm ci` 按锁定版本安装。

## 📖 Usage

| 命令 | 作用 |
|------|------|
| `npm run dev` | 本机开发预览 |
| `npm run build` | 打出网页版到 `dist/` |
| `npm run build:single` | 打出单个网页文件 `dist-single/index.html` |
| `npm test` | 自动测试 |
| `npm run typecheck` | 类型检查 |
| `npm run build:stress` | 打出压力测试页面 `dist-stress/stress.html` |
| `npm run stress` | 在本机两块显卡上各全屏实测一遍压力页面（插着电，约 3 分钟内别碰电脑），结果和截图存到 `production/qa/evidence/horde-stress/` |
| `npm run balance` | 用机器人批量试玩，量通关时长和死因，报告存到 `production/qa/evidence/balance/` |
| `npm run smoke` | 打包单文件并跑最基本的启动测试 |
| `npm run package` | 校验平衡指纹、检查通过后在 `release/` 生成发给朋友的单个网页文件（附平衡汇总和试玩说明），离线双击即玩 |

操作：回车开始，方向键或按住鼠标左键移动，P 暂停，M 静音。

压力页面双击打开后：方向键移动，回车开始测量，S 保存结果。

主要文档：
- [发给朋友的试玩说明](FRIEND-GUIDE.md)
- [换电脑后怎么接着做](docs/continue-on-new-machine.md)
- [项目架构与文件夹结构](docs/architecture/architecture.md)
- [网页版架构需求](docs/plans/2026-12-05-2155-refactor-web-architecture-plan.md)
- [怪潮美术需求](docs/plans/2026-12-05-2227-feat-horde-art-direction-plan.md)

## 🛠 Tech Stack

| 层 | 选择 |
|----|------|
| 语言 | TypeScript |
| 构建 | Vite |
| 画面 | PixiJS 8 |
| 测试 | Vitest、Playwright |
| 开发协作框架 | Claude Code Game Studios |

## 🎨 素材致谢

游戏图标来自 [GameIcons.net](https://game-icons.net)（[github.com/game-icons/icons](https://github.com/game-icons/icons)），作者 Lorc, Delapouite & contributors，授权协议 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。项目通过 `data/icon_map.json` + `tools/icons.mjs` 只静态抽取实际用到的图标路径到 `assets/icons/game-icons.subset.json`，不打包整套图标库；`FRIEND-GUIDE.md` 与游戏内关于信息保留同一致谢。

## 📄 License

本项目暂未指定许可证。`.claude/` 下的 Claude Code Game Studios 框架采用 MIT 许可，见 [.claude/LICENSE-ccgs](.claude/LICENSE-ccgs)。
