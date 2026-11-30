import React from 'react';
import type { SimulationState, SourceInventoryTotals, TracedBatch } from '../simulation/types';

interface Lesson1InventoryPanelProps {
  simState: SimulationState;
  selectedRegionIndex: number | null;
  selectedBatchId: string | null;
  onSelectRegion: (regionIndex: number | null) => void;
  onSelectBatch: (batchId: string | null) => void;
}

const POOL_BAR_DEFS: Array<{
  key: keyof Omit<SourceInventoryTotals, 'totalHarvestableMass'>;
  label: string;
  initial: number;
  color: string;
}> = [
  { key: 'populationMass', label: 'Population Organics', initial: 42, color: '#8c2a2a' },
  { key: 'animalBiomass', label: 'Faunal Mass', initial: 38, color: '#7a452b' },
  { key: 'vegetationMass', label: 'Timber & Canopy', initial: 76, color: '#4c6542' },
  { key: 'microbialMass', label: 'Microbial Layer', initial: 32, color: '#586959' },
  { key: 'organicSoilMass', label: 'Organic Soils', initial: 54, color: '#7c6542' },
  { key: 'oceanFatsAndOils', label: 'Oceanic Fats', initial: 52, color: '#395d5e' },
  { key: 'mineralResidue', label: 'Mineral & Strata', initial: 46, color: '#6b655a' },
];

function renderBatchStageLabel(batch: TracedBatch): string {
  switch (batch.stage) {
    case 'planetary-source':
      return 'Planetary Inventory';
    case 'gorevault-intake':
      return 'Gorevault Intake';
    case 'gorevault-separation':
      return 'Gorevault Separation';
    case 'gorevault-stabilized':
      return 'Prepared Feedstock';
    case 'ringthroat-queue':
      return 'Ringthroat Conduit';
    case 'atmospheric-transit':
      return 'Atmospheric Ascent';
    case 'loose-orbital':
      return 'Loose Orbital Debris';
    case 'shaped-band':
      return 'Shaped Band Arc';
    case 'vitrified-ring':
      return 'Vitrified Ring Strata';
  }
}

export const Lesson1InventoryPanel: React.FC<Lesson1InventoryPanelProps> = ({
  simState,
  selectedRegionIndex,
  selectedBatchId,
  onSelectRegion,
  onSelectBatch,
}) => {
  const activeRegion =
    selectedRegionIndex !== null ? simState.regions[selectedRegionIndex] : null;
  const activeBatch =
    selectedBatchId !== null
      ? simState.tracedBatches.find((b) => b.id === selectedBatchId) ?? null
      : null;

  const displayPools: Omit<SourceInventoryTotals, 'totalHarvestableMass'> = activeRegion
    ? {
        populationMass: activeRegion.populationMass,
        animalBiomass: activeRegion.animalBiomass,
        vegetationMass: activeRegion.vegetationMass,
        microbialMass: activeRegion.microbialMass,
        organicSoilMass: activeRegion.organicSoilMass,
        oceanFatsAndOils: activeRegion.oceanFatsAndOils,
        mineralResidue: activeRegion.mineralResidue,
      }
    : simState.sourceTotals;

  const scaleDiv = activeRegion ? 6 : 1;

  return (
    <div className="lesson-plate-pane">
      {/* Planetary Sector Selector */}
      <div className="plate-card">
        <div className="plate-card__header">
          <h3 className="plate-card__title">
            {activeRegion ? activeRegion.name : 'Global Planetary Inventory'}
          </h3>
          <span className="tag-canon">CANON FUNCTION</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
          <button
            type="button"
            className={`film-btn ${selectedRegionIndex === null ? 'film-btn--active' : ''}`}
            onClick={() => onSelectRegion(null)}
          >
            All Sectors
          </button>
          {simState.regions.map((r, idx) => {
            const depPct =
              ((r.initialTotalMass - r.currentTotalMass) / Math.max(0.01, r.initialTotalMass)) *
              100;
            return (
              <button
                key={r.id}
                type="button"
                className={`film-btn ${selectedRegionIndex === idx ? 'film-btn--active' : ''}`}
                onClick={() => onSelectRegion(idx)}
              >
                Sec {idx + 1} ({depPct.toFixed(0)}%)
              </button>
            );
          })}
        </div>
        <div style={{ fontSize: 11, color: '#453e35', lineHeight: 1.4 }}>
          {activeRegion ? (
            <>
              <strong>{activeRegion.biomeLabel}</strong> — Remaining convertible stock:{' '}
              <strong>{activeRegion.currentTotalMass.toFixed(1)}</strong> /{' '}
              {activeRegion.initialTotalMass.toFixed(1)} units. ({activeRegion.primaryMaterialNote})
            </>
          ) : (
            <>
              Total surface convertible mass remaining:{' '}
              <strong>{simState.sourceTotals.totalHarvestableMass.toFixed(1)}</strong> /{' '}
              {simState.initialConvertibleMass.toFixed(1)} units. Transferred to pipeline:{' '}
              <strong>{simState.gorevault.totalHarvested.toFixed(1)}</strong> units.
            </>
          )}
        </div>
      </div>

      {/* Decrementing Source Material Pools (strict conservation, zero score/points) */}
      <div className="plate-card">
        <div className="plate-card__header">
          <h3 className="plate-card__title">Convertible Source Pools</h3>
          <span className="tag-model">ILLUSTRATIVE LAB MODEL</span>
        </div>
        {POOL_BAR_DEFS.map((p) => {
          const val = displayPools[p.key];
          const pct = Math.min(100, Math.max(0, (val / (p.initial / scaleDiv)) * 100));
          return (
            <div key={p.key} className="pool-bar-row">
              <span>{p.label}</span>
              <div className="pool-bar-track">
                <div
                  className="pool-bar-fill"
                  style={{ width: `${pct}%`, background: p.color }}
                />
              </div>
              <span style={{ textAlign: 'right' }}>{val.toFixed(1)}u</span>
            </div>
          );
        })}
        <div
          style={{
            marginTop: 6,
            paddingTop: 5,
            borderTop: '1px dashed #92846c',
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>Mass Balance Drift:</span>
          <span>{simState.conservation.systemError.toExponential(1)} u (CONSERVED)</span>
        </div>
      </div>

      {/* Cross-Lesson Material Batch Tracer */}
      <div className="plate-card">
        <div className="plate-card__header">
          <h3 className="plate-card__title">Material Trace Sample</h3>
          <span className="tag-model">CROSS-LESSON TRACKING</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
          {simState.tracedBatches.map((b) => (
            <button
              key={b.id}
              type="button"
              className={`film-btn ${selectedBatchId === b.id ? 'film-btn--crimson' : ''}`}
              onClick={() => onSelectBatch(selectedBatchId === b.id ? null : b.id)}
            >
              {b.id.replace('BATCH-', 'B')}
            </button>
          ))}
        </div>
        {activeBatch ? (
          <div style={{ fontSize: 11, lineHeight: 1.42 }}>
            <div>
              <strong>{activeBatch.id}</strong> — {activeBatch.label} ({activeBatch.originRegionName})
            </div>
            <div>
              Current State: <strong style={{ color: '#7b181b' }}>{renderBatchStageLabel(activeBatch)}</strong> ·
              Target Ring Sector {activeBatch.targetSegment + 1}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#4d453b', marginTop: 3 }}>
              Slurry {(activeBatch.composition.bloodAndBioSlurry * 100).toFixed(0)}% · Ash{' '}
              {(activeBatch.composition.boneAsh * 100).toFixed(0)}% · Oils{' '}
              {(activeBatch.composition.oceanFatsAndOils * 100).toFixed(0)}% · Min{' '}
              {(activeBatch.composition.mineralResidue * 100).toFixed(0)}%
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 11, color: '#524b42' }}>
            Select any sample batch (`B01–B06`) to follow that exact planetary mass across Gorevault intake, Ringthroat extrusion, and orbital ring solidification.
          </div>
        )}
      </div>
    </div>
  );
};
