import { expect, test } from 'vitest';
import { MODE_RULES } from '../game/modes';
import { Session } from '../game/session';
import { DEFAULT_VEHICLE_CONFIG } from '../sim/config';
import { createContextMock } from './contextMock';
import { drawGuidedOverlays } from './overlays';
import { render } from './renderer2d';

test.each(['guided', 'practice', 'exam'] as const)(
  '%s renders ghost and reference path only when its rules allow them',
  (mode) => {
    const session = new Session();
    const { ctx, recording } = createContextMock();
    const reference = session.referenceGuide;
    const guidance = session.guidance;
    drawGuidedOverlays(ctx, MODE_RULES[mode], reference, guidance);
    if (mode === 'guided') {
      for (const { rear } of reference.trajectory.slice(1))
        expect(recording.lineTo).toHaveBeenCalledWith(rear.x, rear.y);
      for (const { pose } of reference.events) {
        expect(recording.moveTo).toHaveBeenCalledWith(pose.x - 0.18, pose.y);
        expect(recording.lineTo).toHaveBeenCalledWith(pose.x, pose.y + 0.18);
      }
      const pose = guidance?.ghostPose;
      if (!pose) throw new Error('Missing initial ghost');
      expect(recording.translate).toHaveBeenCalledWith(pose.x, pose.y);
      expect(recording.rotate).toHaveBeenCalledWith(pose.theta);
      const config = DEFAULT_VEHICLE_CONFIG;
      expect(recording.strokeRect).toHaveBeenCalledWith(
        -config.rearOverhang,
        -config.width / 2,
        config.length,
        config.width,
      );
      expect(recording.fillRect).not.toHaveBeenCalled();
    } else {
      expect(recording.stroke).not.toHaveBeenCalled();
      expect(recording.strokeRect).not.toHaveBeenCalled();
      expect(recording.lineTo).not.toHaveBeenCalled();
    }
    expect(recording.save.mock.calls.length).toBe(
      recording.restore.mock.calls.length,
    );
  },
);

test('path and ghost obey independent rule flags', () => {
  const session = new Session();
  const path = createContextMock();
  drawGuidedOverlays(
    path.ctx,
    { ...MODE_RULES.exam, referencePath: true },
    session.referenceGuide,
    session.guidance,
  );
  expect(path.recording.lineTo).toHaveBeenCalled();
  expect(path.recording.strokeRect).not.toHaveBeenCalled();
  const ghost = createContextMock();
  drawGuidedOverlays(
    ghost.ctx,
    { ...MODE_RULES.exam, ghost: true },
    session.referenceGuide,
    session.guidance,
  );
  expect(ghost.recording.strokeRect).toHaveBeenCalledOnce();
  expect(ghost.recording.stroke).toHaveBeenCalledOnce();
});

test('no ghost is drawn without an active marker or after completion', () => {
  const session = new Session();
  for (const guidance of [
    null,
    { hintKey: 'unused', params: {}, corrective: false, stepIndex: 0 },
  ]) {
    const { ctx, recording } = createContextMock();
    drawGuidedOverlays(ctx, session.rules, session.referenceGuide, guidance);
    expect(recording.strokeRect).not.toHaveBeenCalled();
    expect(recording.stroke).toHaveBeenCalledTimes(2);
  }
});

test('render integration uses the current mirrored guidance pose without mutating reference data', () => {
  const session = new Session('par-rev-left');
  const before = structuredClone(session.referenceGuide);
  const guidance = session.guidance;
  const { ctx, recording } = createContextMock();
  render(ctx, session.scenario, session.simulation.state, [
    (context) => {
      drawGuidedOverlays(
        context,
        session.rules,
        session.referenceGuide,
        guidance,
      );
    },
  ]);
  const pose = guidance?.ghostPose;
  if (!pose) throw new Error('Missing mirrored ghost');
  expect(recording.translate).toHaveBeenLastCalledWith(pose.x, pose.y);
  expect(recording.rotate).toHaveBeenLastCalledWith(pose.theta);
  expect(session.referenceGuide).toEqual(before);
  expect(session.guidance).toEqual(guidance);
  expect(recording.save.mock.calls.length).toBe(
    recording.restore.mock.calls.length,
  );
});
