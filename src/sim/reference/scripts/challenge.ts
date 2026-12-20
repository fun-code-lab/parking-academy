import type { ReferenceScript } from '../types';
import { parRevScript } from './parRev';

/*
 * Challenge geometry (FR-29) references, default vehicle at 60 Hz. Every
 * steering change that the key-event detector sees inside a gear segment is
 * labelled, except a wheel swing while stopped just before a gear change: a
 * player who keeps the lock through the gear change must not be told that a
 * straighten is missing.
 */

/** 4.5 m aisle: a wider arc than full lock keeps the bonnet off the far wall. */
export const perpRevChallengeScript: ReferenceScript = {
  id: 'perp-rev-challenge-right',
  segments: [
    {
      ticks: 156,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.perpRev.approach' },
    },
    {
      ticks: 60,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpRevChallenge.approachStop' },
    },
    {
      ticks: 1,
      input: { down: true },
      event: { type: 'GEAR_R', captionKey: 'ref.perpRev.reverse' },
    },
    {
      ticks: 38,
      input: { brake: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.perpRevChallenge.turn' },
    },
    { ticks: 412, input: { down: true } },
    {
      ticks: 45,
      input: { down: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.perpRev.straighten' },
    },
    { ticks: 51, input: { down: true } },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpRev.stop' },
    },
  ],
};

/** 4.5 m aisle: a three-point entry, two direction changes more than normal. */
export const perpFwdChallengeScript: ReferenceScript = {
  id: 'perp-fwd-challenge-right',
  segments: [
    {
      ticks: 140,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.perpFwdChallenge.approach' },
    },
    {
      ticks: 108,
      input: { up: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.perpFwdChallenge.turn' },
    },
    {
      ticks: 40,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpFwdChallenge.firstStop' },
    },
    // Full lock the other way while stopped (unlabelled, see above).
    { ticks: 90, input: { brake: true, left: true } },
    {
      ticks: 1,
      input: { down: true },
      event: { type: 'GEAR_R', captionKey: 'ref.perpRev.reverse' },
    },
    {
      ticks: 83,
      input: { down: true },
      event: { type: 'START_TURN', captionKey: 'ref.perpFwdChallenge.back' },
    },
    {
      ticks: 30,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpFwdChallenge.secondStop' },
    },
    // About half lock towards the space while stopped (unlabelled).
    { ticks: 68, input: { brake: true, right: true } },
    {
      ticks: 1,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.perpFwdChallenge.drive' },
    },
    {
      ticks: 206,
      input: { up: true },
      event: { type: 'START_TURN', captionKey: 'ref.perpFwdChallenge.enter' },
    },
    { ticks: 40, input: { brake: true } },
    {
      ticks: 45,
      input: { brake: true, center: true },
      event: {
        type: 'STRAIGHTEN',
        captionKey: 'ref.perpFwdChallenge.straighten',
      },
    },
    { ticks: 24, input: { up: true } },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.perpFwd.stop' },
    },
  ],
};

/**
 * 3.8 m lane with cars parked opposite: the normal manoeuvre already keeps
 * more than 0.5 m from them, so the challenge reference repeats it.
 */
export const parRevChallengeScript: ReferenceScript = {
  id: 'par-rev-challenge-right',
  segments: parRevScript.segments,
};

/** 4 m aisle: the same single arc, retimed for the aisle centre line. */
export const angFwdChallengeScript: ReferenceScript = {
  id: 'ang-fwd-challenge-right',
  segments: [
    {
      ticks: 127,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.angFwd.approach' },
    },
    {
      ticks: 108,
      input: { up: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.angFwd.turn' },
    },
    {
      ticks: 45,
      input: { up: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.angFwd.straighten' },
    },
    { ticks: 92, input: { up: true } },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.angFwd.stop' },
    },
  ],
};

/** 4 m aisle: two-thirds lock, as full lock swings the bonnet into the cars opposite. */
export const angRevChallengeScript: ReferenceScript = {
  id: 'ang-rev-challenge-right',
  segments: [
    {
      ticks: 248,
      input: { up: true },
      event: { type: 'GEAR_D', captionKey: 'ref.angRev.approach' },
    },
    {
      ticks: 60,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.angRev.approachStop' },
    },
    {
      ticks: 1,
      input: { down: true },
      event: { type: 'GEAR_R', captionKey: 'ref.angRev.reverse' },
    },
    {
      ticks: 30,
      input: { brake: true, right: true },
      event: { type: 'START_TURN', captionKey: 'ref.angRevChallenge.turn' },
    },
    { ticks: 282, input: { down: true } },
    {
      ticks: 45,
      input: { down: true, center: true },
      event: { type: 'STRAIGHTEN', captionKey: 'ref.angRev.straighten' },
    },
    { ticks: 252, input: { down: true } },
    {
      ticks: 100,
      input: { brake: true },
      event: { type: 'STOP', captionKey: 'ref.angRev.stop' },
    },
  ],
};

/** Right-hand challenge scripts, `<template>-challenge-right`; the registry mirrors them. */
export const CHALLENGE_REFERENCE_SCRIPTS: readonly ReferenceScript[] = [
  perpRevChallengeScript,
  perpFwdChallengeScript,
  parRevChallengeScript,
  angFwdChallengeScript,
  angRevChallengeScript,
];
