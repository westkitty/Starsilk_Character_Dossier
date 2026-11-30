import { describe, expect, it } from 'vitest';
import {
  createSimulation,
  runScenarioToTick,
  seekSimulationToTick,
  SIMULATION_MAX_TICK,
} from './engine';
import type { ScenarioId } from './types';

describe('Deterministic Blood Ring Manufacturing Simulation', () => {
  it('maintains strict mass conservation across the entire canonical run', () => {
    const sim = createSimulation('canonical-success');
    const initialMass = sim.state.initialConvertibleMass;
    expect(initialMass).toBeCloseTo(340.0, 5);

    for (let t = 0; t <= SIMULATION_MAX_TICK; t += 15) {
      const s = seekSimulationToTick(sim, t);
      expect(s.conservation.systemError).toBeLessThan(1e-6);
      expect(s.conservation.pipelineError).toBeLessThan(1e-6);
      expect(s.sourceTotals.totalHarvestableMass).toBeLessThanOrEqual(initialMass + 1e-9);
    }

    const finalState = sim.state;
    expect(finalState.metrics.seamClosedTick).not.toBeNull();
    expect(finalState.metrics.completedTick).not.toBeNull();
    expect(finalState.metrics.isGeometricallyClosed).toBe(true);
    expect(finalState.metrics.isStructurallyComplete).toBe(true);
    expect(finalState.metrics.status).toBe('COMPLETED BLOOD RING');
    expect(finalState.metrics.shapedBandMass).toBeGreaterThanOrEqual(270);
  });

  it('reproduces identical state hashes across independent runs and rewinds without duplicating mass', () => {
    const simA = runScenarioToTick('canonical-success', 260);
    const simB = createSimulation('canonical-success');
    seekSimulationToTick(simB, 340);
    seekSimulationToTick(simB, 110);
    seekSimulationToTick(simB, 260);

    expect(simB.state.stateHash).toBe(simA.state.stateHash);
    expect(simB.state.conservation.systemError).toBeLessThan(1e-6);
    expect(simB.state.gorevault.totalHarvested).toBeCloseTo(simA.state.gorevault.totalHarvested, 9);
    expect(simB.state.metrics.shapedBandMass).toBeCloseTo(simA.state.metrics.shapedBandMass, 9);
  });

  it('cannot generate orbital ring material without upstream refined feedstock', () => {
    const sim = createSimulation('canonical-success', { harvestRatePerTick: 0 });
    seekSimulationToTick(sim, 250);
    expect(sim.state.gorevault.totalHarvested).toBe(0);
    expect(sim.state.ringthroat.totalAccepted).toBe(0);
    expect(sim.state.metrics.shapedBandMass).toBe(0);
    expect(sim.state.metrics.looseOrbitalMass).toBe(0);
    expect(sim.state.metrics.isStructurallyComplete).toBe(false);
    expect(sim.state.metrics.status).toBe('PRE-EXTRACTION');
  });

  it('keeps all five forensic interruption scenarios incomplete while conserving mass', () => {
    const failureCases: ScenarioId[] = [
      'case-a-feedstock-starved',
      'case-b-extrusion-halted',
      'case-c-unaligned-deposits',
      'case-d-seam-failure',
      'case-e-fragile-closure',
    ];

    for (const id of failureCases) {
      const sim = runScenarioToTick(id, SIMULATION_MAX_TICK);
      const s = sim.state;
      expect(s.conservation.systemError, `${id} system error`).toBeLessThan(1e-6);
      expect(s.conservation.pipelineError, `${id} pipeline error`).toBeLessThan(1e-6);
      expect(s.metrics.isStructurallyComplete, `${id} must stay incomplete`).toBe(false);
      expect(s.metrics.status).not.toBe('COMPLETED BLOOD RING');
    }
  });

  it('differentiates Case A, Case B, Case C, Case D, and Case E structurally', () => {
    const caseA = runScenarioToTick('case-a-feedstock-starved', SIMULATION_MAX_TICK).state;
    const caseB = runScenarioToTick('case-b-extrusion-halted', SIMULATION_MAX_TICK).state;
    const caseC = runScenarioToTick('case-c-unaligned-deposits', SIMULATION_MAX_TICK).state;
    const caseD = runScenarioToTick('case-d-seam-failure', SIMULATION_MAX_TICK).state;
    const caseE = runScenarioToTick('case-e-fragile-closure', SIMULATION_MAX_TICK).state;

    // Case A: zero Gorevault refined feedstock stockpile remains; Ringthroat drained it
    expect(caseA.gorevault.refinedFeedstock).toBeLessThan(0.5);
    expect(caseA.metrics.bandCoverage).toBeLessThan(0.65);

    // Case B: Gorevault refined feedstock stockpiled because Ringthroat stopped lifting
    expect(caseB.gorevault.refinedFeedstock).toBeGreaterThan(30);
    expect(caseB.collapsedSlagResidue).toBeGreaterThan(0);

    // Case C: abundant loose orbital debris, low shaped band coverage
    expect(caseC.metrics.looseOrbitalMass).toBeGreaterThan(100);
    expect(caseC.metrics.continuityScore).toBeLessThan(0.5);

    // Case D: substantial partial arcs with open seam breach
    expect(caseD.metrics.bandCoverage).toBeGreaterThan(0.7);
    expect(caseD.metrics.isGeometricallyClosed).toBe(false);
    expect(caseD.metrics.seamGapWidthRatio).toBeGreaterThan(0.05);

    // Case E: looks geometrically closed around 360°, yet structurally incomplete!
    expect(caseE.metrics.isGeometricallyClosed).toBe(true);
    expect(caseE.metrics.integrityScore).toBeLessThan(0.55);
    expect(caseE.metrics.isStructurallyComplete).toBe(false);
    expect(caseE.metrics.status).toBe('GEOMETRICALLY CLOSED — UNSTABILIZED');
  });

  it('tracks individual planetary material batches across all stages without mutating canonical reference', () => {
    const canon = runScenarioToTick('canonical-success', 340).state;
    const hashBefore = canon.stateHash;

    // Running forensic scenario separately must never alter canon
    const forensic = runScenarioToTick('case-b-extrusion-halted', 340).state;
    expect(canon.stateHash).toBe(hashBefore);
    expect(forensic.params.isCanonicalWorld).toBe(false);
    expect(canon.params.isCanonicalWorld).toBe(true);

    expect(canon.tracedBatches.length).toBe(6);
    for (const b of canon.tracedBatches) {
      expect(b.stage).toBe('vitrified-ring');
      expect(b.history.length).toBeGreaterThanOrEqual(5);
    }
  });
});
