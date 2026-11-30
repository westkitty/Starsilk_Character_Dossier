import React, { useEffect, useRef } from 'react';

interface ProjectorViewportProps {
  isPlaying: boolean;
  inInspectionMode: boolean;
  cleanProjection: boolean;
  reducedMotion: boolean;
  splicePulse: number;
  dissolveAlpha: number;
  filmTimeSec: number;
  children: React.ReactNode;
}

export const ProjectorViewport: React.FC<ProjectorViewportProps> = ({
  isPlaying,
  inInspectionMode,
  cleanProjection,
  reducedMotion,
  splicePulse,
  dissolveAlpha,
  filmTimeSec,
  children,
}) => {
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Subtle physical gate weave & exposure breathing (disabled cleanly in Inspection, Clean Projection, or Reduced Motion)
  const allowWeave = !cleanProjection && !reducedMotion && isPlaying && !inInspectionMode;
  const weaveX = allowWeave ? Math.sin(filmTimeSec * 9.3) * 0.65 + Math.cos(filmTimeSec * 21.1) * 0.25 : 0;
  const weaveY = allowWeave
    ? Math.cos(filmTimeSec * 11.7) * 0.55 + splicePulse * 5.2
    : splicePulse * (reducedMotion ? 0 : 3.5);
  const exposureFilter =
    !cleanProjection && !reducedMotion
      ? `brightness(${(0.985 + Math.sin(filmTimeSec * 14.5) * 0.015).toFixed(3)}) sepia(0.08)`
      : 'none';

  // Render subtle 16mm dust specks, light scratches, and grain on top of aperture
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (cleanProjection) return;

    const frameSeed = reducedMotion ? 42 : Math.floor(filmTimeSec * 18);
    // Faint warm grain dots
    for (let i = 0; i < (reducedMotion ? 32 : 70); i++) {
      const rx = ((frameSeed * 97 + i * 173) % w);
      const ry = ((frameSeed * 53 + i * 241) % h);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(242,234,215,0.06)' : 'rgba(22,17,12,0.08)';
      ctx.fillRect(rx, ry, 1.5, 1.5);
    }

    // Occasional tiny archival dust lint / scratch
    if (!reducedMotion && (frameSeed % 5 === 0 || splicePulse > 0.2)) {
      const sx = ((frameSeed * 131) % (w - 40)) + 20;
      ctx.strokeStyle = 'rgba(28, 22, 16, 0.16)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + ((frameSeed % 7) - 3), h);
      ctx.stroke();
    }

    // Splice bar flash at chapter boundaries
    if (!reducedMotion && splicePulse > 0.35) {
      ctx.fillStyle = `rgba(18, 14, 10, ${(splicePulse * 0.42).toFixed(2)})`;
      ctx.fillRect(0, h * 0.48, w, 12);
    }
  }, [filmTimeSec, cleanProjection, reducedMotion, splicePulse]);

  return (
    <div className="projector-chassis">
      <div className="projector-gate" style={{ filter: exposureFilter }}>
        <div
          className="projector-stage"
          style={{
            transform: `translate3d(${weaveX.toFixed(2)}px, ${weaveY.toFixed(2)}px, 0)`,
          }}
        >
          {children}
        </div>

        {dissolveAlpha > 0.01 && !reducedMotion && (
          <div className="projector-dissolve" style={{ opacity: dissolveAlpha }} />
        )}

        <div className="projector-vignette" />
        <canvas
          ref={overlayCanvasRef}
          width={640}
          height={480}
          className="projector-overlay-canvas"
          aria-hidden="true"
        />

        {inInspectionMode && (
          <div className="projector-gate-badge">
            INSPECTION MODE — FILM CLOCK &amp; SIM FROZEN (STATE PRESERVED)
          </div>
        )}
      </div>
    </div>
  );
};
