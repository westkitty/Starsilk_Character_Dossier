import React from 'react';
import type { SimulationState } from '../simulation/types';

export type CutawayTarget = 'none' | 'gorevault' | 'ringthroat';

interface Lesson2DrakkenPlatesProps {
  simState: SimulationState;
  activeCutaway: CutawayTarget;
  selectedBatchId: string | null;
  onSelectCutaway: (target: CutawayTarget) => void;
  onSelectBatch: (batchId: string | null) => void;
}

export const Lesson2DrakkenPlates: React.FC<Lesson2DrakkenPlatesProps> = ({
  simState,
  activeCutaway,
  selectedBatchId,
  onSelectCutaway,
  onSelectBatch,
}) => {
  const gv = simState.gorevault;
  const rt = simState.ringthroat;
  const flowWidth = Math.min(18, 4 + gv.refinedFeedstock * 0.25 + rt.extrusionPressure * 6);
  const pulseOffset = (simState.tick * 7) % 36;

  const activeBatch = selectedBatchId
    ? simState.tracedBatches.find((b) => b.id === selectedBatchId) ?? null
    : null;

  if (activeCutaway !== 'none') {
    const isGv = activeCutaway === 'gorevault';
    return (
      <div className="lesson-frame">
        <div className="lesson-banner">
          <span className="lesson-banner__title">
            {isGv
              ? 'PLATE II-A CUTAWAY: GOREVAULT (GEO C · ATMO D · BIO S)'
              : 'PLATE II-B CUTAWAY: RINGTHROAT (GEO B · ATMO A · BIO C)'}
          </span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="tag-model" style={{ background: '#26211c', color: '#e5d4b3' }}>
              ILLUSTRATIVE RECONSTRUCTION — INTERNAL LAYOUT NOT CANON
            </span>
            <button
              type="button"
              className="film-btn film-btn--crimson"
              onClick={() => onSelectCutaway('none')}
            >
              Return to Dual Plates
            </button>
          </div>
        </div>

        <div className="lesson-body lesson-body--split">
          <div
            className="lesson-viewport-pane"
            style={{ background: '#e5d9bd', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}
          >
            {isGv ? (
              <svg viewBox="0 0 540 420" style={{ width: '100%', height: '100%' }}>
                <rect width="540" height="420" fill="#e6dabf" stroke="#5f5546" strokeWidth="2" />
                <text x="18" y="26" fill="#2c241d" fontFamily="Oswald, sans-serif" fontSize="15" letterSpacing="1.5">
                  SECTIONAL SCHEMATIC: GOREVAULT RENDERING CAVITY (LAB MODEL)
                </text>
                {/* Armored Carapace Cross-Section */}
                <path
                  d="M 55,270 Q 45,140 165,98 Q 315,72 440,130 Q 490,205 468,308 L 72,308 Z"
                  fill="#495344"
                  stroke="#1f1b18"
                  strokeWidth="3.5"
                />
                {/* Chamber 1: Collection Intake Maw */}
                <path d="M 58,240 L 145,215 L 145,280 L 72,294 Z" fill="#6f4634" stroke="#1f1b18" strokeWidth="2" />
                <text x="72" y="210" fill="#1f1b18" fontFamily="Courier Prime, monospace" fontSize="10">
                  1. INTAKE MAW ({gv.collectedOrganics.toFixed(1)}u)
                </text>

                {/* Chamber 2: Mechanical & Enzymatic Separator */}
                <ellipse cx="220" cy="195" rx="56" ry="44" fill="#6b5e49" stroke="#1f1b18" strokeWidth="2" />
                <ellipse
                  cx="220"
                  cy="195"
                  rx="42"
                  ry={Math.max(10, 32 * gv.chamberLoad.separator)}
                  fill="#8b2824"
                  opacity="0.85"
                />
                <text x="172" y="138" fill="#1f1b18" fontFamily="Courier Prime, monospace" fontSize="10">
                  2. FRACTION SEPARATOR
                </text>

                {/* Chamber 3: High-Heat Rendering Vat (Bone Ash + Bio Oils) */}
                <rect x="296" y="155" width="76" height="86" rx="4" fill="#3b3630" stroke="#1f1b18" strokeWidth="2" />
                <rect
                  x="300"
                  y={238 - Math.max(8, 72 * gv.chamberLoad.reservoir)}
                  width="68"
                  height={Math.max(8, 72 * gv.chamberLoad.reservoir)}
                  fill="#7b181b"
                />
                <text x="292" y="142" fill="#1f1b18" fontFamily="Courier Prime, monospace" fontSize="10">
                  3. STABILIZATION VAT
                </text>

                {/* Chamber 4: Prepared Feedstock Manifold Output */}
                <path d="M 388,218 L 495,218 L 495,248 L 388,248 Z" fill="#7c3b28" stroke="#1f1b18" strokeWidth="2" />
                <text x="380" y="270" fill="#7b181b" fontFamily="Courier Prime, monospace" fontSize="10" fontWeight="700">
                  4. FEEDSTOCK OUT ({gv.refinedFeedstock.toFixed(1)}u) →
                </text>

                {/* Active Traced Batch Indicator */}
                {activeBatch && (
                  <g>
                    <circle
                      cx={
                        activeBatch.stage === 'gorevault-intake'
                          ? 105
                          : activeBatch.stage === 'gorevault-separation'
                            ? 220
                            : activeBatch.stage === 'gorevault-stabilized'
                              ? 334
                              : 448
                      }
                      cy="218"
                      r="11"
                      fill="#bc7036"
                      stroke="#1f1b18"
                      strokeWidth="2"
                    />
                    <text x="20" y="390" fill="#7b181b" fontFamily="Courier Prime, monospace" fontSize="11" fontWeight="700">
                      TRACED BATCH {activeBatch.id}: {activeBatch.stage.toUpperCase()}
                    </text>
                  </g>
                )}

                <text x="18" y="346" fill="#3a332b" fontFamily="Courier Prime, monospace" fontSize="10">
                  CANON FUNCTION: Collection, separation, rendering, storage, stabilization, feedstock output.
                </text>
                <text x="18" y="364" fill="#3a332b" fontFamily="Courier Prime, monospace" fontSize="10">
                  CYCLE DURATION: 3 days – 2 months · Internal chamber arrangement is illustrative.
                </text>
              </svg>
            ) : (
              <svg viewBox="0 0 540 420" style={{ width: '100%', height: '100%' }}>
                <rect width="540" height="420" fill="#e6dabf" stroke="#5f5546" strokeWidth="2" />
                <text x="18" y="26" fill="#2c241d" fontFamily="Oswald, sans-serif" fontSize="15" letterSpacing="1.5">
                  SECTIONAL SCHEMATIC: RINGTHROAT EXTRUSION COLUMN (LAB MODEL)
                </text>
                {/* Upright Ringthroat Dorsal Spines & Atmospheric Gullet */}
                <path
                  d="M 150,365 L 188,200 L 242,58 L 310,64 L 355,215 L 405,365 Z"
                  fill="#3d4949"
                  stroke="#1f1b18"
                  strokeWidth="3.5"
                />
                {/* Feedstock Intake Port */}
                <path d="M 48,308 L 210,308 L 222,340 L 48,340 Z" fill="#7c3b28" stroke="#1f1b18" strokeWidth="2" />
                <text x="22" y="294" fill="#1f1b18" fontFamily="Courier Prime, monospace" fontSize="10">
                  1. FEEDSTOCK INTAKE ({rt.queuedForLift.toFixed(1)}u)
                </text>

                {/* Vertical Compression & Braided Lift Conduit */}
                <path
                  d="M 244,335 Q 262,215 266,70 L 294,70 Q 290,215 304,335 Z"
                  fill="#291213"
                  stroke="#1f1b18"
                  strokeWidth="2"
                />
                {rt.isActive && (
                  <line
                    x1="276"
                    y1="328"
                    x2="280"
                    y2="24"
                    stroke="#a42823"
                    strokeWidth={6 + rt.extrusionPressure * 8}
                    strokeDasharray="16 10"
                    strokeDashoffset={-pulseOffset}
                  />
                )}
                <text x="322" y="236" fill="#1f1b18" fontFamily="Courier Prime, monospace" fontSize="10">
                  2. COMPRESSION THROAT
                </text>
                <text x="322" y="138" fill="#7b181b" fontFamily="Courier Prime, monospace" fontSize="10" fontWeight="700">
                  3. ATMOSPHERIC EXTRUSION ({rt.packets.length} active packets)
                </text>
                <text x="18" y="394" fill="#3a332b" fontFamily="Courier Prime, monospace" fontSize="10">
                  CANON FUNCTION: Intake, lift conduits, orbital delivery (6 hours – 9 days). Illustrative internals.
                </text>
              </svg>
            )}
          </div>

          {/* Right Inspection Breakdown */}
          <div className="lesson-plate-pane">
            <div className="plate-card">
              <div className="plate-card__header">
                <h3 className="plate-card__title">
                  {isGv ? 'Gorevault Processing Ledger' : 'Ringthroat Lift Ledger'}
                </h3>
                <span className="tag-canon">CANON DATA</span>
              </div>
              {isGv ? (
                <div style={{ fontSize: 11, lineHeight: 1.5 }}>
                  <div>Taxonomy: <strong>Geo C · Atmo D · Bio S</strong></div>
                  <div>Cycle Window: <strong>3 days – 2 months</strong></div>
                  <div>Organic Slurry: <strong>{gv.organicSlurry.toFixed(2)} u</strong></div>
                  <div>Biosphere Oils &amp; Fats: <strong>{gv.biosphereOilsAndFats.toFixed(2)} u</strong></div>
                  <div>Bone Ash Fraction: <strong>{gv.boneAsh.toFixed(2)} u</strong></div>
                  <div>Mineral Residue: <strong>{gv.mineralResidue.toFixed(2)} u</strong></div>
                  <div>Refined Feedstock Ready: <strong style={{ color: '#7b181b' }}>{gv.refinedFeedstock.toFixed(2)} u</strong></div>
                </div>
              ) : (
                <div style={{ fontSize: 11, lineHeight: 1.5 }}>
                  <div>Taxonomy: <strong>Geo B · Atmo A · Bio C</strong></div>
                  <div>Extrusion Window: <strong>6 hours – 9 days</strong></div>
                  <div>Queue Accepted: <strong>{rt.totalAccepted.toFixed(2)} u</strong></div>
                  <div>Delivered to Orbit: <strong style={{ color: '#7b181b' }}>{rt.totalDeliveredToOrbit.toFixed(2)} u</strong></div>
                  <div>Extrusion Pressure: <strong>{(rt.extrusionPressure * 100).toFixed(0)}%</strong></div>
                  <div>Active Rising Packets: <strong>{rt.packets.length}</strong></div>
                </div>
              )}
            </div>

            <div className="plate-card">
              <div className="plate-card__header">
                <h3 className="plate-card__title">Track Batch in Cutaway</h3>
                <span className="tag-model">BATCH TRACE</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {simState.tracedBatches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`film-btn ${selectedBatchId === b.id ? 'film-btn--crimson' : ''}`}
                    onClick={() => onSelectBatch(selectedBatchId === b.id ? null : b.id)}
                  >
                    {b.id.replace('BATCH-', 'B')} ({b.stage.split('-')[0]})
                  </button>
                ))}
              </div>
              {activeBatch && (
                <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.45 }}>
                  <strong>{activeBatch.id}</strong> — {activeBatch.label} ({activeBatch.originRegionName})
                  <br />
                  Stage: <strong>{activeBatch.stage}</strong>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lesson-frame">
      <div className="lesson-banner">
        <span className="lesson-banner__title">
          LESSON II — TWO SPECIALIZED DRAKKEN (EDUCATIONAL PLATES)
        </span>
        <span className="lesson-banner__meta">
          CLICK EITHER PLATE FOR ILLUSTRATIVE SECTIONAL CUTAWAY · FILM CLOCK PRESERVED
        </span>
      </div>

      <div
        className="lesson-body"
        style={{
          padding: 14,
          background: 'linear-gradient(180deg, #e7dcc3 0%, #d4c5a3 100%)',
          display: 'grid',
          gridTemplateColumns: '1fr 84px 1fr',
          alignItems: 'stretch',
          gap: 6,
        }}
      >
        {/* Plate II-A: Gorevault */}
        <button
          type="button"
          onClick={() => onSelectCutaway('gorevault')}
          style={{
            appearance: 'none',
            border: '2px solid #3f372b',
            background: '#efe4cc',
            padding: 10,
            textAlign: 'left',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, letterSpacing: '0.08em', color: '#1e1b18' }}>
                PLATE II-A · GOREVAULT
              </span>
              <span className="tag-canon">GEO C · ATMO D · BIO S</span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#5b5245', marginBottom: 6 }}>
              HARVEST &amp; RENDERING CYCLE: 3 DAYS – 2 MONTHS
            </div>
          </div>

          <svg viewBox="0 0 320 205" style={{ width: '100%', height: 'auto', background: '#dfd2b3', border: '1px solid #8a7b62' }}>
            {/* Horizon & industrial mounds */}
            <rect y="145" width="320" height="60" fill="#6b614e" />
            {/* Massive low-slung armored Gorevault silhouette */}
            <path
              d="M 32,158 Q 28,74 115,48 Q 218,36 278,86 Q 294,132 280,162 L 42,162 Z"
              fill="#495344"
              stroke="#1d1a17"
              strokeWidth="3"
            />
            {/* Vent slits & intake jaws */}
            <path d="M 30,132 L 88,118 L 88,154 L 38,158 Z" fill="#2a221d" />
            <ellipse cx="155" cy="96" rx="40" ry="22" fill="#5e6754" stroke="#1d1a17" strokeWidth="2" />
            <path d="M 244,122 L 308,122 L 308,144 L 244,144 Z" fill="#7b181b" stroke="#1d1a17" strokeWidth="2" />
            <text x="12" y="20" fill="#1e1b18" fontFamily="Courier Prime, monospace" fontSize="10">
              HARVESTED: {gv.totalHarvested.toFixed(1)} u · STOCK: {gv.refinedFeedstock.toFixed(1)} u
            </text>
          </svg>

          <div style={{ marginTop: 6, fontSize: 11, color: '#2b2620', lineHeight: 1.4 }}>
            <strong>Canon Function:</strong> Collection, intake, separation, rendering, stabilization &amp; prepared feedstock output.{' '}
            <span style={{ color: '#7b181b', fontFamily: 'var(--font-mono)', fontSize: 10 }}>[INSPECT CUTAWAY]</span>
          </div>
        </button>

        {/* Linked Live Prepared-Feedstock Conduit */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, textAlign: 'center', color: '#453e34' }}>
            PREPARED FEEDSTOCK STREAM
          </div>
          <svg viewBox="0 0 80 120" style={{ width: '100%', height: 110 }}>
            <rect x="4" y="46" width="72" height="28" fill="#cbbd9c" stroke="#453e34" strokeWidth="1.5" />
            <line
              x1="6"
              y1="60"
              x2="74"
              y2="60"
              stroke="#7b181b"
              strokeWidth={flowWidth}
              strokeDasharray="10 7"
              strokeDashoffset={-pulseOffset}
            />
            <polygon points="62,48 76,60 62,72" fill="#7b181b" />
          </svg>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#7b181b', fontWeight: 700 }}>
            {rt.totalAccepted.toFixed(0)}u MOVED
          </div>
        </div>

        {/* Plate II-B: Ringthroat */}
        <button
          type="button"
          onClick={() => onSelectCutaway('ringthroat')}
          style={{
            appearance: 'none',
            border: '2px solid #3f372b',
            background: '#efe4cc',
            padding: 10,
            textAlign: 'left',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, letterSpacing: '0.08em', color: '#1e1b18' }}>
                PLATE II-B · RINGTHROAT
              </span>
              <span className="tag-canon">GEO B · ATMO A · BIO C</span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#5b5245', marginBottom: 6 }}>
              EXTRUSION &amp; LIFT CYCLE: 6 HOURS – 9 DAYS
            </div>
          </div>

          <svg viewBox="0 0 320 205" style={{ width: '100%', height: 'auto', background: '#dfd2b3', border: '1px solid #8a7b62' }}>
            <rect y="152" width="320" height="53" fill="#5e5749" />
            {/* Braided extrusion plume ascending */}
            {rt.packets.length > 0 && (
              <line
                x1="164"
                y1="56"
                x2="178"
                y2="2"
                stroke="#8c1e22"
                strokeWidth="12"
                strokeDasharray="9 6"
                strokeDashoffset={-pulseOffset}
              />
            )}
            {/* Vertical Ringthroat chimney anatomy */}
            <path
              d="M 88,164 L 116,95 L 142,36 L 184,40 L 210,100 L 236,164 Z"
              fill="#354849"
              stroke="#1d1a17"
              strokeWidth="3"
            />
            <path d="M 12,130 L 114,130 L 114,148 L 12,148 Z" fill="#7b181b" stroke="#1d1a17" strokeWidth="2" />
            <text x="12" y="20" fill="#1e1b18" fontFamily="Courier Prime, monospace" fontSize="10">
              ORBITAL DELIVERED: {rt.totalDeliveredToOrbit.toFixed(1)} u
            </text>
          </svg>

          <div style={{ marginTop: 6, fontSize: 11, color: '#2b2620', lineHeight: 1.4 }}>
            <strong>Canon Function:</strong> Prepared feedstock intake, atmospheric extrusion lift, orbital transport &amp; early arc seeding.{' '}
            <span style={{ color: '#7b181b', fontFamily: 'var(--font-mono)', fontSize: 10 }}>[INSPECT CUTAWAY]</span>
          </div>
        </button>
      </div>
    </div>
  );
};
