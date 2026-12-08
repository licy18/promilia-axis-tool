import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('client intake format and migration integration', () => {
  it('exports unfamiliar clients without legacy hashes and preserves unresolved data', () => {
    const result = spawnSync(
      'python',
      ['-m', 'unittest', 'discover', '-s', 'scripts/client/tests', '-v'],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        windowsHide: true,
        timeout: 60_000,
      }
    );
    expect(result.error, result.error?.message).toBeUndefined();
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  }, 65_000);
});
