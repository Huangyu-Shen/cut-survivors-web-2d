// Playwright runs tests/integration/ against dist-single/index.html, opened from
// disk: no dev server and no port (npm run test:e2e builds it first).
import { defineConfig } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// The browser every check uses is the one .claude/scripts/page-shot.sh finds:
// PAGE_SHOT_BROWSER, then Chrome, Edge or Chromium, then a headless shell.
// Without the script, PAGE_SHOT_BROWSER as it is; with neither, Playwright's
// own browser (npx playwright install chromium-headless-shell). In CI it is
// always Playwright's own unless PAGE_SHOT_BROWSER names one, so a result does
// not depend on what the runner has installed.
function checkBrowser(): string | undefined {
  if (process.env.CI) return process.env.PAGE_SHOT_BROWSER || undefined;
  const script = '.claude/scripts/page-shot.sh';
  if (!existsSync(script)) return process.env.PAGE_SHOT_BROWSER || undefined;
  const r = spawnSync(bash(), [script, '--which'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : undefined;
}

// Git's bash on Windows: the first bash on the PATH there can be WSL's. Git may
// be installed anywhere, so it is asked where it is.
function bash(): string {
  if (process.platform !== 'win32') return 'bash';
  // <git>/<toolchain>/libexec/git-core
  const exec = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
  const found = [
    process.env.CLAUDE_CODE_GIT_BASH_PATH,
    exec && join(exec, '..', '..', '..', 'bin', 'bash.exe'),
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'bin', 'bash.exe'),
    join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Git', 'bin', 'bash.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Git', 'bin', 'bash.exe'),
  ].find(p => p && existsSync(p));
  return found ?? 'bash';
}

export default defineConfig({
  testDir: 'tests/integration',
  forbidOnly: !!process.env.CI,
  // Every browser draws in software; more at once starve each other into timeouts.
  workers: 4,
  use: {
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      executablePath: checkBrowser(),
      // WebGL in software (SwiftShader), the same flags page-shot.sh --software
      // passes, so a check draws the same with a GPU or none. For checks only.
      args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
    },
  },
});
