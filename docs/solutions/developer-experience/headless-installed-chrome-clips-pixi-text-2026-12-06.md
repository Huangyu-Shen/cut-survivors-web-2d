---
title: Headless installed Chrome clips PixiJS text that players see whole
date: 2026-12-06
category: developer-experience
module: screenshot checks
problem_type: developer_experience
component: testing_framework
severity: medium
applies_when:
  - Judging text in a screenshot taken by headless Chrome on the Windows development machine
  - Retaining a UI screenshot as evidence
  - "A label loses its last letter in a screenshot but no text code changed"
retire_when: "A newer installed Chrome measures the same sans-serif string equally on an OffscreenCanvas and a canvas element in headless mode; measure both and compare."
tags: [screenshot, headless-chrome, pixijs, text-clipping, offscreencanvas, evidence]
---

# Headless installed Chrome clips PixiJS text that players see whole

## Context

A screenshot of the friend build, taken with the installed Chrome in headless mode, showed the title screen as "Cut Survivo", "Arrows: move" with a cut last letter, and "Enter to star". No title code had changed. The same file in a headed window showed every letter.

## Guidance

Do not report or fix a text clipping bug from a headless screenshot of the installed Chrome. Judge text one of two ways:

- **Headed installed Chrome** (`chromium.launch({ channel: 'chrome', headless: false })`): what a player on this machine sees.
- **Playwright's headless shell**, named in `PAGE_SHOT_BROWSER`: measures and draws consistently, so nothing is clipped, but its generic `sans-serif` is not the font a headed window uses. Use it for repeatable checks, not to approve how the type looks.

With `PAGE_SHOT_BROWSER` unset, `playwright.config.ts` asks `.claude/scripts/page-shot.sh --which`, which on this machine returns the installed Chrome, and runs it headless. A UI screenshot saved from the local browser tests can therefore be clipped.

## Why This Matters

In headless mode the installed Chrome gives the same font string two different widths depending on the kind of canvas. PixiJS 8.22.0 measures text on an `OffscreenCanvas` (`CanvasTextMetrics._canvas`) and draws it on a canvas element (`CanvasPool`), so the texture is sized for the narrower font and the wider glyphs run past its edge.

Width of `Cut Survivor` in `16px sans-serif`, measured / actually drawn, in pixels. Chrome 158.0.8127.89, Windows 11, 2026-12-06:

| Browser | OffscreenCanvas | Canvas element |
|---|---|---|
| Installed Chrome, headed | 92.0 / 93 | 92.0 / 93 |
| Installed Chrome, headless | 88.0 / 89 | **94.4 / 95** |
| Installed Chrome, headless, SwiftShader flags | 88.0 / 89 | **94.4 / 95** |
| Playwright headless shell | 88.0 / 89 | 88.0 / 89 |

Graphics flags are not the cause. The title screen was clipped headless both with and without `--use-angle=d3d11 --enable-gpu`, and whole when headed both ways. An earlier explanation that blamed those flags was wrong: it compared a headless run with flags against a headed run without them, changing two things at once.

## When to Apply

- A screenshot shows missing letters: take it again headed before reading any code.
- Comparing two screenshots to find a regression: change one thing at a time, and keep headless or headed the same on both sides.

## Examples

To see which case a browser is in, compare the two widths in a page:

```js
const font = '16px sans-serif', text = 'Cut Survivor';
const widths = [new OffscreenCanvas(1, 1), document.createElement('canvas')].map(canvas => {
  const context = canvas.getContext('2d');
  context.font = font;
  return context.measureText(text).width;
});
// Different numbers: text in this browser's screenshots cannot be trusted.
```
