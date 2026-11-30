import React from 'react';
import type { SimulationState } from '../simulation/types';

interface ClassroomDioramaProps {
  mode:
    | 'projector-leader'
    | 'title-card'
    | 'classroom-intro'
    | 'conclusion-classroom'
    | 'closing-card';
  progress: number;
  simState: SimulationState;
  reducedMotion?: boolean;
}

export const ClassroomDiorama: React.FC<ClassroomDioramaProps> = ({
  mode,
  progress,
  simState,
  reducedMotion = false,
}) => {
  if (mode === 'projector-leader') {
    const countdown = progress < 0.35 ? '3' : progress < 0.7 ? '2' : '1';
    return (
      <div className="film-card-screen film-card-screen--dark">
        <svg viewBox="0 0 640 480" style={{ width: '100%', height: '100%' }}>
          <rect width="640" height="480" fill="#171513" />
          <line x1="320" y1="24" x2="320" y2="456" stroke="#857862" strokeWidth="1.5" strokeDasharray="6 5" />
          <line x1="40" y1="240" x2="600" y2="240" stroke="#857862" strokeWidth="1.5" strokeDasharray="6 5" />
          <circle cx="320" cy="240" r="142" fill="none" stroke="#c5b89a" strokeWidth="2.5" />
          <circle cx="320" cy="240" r="112" fill="none" stroke="#7d715c" strokeWidth="1.2" />
          <text
            x="320"
            y="264"
            textAnchor="middle"
            fill="#ebe0c7"
            fontFamily="Oswald, Arial Narrow, sans-serif"
            fontSize="82"
            fontWeight="600"
          >
            {countdown}
          </text>
          <text
            x="320"
            y="418"
            textAnchor="middle"
            fill="#9b8d74"
            fontFamily="Courier Prime, monospace"
            fontSize="13"
            letterSpacing="3"
          >
            O.A.S.I. · STANDARD 16MM SYNC LEADER · YEAR 3 RECORD
          </text>
        </svg>
      </div>
    );
  }

  if (mode === 'title-card') {
    return (
      <div className="film-card-screen">
        <div className="film-rule-frame">
          <div className="film-stamp">OFFICE OF APPROVED SCIENTIFIC INSTRUCTION · REEL II-B</div>
          <div className="film-kicker" style={{ marginTop: 6 }}>
            THE ADMINISTRATION PRESENTS
          </div>
          <h1 className="film-main-title">
            A Citizen&rsquo;s Guide to the Manufacture of a Blood Ring
          </h1>
          <p className="film-sub-title">
            Approved Civic &amp; Classroom Instruction — Fallenstar Prime Orbital Monument (Blood Eclipse War, Year 3)
          </p>
          <div
            style={{
              width: 180,
              height: 2,
              background: '#7b181b',
              margin: '4px 0',
            }}
          />
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              letterSpacing: '0.12em',
              color: '#4c4337',
              textTransform: 'uppercase',
            }}
          >
            EXHIBITION STANDARD 1958–1961 · DETERMINISTIC MODEL RECONSTRUCTION
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'closing-card') {
    return (
      <div className="film-card-screen film-card-screen--dark">
        <div className="film-rule-frame" style={{ borderColor: '#d9ccb0', outlineColor: '#9b7a3f' }}>
          <div className="film-stamp" style={{ color: '#c9b999', borderColor: '#7a6848' }}>
            APPROVED PUBLIC INFORMATION FILM — END OF REEL
          </div>
          <div
            className="film-main-title"
            style={{ fontSize: 'clamp(28px, 3.6vw, 46px)', letterSpacing: '0.18em', marginTop: 8 }}
          >
            THE ADMINISTRATION
          </div>
          <p
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: 'clamp(16px, 2vw, 22px)',
              color: '#f2ead7',
              margin: '6px 0 0',
            }}
          >
            Your fate is in our hands.
          </p>
          <div
            style={{
              marginTop: 18,
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              letterSpacing: '0.12em',
              color: '#9c8f77',
              textTransform: 'uppercase',
            }}
          >
            OFFICE OF APPROVED SCIENTIFIC INSTRUCTION · CITIZEN ARCHIVE SERIES
          </div>
        </div>
      </div>
    );
  }

  // Classroom Intro OR Conclusion Classroom Model (2D cel-shaded chalk wall, lectern, armillary planet model, anonymous wooden pointer)
  const hasCompletedRing = mode === 'conclusion-classroom' || simState.metrics.isGeometricallyClosed;
  const pointerTilt = reducedMotion ? 0 : Math.sin(progress * Math.PI * 3) * 4;

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', background: '#30362b' }}>
      <svg viewBox="0 0 800 600" style={{ width: '100%', height: '100%', display: 'block' }}>
        <defs>
          <linearGradient id="wallLight" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#58614e" />
            <stop offset="65%" stopColor="#3c4436" />
            <stop offset="100%" stopColor="#262b22" />
          </linearGradient>
          <linearGradient id="deskWood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5a402c" />
            <stop offset="100%" stopColor="#322116" />
          </linearGradient>
        </defs>

        {/* Olive classroom wall & framed blackboard */}
        <rect width="800" height="600" fill="url(#wallLight)" />
        <rect x="64" y="42" width="672" height="328" fill="#293127" stroke="#6f5839" strokeWidth="10" />
        <rect x="74" y="52" width="652" height="308" fill="none" stroke="#475041" strokeWidth="1.5" />

        {/* Chalkboard Diagram & Period Headings */}
        <text
          x="104"
          y="96"
          fill="#e2d7bc"
          fontFamily="Oswald, Arial Narrow, sans-serif"
          fontSize="24"
          letterSpacing="3"
        >
          {hasCompletedRing
            ? 'DEMONSTRATION MODEL: FALLENSTAR PRIME (COMPLETED ARTICLE)'
            : 'DEMONSTRATION MODEL: FALLENSTAR PRIME (BASELINE INVENTORY)'}
        </text>
        <line x1="104" y1="108" x2="696" y2="108" stroke="#928b77" strokeWidth="1.5" strokeDasharray="5 4" />

        <text x="104" y="142" fill="#c7bea6" fontFamily="Courier Prime, monospace" fontSize="14">
          {hasCompletedRing
            ? 'YEAR 3 BLOOD ECLIPSE WAR · SINGLE ORBITAL BAND · VITRIFIED COMPOSITE'
            : 'CONVERTIBLE MASS INVENTORY: 340.0 STANDARD UNITS · ZERO ORBITAL RING'}
        </text>

        {/* Chalk technical schematic on right side of blackboard */}
        <g transform="translate(540, 210)" opacity="0.88">
          <circle cx="0" cy="0" r="64" fill="none" stroke="#cdc3a8" strokeWidth="1.6" strokeDasharray="4 4" />
          <ellipse cx="0" cy="0" rx="108" ry="30" fill="none" stroke={hasCompletedRing ? '#a8342e' : '#85806d'} strokeWidth={hasCompletedRing ? 5 : 1.3} strokeDasharray={hasCompletedRing ? undefined : '5 5'} />
          <text x="0" y="92" textAnchor="middle" fill="#b8b099" fontFamily="Courier Prime, monospace" fontSize="11">
            {hasCompletedRing ? 'FIG. 9 — EQUATORIAL BAND CLOSED' : 'FIG. 1 — EQUATORIAL TARGET PLANE'}
          </text>
        </g>

        {/* Lecture Table / Bench */}
        <polygon points="0,428 800,428 800,600 0,600" fill="url(#deskWood)" />
        <line x1="0" y1="428" x2="800" y2="428" stroke="#7d5d3f" strokeWidth="4" />

        {/* Brass Armillary Cradle & Hand-Painted Fallenstar Prime Model Globe */}
        <g transform="translate(360, 336)">
          {/* Weighted wooden base */}
          <rect x="-78" y="88" width="156" height="16" fill="#2b1b11" stroke="#705338" strokeWidth="2" />
          <rect x="-44" y="76" width="88" height="14" fill="#462e1e" stroke="#806141" strokeWidth="1.5" />
          <rect x="-7" y="42" width="14" height="36" fill="#8b6f3e" />

          {/* Back half of Completed Crimson Ring on Classroom Model */}
          {hasCompletedRing && (
            <path
              d="M -146,-4 A 146,40 0 0 1 146,-4"
              fill="none"
              stroke="#6c1418"
              strokeWidth="16"
            />
          )}

          {/* Brass meridian ring */}
          <circle cx="0" cy="-6" r="88" fill="none" stroke="#9b7a3f" strokeWidth="5" />

          {/* Painted Planet Model Sphere */}
          <circle cx="0" cy="-6" r="76" fill={hasCompletedRing ? '#84745c' : '#4a6258'} stroke="#1e1b18" strokeWidth="2.5" />
          {/* Hand-painted continents / chalk scars */}
          <path
            d="M -42,-36 Q -10,-52 24,-28 Q 48,-10 34,26 Q 4,46 -34,22 Q -56,0 -42,-36 Z"
            fill={hasCompletedRing ? '#a99577' : '#657a55'}
            stroke="#2a2d24"
            strokeWidth="1.4"
          />
          {/* Cel highlight arc */}
          <path
            d="M -52,-46 A 64,64 0 0 1 26,-62"
            fill="none"
            stroke="rgba(242,234,215,0.28)"
            strokeWidth="8"
            strokeLinecap="round"
          />

          {/* Front half of Completed Irregular Crimson Ring */}
          {hasCompletedRing && (
            <g>
              <path
                d="M -146,-4 A 146,40 0 0 0 146,-4"
                fill="none"
                stroke="#7b181b"
                strokeWidth="17"
              />
              <path
                d="M -146,-4 A 146,40 0 0 0 146,-4"
                fill="none"
                stroke="#ba6f38"
                strokeWidth="2.2"
              />
            </g>
          )}
        </g>

        {/* Classroom Specimen Glass Tray (shown in Conclusion or Inspection preview) */}
        {hasCompletedRing && (
          <g transform="translate(618, 466)">
            <rect x="-66" y="-22" width="132" height="52" fill="#231c17" stroke="#9b7a3f" strokeWidth="2" />
            <polygon points="-42,10 -12,-10 42,-8 22,16" fill="#6d1417" stroke="#bc7036" strokeWidth="1.6" />
            <text x="0" y="44" textAnchor="middle" fill="#dfd3b7" fontFamily="Courier Prime, monospace" fontSize="11">
              ARCHIVAL SPECIMEN BLOCK
            </text>
          </g>
        )}

        {/* Anonymous Instructor Arm & Wooden Pointer (no face, period instructional aesthetic) */}
        <g transform={`translate(115, 290) rotate(${pointerTilt})`}>
          {/* Charcoal wool coat sleeve & white cuff */}
          <polygon points="-140,260 -120,175 18,118 40,148 -78,280" fill="#262422" stroke="#141312" strokeWidth="2" />
          <polygon points="10,120 28,112 48,142 30,150" fill="#e4dac2" />
          {/* Gloved/inked hand gripping pointer */}
          <ellipse cx="44" cy="126" rx="18" ry="12" fill="#c8a88b" stroke="#2c211a" strokeWidth="1.6" />
          {/* Long tapered wooden pointer aimed at model / ring plane */}
          <polygon points="48,120 202,20 205,24 52,128" fill="#a88450" stroke="#3b2c1a" strokeWidth="1.2" />
        </g>
      </svg>
    </div>
  );
};
