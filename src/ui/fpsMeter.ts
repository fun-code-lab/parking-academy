import { t } from '../i18n/i18n';

/** Debug frame-rate meter shown with `?fps=1`; averages over half a second. */
export function createFpsMeter() {
  const element = document.createElement('div');
  element.className = 'fps-meter';
  element.setAttribute('data-testid', 'fps-meter');
  element.style.cssText =
    'position:fixed;top:4px;right:4px;padding:2px 6px;background:#000a;color:#0f0;font:12px monospace;z-index:10;pointer-events:none';
  let start = 0;
  let frames = 0;
  return {
    element,
    /** Call once per drawn frame with a millisecond timestamp. */
    frame(now: number): void {
      if (frames === 0) start = now;
      frames++;
      const elapsed = now - start;
      if (elapsed >= 500) {
        element.textContent = t('fps', {
          fps: Math.round(((frames - 1) * 1000) / elapsed),
        });
        frames = 0;
      }
    },
  };
}
