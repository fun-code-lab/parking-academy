import './style.css';
import { KeyboardInput } from './game/input';
import { GameLoop } from './game/loop';
import { Session } from './game/session';
import { installTestHooks } from './game/testHooks';
import { render, type RenderOverlay } from './render2d/renderer2d';
import { drawGuidedOverlays } from './render2d/overlays';
import { createHud } from './ui/hud';
import { Persistence } from './game/persistence';
import { createRouter } from './ui/router';
import { createFpsMeter } from './ui/fpsMeter';
import { createViewSwitch } from './ui/viewSwitch';
import { getLanguage, setLanguage, onLanguageChange } from './i18n/i18n';

const progress = new Persistence();
setLanguage(progress.load().language);
document.documentElement.lang = getLanguage();
const stopLanguageListener = onLanguageChange((language) => {
  document.documentElement.lang = language;
});
window.addEventListener('pagehide', stopLanguageListener, { once: true });

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const ctx = canvas?.getContext('2d');
if (canvas && ctx) {
  const session = new Session();
  const input = new KeyboardInput();
  const hud = createHud(
    session,
    () => {
      router.action('pause');
      hud.update();
    },
    () => {
      router.action('restart');
      hud.update();
    },
    () => {
      router.action('toggleView');
      hud.update();
    },
  );
  canvas.before(hud.element);
  const overlays = (): RenderOverlay[] => [
    (context) => {
      drawGuidedOverlays(
        context,
        session.rules,
        session.referenceGuide,
        session.guidance,
      );
    },
  ];
  const view = createViewSwitch(session, canvas, overlays, (error) => {
    console.warn('First-person view unavailable', error);
    hud.setViewUnavailable();
  });
  const fps =
    new URLSearchParams(window.location.search).get('fps') === '1'
      ? createFpsMeter()
      : null;
  if (fps) document.body.append(fps.element);
  const loop = new GameLoop(
    session,
    input,
    () => {
      // Demo and replay always draw on the 2D canvas, whatever the view.
      const demo = router.renderDemo(ctx);
      if (!view.render(!demo) && !demo)
        render(ctx, session.scenario, session.simulation.state, overlays());
      hud.update();
      router.update();
      fps?.frame(performance.now());
    },
    (action) => {
      router.action(action);
    },
  );
  const router = createRouter(session, progress, input, hud.element, () => {
    loop.resetClock();
  });
  installTestHooks(session, loop, router.enterDriving, {
    mirrorsActive: () => view.mirrorsActive,
    rearCameraVisible: () => view.rearCameraVisible,
  });
  loop.start();
  window.addEventListener(
    'pagehide',
    () => {
      loop.stop();
      input.dispose();
      hud.dispose();
      router.dispose();
      view.dispose();
      fps?.element.remove();
    },
    { once: true },
  );
}
