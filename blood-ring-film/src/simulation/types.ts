export type ScenarioId =
  | 'canonical-success'
  | 'case-a-feedstock-starved'
  | 'case-b-extrusion-halted'
  | 'case-c-unaligned-deposits'
  | 'case-d-seam-failure'
  | 'case-e-fragile-closure';

export type MaterialDestination =
  | 'none'
  | 'gorevault-processing'
  | 'ringthroat-orbital';

export type BatchStage =
  | 'planetary-source'
  | 'gorevault-intake'
  | 'gorevault-separation'
  | 'gorevault-stabilized'
  | 'ringthroat-queue'
  | 'atmospheric-transit'
  | 'loose-orbital'
  | 'shaped-band'
  | 'vitrified-ring';

export interface RegionDescriptor {
  id: string;
  name: string;
  biomeLabel: string;
  lonRange: [number, number]; // [0, 128)
  latRange: [number, number]; // [0, 64)
  centerLonLat: [number, number]; // degrees
  primaryMaterialNote: string;
  initialTotalMass: number;
  currentTotalMass: number;
  populationMass: number;
  animalBiomass: number;
  vegetationMass: number;
  microbialMass: number;
  organicSoilMass: number;
  oceanFatsAndOils: number;
  mineralResidue: number;
}

export interface SourceInventoryTotals {
  populationMass: number;
  animalBiomass: number;
  vegetationMass: number;
  microbialMass: number;
  organicSoilMass: number;
  oceanFatsAndOils: number;
  mineralResidue: number;
  totalHarvestableMass: number;
}

export interface GorevaultState {
  collectedOrganics: number;
  organicSlurry: number;
  biosphereOilsAndFats: number;
  boneAsh: number;
  mineralResidue: number;
  terraformingCompounds: number;
  stabilizedMaterial: number;
  refinedFeedstock: number;
  /** Provenance counter only — NEVER added to current inventory sum */
  totalHarvested: number;
  activeRate: number;
  chamberLoad: {
    intake: number;
    separator: number;
    renderer: number;
    reservoir: number;
    manifold: number;
  };
}

export interface AtmosphericPacket {
  id: string;
  batchId: string;
  originRegionId: string;
  mass: number;
  altitude: number; // 0 (surface) -> 1 (orbit)
  azimuthRad: number;
  targetSegment: number;
  velocity: number;
  dragGlow: number;
}

export interface RingthroatState {
  queuedForLift: number;
  risingMaterial: number;
  orbitalLooseMaterial: number;
  /** Provenance counter only — NEVER added to current inventory sum */
  totalAccepted: number;
  /** Provenance counter only — NEVER added to current inventory sum */
  totalDeliveredToOrbit: number;
  extrusionPressure: number;
  alignmentTorque: number;
  isActive: boolean;
  packets: AtmosphericPacket[];
}

export interface RingSegmentState {
  index: number; // 0..35
  angleStartRad: number;
  angleEndRad: number;
  looseMaterial: number;
  shapedMaterial: number;
  targetMaterial: number;
  coverage: number; // 0..1
  localContinuity: number; // 0..1 across boundaries
  structuralIntegrity: number; // 0..1
  temperature: number; // 1 molten -> 0 cooled
  crustSolidification: number; // 0..1
  thicknessFactor: number; // irregular thickness profile
  ashDensity: number;
  clotVeinDensity: number;
  ribStrength: number;
  voidFraction: number;
  fractureScars: number;
  seed: number;
}

export interface TracedBatch {
  id: string;
  label: string;
  originRegionId: string;
  originRegionName: string;
  massUnits: number;
  stage: BatchStage;
  targetSegment: number;
  altitude: number;
  azimuthRad: number;
  composition: {
    bloodAndBioSlurry: number;
    boneAsh: number;
    oceanFatsAndOils: number;
    mineralResidue: number;
  };
  history: Array<{
    tick: number;
    stage: BatchStage;
    note: string;
  }>;
}

export type RingStatusClassification =
  | 'PRE-EXTRACTION'
  | 'LOOSE ORBITAL DEBRIS'
  | 'PARTIAL ARCS'
  | 'SEAM CONVERGENCE'
  | 'GEOMETRICALLY CLOSED — UNSTABILIZED'
  | 'BAND CLOSED — COOLING'
  | 'COMPLETED BLOOD RING'
  | 'INTERRUPTED / INCOMPLETE';

export interface ConservationReport {
  initialSystemMass: number;
  currentPlanetaryHarvestable: number;
  environmentalResidueMass: number;
  gorevaultInventory: number;
  ringthroatTransitInventory: number;
  orbitalLooseAndShapedMass: number;
  /** Lost / non-recoverable collapsed orbital residue if extrusion fails */
  collapsedSlagResidue: number;
  currentTotalAccounted: number;
  systemError: number;
  pipelineIn: number;
  pipelineAccounted: number;
  pipelineError: number;
}

export interface SimulationParameters {
  seed: number;
  worldName: string;
  isCanonicalWorld: boolean;
  requiredBandMass: number;
  segmentCount: number;
  harvestRatePerTick: number;
  renderRatePerTick: number;
  extrusionRatePerTick: number;
  shapingRatePerTick: number;
  ribTemplatingRate: number;
  coolingRate: number;
  /** Optional interruption schedule for forensic scenarios */
  interruption?: {
    kind: 'feedstock-cut' | 'extrusion-halt' | 'alignment-loss' | 'seam-gap' | 'rib-starve';
    atTick: number;
    description: string;
  };
}

export interface SimulationState {
  tick: number;
  simTime: number;
  scenarioId: ScenarioId;
  params: SimulationParameters;
  stateHash: string;
  sourceTotals: SourceInventoryTotals;
  initialConvertibleMass: number;
  initialBinderMass: number;
  environmentalResidueMass: number;
  collapsedSlagResidue: number;
  regions: RegionDescriptor[];
  gorevault: GorevaultState;
  ringthroat: RingthroatState;
  segments: RingSegmentState[];
  tracedBatches: TracedBatch[];
  metrics: {
    shapedBandMass: number;
    looseOrbitalMass: number;
    bandCoverage: number;
    minSegmentCoverage: number;
    continuityScore: number;
    integrityScore: number;
    coolingProgress: number;
    seamGapWidthRatio: number;
    seamClosedTick: number | null;
    completedTick: number | null;
    isGeometricallyClosed: boolean;
    isStructurallyComplete: boolean;
    status: RingStatusClassification;
  };
  conservation: ConservationReport;
  timelineEvents: Array<{
    tick: number;
    code: string;
    label: string;
  }>;
}
