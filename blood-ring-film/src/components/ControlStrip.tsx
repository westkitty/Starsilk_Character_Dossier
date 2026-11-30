import React from 'react';
import { CHAPTERS, TOTAL_FILM_DURATION_SEC, type ChapterDefinition } from '../film/timeline';

interface ControlStripProps {
  filmTimeSec: number;
  simTick: number;
  isPlaying: boolean;
  inInspectionMode: boolean;
  soundEnabled: boolean;
  cleanProjection: boolean;
  reducedMotion: boolean;
  showTranscript: boolean;
  isFullscreen: boolean;
  activeChapter: ChapterDefinition;
  onTogglePlay: () => void;
  onRewind: () => void;
  onSeekTime: (sec: number) => void;
  onSelectChapter: (ch: ChapterDefinition) => void;
  onToggleInspection: () => void;
  onToggleSound: () => void;
  onToggleCleanProjection: () => void;
  onToggleReducedMotion: () => void;
  onToggleTranscript: () => void;
  onToggleFullscreen: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const ControlStrip: React.FC<ControlStripProps> = ({
  filmTimeSec,
  simTick,
  isPlaying,
  inInspectionMode,
  soundEnabled,
  cleanProjection,
  reducedMotion,
  showTranscript,
  isFullscreen,
  activeChapter,
  onTogglePlay,
  onRewind,
  onSeekTime,
  onSelectChapter,
  onToggleInspection,
  onToggleSound,
  onToggleCleanProjection,
  onToggleReducedMotion,
  onToggleTranscript,
  onToggleFullscreen,
}) => {
  return (
    <section className="console-strip" aria-label="Projector Screening Console">
      <div className="console-row">
        <div className="console-group">
          <button
            type="button"
            className={`console-btn ${isPlaying && !inInspectionMode ? 'console-btn--active' : ''}`}
            onClick={onTogglePlay}
          >
            {isPlaying && !inInspectionMode ? 'Pause Reel' : 'Run Projector'}
          </button>
          <button type="button" className="console-btn" onClick={onRewind}>
            Rewind
          </button>
          <button
            type="button"
            className={`console-btn ${inInspectionMode ? 'console-btn--inspect' : ''}`}
            onClick={onToggleInspection}
          >
            {inInspectionMode ? 'Exit Inspection' : 'Inspect Frame'}
          </button>
        </div>

        <div className="console-group">
          <button
            type="button"
            className={`console-btn ${soundEnabled ? 'console-btn--active' : ''}`}
            onClick={onToggleSound}
          >
            Sound: {soundEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            className={`console-btn ${cleanProjection ? 'console-btn--active' : ''}`}
            onClick={onToggleCleanProjection}
          >
            Clean Gate: {cleanProjection ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            className={`console-btn ${reducedMotion ? 'console-btn--active' : ''}`}
            onClick={onToggleReducedMotion}
          >
            Reduced Motion
          </button>
          <button
            type="button"
            className={`console-btn ${showTranscript ? 'console-btn--active' : ''}`}
            onClick={onToggleTranscript}
          >
            Transcript
          </button>
          <button type="button" className="console-btn" onClick={onToggleFullscreen}>
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen 4:3'}
          </button>
        </div>
      </div>

      {/* Scrubber & Clock Readout */}
      <div className="timeline-track-wrap">
        <span>
          {formatClock(filmTimeSec)} / {formatClock(TOTAL_FILM_DURATION_SEC)}
        </span>
        <input
          type="range"
          min={0}
          max={TOTAL_FILM_DURATION_SEC}
          step={0.25}
          value={filmTimeSec}
          aria-label="Film reel timeline position"
          className="timeline-slider"
          onChange={(e) => onSeekTime(Number(e.target.value))}
        />
        <span>SIM T+{simTick}</span>
      </div>

      {/* Chapter Selection Strip */}
      <div className="chapter-strip" role="navigation" aria-label="Film chapters">
        {CHAPTERS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            title={`${ch.roman}: ${ch.title}`}
            className={`chapter-chip ${activeChapter.id === ch.id ? 'chapter-chip--active' : ''}`}
            onClick={() => onSelectChapter(ch)}
          >
            {ch.shortLabel}
          </button>
        ))}
      </div>
    </section>
  );
};
