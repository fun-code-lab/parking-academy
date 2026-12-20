import { Playback } from '../game/playback';
import { onLanguageChange, t } from '../i18n/i18n';
import { drawDemoTraces, TRACE_COLORS } from '../render2d/overlays';
import { render } from '../render2d/renderer2d';
import { getReferenceScript } from '../sim/reference/registry';
import { runScript } from '../sim/reference/runner';
import { getScenario, type ScenarioOptions } from '../sim/scenario/catalog';
import { button, screen } from './menu';

export function createDemo(
  id: string,
  back: () => void,
  options: ScenarioOptions = {},
) {
  const scenario = getScenario(id, options);
  const reference = runScript(
    scenario,
    getReferenceScript(scenario.referenceScriptId),
  );
  const playback = new Playback(reference.trajectory);
  const element = screen('demo.title');
  const caption = document.createElement('p');
  caption.setAttribute('role', 'status');
  caption.dataset.demoCaption = '';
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
  legend.dataset.demoLegend = '';
  const front = document.createElement('span');
  front.style.color = TRACE_COLORS.front;
  const rear = document.createElement('span');
  rear.style.color = TRACE_COLORS.rear;
  legend.append(front, document.createTextNode(' / '), rear);
  const exit = button('menu.back', back);
  element.append(toggle, restart, speedLabel, seekLabel, legend, caption, exit);
  function update(): void {
    const event = reference.events.findLast(
      (event) => event.tick <= playback.tick,
    );
    caption.textContent = event ? t(event.captionKey) : t('demo.ready');
    caption.dataset.tick = String(playback.tick);
    toggle.textContent = t(playback.playing ? 'demo.pause' : 'demo.play');
    toggle.setAttribute('aria-pressed', String(playback.playing));
    seek.value = String(playback.tick);
  }
  function translate(): void {
    const heading = element.querySelector('h1');
    if (heading) heading.textContent = t('demo.title');
    restart.textContent = t('demo.restart');
    exit.textContent = t('menu.back');
    speedText.textContent = t('demo.speed');
    seekText.textContent = t('demo.seek');
    front.textContent = t('demo.front');
    rear.textContent = t('demo.rear');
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
    render: (ctx: CanvasRenderingContext2D): void => {
      render(ctx, scenario, playback.state.state, [
        (context) => {
          drawDemoTraces(context, reference, playback.tick);
        },
      ]);
    },
    dispose: (): void => {
      clearInterval(timer);
      stopLanguage();
    },
  };
}
