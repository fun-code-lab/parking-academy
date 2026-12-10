import { expect, test } from '@playwright/test';
for (const kind of ['perp-rev', 'perp-fwd', 'par-rev', 'ang-fwd', 'ang-rev']) {
  for (const side of ['right', 'left']) {
    const id = `${kind}-${side}`;
    test(`loads and renders ${id} without errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.goto('/?testHooks=1');
      const state = await page.evaluate((id) => {
        const hooks =
          window.__parkingAcademy ??
          (() => {
            throw new Error('Hooks missing');
          })();
        hooks.setManualClock(true);
        hooks.loadScenario(id, 'guided');
        hooks.stepTicks(1);
        return hooks.getState();
      }, id);
      expect(state.scenarioId).toBe(id);
      expect(state.collisions).toBe(0);
      await expect(page.locator('#game')).toBeVisible();
      await expect(page.locator('#hud strong')).not.toBeEmpty();
      expect(errors).toEqual([]);
    });
  }
}
