import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getTargetSimTickForFilmTime,
  getVisualStageAtTime,
  isInSilenceWindow,
  TOTAL_FILM_DURATION_SEC,
  type ChapterDefinition,
} from './film/timeline';
import {
  createSimulation,
  seekSimulationToTick,
  type SimulationInstance,
} from './simulation/engine';
import type { SimulationState } from './simulation/types';
import { ProjectorSoundEngine } from './audio/SoundEngine';
import { ProjectorViewport } from './components/ProjectorViewport';
import { ClassroomDiorama } from './components/ClassroomDiorama';
import { PlanetRingScene } from './renderers/PlanetRingScene';
import { Lesson1InventoryPanel } from './components/Lesson1InventoryPanel';
import { Lesson2DrakkenPlates, type CutawayTarget } from './components/Lesson2DrakkenPlates';
import { Lesson5SpecimenInspector } from './components/Lesson5SpecimenInspector';
import { Lesson6ForensicLab } from './components/Lesson6ForensicLab';
import { ControlStrip } from './components/ControlStrip';
import { TranscriptDrawer } from './components/TranscriptDrawer';

export const App: React.FC = () => {
  // Canonical Fallenstar Prime simulation (strictly immutable baseline reference for Lesson 6)
  const simRef = useRef<SimulationInstance | null>(null);
  if (!simRef.current) {
    simRef.current = createSimulation('canonical-success');
  }

  const soundRef = useRef<ProjectorSoundEngine | null>(null);
  if (!soundRef.current) {
    soundRef.current = new ProjectorSoundEngine();
  }

  const roomRef = useRef<HTMLDivElement | null>(null);

  const [filmTimeSec, setFilmTimeSec] = useState<number>(0);
  const [simState, setSimState] = useState<SimulationState>(() => simRef.current!.state);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [inInspectionMode, setInInspectionMode] = useState<boolean>(false);
  const [wasPlayingBeforeInspect, setWasPlayingBeforeInspect] = useState<boolean>(false);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [cleanProjection, setCleanProjection] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });
  const [showTranscript, setShowTranscript] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Interactive selections preserved cleanly across film / inspection transitions
  const [selectedRegionIndex, setSelectedRegionIndex] = useState<number | null>(null);
  const [selectedSectorIndex, setSelectedSectorIndex] = useState<number>(17);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>('BATCH-01');
  const [lesson2Cutaway, setLesson2Cutaway] = useState<CutawayTarget>('none');
  const [inspectedPacket, setInspectedPacket] = useState<{
    packetId: string;
    batchId: string;
  } | null>(null);
  const [lesson4Angle, setLesson4Angle] = useState<'equatorial' | 'seam'>('equatorial');
  const [lightAzimuthDeg, setLightAzimuthDeg] = useState<number>(48);
  const [sectionCutAngleDeg, setSectionCutAngleDeg] = useState<number>(170);

  // Seek deterministic simulation strictly to match film clock (never mutating or duplicating mass)
  const syncSimToFilmTime = useCallback((sec: number) => {
    const inst = simRef.current!;
    const targetTick = getTargetSimTickForFilmTime(sec);
    const updated = seekSimulationToTick(inst, targetTick);
    setSimState(updated);
  }, []);

  // Main deterministic film clock loop (paused whenever isPlaying === false OR inInspectionMode === true)
  useEffect(() => {
    if (!isPlaying || inInspectionMode) {
      soundRef.current?.syncPlayback(filmTimeSec, false, inInspectionMode, cleanProjection);
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      setFilmTimeSec((prev) => {
        const next = prev + dt;
        if (next >= TOTAL_FILM_DURATION_SEC) {
          setIsPlaying(false);
          syncSimToFilmTime(TOTAL_FILM_DURATION_SEC);
          soundRef.current?.pauseAllNarration();
          soundRef.current?.playProjectorStopClunk();
          return TOTAL_FILM_DURATION_SEC;
        }
        syncSimToFilmTime(next);
        soundRef.current?.syncPlayback(next, true, false, cleanProjection);
        return next;
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, inInspectionMode, cleanProjection, syncSimToFilmTime]);

  // Keep audio synced when scrubbing while paused
  useEffect(() => {
    if (!isPlaying || inInspectionMode) {
      soundRef.current?.syncPlayback(filmTimeSec, false, inInspectionMode, cleanProjection);
    }
  }, [filmTimeSec, isPlaying, inInspectionMode, cleanProjection]);

  // Clean up sound engine on unmount
  useEffect(() => {
    return () => {
      soundRef.current?.dispose();
    };
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const enterInspection = useCallback(() => {
    if (inInspectionMode) return;
    setWasPlayingBeforeInspect(isPlaying);
    setInInspectionMode(true);
    soundRef.current?.pauseAllNarration();
  }, [inInspectionMode, isPlaying]);

  const exitInspection = useCallback(() => {
    if (!inInspectionMode) return;
    setInInspectionMode(false);
    setInspectedPacket(null);
    setLesson2Cutaway('none');
    if (wasPlayingBeforeInspect) {
      soundRef.current?.unlock();
      setIsPlaying(true);
    }
  }, [inInspectionMode, wasPlayingBeforeInspect]);

  const handleTogglePlay = () => {
    soundRef.current?.unlock();
    if (inInspectionMode) {
      exitInspection();
      setIsPlaying(true);
      return;
    }
    if (filmTimeSec >= TOTAL_FILM_DURATION_SEC - 0.1) {
      setFilmTimeSec(0);
      syncSimToFilmTime(0);
    }
    setIsPlaying((p) => !p);
  };

  const handleRewind = () => {
    soundRef.current?.unlock();
    setInInspectionMode(false);
    setLesson2Cutaway('none');
    setInspectedPacket(null);
    setFilmTimeSec(0);
    syncSimToFilmTime(0);
  };

  const handleSeekTime = (sec: number) => {
    const clamped = Math.min(TOTAL_FILM_DURATION_SEC, Math.max(0, sec));
    setLesson2Cutaway('none');
    setInspectedPacket(null);
    setFilmTimeSec(clamped);
    syncSimToFilmTime(clamped);
  };

  const handleSelectChapter = (ch: ChapterDefinition) => {
    soundRef.current?.unlock();
    setLesson2Cutaway('none');
    setInspectedPacket(null);
    // Jump cleanly to chapter opening beat
    const targetSec = ch.id === 'opening' ? 2.6 : ch.startSec + 0.15;
    setFilmTimeSec(targetSec);
    syncSimToFilmTime(targetSec);
  };

  const handleToggleSound = () => {
    soundRef.current?.unlock();
    setSoundEnabled((prev) => {
      const next = !prev;
      soundRef.current?.setSoundEnabled(next);
      return next;
    });
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement && roomRef.current) {
      void roomRef.current.requestFullscreen().catch(() => {});
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  };

  const { stage, chapter, chapterProgress, splicePulse, dissolveAlpha } =
    getVisualStageAtTime(filmTimeSec);

  const silenceActive = isInSilenceWindow(filmTimeSec);

  return (
    <main
      ref={roomRef}
      className={`screening-room ${isFullscreen ? 'screening-room--fullscreen' : ''}`}
    >
      {/* Subtle Top Archival Archive Header Outside the 4:3 Frame */}
      <header className="room-header">
        <span>
          <span className="room-header__badge">OFFICE OF APPROVED SCIENTIFIC INSTRUCTION</span> · CITIZEN ARCHIVE FILM REEL
        </span>
        <span>
          {chapter.roman}: {chapter.title} · FALLENSTAR PRIME T+{simState.tick}
        </span>
      </header>

      {/* Primary 4:3 Projector Aperture */}
      <ProjectorViewport
        isPlaying={isPlaying}
        inInspectionMode={inInspectionMode}
        cleanProjection={cleanProjection}
        reducedMotion={reducedMotion}
        splicePulse={splicePulse}
        dissolveAlpha={dissolveAlpha}
        filmTimeSec={filmTimeSec}
      >
        {(stage === 'projector-leader' ||
          stage === 'title-card' ||
          stage === 'classroom-intro' ||
          stage === 'conclusion-classroom' ||
          stage === 'closing-card') && (
          <ClassroomDiorama
            mode={stage}
            progress={chapterProgress}
            simState={simState}
            reducedMotion={reducedMotion}
          />
        )}

        {stage === 'lesson-1-inventory' && (
          <div className="lesson-frame">
            <div className="lesson-banner">
              <span className="lesson-banner__title">
                LESSON I — THE WORLD AS INVENTORY (FALLENSTAR PRIME)
              </span>
              <span className="lesson-banner__meta">
                CLICK PLANET OR SECTOR TO INSPECT CONVERTIBLE POOLS
              </span>
            </div>
            <div className="lesson-body lesson-body--split">
              <div className="lesson-viewport-pane">
                <PlanetRingScene
                  simState={simState}
                  planetGrid={simRef.current!.grid}
                  preset="inventory-orbit"
                  selectedRegionIndex={selectedRegionIndex}
                  onSelectRegion={(rIdx) => {
                    setSelectedRegionIndex(rIdx);
                    enterInspection();
                  }}
                  reducedMotion={reducedMotion}
                  labelOverlay={`FALLENSTAR PRIME · CONVERTIBLE REMAINING: ${simState.sourceTotals.totalHarvestableMass.toFixed(1)}u`}
                />
              </div>
              <Lesson1InventoryPanel
                simState={simState}
                selectedRegionIndex={selectedRegionIndex}
                selectedBatchId={selectedBatchId}
                onSelectRegion={(r) => {
                  setSelectedRegionIndex(r);
                  if (r !== null) enterInspection();
                }}
                onSelectBatch={(b) => {
                  setSelectedBatchId(b);
                }}
              />
            </div>
          </div>
        )}

        {stage === 'lesson-2-drakken-plates' && (
          <Lesson2DrakkenPlates
            simState={simState}
            activeCutaway={lesson2Cutaway}
            selectedBatchId={selectedBatchId}
            onSelectCutaway={(target) => {
              setLesson2Cutaway(target);
              if (target !== 'none') {
                enterInspection();
              } else {
                exitInspection();
              }
            }}
            onSelectBatch={(b) => setSelectedBatchId(b)}
          />
        )}

        {stage === 'lesson-3-ascent' && (
          <div className="lesson-frame">
            <div className="lesson-banner">
              <span className="lesson-banner__title">
                LESSON III — FROM SURFACE TO SKY (CONTINUOUS ATMOSPHERIC EXTRUSION)
              </span>
              <span className="lesson-banner__meta">
                ALTITUDE STAGE:{' '}
                {chapterProgress < 0.34
                  ? 'SURFACE RINGTHROAT CORRIDOR'
                  : chapterProgress < 0.68
                    ? 'UPPER ATMOSPHERIC BRAIDED PLUMES'
                    : 'EQUATORIAL ORBITAL ACCUMULATION'}
              </span>
            </div>
            <div className="lesson-body lesson-body--split">
              <div className="lesson-viewport-pane">
                <PlanetRingScene
                  simState={simState}
                  planetGrid={simRef.current!.grid}
                  preset="ascent-trajectory"
                  chapterProgress={chapterProgress}
                  selectedSectorIndex={selectedSectorIndex}
                  onInspectPacket={(packetId, batchId) => {
                    setInspectedPacket({ packetId, batchId });
                    enterInspection();
                  }}
                  onSelectSector={(idx) => {
                    setSelectedSectorIndex(idx);
                    enterInspection();
                  }}
                  reducedMotion={reducedMotion}
                  labelOverlay={`ACTIVE RISING PACKETS: ${simState.ringthroat.packets.length} · LOOSE ORBITAL MASS: ${simState.metrics.looseOrbitalMass.toFixed(1)}u`}
                />
              </div>

              <div className="lesson-plate-pane">
                <div className="plate-card">
                  <div className="plate-card__header">
                    <h3 className="plate-card__title">Surface-to-Orbit Transport</h3>
                    <span className="tag-canon">NO PRE-BUILT RING</span>
                  </div>
                  <div style={{ fontSize: 11, lineHeight: 1.5 }}>
                    <div>Extrusion Pressure: <strong>{(simState.ringthroat.extrusionPressure * 100).toFixed(0)}%</strong></div>
                    <div>Active Rising Packets: <strong>{simState.ringthroat.packets.length}</strong></div>
                    <div>Delivered to Orbit: <strong>{simState.ringthroat.totalDeliveredToOrbit.toFixed(1)} u</strong></div>
                    <div>Loose Orbital Debris: <strong>{simState.metrics.looseOrbitalMass.toFixed(1)} u</strong></div>
                    <div>Early Shaped Partial Arcs: <strong>{simState.metrics.shapedBandMass.toFixed(1)} u</strong></div>
                  </div>
                </div>

                <div className="plate-card">
                  <div className="plate-card__header">
                    <h3 className="plate-card__title">Packet &amp; Arc Inspection</h3>
                    <span className="tag-model">CLICK PACKET IN VIEWPORT</span>
                  </div>
                  {inspectedPacket ? (
                    <div style={{ fontSize: 11, lineHeight: 1.45 }}>
                      <div>Packet ID: <strong>{inspectedPacket.packetId}</strong></div>
                      <div>Origin Batch: <strong>{inspectedPacket.batchId}</strong></div>
                      <div>Film Position: <strong>{filmTimeSec.toFixed(1)}s</strong> (exact camera &amp; state frozen)</div>
                      <button
                        type="button"
                        className="film-btn film-btn--crimson"
                        style={{ marginTop: 6 }}
                        onClick={exitInspection}
                      >
                        Resume Ascent From Exact Point
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: 11, color: '#4c4337', lineHeight: 1.45 }}>
                      Click any ascending red-black extrusion packet or early orbital arc segment in the viewport to pause playback and inspect its upstream Gorevault origin without altering trajectory state.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {stage === 'lesson-4-orbital-closure' && (
          <div className="lesson-frame">
            <div className="lesson-banner">
              <span className="lesson-banner__title">
                LESSON IV — CLOSING THE RING (36 ANGULAR ORBITAL SECTORS)
              </span>
              <span className="lesson-banner__meta">
                {silenceActive
                  ? 'SILENCE — OBSERVING FINAL SEAM CLOSURE'
                  : `STATUS: ${simState.metrics.status}`}
              </span>
            </div>
            <div className="lesson-body lesson-body--split">
              <div className="lesson-viewport-pane">
                <PlanetRingScene
                  simState={simState}
                  planetGrid={simRef.current!.grid}
                  preset={lesson4Angle === 'seam' ? 'lesson4-seam-focus' : 'lesson4-equatorial'}
                  selectedSectorIndex={selectedSectorIndex}
                  onSelectSector={(idx) => {
                    setSelectedSectorIndex(idx);
                    enterInspection();
                  }}
                  reducedMotion={reducedMotion}
                  labelOverlay={
                    simState.metrics.isGeometricallyClosed
                      ? `SEAM CLOSED AT T+${simState.metrics.seamClosedTick} · COOLING GLAZE: ${(simState.metrics.coolingProgress * 100).toFixed(0)}%`
                      : `OPEN SEAM BREACH: ${(simState.metrics.seamGapWidthRatio * 100).toFixed(0)}% · COVERAGE ${(simState.metrics.bandCoverage * 100).toFixed(0)}%`
                  }
                />
              </div>

              <div className="lesson-plate-pane">
                <div className="plate-card">
                  <div className="plate-card__header">
                    <h3 className="plate-card__title">Observation Angle &amp; Closure State</h3>
                    <span className="tag-canon">SIM-DRIVEN GEOMETRY</span>
                  </div>
                  <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                    <button
                      type="button"
                      className={`film-btn ${lesson4Angle === 'equatorial' ? 'film-btn--active' : ''}`}
                      onClick={() => setLesson4Angle('equatorial')}
                    >
                      Equatorial Overview
                    </button>
                    <button
                      type="button"
                      className={`film-btn ${lesson4Angle === 'seam' ? 'film-btn--crimson' : ''}`}
                      onClick={() => setLesson4Angle('seam')}
                    >
                      Final Seam Sector
                    </button>
                  </div>

                  <div className="pool-bar-row">
                    <span>Geometric Closure</span>
                    <div className="pool-bar-track">
                      <div
                        className="pool-bar-fill"
                        style={{ width: `${simState.metrics.continuityScore * 100}%`, background: '#8c1e22' }}
                      />
                    </div>
                    <span>{simState.metrics.isGeometricallyClosed ? 'CLOSED' : `${(simState.metrics.continuityScore * 100).toFixed(0)}%`}</span>
                  </div>

                  <div className="pool-bar-row">
                    <span>Structural Integrity</span>
                    <div className="pool-bar-track">
                      <div
                        className="pool-bar-fill"
                        style={{ width: `${simState.metrics.integrityScore * 100}%`, background: '#495344' }}
                      />
                    </div>
                    <span>{(simState.metrics.integrityScore * 100).toFixed(0)}%</span>
                  </div>

                  <div className="pool-bar-row">
                    <span>Vitrified Cooling</span>
                    <div className="pool-bar-track">
                      <div
                        className="pool-bar-fill"
                        style={{ width: `${simState.metrics.coolingProgress * 100}%`, background: '#bc7036' }}
                      />
                    </div>
                    <span>{(simState.metrics.coolingProgress * 100).toFixed(0)}%</span>
                  </div>
                </div>

                {/* Cooling Cross-Section Preview */}
                <div className="plate-card">
                  <div className="plate-card__header">
                    <h3 className="plate-card__title">Sector {selectedSectorIndex + 1} Cooling Cross-Section</h3>
                    <span className="tag-model">36-SECTOR ARRAY</span>
                  </div>
                  <svg viewBox="0 0 240 66" style={{ width: '100%', height: 60, marginBottom: 4, background: '#e7dcc3', border: '1px solid #8a7c64' }}>
                    <rect
                      x="18"
                      y="10"
                      width="112"
                      height="46"
                      rx="10"
                      fill="#621417"
                      stroke="#bc7036"
                      strokeWidth={1.5 + (simState.segments[selectedSectorIndex]?.crustSolidification ?? 0) * 3.5}
                    />
                    <ellipse
                      cx="74"
                      cy="33"
                      rx={36 - (simState.segments[selectedSectorIndex]?.crustSolidification ?? 0) * 12}
                      ry={12 - (simState.segments[selectedSectorIndex]?.crustSolidification ?? 0) * 4}
                      fill={
                        (simState.segments[selectedSectorIndex]?.temperature ?? 1) > 0.45
                          ? '#9d3124'
                          : '#1c0607'
                      }
                    />
                    <text x="140" y="25" fill="#1e1b18" fontFamily="Courier Prime, monospace" fontSize="9">
                      GLAZE: {((simState.segments[selectedSectorIndex]?.crustSolidification ?? 0) * 100).toFixed(0)}%
                    </text>
                    <text x="140" y="40" fill="#7b181b" fontFamily="Courier Prime, monospace" fontSize="9">
                      RIBS: {((simState.segments[selectedSectorIndex]?.ribStrength ?? 0) * 100).toFixed(0)}%
                    </text>
                    <text x="140" y="54" fill="#463e35" fontFamily="Courier Prime, monospace" fontSize="9">
                      VOIDS: {((simState.segments[selectedSectorIndex]?.voidFraction ?? 0) * 100).toFixed(0)}%
                    </text>
                  </svg>
                  <div style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', lineHeight: 1.4 }}>
                    <div>Shaped Mass: {simState.segments[selectedSectorIndex]?.shapedMaterial.toFixed(2)} u · Click any orbital sector to inspect</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {stage === 'lesson-5-specimen' && (
          <div className="lesson-frame">
            <div className="lesson-banner">
              <span className="lesson-banner__title">
                LESSON V — EXAMINING THE FINISHED ARTICLE (FIVE LINKED SCALES)
              </span>
              <span className="lesson-banner__meta">
                PERSISTENT SECTOR {selectedSectorIndex + 1} · EXTERNAL ILLUMINATION {lightAzimuthDeg}°
              </span>
            </div>
            <div className="lesson-body lesson-body--split">
              <div className="lesson-viewport-pane">
                <PlanetRingScene
                  simState={simState}
                  planetGrid={simRef.current!.grid}
                  preset="lesson5-closeup"
                  selectedSectorIndex={selectedSectorIndex}
                  lightAzimuthDeg={lightAzimuthDeg}
                  sectionCutAngleDeg={sectionCutAngleDeg}
                  onSelectSector={(idx) => {
                    setSelectedSectorIndex(idx);
                    setSectionCutAngleDeg(Math.round((idx / 36) * 360));
                  }}
                  reducedMotion={reducedMotion}
                  labelOverlay={`CROSS-SECTION PLANE @ SECTOR ${selectedSectorIndex + 1} · NO INTERNAL EMISSION`}
                />
                {/* Classroom Material Sample Tray Inset (transitions into completed ring inspection) */}
                <div
                  style={{
                    position: 'absolute',
                    top: 10,
                    left: 10,
                    background: 'rgba(26, 22, 18, 0.90)',
                    border: '1px solid #9b7a3f',
                    padding: '6px 8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    pointerEvents: 'none',
                  }}
                >
                  <svg viewBox="0 0 64 40" width="46" height="28">
                    <rect x="2" y="2" width="60" height="36" fill="#231c17" stroke="#80653a" strokeWidth="1.5" />
                    <polygon points="10,28 24,10 52,12 42,30" fill="#6d1417" stroke="#bc7036" strokeWidth="1.5" />
                  </svg>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, lineHeight: 1.35, color: '#dfd3b7' }}>
                    <div><strong>CLASSROOM SPECIMEN TRAY</strong></div>
                    <div>Reflective Vitrified Fragment (No Glow)</div>
                  </div>
                </div>
              </div>
              <Lesson5SpecimenInspector
                simState={simState}
                selectedSectorIndex={selectedSectorIndex}
                onSelectSector={setSelectedSectorIndex}
                lightAzimuthDeg={lightAzimuthDeg}
                onChangeLightAzimuth={setLightAzimuthDeg}
                sectionCutAngleDeg={sectionCutAngleDeg}
                onChangeSectionCutAngle={setSectionCutAngleDeg}
              />
            </div>
          </div>
        )}

        {stage === 'lesson-6-forensic-lab' && (
          <Lesson6ForensicLab canonicalTick={simState.tick} reducedMotion={reducedMotion} />
        )}

        {stage === 'conclusion-sky' && (
          <div style={{ position: 'relative', width: '100%', height: '100%' }}>
            <PlanetRingScene
              simState={simState}
              planetGrid={simRef.current!.grid}
              preset="conclusion-surface-sky"
              lightAzimuthDeg={64}
              reducedMotion={reducedMotion}
            />
            {/* Separate Architectural Attribution Overlay Preserving Exact Doctrine Distinction */}
            <div
              style={{
                position: 'absolute',
                left: 24,
                right: 24,
                bottom: 22,
                background: 'rgba(22, 19, 16, 0.90)',
                border: '1px solid #9b7a3f',
                padding: '12px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  letterSpacing: '0.12em',
                  color: '#c9b48a',
                  textTransform: 'uppercase',
                }}
              >
                DRAKKEN DOCTRINE INSCRIPTION (ATTRIBUTED TO CONQUERING ARCHITECTS — DISTINCT FROM ADMINISTRATION TEXT)
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 'clamp(16px, 2vw, 22px)',
                  color: '#f2ead7',
                  fontStyle: 'italic',
                }}
              >
                &ldquo;Your sky is built from your dead.&rdquo;
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  color: '#b7ac96',
                }}
              >
                FALLENSTAR PRIME · YEAR 3 OF THE BLOOD ECLIPSE WAR · IRREVERSIBLE VITRIFIED ORBITAL BAND
              </div>
            </div>
          </div>
        )}
      </ProjectorViewport>

      {/* External Screening Room Console Strip */}
      <ControlStrip
        filmTimeSec={filmTimeSec}
        simTick={simState.tick}
        isPlaying={isPlaying}
        inInspectionMode={inInspectionMode}
        soundEnabled={soundEnabled}
        cleanProjection={cleanProjection}
        reducedMotion={reducedMotion}
        showTranscript={showTranscript}
        isFullscreen={isFullscreen}
        activeChapter={chapter}
        onTogglePlay={handleTogglePlay}
        onRewind={handleRewind}
        onSeekTime={handleSeekTime}
        onSelectChapter={handleSelectChapter}
        onToggleInspection={() => (inInspectionMode ? exitInspection() : enterInspection())}
        onToggleSound={handleToggleSound}
        onToggleCleanProjection={() => setCleanProjection((c) => !c)}
        onToggleReducedMotion={() => setReducedMotion((r) => !r)}
        onToggleTranscript={() => setShowTranscript((s) => !s)}
        onToggleFullscreen={handleToggleFullscreen}
      />

      {/* Accessible Narration Transcript Outside the 4:3 Aperture */}
      {showTranscript && (
        <TranscriptDrawer
          filmTimeSec={filmTimeSec}
          simState={simState}
          onJumpToCue={(startSec) => {
            soundRef.current?.unlock();
            handleSeekTime(startSec);
          }}
        />
      )}
    </main>
  );
};
export default App;
