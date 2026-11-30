import React, { useMemo, useState } from 'react';
import { createSimulation, seekSimulationToTick } from '../simulation/engine';
import { FORENSIC_CASES } from '../simulation/scenarios';
import type { ScenarioId } from '../simulation/types';
import { PlanetRingScene } from '../renderers/PlanetRingScene';

interface Lesson6ForensicLabProps {
  canonicalTick: number;
  reducedMotion?: boolean;
}

export const Lesson6ForensicLab: React.FC<Lesson6ForensicLabProps> = ({
  canonicalTick,
  reducedMotion = false,
}) => {
  const [selectedCaseId, setSelectedCaseId] = useState<Exclude<ScenarioId, 'canonical-success'>>(
    'case-a-feedstock-starved'
  );
  const [forensicTick, setForensicTick] = useState<number>(320);
  const [selectedHypothesis, setSelectedHypothesis] = useState<string | null>(null);
  const [revealedByCase, setRevealedByCase] = useState<Record<string, boolean>>({});
  const [compareMode, setCompareMode] = useState<'none' | 'side-by-side' | 'overlay'>('side-by-side');

  const meta = useMemo(
    () => FORENSIC_CASES.find((c) => c.scenarioId === selectedCaseId) ?? FORENSIC_CASES[0],
    [selectedCaseId]
  );

  // Isolated deterministic simulation instances — NEVER mutates canonical Fallenstar Prime!
  const caseSimState = useMemo(() => {
    const inst = createSimulation(selectedCaseId);
    seekSimulationToTick(inst, forensicTick);
    return inst;
  }, [selectedCaseId, forensicTick]);

  const referenceSimState = useMemo(() => {
    const inst = createSimulation('canonical-success');
    seekSimulationToTick(inst, forensicTick);
    return inst;
  }, [forensicTick]);

  const cs = caseSimState.state;
  const rs = referenceSimState.state;
  const isRevealed = Boolean(revealedByCase[selectedCaseId]);
  const isHypothesisCorrect = selectedHypothesis === meta.actualCauseTitle;

  return (
    <div className="lesson-frame">
      <div className="lesson-banner">
        <span className="lesson-banner__title">
          LESSON VI — FORENSIC LABORATORY: {meta.specimenCode} ({cs.params.worldName})
        </span>
        <span className="lesson-banner__meta">
          ISOLATED TESTBED · FALLENSTAR PRIME (T+{canonicalTick}) UNALTERED
        </span>
      </div>

      <div className="lesson-body lesson-body--split">
        {/* Left: 3D Demonstration Planet & Optional Reference Overlay */}
        <div className="lesson-viewport-pane" style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
            <PlanetRingScene
              simState={cs}
              planetGrid={caseSimState.grid}
              preset="lesson6-forensic"
              reducedMotion={reducedMotion}
              labelOverlay={`${meta.specimenCode} · T+${forensicTick} · ${cs.metrics.status}`}
            />
          </div>

          {compareMode === 'overlay' && (
            <div
              style={{
                background: '#1d1a16',
                borderTop: '1px solid #4d4336',
                padding: '6px 10px',
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: '#dfd3b7',
              }}
            >
              <strong>OVERLAY DELTA VS CANONICAL REFERENCE (T+{forensicTick}):</strong>{' '}
              Coverage {(cs.metrics.bandCoverage * 100 - rs.metrics.bandCoverage * 100).toFixed(1)}% ·
              Feedstock {(cs.gorevault.refinedFeedstock - rs.gorevault.refinedFeedstock).toFixed(1)}u ·
              Loose {(cs.metrics.looseOrbitalMass - rs.metrics.looseOrbitalMass).toFixed(1)}u ·
              Integrity {((cs.metrics.integrityScore - rs.metrics.integrityScore) * 100).toFixed(1)}%
            </div>
          )}
        </div>

        {/* Right: Forensic Case Selector, Telemetry, Concealed Hypothesis & Comparison */}
        <div className="lesson-plate-pane">
          <div className="plate-card">
            <div className="plate-card__header">
              <h3 className="plate-card__title">Select Demonstration Specimen</h3>
              <span className="tag-model">LAB MODEL CASES A–E</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
              {FORENSIC_CASES.map((c, idx) => (
                <button
                  key={c.scenarioId}
                  type="button"
                  className={`film-btn ${selectedCaseId === c.scenarioId ? 'film-btn--crimson' : ''}`}
                  onClick={() => {
                    setSelectedCaseId(c.scenarioId);
                    setSelectedHypothesis(null);
                  }}
                >
                  Case {String.fromCharCode(65 + idx)}
                </button>
              ))}
            </div>
            <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
              Simulation Inspection Tick: <strong>T+{forensicTick}</strong>
              <input
                type="range"
                min={80}
                max={360}
                step={10}
                value={forensicTick}
                onChange={(e) => setForensicTick(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
          </div>

          {/* Forensic Telemetry (never hides internal clues!) */}
          <div className="plate-card">
            <div className="plate-card__header">
              <h3 className="plate-card__title">Pipeline Forensic Readout</h3>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className={`film-btn ${compareMode === 'side-by-side' ? 'film-btn--active' : ''}`}
                  onClick={() => setCompareMode('side-by-side')}
                >
                  Compare
                </button>
                <button
                  type="button"
                  className={`film-btn ${compareMode === 'overlay' ? 'film-btn--active' : ''}`}
                  onClick={() => setCompareMode('overlay')}
                >
                  Delta
                </button>
              </div>
            </div>
            <div style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', lineHeight: 1.55 }}>
              <div style={{ display: 'grid', gridTemplateColumns: compareMode === 'side-by-side' ? '1.3fr 1fr 1fr' : '1.4fr 1fr', gap: 4 }}>
                <strong>Metric</strong>
                <strong>{meta.specimenCode.replace('SPECIMEN ', '')}</strong>
                {compareMode === 'side-by-side' && <strong>Ref</strong>}

                <span>Gorevault Feedstock</span>
                <span>{cs.gorevault.refinedFeedstock.toFixed(1)}u</span>
                {compareMode === 'side-by-side' && <span>{rs.gorevault.refinedFeedstock.toFixed(1)}u</span>}

                <span>Fallen Slag Residue</span>
                <span>{cs.collapsedSlagResidue.toFixed(1)}u</span>
                {compareMode === 'side-by-side' && <span>{rs.collapsedSlagResidue.toFixed(1)}u</span>}

                <span>Loose Orbital Mass</span>
                <span>{cs.metrics.looseOrbitalMass.toFixed(1)}u</span>
                {compareMode === 'side-by-side' && <span>{rs.metrics.looseOrbitalMass.toFixed(1)}u</span>}

                <span>Band Coverage</span>
                <span>{(cs.metrics.bandCoverage * 100).toFixed(0)}%</span>
                {compareMode === 'side-by-side' && <span>{(rs.metrics.bandCoverage * 100).toFixed(0)}%</span>}

                <span>Geometrically Closed</span>
                <span>{cs.metrics.isGeometricallyClosed ? 'YES' : 'NO'}</span>
                {compareMode === 'side-by-side' && <span>{rs.metrics.isGeometricallyClosed ? 'YES' : 'NO'}</span>}

                <span>Structural Integrity</span>
                <span style={{ color: cs.metrics.integrityScore < 0.6 ? '#7b181b' : 'inherit' }}>
                  {(cs.metrics.integrityScore * 100).toFixed(0)}%
                </span>
                {compareMode === 'side-by-side' && <span>{(rs.metrics.integrityScore * 100).toFixed(0)}%</span>}
              </div>
            </div>
          </div>

          {/* Concealed Hypothesis Check & Cause Reveal */}
          <div className="plate-card">
            <div className="plate-card__header">
              <h3 className="plate-card__title">Forensic Determination</h3>
              <span className="tag-canon">{isRevealed ? 'CAUSE VERIFIED' : 'CAUSE CONCEALED'}</span>
            </div>
            <div style={{ fontSize: 11, marginBottom: 6, color: '#3b342b' }}>
              <em>Observation:</em> {meta.distantAppearanceSummary}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 6 }}>
              {meta.diagnosticOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`film-btn ${selectedHypothesis === opt ? 'film-btn--active' : ''}`}
                  style={{ textAlign: 'left', textTransform: 'none', fontSize: 10 }}
                  onClick={() => setSelectedHypothesis(opt)}
                >
                  {opt}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="film-btn film-btn--crimson"
                onClick={() =>
                  setRevealedByCase((prev) => ({ ...prev, [selectedCaseId]: true }))
                }
              >
                Check &amp; Reveal Cause
              </button>
              {isRevealed && selectedHypothesis && (
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    fontWeight: 700,
                    color: isHypothesisCorrect ? '#2f5732' : '#7b181b',
                  }}
                >
                  {isHypothesisCorrect ? 'HYPOTHESIS CONFIRMED' : 'HYPOTHESIS MISMATCH — REVIEW EVIDENCE'}
                </span>
              )}
            </div>
            {isRevealed && (
              <div
                style={{
                  marginTop: 6,
                  paddingTop: 5,
                  borderTop: '1px solid #9c8f78',
                  fontSize: 11,
                  lineHeight: 1.4,
                }}
              >
                <strong>Verified Cause: {meta.actualCauseTitle}</strong>
                <br />
                {meta.causalChainSummary}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
