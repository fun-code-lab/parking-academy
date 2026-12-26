import './style.css';
import { KeyboardInput } from './game/input';
import { GameLoop } from './game/loop';
import { Session } from './game/session';
import { installTestHooks } from './game/testHooks';
import { render, type RenderOverlay } from './render2d/renderer2d';
import { drawGuidedOverlays } from './render2d/overlays';
import { drawParkingSensors } from './render2d/sensors';
import { maxSensorLevel } from './sim/sensors';
import { createSensorPanel } from './ui/sensorPanel';
import { SensorBeeper } from './ui/sensorSound';
import { CollisionSound } from './ui/collisionSound';
import { createHud } from './ui/hud';
import { Persistence } from './game/persistence';
import { createRouter } from './ui/router';
import { createFpsMeter } from './ui/fpsMeter';
import { createViewSwitch } from './ui/viewSwitch';
import { createTouchPad, isTouchDevice } from './ui/touchPad';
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
      const sensors = session.parkingSensors;
      if (sensors && session.outcome === null)
        drawParkingSensors(context, session.simulation.state.pose, sensors);
    },
  ];
  const sensorPanel = createSensorPanel();
  const beeper = new SensorBeeper();
  const thud = new CollisionSound();
  // Phones and tablets have no keyboard: they drive with an on-screen pad.
  const pad = isTouchDevice(window) ? createTouchPad(input) : null;
  document.body.classList.toggle('touch', pad !== null);
  /** Dashboard panel in the driver view, and the beeps, while driving. */
  const updateSensors = (demo: boolean): void => {
    session.sensorsEnabled = progress.preferences.sensors;
    const sensors = session.parkingSensors;
    const driving =
      !demo &&
      !hud.element.hidden &&
      !session.paused &&
      session.outcome === null;
    if (sensors && driving && session.view === 'first-person') {
      if (!sensorPanel.element.isConnected)
        document.body.append(sensorPanel.element);
      sensorPanel.draw(sensors);
    } else {
      sensorPanel.element.remove();
    }
    const gear = session.simulation.state.gear;
    beeper.update(
      sensors && driving && progress.preferences.sensorSound
        ? maxSensorLevel(sensors, gear === 'D' ? 'front' : 'rear')
        : 0,
    );
  };
  const view = createViewSwitch(
    session,
    canvas,
    overlays,
    (error) => {
      console.warn('First-person view unavailable', error);
      hud.setViewUnavailable();
    },
    undefined,
    progress,
    () => progress.preferences.minimap,
  );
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
      updateSensors(demo);
      pad?.update(
        !demo &&
          !hud.element.hidden &&
          !session.paused &&
          session.outcome === null,
      );
      thud.update(
        session.collisions,
        !demo && progress.preferences.collisionSound,
      );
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
    mirrorTilt: () => progress.mirrorTilt,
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
      sensorPanel.dispose();
      pad?.dispose();
      beeper.dispose();
      thud.dispose();
      fps?.element.remove();
    },
    { once: true },
  );
}
