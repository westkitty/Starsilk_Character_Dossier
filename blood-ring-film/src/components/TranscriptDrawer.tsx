import React from 'react';
import { NARRATION_CUES, SILENCE_WINDOW, isInSilenceWindow } from '../film/timeline';
import type { SimulationState } from '../simulation/types';

interface TranscriptDrawerProps {
  filmTimeSec: number;
  simState: SimulationState;
  onJumpToCue: (startSec: number) => void;
}

export const TranscriptDrawer: React.FC<TranscriptDrawerProps> = ({
  filmTimeSec,
  simState,
  onJumpToCue,
}) => {
  const inSilence = isInSilenceWindow(filmTimeSec);

  return (
    <aside className="transcript-drawer" aria-label="Accessible Narration Transcript and Mass Ledger">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid #3a3228',
          paddingBottom: 6,
          marginBottom: 8,
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
        }}
      >
        <span>ACCESSIBLE NARRATION TRANSCRIPT (NO IN-FRAME SUBTITLES)</span>
        <span style={{ color: '#c4a976' }}>
          FALLENSTAR PRIME STATUS: {simState.metrics.status} · MASS DRIFT:{' '}
          {simState.conservation.systemError.toExponential(1)}u
        </span>
      </div>

      {inSilence && (
        <div
          className="transcript-cue transcript-cue--active"
          style={{ fontStyle: 'italic', color: '#e5b887' }}
        >
          [{SILENCE_WINDOW.startSec.toFixed(1)}s – {SILENCE_WINDOW.endSec.toFixed(1)}s] DELIBERATE SILENCE — FINAL ORBITAL SEAM CLOSURE IN PROGRESS (NO COMMENTARY)
        </div>
      )}

      {NARRATION_CUES.map((cue) => {
        const active = filmTimeSec >= cue.startSec && filmTimeSec <= cue.endSec;
        return (
          <div
            key={cue.id}
            className={`transcript-cue ${active ? 'transcript-cue--active' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => onJumpToCue(cue.startSec)}
          >
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#9f8f72', marginBottom: 2 }}>
              [{cue.startSec.toFixed(1)}s · {cue.chapterId.toUpperCase()}] {cue.speakerLabel}
            </div>
            <div>{cue.transcript}</div>
          </div>
        );
      })}
    </aside>
  );
};
