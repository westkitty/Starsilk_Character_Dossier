import React, { useEffect, useRef, useState } from 'react';
import type { SimulationState } from '../simulation/types';

export type SpecimenScale = 1 | 2 | 3 | 4 | 5;

const HISTORY_STAGES = [
  {
    idx: 0,
    title: '5. Stabilized Vitrified Composite',
    note: 'Cooled dark arterial crimson glass over opaque core mass, braced by angular stabilization ribs.',
  },
  {
    idx: 1,
    title: '4. Cooling Outer Glaze & Stress Fractures',
    note: 'Thin outer skin solidifying first under vacuum cooling; spin striations and amber edge fractures locking.',
  },
  {
    idx: 2,
    title: '3. Spin-Shaped Semisolid Band',
    note: 'Equatorial rotational torque flattening extruded arcs and elongating trapped gas voids.',
  },
  {
    idx: 3,
    title: '2. Extruded Vitrification Slurry',
    note: 'Semi-molten red-black glass-ceramic resin suspended in braided Ringthroat lift columns.',
  },
  {
    idx: 4,
    title: '1. Prepared Gorevault Feedstock',
    note: 'Homogenized slurry, biosphere oils/fats, bone ash, mineral residue, and templating compounds.',
  },
  {
    idx: 5,
    title: '0. Source Planetary Pools (Original Inventory)',
    note: 'Populations, fauna, canopy flora, microbes, organic soils, oceanic fats, and mineral strata.',
  },
];

interface Lesson5SpecimenInspectorProps {
  simState: SimulationState;
  selectedSectorIndex: number;
  onSelectSector: (idx: number) => void;
  lightAzimuthDeg: number;
  onChangeLightAzimuth: (deg: number) => void;
  sectionCutAngleDeg: number;
  onChangeSectionCutAngle: (deg: number) => void;
}

export const Lesson5SpecimenInspector: React.FC<Lesson5SpecimenInspectorProps> = ({
  simState,
  selectedSectorIndex,
  onSelectSector,
  lightAzimuthDeg,
  onChangeLightAzimuth,
  sectionCutAngleDeg,
  onChangeSectionCutAngle,
}) => {
  const [activeScale, setActiveScale] = useState<SpecimenScale>(3);
  const [historyStep, setHistoryStep] = useState<number>(0); // 0 = final stabilized, 5 = source pools
  const [cutDepthPct, setCutDepthPct] = useState<number>(50);
  const microCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const seg = simState.segments[selectedSectorIndex] ?? simState.segments[0];
  const cov = Math.min(1, seg.shapedMaterial / Math.max(0.01, seg.targetMaterial));

  // Scale 5: Procedural composite microscope texture from sector physics & external light
  useEffect(() => {
    if (activeScale !== 5 || !microCanvasRef.current) return;
    const canvas = microCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const lightBias = Math.cos((lightAzimuthDeg * Math.PI) / 180);

    // Base dark garnet-black matrix
    ctx.fillStyle = historyStep >= 3 ? '#5e1717' : '#240809';
    ctx.fillRect(0, 0, w, h);

    // Horizontal spin-striation flow bands (clot veins + bone ash suspension)
    for (let y = 0; y < h; y += 6) {
      const wave = Math.sin(y * 0.08 + selectedSectorIndex * 1.4) * 14;
      const alpha = 0.25 + 0.35 * ((y % 18) / 18);
      ctx.fillStyle =
        y % 24 === 0
          ? `rgba(176, 152, 132, ${0.14 + (1 - seg.crustSolidification) * 0.1})` // bone ash suspension
          : `rgba(128, 26, 29, ${alpha})`; // arterial clot vein
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + wave, w * 0.66, y - wave, w, y + 2);
      ctx.lineTo(w, y + 4);
      ctx.lineTo(0, y + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Drakken angular dark-garnet stabilization ribs
    const ribCount = Math.max(2, Math.round(seg.ribStrength * 8));
    ctx.strokeStyle = '#120304';
    ctx.lineWidth = 4;
    for (let r = 0; r < ribCount; r++) {
      const rx = ((r + 0.5) / ribCount) * w;
      ctx.beginPath();
      ctx.moveTo(rx - 20, 0);
      ctx.lineTo(rx + 18, h);
      ctx.stroke();
    }

    // Elongated trapped spin-stretched gas voids
    const voidCount = Math.round(seg.voidFraction * 26);
    for (let v = 0; v < voidCount; v++) {
      const vx = ((v * 67 + selectedSectorIndex * 31) % (w - 30)) + 15;
      const vy = ((v * 43 + 19) % (h - 20)) + 10;
      ctx.fillStyle = '#0e0506';
      ctx.beginPath();
      ctx.ellipse(vx, vy, 9 + (v % 6), 3, 0.05, 0, Math.PI * 2);
      ctx.fill();
      // External specular catch on upper lip
      ctx.strokeStyle = `rgba(188, 112, 54, ${0.25 + Math.max(0, lightBias) * 0.45})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Fracture-seal hairline & amber edge highlight responding to external light angle
    ctx.strokeStyle = `rgba(196, 118, 56, ${0.35 + Math.abs(lightBias) * 0.45})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(w, 6);
    ctx.stroke();
  }, [activeScale, selectedSectorIndex, seg, lightAzimuthDeg, historyStep]);

  return (
    <div className="lesson-plate-pane" style={{ gap: 7 }}>
      {/* Scale Switcher + Sector Lock */}
      <div className="plate-card">
        <div className="plate-card__header">
          <h3 className="plate-card__title">
            Five-Scale Inspector · Sector {selectedSectorIndex + 1} / {simState.segments.length}
          </h3>
          <span className="tag-canon">EXTERNAL LIGHT ONLY</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginBottom: 6 }}>
          {([
            [1, '1. Whole'],
            [2, '2. Region'],
            [3, '3. Section'],
            [4, '4. Strata'],
            [5, '5. Micro'],
          ] as Array<[SpecimenScale, string]>).map(([sc, label]) => (
            <button
              key={sc}
              type="button"
              className={`film-btn ${activeScale === sc ? 'film-btn--crimson' : ''}`}
              onClick={() => setActiveScale(sc)}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 10, fontFamily: 'var(--font-mono)' }}>
          <label>
            Light Azimuth: {lightAzimuthDeg}°
            <input
              type="range"
              min={0}
              max={360}
              value={lightAzimuthDeg}
              onChange={(e) => onChangeLightAzimuth(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>
          <label>
            Cut Plane: {sectionCutAngleDeg}°
            <input
              type="range"
              min={0}
              max={350}
              step={10}
              value={sectionCutAngleDeg}
              onChange={(e) => {
                const deg = Number(e.target.value);
                onChangeSectionCutAngle(deg);
                onSelectSector(Math.min(35, Math.floor((deg / 360) * 36)));
              }}
              style={{ width: '100%' }}
            />
          </label>
        </div>
      </div>

      {/* Active Scale Diagram */}
      <div className="plate-card" style={{ flex: 1, minHeight: 195 }}>
        {activeScale === 1 && (
          <div>
            <div className="plate-card__header">
              <h4 className="plate-card__title">Scale 1 — Whole Equatorial Ring</h4>
              <span className="tag-model">CLICK SECTOR</span>
            </div>
            <svg viewBox="0 0 280 155" style={{ width: '100%', height: 145 }}>
              <circle cx="140" cy="78" r="24" fill="#526158" stroke="#1e1b18" strokeWidth="1.5" />
              {simState.segments.map((s, idx) => {
                const a0 = (idx / 36) * Math.PI * 2;
                const a1 = ((idx + 0.9) / 36) * Math.PI * 2;
                const x1 = 140 + Math.cos(a0) * 56;
                const y1 = 78 + Math.sin(a0) * 56;
                const x2 = 140 + Math.cos(a1) * 56;
                const y2 = 78 + Math.sin(a1) * 56;
                return (
                  <path
                    key={s.index}
                    d={`M ${x1} ${y1} L ${x2} ${y2}`}
                    stroke={idx === selectedSectorIndex ? '#c76b38' : '#7b181b'}
                    strokeWidth={idx === selectedSectorIndex ? 12 : 8}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onSelectSector(idx)}
                  />
                );
              })}
            </svg>
          </div>
        )}

        {activeScale === 2 && (
          <div>
            <div className="plate-card__header">
              <h4 className="plate-card__title">Scale 2 — Regional Arc Segment {seg.index + 1}</h4>
              <span className="tag-model">MACRO STRUCTURE</span>
            </div>
            <svg viewBox="0 0 280 140" style={{ width: '100%', height: 132 }}>
              <path
                d="M 24,96 Q 140,26 256,88 L 244,122 Q 140,68 36,126 Z"
                fill="#5f1215"
                stroke="#bc7036"
                strokeWidth="2"
              />
              {/* Macro stabilization ribs along arc */}
              {[68, 114, 160, 206].map((rx, i) => (
                <line
                  key={i}
                  x1={rx}
                  y1={56 + (i === 1 || i === 2 ? -6 : 6)}
                  x2={rx + 6}
                  y2={106 + (i === 1 || i === 2 ? -8 : 6)}
                  stroke="#180506"
                  strokeWidth="4"
                />
              ))}
              <text x="16" y="22" fill="#1e1b18" fontFamily="Courier Prime, monospace" fontSize="10">
                COVERAGE {(cov * 100).toFixed(0)}% · CONTINUITY {(seg.localContinuity * 100).toFixed(0)}% · RIBS {(seg.ribStrength * 100).toFixed(0)}%
              </text>
            </svg>
          </div>
        )}

        {activeScale === 3 && (
          <div>
            <div className="plate-card__header">
              <h4 className="plate-card__title">Scale 3 — Transverse Cross-Section (Layers A–F)</h4>
              <span className="tag-canon">DOSSIER ANATOMY</span>
            </div>
            <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 9, marginBottom: 4 }}>
              Sectional Plane Offset: {cutDepthPct}%
              <input
                type="range"
                min={10}
                max={90}
                value={cutDepthPct}
                onChange={(e) => setCutDepthPct(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
            <svg viewBox="0 0 360 190" style={{ width: '100%', height: 'auto', background: '#f2e8d2', border: '1px solid #756854' }}>
              {/* Core & Strata Stack (Layers A through F) */}
              {/* A: Outer vitrified glaze */}
              <rect x="28" y="28" width="166" height="130" rx="14" fill="#9a2426" stroke="#bc7036" strokeWidth="3.5" />
              {/* B: Ash suspension belt */}
              <rect x="38" y="38" width="146" height="110" rx="10" fill="#7c3331" stroke="#c3aa92" strokeWidth="1.4" strokeDasharray="4 3" />
              {/* C: Clot-vein structural band */}
              <rect x="48" y="49" width="126" height="88" rx="8" fill="#5e1316" />
              {/* D: Drakken stabilization ribs */}
              <polygon points="82,42 94,42 104,142 92,142" fill="#1d0708" />
              <polygon points="128,42 140,42 132,142 120,142" fill="#1d0708" />
              {/* E: Dense core mass */}
              <ellipse cx="111" cy="93" rx="34" ry="22" fill="#1b0506" />
              {/* F: Void pockets */}
              <ellipse cx="68" cy="84" rx="8" ry="3.5" fill="#e7dcc3" opacity="0.72" />
              <ellipse cx="152" cy="108" rx="7" ry="3" fill="#e7dcc3" opacity="0.72" />
              {/* Movable Cut-Plane marker */}
              <line
                x1={28 + (cutDepthPct / 100) * 166}
                y1="16"
                x2={28 + (cutDepthPct / 100) * 166}
                y2="174"
                stroke="#2c3328"
                strokeWidth="1.8"
                strokeDasharray="3 3"
              />

              {/* Exact 9 Dossier Callout Labels */}
              <g fontFamily="Courier Prime, monospace" fontSize="8.5" fill="#1e1b18">
                <text x="204" y="28">A. Outer vitrified glaze</text>
                <text x="204" y="45">B. Ash suspension belt</text>
                <text x="204" y="62">C. Clot-vein structural band</text>
                <text x="204" y="79">D. Drakken stabilization ribs</text>
                <text x="204" y="96">E. Dense core mass</text>
                <text x="204" y="113">F. Void pockets</text>
                <text x="204" y="132" fill="#7b181b">• Spin-striation direction</text>
                <text x="204" y="149" fill="#7b181b">• Fracture-seal zones</text>
                <text x="204" y="166" fill="#9b5422">• Thin amber edge</text>
              </g>
            </svg>
          </div>
        )}

        {activeScale === 4 && (
          <div style={{ fontSize: 11, lineHeight: 1.55 }}>
            <div className="plate-card__header">
              <h4 className="plate-card__title">Scale 4 — Internal Strata Telemetry</h4>
              <span className="tag-model">SECTOR {seg.index + 1}</span>
            </div>
            <div>Shaped Composite Mass: <strong>{seg.shapedMaterial.toFixed(2)} u</strong></div>
            <div>Outer Glaze Solidification: <strong>{(seg.crustSolidification * 100).toFixed(1)}%</strong></div>
            <div>Rib Anchoring Density: <strong>{(seg.ribStrength * 100).toFixed(1)}%</strong></div>
            <div>Trapped Gas Void Fraction: <strong>{(seg.voidFraction * 100).toFixed(1)}%</strong></div>
            <div>Core Residual Temperature Index: <strong>{seg.temperature.toFixed(2)}</strong></div>
            <div>Overall Structural Integrity: <strong style={{ color: '#7b181b' }}>{(seg.structuralIntegrity * 100).toFixed(1)}%</strong></div>
          </div>
        )}

        {activeScale === 5 && (
          <div>
            <div className="plate-card__header">
              <h4 className="plate-card__title">Scale 5 — Magnified Composite Texture</h4>
              <span className="tag-model">PROCEDURAL SPECIMEN</span>
            </div>
            <canvas
              ref={microCanvasRef}
              width={320}
              height={130}
              style={{ width: '100%', height: 128, border: '1px solid #3c3429', display: 'block' }}
            />
          </div>
        )}
      </div>

      {/* Reversible Material-History Reconstruction Model (explicitly non-resurrection!) */}
      <div className="plate-card">
        <div className="plate-card__header">
          <h3 className="plate-card__title">Reversible Material-History View</h3>
          <span className="tag-canon">IRREVERSIBLE IN CANON</span>
        </div>
        <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
          Reconstruct Prior State: <strong>{HISTORY_STAGES[historyStep].title}</strong>
          <input
            type="range"
            min={0}
            max={5}
            step={1}
            value={historyStep}
            onChange={(e) => setHistoryStep(Number(e.target.value))}
            style={{ width: '100%' }}
          />
        </label>
        <div style={{ fontSize: 10.5, color: '#3b342c', lineHeight: 1.4 }}>
          {HISTORY_STAGES[historyStep].note} <em>(Analytical reconstruction only; biological or physical restoration is impossible.)</em>
        </div>
      </div>
    </div>
  );
};
