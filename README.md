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

**现状：** 新版的底座已搭好：模块分开、能打出带版本号的朋友版、代码推到 GitHub 后自动检查。朋友版里目前只有标题画面和一个能用方向键移动的方块；另有一个单独的压力测试页面，里面是 2000 只怪的战斗场面。旧试玩版的源码在 `demo/`。

**目标（尚未实现）：**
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
| `npm run package` | 检查通过后在 `release/` 生成发给朋友的单个网页文件，离线双击即玩 |

操作：回车开始，方向键移动，P 暂停，M 静音。

压力页面双击打开后：方向键移动，回车开始测量，S 保存结果。

主要文档：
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

## 📄 License

本项目暂未指定许可证。`.claude/` 下的 Claude Code Game Studios 框架采用 MIT 许可，见 [.claude/LICENSE-ccgs](.claude/LICENSE-ccgs)。
