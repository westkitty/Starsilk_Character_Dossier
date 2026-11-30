import { describe, expect, it } from 'vitest';
import {
  CHAPTERS,
  NARRATION_CUES,
  SILENCE_WINDOW,
  TOTAL_FILM_DURATION_SEC,
  getActiveCueAtTime,
  getTargetSimTickForFilmTime,
  getVisualStageAtTime,
  isInSilenceWindow,
} from './timeline';
import { createSimulation, seekSimulationToTick } from '../simulation/engine';

describe('Film Timeline, Audio Sync & Canon Invariants', () => {
  it('places canonical seam closure strictly inside the Lesson 4 silence window', () => {
    const sim = createSimulation('canonical-success');
    const tickAtSilenceStart = getTargetSimTickForFilmTime(SILENCE_WINDOW.startSec);
    const tickAtSilenceEnd = getTargetSimTickForFilmTime(SILENCE_WINDOW.endSec);

    const stateStart = seekSimulationToTick(sim, tickAtSilenceStart);
    expect(stateStart.metrics.isGeometricallyClosed).toBe(false);

    const stateEnd = seekSimulationToTick(sim, tickAtSilenceEnd);
    expect(stateEnd.metrics.isGeometricallyClosed).toBe(true);
    expect(stateEnd.metrics.seamClosedTick).toBeGreaterThanOrEqual(tickAtSilenceStart);
    expect(stateEnd.metrics.seamClosedTick).toBeLessThanOrEqual(tickAtSilenceEnd);

    // Zero narration cues overlap the silence window
    for (let t = SILENCE_WINDOW.startSec + 0.05; t < SILENCE_WINDOW.endSec - 0.05; t += 0.4) {
      expect(isInSilenceWindow(t)).toBe(true);
      expect(getActiveCueAtTime(t)).toBeNull();
    }
  });

  it('orders all chapters monotonically across ~4m14s without cue overlap', () => {
    expect(TOTAL_FILM_DURATION_SEC).toBeGreaterThan(240);
    expect(TOTAL_FILM_DURATION_SEC).toBeLessThan(265);

    for (let i = 1; i < CHAPTERS.length; i++) {
      expect(CHAPTERS[i].startSec).toBe(CHAPTERS[i - 1].endSec);
    }

    for (let i = 1; i < NARRATION_CUES.length; i++) {
      expect(NARRATION_CUES[i].startSec).toBeGreaterThan(NARRATION_CUES[i - 1].endSec);
    }
  });

  it('preserves exact canonical wording and excludes Starsilk from Year 3 Fallenstar Prime text', () => {
    const fullTranscript = NARRATION_CUES.map((c) => c.transcript).join(' ');
    expect(fullTranscript).toContain('Your sky is built from your dead.');
    expect(fullTranscript).toContain('Your fate is in our hands.');
    expect(fullTranscript.toLowerCase()).not.toContain('starsilk');
    expect(fullTranscript.toLowerCase()).not.toContain('portal');
    expect(getVisualStageAtTime(252).stage).toBe('closing-card');
  });
});
