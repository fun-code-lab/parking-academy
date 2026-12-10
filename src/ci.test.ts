import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('workflow runs lint, unit, build and e2e', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');

  for (const command of [
    'npm run lint',
    'npm test',
    'npm run build',
    'npm run test:e2e',
  ]) {
    expect(workflow).toContain(`run: ${command}`);
  }
});
