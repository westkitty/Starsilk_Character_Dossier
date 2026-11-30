import {
  clonePlanetGrid,
  createPlanetGrid,
  GRID_CELLS,
  GRID_HEIGHT,
  GRID_WIDTH,
  REGIONAL_SECTOR_SPECS,
  summarizeGrid,
  type PlanetGrid,
} from './planetGrid';
import { FnvHasher, mulberry32 } from './rng';
import { SCENARIO_PARAMS } from './scenarios';
import type {
  AtmosphericPacket,
  BatchStage,
  RingSegmentState,
  RingStatusClassification,
  ScenarioId,
  SimulationParameters,
  SimulationState,
  TracedBatch,
} from './types';

export const SIMULATION_MAX_TICK = 360;
export const SNAPSHOT_INTERVAL = 25;

export interface SimulationInstance {
  grid: PlanetGrid;
  state: SimulationState;
  snapshots: Map<number, { grid: PlanetGrid; state: SimulationState }>;
}

function deepCloneState(state: SimulationState): SimulationState {
  return structuredClone(state);
}

function createInitialSegments(seed: number, segmentCount: number, requiredBandMass: number): RingSegmentState[] {
  const rng = mulberry32(seed ^ 0x51a7b3);
  const targetPerSeg = requiredBandMass / segmentCount;
  const segments: RingSegmentState[] = [];
  for (let i = 0; i < segmentCount; i++) {
    const start = (i / segmentCount) * Math.PI * 2;
    const end = ((i + 1) / segmentCount) * Math.PI * 2;
    segments.push({
      index: i,
      angleStartRad: start,
      angleEndRad: end,
      looseMaterial: 0,
      shapedMaterial: 0,
      targetMaterial: targetPerSeg,
      coverage: 0,
      localContinuity: 0,
      structuralIntegrity: 0,
      temperature: 0.92,
      crustSolidification: 0,
      thicknessFactor: 0.72 + rng() * 0.58 + (i % 5 === 0 ? 0.16 : 0),
      ashDensity: 0.28 + rng() * 0.35,
      clotVeinDensity: 0.35 + rng() * 0.45,
      ribStrength: 0,
      voidFraction: 0.42 + rng() * 0.18,
      fractureScars: 0.15 + rng() * 0.35,
      seed: Math.floor(rng() * 1_000_000),
    });
  }
  return segments;
}

function createInitialBatches(): TracedBatch[] {
  return REGIONAL_SECTOR_SPECS.map((reg, idx) => ({
    id: `BATCH-0${idx + 1}`,
    label: `Batch 0${idx + 1} (${reg.name.split('—')[1]?.trim() ?? reg.name})`,
    originRegionId: reg.id,
    originRegionName: reg.name,
    massUnits: 1.5,
    stage: 'planetary-source',
    targetSegment: (idx * 6 + 17) % 36,
    altitude: 0,
    azimuthRad: ((idx * 6 + 17) / 36) * Math.PI * 2,
    composition: {
      bloodAndBioSlurry: 0.55,
      boneAsh: 0.12,
      oceanFatsAndOils: 0.18,
      mineralResidue: 0.15,
    },
    history: [{ tick: 0, stage: 'planetary-source', note: `Inventoried in ${reg.name}.` }],
  }));
}

function computeStateHash(grid: PlanetGrid, state: SimulationState): string {
  const h = new FnvHasher();
  h.updateInt(state.params.seed);
  h.updateInt(state.tick);
  h.updateFloat(state.simTime, 1000);
  h.updateFloat(state.environmentalResidueMass);
  h.updateFloat(state.collapsedSlagResidue);
  h.updateBytes(new Uint8Array(grid.populationMass.buffer));
  h.updateBytes(new Uint8Array(grid.oceanFatsMass.buffer));
  h.updateBytes(new Uint8Array(grid.mineralMass.buffer));
  h.updateFloat(state.gorevault.collectedOrganics);
  h.updateFloat(state.gorevault.organicSlurry);
  h.updateFloat(state.gorevault.stabilizedMaterial);
  h.updateFloat(state.gorevault.refinedFeedstock);
  h.updateFloat(state.gorevault.totalHarvested);
  h.updateFloat(state.ringthroat.queuedForLift);
  h.updateFloat(state.ringthroat.risingMaterial);
  h.updateFloat(state.ringthroat.orbitalLooseMaterial);
  for (const seg of state.segments) {
    h.updateFloat(seg.looseMaterial);
    h.updateFloat(seg.shapedMaterial);
    h.updateFloat(seg.localContinuity);
    h.updateFloat(seg.structuralIntegrity);
    h.updateFloat(seg.crustSolidification);
  }
  return h.digestHex();
}

function recomputeConservationAndMetrics(grid: PlanetGrid, state: SimulationState): void {
  const summary = summarizeGrid(grid);
  state.sourceTotals = summary.totals;
  state.regions = summary.regions;

  const gvInv =
    state.gorevault.collectedOrganics +
    state.gorevault.organicSlurry +
    state.gorevault.biosphereOilsAndFats +
    state.gorevault.boneAsh +
    state.gorevault.mineralResidue +
    state.gorevault.stabilizedMaterial +
    state.gorevault.refinedFeedstock;

  const risingExact = state.ringthroat.packets.reduce((acc, p) => acc + p.mass, 0);
  state.ringthroat.risingMaterial = risingExact;

  let looseSum = 0;
  let shapedSum = 0;
  let covSum = 0;
  let minCov = 1;
  let contSum = 0;
  let integSum = 0;
  let coolSum = 0;
  let openGapCount = 0;

  for (const seg of state.segments) {
    looseSum += seg.looseMaterial;
    shapedSum += seg.shapedMaterial;
    seg.coverage = Math.min(1, seg.shapedMaterial / seg.targetMaterial);
    covSum += seg.coverage;
    if (seg.coverage < minCov) minCov = seg.coverage;
    contSum += seg.localContinuity;
    integSum += seg.structuralIntegrity;
    coolSum += seg.crustSolidification;
    if (seg.coverage < 0.72 || seg.localContinuity < 0.65) {
      openGapCount++;
    }
  }

  state.ringthroat.orbitalLooseMaterial = looseSum;
  const nSeg = state.segments.length;
  const bandCoverage = Math.min(1, shapedSum / state.params.requiredBandMass);
  const continuityScore = contSum / nSeg;
  const integrityScore = integSum / nSeg;
  const coolingProgress = coolSum / nSeg;
  const seamGapWidthRatio = openGapCount / nSeg;

  // Geometric closure requires full equatorial coverage & continuity, NOT time alone.
  const isGeometricallyClosed =
    bandCoverage >= 0.94 && minCov >= 0.84 && continuityScore >= 0.9;
  const isStructurallyComplete =
    isGeometricallyClosed && integrityScore >= 0.9 && coolingProgress >= 0.88;

  if (isGeometricallyClosed && state.metrics.seamClosedTick === null) {
    state.metrics.seamClosedTick = state.tick;
    state.timelineEvents.push({
      tick: state.tick,
      code: 'SEAM_CLOSED',
      label: 'Orbital band continuity verified; final seam closed.',
    });
  }
  if (isStructurallyComplete && state.metrics.completedTick === null) {
    state.metrics.completedTick = state.tick;
    state.timelineEvents.push({
      tick: state.tick,
      code: 'RING_COMPLETED',
      label: 'Vitrified composite cooled and macro-stabilized.',
    });
  }

  let status: RingStatusClassification = 'PRE-EXTRACTION';
  const hasInterruption =
    state.params.interruption && state.tick >= state.params.interruption.atTick + 25;

  if (isStructurallyComplete) {
    status = 'COMPLETED BLOOD RING';
  } else if (isGeometricallyClosed && integrityScore < 0.72) {
    status = 'GEOMETRICALLY CLOSED — UNSTABILIZED';
  } else if (isGeometricallyClosed) {
    status = 'BAND CLOSED — COOLING';
  } else if (hasInterruption && shapedSum + looseSum > 5) {
    status = 'INTERRUPTED / INCOMPLETE';
  } else if (shapedSum > 180 && seamGapWidthRatio > 0 && seamGapWidthRatio <= 0.25) {
    status = 'SEAM CONVERGENCE';
  } else if (shapedSum > 14) {
    status = 'PARTIAL ARCS';
  } else if (looseSum + risingExact > 0.5) {
    status = 'LOOSE ORBITAL DEBRIS';
  }

  state.metrics = {
    shapedBandMass: shapedSum,
    looseOrbitalMass: looseSum,
    bandCoverage,
    minSegmentCoverage: minCov,
    continuityScore,
    integrityScore,
    coolingProgress,
    seamGapWidthRatio,
    seamClosedTick: state.metrics.seamClosedTick,
    completedTick: state.metrics.completedTick,
    isGeometricallyClosed,
    isStructurallyComplete,
    status,
  };

  const rtInv = state.ringthroat.queuedForLift + risingExact;
  const orbitalInv = looseSum + shapedSum;
  const pipelineAccounted = gvInv + rtInv + orbitalInv + state.collapsedSlagResidue;
  const pipelineIn = state.gorevault.totalHarvested;
  const pipelineError = Math.abs(pipelineIn - pipelineAccounted);

  const currentTotalAccounted =
    summary.totals.totalHarvestableMass +
    state.environmentalResidueMass +
    pipelineAccounted;
  const systemError = Math.abs(state.initialConvertibleMass - currentTotalAccounted);

  state.conservation = {
    initialSystemMass: state.initialConvertibleMass,
    currentPlanetaryHarvestable: summary.totals.totalHarvestableMass,
    environmentalResidueMass: state.environmentalResidueMass,
    gorevaultInventory: gvInv,
    ringthroatTransitInventory: rtInv,
    orbitalLooseAndShapedMass: orbitalInv,
    collapsedSlagResidue: state.collapsedSlagResidue,
    currentTotalAccounted,
    systemError,
    pipelineIn,
    pipelineAccounted,
    pipelineError,
  };

  state.stateHash = computeStateHash(grid, state);
}

export function createSimulation(
  scenarioId: ScenarioId = 'canonical-success',
  overrideParams?: Partial<SimulationParameters>
): SimulationInstance {
  const baseParams = SCENARIO_PARAMS[scenarioId];
  const params: SimulationParameters = { ...baseParams, ...overrideParams };
  const grid = createPlanetGrid(params.seed);
  const summary = summarizeGrid(grid);

  const state: SimulationState = {
    tick: 0,
    simTime: 0,
    scenarioId,
    params,
    stateHash: '',
    sourceTotals: summary.totals,
    initialConvertibleMass: summary.totals.totalHarvestableMass,
    initialBinderMass: 24.0,
    environmentalResidueMass: 0,
    collapsedSlagResidue: 0,
    regions: summary.regions,
    gorevault: {
      collectedOrganics: 0,
      organicSlurry: 0,
      biosphereOilsAndFats: 0,
      boneAsh: 0,
      mineralResidue: 0,
      terraformingCompounds: 24.0,
      stabilizedMaterial: 0,
      refinedFeedstock: 0,
      totalHarvested: 0,
      activeRate: 0,
      chamberLoad: {
        intake: 0,
        separator: 0,
        renderer: 0,
        reservoir: 0,
        manifold: 0,
      },
    },
    ringthroat: {
      queuedForLift: 0,
      risingMaterial: 0,
      orbitalLooseMaterial: 0,
      totalAccepted: 0,
      totalDeliveredToOrbit: 0,
      extrusionPressure: 0,
      alignmentTorque: 1.0,
      isActive: false,
      packets: [],
    },
    segments: createInitialSegments(params.seed, params.segmentCount, params.requiredBandMass),
    tracedBatches: createInitialBatches(),
    metrics: {
      shapedBandMass: 0,
      looseOrbitalMass: 0,
      bandCoverage: 0,
      minSegmentCoverage: 0,
      continuityScore: 0,
      integrityScore: 0,
      coolingProgress: 0,
      seamGapWidthRatio: 1,
      seamClosedTick: null,
      completedTick: null,
      isGeometricallyClosed: false,
      isStructurallyComplete: false,
      status: 'PRE-EXTRACTION',
    },
    conservation: {
      initialSystemMass: summary.totals.totalHarvestableMass,
      currentPlanetaryHarvestable: summary.totals.totalHarvestableMass,
      environmentalResidueMass: 0,
      gorevaultInventory: 0,
      ringthroatTransitInventory: 0,
      orbitalLooseAndShapedMass: 0,
      collapsedSlagResidue: 0,
      currentTotalAccounted: summary.totals.totalHarvestableMass,
      systemError: 0,
      pipelineIn: 0,
      pipelineAccounted: 0,
      pipelineError: 0,
    },
    timelineEvents: [{ tick: 0, code: 'INIT', label: `Baseline inventory established for ${params.worldName}.` }],
  };

  recomputeConservationAndMetrics(grid, state);
  const snapshots = new Map<number, { grid: PlanetGrid; state: SimulationState }>();
  snapshots.set(0, { grid: clonePlanetGrid(grid), state: deepCloneState(state) });

  return { grid, state, snapshots };
}

function advanceBatchTracking(state: SimulationState): void {
  const t = state.tick;
  const interruption = state.params.interruption;
  const haltedAt = interruption?.atTick ?? Infinity;

  state.tracedBatches.forEach((batch, idx) => {
    const startHarvestTick = 6 + idx * 8;
    const prevStage = batch.stage;
    let nextStage: BatchStage = prevStage;
    let note = '';

    if (t < startHarvestTick) {
      nextStage = 'planetary-source';
    } else if (t < startHarvestTick + 10) {
      nextStage = 'gorevault-intake';
      note = 'Collected into Gorevault crucible maw.';
    } else if (t < startHarvestTick + 20) {
      nextStage = 'gorevault-separation';
      note = 'Separated into slurry, oils/fats, bone ash, and mineral fractions.';
    } else if (t < startHarvestTick + 30) {
      if (interruption?.kind === 'feedstock-cut' && t >= haltedAt) {
        nextStage = 'gorevault-separation';
      } else {
        nextStage = 'gorevault-stabilized';
        note = 'Stabilized as vitrification-ready feedstock.';
      }
    } else if (t < startHarvestTick + 42) {
      if (interruption?.kind === 'feedstock-cut' && idx >= 4) {
        nextStage = 'gorevault-separation';
      } else {
        nextStage = 'ringthroat-queue';
        note = 'Transferred into Ringthroat intake manifold.';
      }
    } else if (t < startHarvestTick + 60) {
      if (interruption?.kind === 'extrusion-halt' && t >= haltedAt && idx >= 3) {
        nextStage = 'ringthroat-queue';
      } else if (interruption?.kind === 'feedstock-cut' && idx >= 4) {
        nextStage = 'gorevault-separation';
      } else {
        nextStage = 'atmospheric-transit';
        batch.altitude = Math.min(1, (t - (startHarvestTick + 42)) / 18);
        note = 'Ascending through atmosphere in braided Ringthroat stream.';
      }
    } else if (t < startHarvestTick + 95) {
      if (interruption?.kind === 'extrusion-halt' && idx >= 3) {
        nextStage = 'ringthroat-queue';
      } else if (interruption?.kind === 'feedstock-cut' && idx >= 4) {
        nextStage = 'gorevault-separation';
      } else {
        nextStage = 'loose-orbital';
        batch.altitude = 1;
        note = 'Entered loose orbital debris accumulation zone.';
      }
    } else {
      if (interruption?.kind === 'extrusion-halt' && idx >= 3) {
        nextStage = 'ringthroat-queue';
      } else if (interruption?.kind === 'feedstock-cut' && idx >= 4) {
        nextStage = 'gorevault-separation';
      } else if (interruption?.kind === 'alignment-loss') {
        nextStage = 'loose-orbital';
      } else {
        const seg = state.segments[batch.targetSegment];
        if (seg && seg.crustSolidification >= 0.85 && seg.structuralIntegrity >= 0.88) {
          nextStage = 'vitrified-ring';
          note = `Cooled and stabilized inside Sector ${batch.targetSegment + 1} vitrified strata.`;
        } else if (seg && seg.shapedMaterial > 0.5) {
          nextStage = 'shaped-band';
          note = `Compressed under spin-shaping into Sector ${batch.targetSegment + 1}.`;
        }
      }
    }

    if (nextStage !== prevStage) {
      batch.stage = nextStage;
      if (note) {
        batch.history.push({ tick: t, stage: nextStage, note });
      }
    }
  });
}

export function stepSimulation(instance: SimulationInstance): void {
  const { grid, state } = instance;
  const p = state.params;
  const t = state.tick + 1;
  state.tick = t;
  state.simTime = t;

  const intr = p.interruption;
  const isInterrupted = Boolean(intr && t >= intr.atTick);

  if (intr && t === intr.atTick) {
    state.timelineEvents.push({
      tick: t,
      code: 'INTERRUPTION',
      label: intr.description,
    });
  }

  // Target total orbital delivery cap (~294 units so planetary surface keeps some remnant mass, or harvests up to cap)
  const totalProcessedSoFar = state.gorevault.totalHarvested;
  const harvestCapRemaining = Math.max(0, 294.0 - totalProcessedSoFar);

  // 1. Planetary Source -> Gorevault Collected Organics
  const canHarvest = !(isInterrupted && intr?.kind === 'feedstock-cut') && harvestCapRemaining > 1e-9;
  let harvestedThisTick = 0;

  if (canHarvest && t >= 4) {
    const desiredHarvest = Math.min(p.harvestRatePerTick, harvestCapRemaining);
    // Sweep across grid in deterministic phase-shifted order so multiple sectors deplete visibly
    const pools = [
      grid.populationMass,
      grid.animalMass,
      grid.vegetationMass,
      grid.microbialMass,
      grid.organicSoilMass,
      grid.oceanFatsMass,
      grid.mineralMass,
    ];

    // Calculate total remaining across harvestable cells (leave 12% residual crust/ecological floor)
    let availableSum = 0;
    for (let i = 0; i < GRID_CELLS; i++) {
      const rem =
        grid.populationMass[i] +
        grid.animalMass[i] +
        grid.vegetationMass[i] +
        grid.microbialMass[i] +
        grid.organicSoilMass[i] +
        grid.oceanFatsMass[i] +
        grid.mineralMass[i];
      availableSum += Math.max(0, rem - grid.initialTotalMass[i] * 0.08);
    }

    if (availableSum > 1e-9) {
      const ratio = Math.min(1, desiredHarvest / availableSum);
      // Slight regional focus sweep so Lesson 1 shows progressive regional extraction
      const activeSector = Math.floor(((t - 4) / 36) % 6);
      for (let i = 0; i < GRID_CELLS; i++) {
        const floor = grid.initialTotalMass[i] * 0.08;
        const cellAvail =
          grid.populationMass[i] +
          grid.animalMass[i] +
          grid.vegetationMass[i] +
          grid.microbialMass[i] +
          grid.organicSoilMass[i] +
          grid.oceanFatsMass[i] +
          grid.mineralMass[i] -
          floor;
        if (cellAvail <= 1e-12) continue;
        const sectorBoost = grid.regionIndex[i] === activeSector ? 1.55 : 0.88;
        let toTake = Math.min(cellAvail, cellAvail * ratio * sectorBoost);
        if (harvestedThisTick + toTake > desiredHarvest) {
          toTake = Math.max(0, desiredHarvest - harvestedThisTick);
        }
        if (toTake <= 1e-12) continue;

        let remainingToTake = toTake;
        for (const pool of pools) {
          if (remainingToTake <= 1e-12) break;
          const takeFromPool = Math.min(pool[i], remainingToTake);
          pool[i] -= takeFromPool;
          remainingToTake -= takeFromPool;
          harvestedThisTick += takeFromPool;
        }
        const newCellRem =
          grid.populationMass[i] +
          grid.animalMass[i] +
          grid.vegetationMass[i] +
          grid.microbialMass[i] +
          grid.organicSoilMass[i] +
          grid.oceanFatsMass[i] +
          grid.mineralMass[i];
        grid.harvestedFraction[i] = Math.min(
          1,
          Math.max(0, 1 - newCellRem / Math.max(1e-9, grid.initialTotalMass[i]))
        );
        grid.destination[i] = 1;
      }
    }
  }

  state.gorevault.collectedOrganics += harvestedThisTick;
  state.gorevault.totalHarvested += harvestedThisTick;
  state.gorevault.activeRate = harvestedThisTick;

  // 2. Gorevault Rendering, Separation, Stabilization & Feedstock Output
  const feedstockStopped = isInterrupted && intr?.kind === 'feedstock-cut';
  if (!feedstockStopped) {
    const renderAmount = Math.min(state.gorevault.collectedOrganics, p.renderRatePerTick);
    if (renderAmount > 0) {
      state.gorevault.collectedOrganics -= renderAmount;
      state.gorevault.organicSlurry += renderAmount * 0.55;
      state.gorevault.biosphereOilsAndFats += renderAmount * 0.18;
      state.gorevault.boneAsh += renderAmount * 0.12;
      state.gorevault.mineralResidue += renderAmount * 0.15;
    }

    const combinedFractions =
      state.gorevault.organicSlurry +
      state.gorevault.biosphereOilsAndFats +
      state.gorevault.boneAsh +
      state.gorevault.mineralResidue;

    const stabAmount = Math.min(combinedFractions, p.renderRatePerTick * 0.98);
    if (stabAmount > 1e-12) {
      const f = stabAmount / combinedFractions;
      const dSlurry = state.gorevault.organicSlurry * f;
      const dOils = state.gorevault.biosphereOilsAndFats * f;
      const dAsh = state.gorevault.boneAsh * f;
      const dMin = state.gorevault.mineralResidue * f;
      state.gorevault.organicSlurry -= dSlurry;
      state.gorevault.biosphereOilsAndFats -= dOils;
      state.gorevault.boneAsh -= dAsh;
      state.gorevault.mineralResidue -= dMin;
      const exactMoved = dSlurry + dOils + dAsh + dMin;
      state.gorevault.stabilizedMaterial += exactMoved;
      // Catalytic Drakken templating mark (does not invent planetary mass)
      state.gorevault.terraformingCompounds = Math.max(
        0,
        state.gorevault.terraformingCompounds - exactMoved * 0.05
      );
    }

    const refineAmount = Math.min(state.gorevault.stabilizedMaterial, p.renderRatePerTick * 0.96);
    if (refineAmount > 0) {
      state.gorevault.stabilizedMaterial -= refineAmount;
      state.gorevault.refinedFeedstock += refineAmount;
    }
  }

  state.gorevault.chamberLoad = {
    intake: Math.min(1, state.gorevault.collectedOrganics / 6),
    separator: Math.min(
      1,
      (state.gorevault.organicSlurry +
        state.gorevault.biosphereOilsAndFats +
        state.gorevault.boneAsh +
        state.gorevault.mineralResidue) /
        8
    ),
    renderer: Math.min(1, state.gorevault.activeRate / p.harvestRatePerTick),
    reservoir: Math.min(1, state.gorevault.stabilizedMaterial / 8),
    manifold: Math.min(1, state.gorevault.refinedFeedstock / 8),
  };

  // 3. Ringthroat Intake & Atmospheric Lift (ONLY from existing refinedFeedstock)
  const extrusionHalted = isInterrupted && intr?.kind === 'extrusion-halt';
  const ringthroatStartTick = 18;

  if (t >= ringthroatStartTick && !extrusionHalted && state.gorevault.refinedFeedstock > 1e-12) {
    const acceptAmount = Math.min(state.gorevault.refinedFeedstock, p.extrusionRatePerTick * 1.05);
    state.gorevault.refinedFeedstock -= acceptAmount;
    state.ringthroat.queuedForLift += acceptAmount;
    state.ringthroat.totalAccepted += acceptAmount;
  }

  // Launch rising atmospheric packets from queuedForLift
  if (t >= ringthroatStartTick + 2 && !extrusionHalted) {
    const launchAmount = Math.min(state.ringthroat.queuedForLift, p.extrusionRatePerTick);
    if (launchAmount > 1e-6) {
      state.ringthroat.queuedForLift -= launchAmount;
      state.ringthroat.isActive = true;
      state.ringthroat.extrusionPressure = Math.min(1, launchAmount / p.extrusionRatePerTick);

      // Select target segment deterministically; Case D blocks seam segments 17..19 permanently
      let targetIdx = (t * 7 + Math.floor(t / 3)) % p.segmentCount;
      if (intr?.kind === 'seam-gap') {
        if (targetIdx >= 17 && targetIdx <= 19) {
          targetIdx = (targetIdx + 9) % p.segmentCount;
        }
      } else if (t < 185) {
        // Hold seam segments 17..19 open until Lesson IV seam-closure phase
        if (targetIdx >= 17 && targetIdx <= 19) {
          targetIdx = (targetIdx + 6) % p.segmentCount;
        }
      } else {
        // Focus final stream delivery onto whichever segments remain below target
        let lowestIdx = 18;
        let lowestFill = Infinity;
        for (let sIdx = 0; sIdx < p.segmentCount; sIdx++) {
          const fill = state.segments[sIdx].shapedMaterial + state.segments[sIdx].looseMaterial;
          if (fill < lowestFill) {
            lowestFill = fill;
            lowestIdx = sIdx;
          }
        }
        if (lowestFill < state.segments[lowestIdx].targetMaterial * 1.04) {
          targetIdx = lowestIdx;
        }
      }

      const pkt: AtmosphericPacket = {
        id: `PKT-${t}`,
        batchId: `BATCH-0${(t % 6) + 1}`,
        originRegionId: REGIONAL_SECTOR_SPECS[t % 6].id,
        mass: launchAmount,
        altitude: 0.04,
        azimuthRad: (targetIdx / p.segmentCount) * Math.PI * 2,
        targetSegment: targetIdx,
        velocity: 0.085,
        dragGlow: 0.85,
      };
      state.ringthroat.packets.push(pkt);
    } else {
      state.ringthroat.extrusionPressure *= 0.85;
      if (state.ringthroat.packets.length === 0) state.ringthroat.isActive = false;
    }
  } else {
    state.ringthroat.extrusionPressure = 0;
    state.ringthroat.isActive = false;
  }

  // Advance atmospheric packets
  const survivingPackets: AtmosphericPacket[] = [];
  for (const pkt of state.ringthroat.packets) {
    if (extrusionHalted) {
      // Uncontained rising slurry falls back as inert slag residue (conserving exact mass!)
      pkt.altitude -= 0.14;
      pkt.dragGlow = 0.2;
      if (pkt.altitude <= 0) {
        state.collapsedSlagResidue += pkt.mass;
      } else {
        survivingPackets.push(pkt);
      }
      continue;
    }
    pkt.altitude += pkt.velocity;
    pkt.azimuthRad += 0.055; // Coriolis orbital spin braiding
    pkt.dragGlow = 0.45 + 0.55 * Math.sin(pkt.altitude * Math.PI);
    if (pkt.altitude >= 1.0) {
      state.segments[pkt.targetSegment].looseMaterial += pkt.mass;
      state.ringthroat.totalDeliveredToOrbit += pkt.mass;
    } else {
      survivingPackets.push(pkt);
    }
  }
  state.ringthroat.packets = survivingPackets;

  // 4. Spin-Shaping, Alignment, Continuity, Stabilization Ribs & Cooling across 36 Segments
  const alignmentLost = isInterrupted && intr?.kind === 'alignment-loss';
  const ribStarved = isInterrupted && intr?.kind === 'rib-starve';
  const seamBlocked = isInterrupted && intr?.kind === 'seam-gap';

  state.ringthroat.alignmentTorque = alignmentLost ? 0.04 : 1.0;

  if (!alignmentLost) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < p.segmentCount; i++) {
        const seg = state.segments[i];
        const isHeldForSeam =
          (seamBlocked || (intr?.kind === 'seam-gap') || (t < 185 && !seamBlocked)) &&
          i >= 17 &&
          i <= 19;

        if (!isHeldForSeam) {
          const room = Math.max(0, seg.targetMaterial * 1.045 - seg.shapedMaterial);
          const shapeDelta = Math.min(seg.looseMaterial, p.shapingRatePerTick * 0.45, room);
          if (shapeDelta > 0) {
            seg.looseMaterial -= shapeDelta;
            seg.shapedMaterial += shapeDelta;
          }
        }

        // Spin transport: any unshaped loose material continues orbiting forward to underfilled segments (strictly mass-conserving!)
        if (seg.looseMaterial > 1e-6) {
          let nextIdx = (i + 1) % p.segmentCount;
          if ((seamBlocked || intr?.kind === 'seam-gap' || t < 185) && nextIdx >= 17 && nextIdx <= 19) {
            nextIdx = 20; // jump open seam breach prior to seam closure (or permanently in Case D)
          }
          const nextSeg = state.segments[nextIdx];
          const transfer = seg.looseMaterial * 0.65;
          seg.looseMaterial -= transfer;
          nextSeg.looseMaterial += transfer;
        }
      }
    }
  }

  // Update segment physical properties (continuity, ribs, integrity, cooling)
  const snapshotCov = state.segments.map((s) => Math.min(1, s.shapedMaterial / s.targetMaterial));
  for (let i = 0; i < p.segmentCount; i++) {
    const seg = state.segments[i];
    const prevCov = snapshotCov[(i - 1 + p.segmentCount) % p.segmentCount];
    const nextCov = snapshotCov[(i + 1) % p.segmentCount];
    const myCov = snapshotCov[i];

    // Continuity requires adjacent neighbors to ALSO have shaped material + active alignment
    if (!alignmentLost && myCov > 0.12) {
      const neighborBridge = Math.min(myCov, Math.min(prevCov, nextCov) * 1.1);
      const targetCont =
        seamBlocked && i >= 17 && i <= 19
          ? 0
          : Math.min(1, neighborBridge * (myCov > 0.82 ? 1.08 : 0.88));
      if (targetCont > seg.localContinuity) {
        seg.localContinuity = Math.min(targetCont, seg.localContinuity + 0.055);
      }
    }

    // Drakken Stabilization Ribs & Compression -> Structural Integrity
    if (!ribStarved && !alignmentLost && myCov > 0.25) {
      seg.ribStrength = Math.min(1, seg.ribStrength + p.ribTemplatingRate * (0.65 + 0.55 * myCov));
      const targetVoid = Math.max(0.08, 0.45 - seg.ribStrength * 0.34);
      seg.voidFraction += (targetVoid - seg.voidFraction) * 0.06;
    }

    // Outer glaze cooling accelerates once band closes locally; core stays denser/slower
    if (myCov > 0.55 && t > 180) {
      const coolStep = p.coolingRate * (seg.localContinuity > 0.85 ? 1.15 : 0.4);
      seg.temperature = Math.max(0.06, seg.temperature - coolStep);
      seg.crustSolidification = Math.min(
        1,
        seg.crustSolidification + coolStep * (ribStarved ? 0.55 : 0.95)
      );
    }

    // Structural integrity CANNOT reach completion without ribs + continuity + cooling
    const rawIntegrity =
      myCov * 0.32 +
      seg.localContinuity * 0.28 +
      seg.ribStrength * 0.28 +
      seg.crustSolidification * 0.12;
    seg.structuralIntegrity = Math.min(1, ribStarved ? Math.min(0.48, rawIntegrity) : rawIntegrity);
  }

  // Mark grid cell destinations for visual continuity
  if (t % 10 === 0) {
    for (let i = 0; i < GRID_CELLS; i++) {
      if (grid.harvestedFraction[i] > 0.05 && t > 30) {
        grid.destination[i] = 2;
      }
    }
  }

  advanceBatchTracking(state);
  recomputeConservationAndMetrics(grid, state);

  if (t % SNAPSHOT_INTERVAL === 0 || t === SIMULATION_MAX_TICK) {
    instance.snapshots.set(t, {
      grid: clonePlanetGrid(grid),
      state: deepCloneState(state),
    });
  }
}

/**
 * Reconstruct exact deterministic state at targetTick from nearest earlier snapshot.
 * Rewinding never mutates or duplicates material.
 */
export function seekSimulationToTick(
  instance: SimulationInstance,
  targetTick: number
): SimulationState {
  const clamped = Math.max(0, Math.min(SIMULATION_MAX_TICK, Math.round(targetTick)));

  if (instance.state.tick === clamped) {
    return instance.state;
  }

  // Find nearest snapshot <= clamped
  let bestSnapTick = 0;
  for (const snapTick of instance.snapshots.keys()) {
    if (snapTick <= clamped && snapTick >= bestSnapTick) {
      bestSnapTick = snapTick;
    }
  }

  const snap = instance.snapshots.get(bestSnapTick);
  if (snap) {
    instance.grid = clonePlanetGrid(snap.grid);
    instance.state = deepCloneState(snap.state);
  } else {
    const fresh = createSimulation(instance.state.scenarioId, instance.state.params);
    instance.grid = fresh.grid;
    instance.state = fresh.state;
    instance.snapshots = fresh.snapshots;
  }

  while (instance.state.tick < clamped) {
    stepSimulation(instance);
  }

  return instance.state;
}

export function runScenarioToTick(scenarioId: ScenarioId, targetTick: number): SimulationInstance {
  const sim = createSimulation(scenarioId);
  seekSimulationToTick(sim, targetTick);
  return sim;
}

export function gridToCanvasCoords(ix: number, iy: number): { lon: number; lat: number } {
  return {
    lon: (ix / GRID_WIDTH) * 360 - 180,
    lat: 90 - (iy / GRID_HEIGHT) * 180,
  };
}
