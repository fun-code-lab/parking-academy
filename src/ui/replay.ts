import { Playback } from '../game/playback';
import { onLanguageChange, t } from '../i18n/i18n';
import { render } from '../render2d/renderer2d';
import { getReferenceScript } from '../sim/reference/registry';
import { runScript } from '../sim/reference/runner';
import type { AttemptResult } from '../game/session';
import { replayAttempt } from '../sim/attempt/recorder';
import { detectKeyEvents } from '../sim/attempt/metrics';
import { drawReplayOverlays, REPLAY_COLORS } from '../render2d/overlays';
import { button, screen } from './menu';

export function createReplay(result: AttemptResult, back: () => void) {
  const attempt = replayAttempt(result.record);
  const scenario = attempt.scenario;
  const reference = runScript(
    scenario,
    getReferenceScript(scenario.referenceScriptId),
  );
  const playback = new Playback(attempt.trajectory);
  const markers = detectKeyEvents(attempt);
  const diagnoses = result.diagnosis
    .filter((diagnosis) => diagnosis.tick !== undefined)
    .map((diagnosis) => ({
      ...diagnosis,
      pose: attempt.trajectory[diagnosis.tick ?? 0]?.state.pose,
    }));
  const element = screen('replay.title');
  const caption = document.createElement('p');
  caption.setAttribute('role', 'status');
  caption.dataset.replayPosition = '';
  const toggle = button('demo.pause', () => {
    playback.playing = !playback.playing;
    update();
  });
  const restart = button('demo.restart', () => {
    playback.restart();
    update();
  });
  const speedLabel = document.createElement('label');
  const speedText = document.createElement('span');
  const speed = document.createElement('select');
  for (const value of [0.5, 1, 2] as const) {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = t('demo.speedValue', { value });
    speed.append(option);
  }
  speed.value = '1';
  speed.addEventListener('change', () => {
    if (speed.value === '0.5' || speed.value === '1' || speed.value === '2')
      playback.speed = Number(speed.value) as 0.5 | 1 | 2;
  });
  speedLabel.append(speedText, speed);
  const seekLabel = document.createElement('label');
  const seekText = document.createElement('span');
  const seek = document.createElement('input');
  seek.type = 'range';
  seek.min = '0';
  seek.max = String(playback.lastTick);
  seek.step = '1';
  seek.addEventListener('input', () => {
    playback.seek(Number(seek.value));
    update();
  });
  seekLabel.append(seekText, seek);
  const legend = document.createElement('p');
  legend.dataset.replayLegend = '';
  const front = document.createElement('span');
  front.style.color = REPLAY_COLORS.attempt;
  const rear = document.createElement('span');
  rear.style.color = REPLAY_COLORS.reference;
  legend.append(front, document.createTextNode(' / '), rear);
  const exit = button('menu.back', back);
  element.append(toggle, restart, speedLabel, seekLabel, legend, caption, exit);
  function update(): void {
    caption.textContent = t('replay.position', {
      tick: playback.tick,
      total: playback.lastTick,
    });
    caption.dataset.tick = String(playback.tick);
    toggle.textContent = t(playback.playing ? 'demo.pause' : 'demo.play');
    toggle.setAttribute('aria-pressed', String(playback.playing));
    seek.value = String(playback.tick);
  }
  function translate(): void {
    const heading = element.querySelector('h1');
    if (heading) heading.textContent = t('replay.title');
    restart.textContent = t('demo.restart');
    exit.textContent = t('menu.back');
    speedText.textContent = t('demo.speed');
    seekText.textContent = t('demo.seek');
    front.textContent = t('replay.attempt');
    rear.textContent = t('replay.reference');
    update();
  }
  translate();
  const stopLanguage = onLanguageChange(translate);
  let previous = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    playback.advance((now - previous) / 1000);
    previous = now;
    update();
  }, 1000 / 60);
  return {
    element,
    playback,
    reference,
    attempt,
    markers,
    diagnoses,
    render: (ctx: CanvasRenderingContext2D): void => {
      render(ctx, scenario, playback.state.state, [
        (context) => {
          drawReplayOverlays(
            context,
            attempt,
            reference,
            playback.tick,
            markers,
            diagnoses,
          );
        },
      ]);
    },
    dispose: (): void => {
      clearInterval(timer);
      stopLanguage();
    },
  };
}
