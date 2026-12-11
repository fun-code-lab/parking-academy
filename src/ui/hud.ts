import type { Session } from '../game/session';
import { onLanguageChange, t } from '../i18n/i18n';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';

export function createHud(
  session: Session,
  onPause: () => void,
  onRestart: () => void,
  onToggleView: () => void = () => {
    session.toggleView();
  },
) {
  const element = document.createElement('header');
  element.id = 'hud';
  const scenario = document.createElement('strong');
  const mode = document.createElement('span');
  const labels = new Map<string, Text>();
  const field = (key: string): HTMLOutputElement => {
    const label = document.createElement('label');
    const text = document.createTextNode('');
    labels.set(key, text);
    const output = document.createElement('output');
    output.dataset.field = key;
    label.append(text, output);
    element.append(label);
    return output;
  };
  element.append(scenario, mode);
  const speed = field('speed');
  const gear = field('gear');
  const timer = field('timer');
  const collisions = field('collisions');
  const steering = field('steering');
  const wheel = document.createElement('span');
  wheel.className = 'steering-wheel';
  wheel.textContent = t('wheel');
  wheel.setAttribute('aria-hidden', 'true');
  const bar = document.createElement('meter');
  bar.min = -100;
  bar.max = 100;
  bar.setAttribute('aria-label', t('steering'));
  // The meter carries the value for assistive technology; this bar shows the side.
  bar.className = 'visually-hidden';
  const track = document.createElement('span');
  track.className = 'steering-bar';
  track.setAttribute('aria-hidden', 'true');
  const fill = document.createElement('span');
  track.append(fill);
  element.append(wheel, bar, track);
  const pause = document.createElement('button');
  pause.addEventListener('click', onPause);
  const restart = document.createElement('button');
  restart.textContent = t('restart');
  restart.addEventListener('click', onRestart);
  const finish = document.createElement('button');
  finish.addEventListener('click', () => {
    session.finish();
  });
  // Placed last so the router's default driving focus stays on Pause.
  const view = document.createElement('button');
  view.dataset.action = 'toggleView';
  view.addEventListener('click', onToggleView);
  let viewAvailable = true;
  element.append(pause, restart, finish, view);
  const feedback = document.createElement('div');
  feedback.className = 'feedback';
  feedback.setAttribute('role', 'status');
  const messages = ['collisionWarning', 'invasionWarning', 'parked'] as const;
  const banners = messages.map((key) => {
    const banner = document.createElement('span');
    banner.dataset.feedback = key;
    banner.textContent = t(key);
    feedback.append(banner);
    return banner;
  });
  element.append(feedback);
  const hint = document.createElement('div');
  hint.className = 'hint-panel';
  hint.setAttribute('role', 'status');
  element.append(hint);
  const update = (): void => {
    for (const [key, text] of labels) text.data = `${t(key)} `;
    wheel.textContent = t('wheel');
    bar.setAttribute('aria-label', t('steering'));
    restart.textContent = t('restart');
    finish.textContent = t('finish');
    // The label names the view the button switches to.
    view.textContent = t(
      session.view === 'first-person' ? 'view.topDown' : 'view.firstPerson',
    );
    view.disabled = !viewAvailable;
    if (viewAvailable) view.removeAttribute('title');
    else view.title = t('view.unavailable');
    banners.forEach((banner, index) => {
      banner.textContent = t(messages[index] ?? '');
    });
    const guidance = session.guidance;
    hint.hidden = !session.rules.hints || guidance === null;
    hint.textContent =
      !hint.hidden && guidance ? t(guidance.hintKey, guidance.params) : '';
    hint.classList.toggle('corrective', !hint.hidden && !!guidance?.corrective);
    collisions.textContent = String(session.collisions);
    // Driving warnings must not follow the player into the results screen.
    const driving = session.outcome === null;
    const visible = [
      driving && session.collisionWarning,
      driving && session.invasionWarning,
      session.parked,
    ];
    banners.forEach((banner, index) => {
      banner.hidden = !visible[index];
    });
    const state = session.simulation.state;
    scenario.textContent = t(session.scenario.nameKey);
    mode.textContent = t(session.mode);
    speed.textContent = t('speedValue', {
      speed: (Math.abs(state.v) * 3.6).toFixed(1),
      unit: t('speedUnit'),
    });
    gear.textContent = t(`gear.${state.gear}`);
    timer.textContent = t('timerValue', {
      minutes: Math.floor(session.elapsed / 60)
        .toString()
        .padStart(2, '0'),
      seconds: Math.floor(session.elapsed % 60)
        .toString()
        .padStart(2, '0'),
    });
    const percent = (state.delta / DEFAULT_VEHICLE_CONFIG.maxSteer) * 100;
    const rounded = Math.round(percent);
    steering.textContent = t(
      rounded === 0
        ? 'steeringCentred'
        : rounded > 0
          ? 'steeringLeft'
          : 'steeringRight',
      { percent: Math.abs(rounded) },
    );
    bar.value = percent;
    // Positive steering is to the left, so the fill grows leftwards from centre.
    fill.style.left = `${(50 - Math.max(percent, 0) / 2).toString()}%`;
    fill.style.width = `${(Math.abs(percent) / 2).toString()}%`;
    wheel.style.transform = `rotate(${(-state.delta * DEFAULT_VEHICLE_CONFIG.steeringRatio).toString()}rad)`;
    pause.textContent = t(session.paused ? 'resume' : 'pause');
    pause.setAttribute('aria-pressed', String(session.paused));
  };
  update();
  const dispose = onLanguageChange(update);
  /** Called when the 3D view cannot start (no WebGL); the 2D game carries on. */
  const setViewUnavailable = (): void => {
    viewAvailable = false;
    update();
  };
  return { element, update, dispose, setViewUnavailable };
}
