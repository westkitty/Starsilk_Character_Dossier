import type { ScenarioId, SimulationParameters } from './types';

export interface ForensicCaseMetadata {
  scenarioId: Exclude<ScenarioId, 'canonical-success'>;
  specimenCode: string;
  planetLabel: string;
  distantAppearanceSummary: string;
  actualCauseTitle: string;
  causalChainSummary: string;
  diagnosticOptions: string[];
}

export const SCENARIO_PARAMS: Record<ScenarioId, SimulationParameters> = {
  'canonical-success': {
    seed: 195803,
    worldName: 'Fallenstar Prime',
    isCanonicalWorld: true,
    requiredBandMass: 280.0,
    segmentCount: 36,
    harvestRatePerTick: 1.48,
    renderRatePerTick: 1.44,
    extrusionRatePerTick: 1.4,
    shapingRatePerTick: 1.52,
    ribTemplatingRate: 0.0082,
    coolingRate: 0.0145,
  },
  'case-a-feedstock-starved': {
    seed: 604101,
    worldName: 'Demonstration World (Anon-A)',
    isCanonicalWorld: false,
    requiredBandMass: 280.0,
    segmentCount: 36,
    harvestRatePerTick: 1.45,
    renderRatePerTick: 1.42,
    extrusionRatePerTick: 1.38,
    shapingRatePerTick: 1.46,
    ribTemplatingRate: 0.008,
    coolingRate: 0.014,
    interruption: {
      kind: 'feedstock-cut',
      atTick: 105,
      description: 'Gorevault feedstock rendering & stabilization ceased at T+105; prepared supply exhausted.',
    },
  },
  'case-b-extrusion-halted': {
    seed: 604102,
    worldName: 'Demonstration World (Anon-B)',
    isCanonicalWorld: false,
    requiredBandMass: 280.0,
    segmentCount: 36,
    harvestRatePerTick: 1.45,
    renderRatePerTick: 1.42,
    extrusionRatePerTick: 1.38,
    shapingRatePerTick: 1.46,
    ribTemplatingRate: 0.008,
    coolingRate: 0.014,
    interruption: {
      kind: 'extrusion-halt',
      atTick: 120,
      description: 'Ringthroat atmospheric lift corridor collapsed at T+120 while Gorevault feedstock remained stocked.',
    },
  },
  'case-c-unaligned-deposits': {
    seed: 604103,
    worldName: 'Demonstration World (Anon-C)',
    isCanonicalWorld: false,
    requiredBandMass: 280.0,
    segmentCount: 36,
    harvestRatePerTick: 1.48,
    renderRatePerTick: 1.44,
    extrusionRatePerTick: 1.4,
    shapingRatePerTick: 1.48,
    ribTemplatingRate: 0.0075,
    coolingRate: 0.013,
    interruption: {
      kind: 'alignment-loss',
      atTick: 115,
      description: 'Orbital spin-shaping torque failed at T+115; extruded matter accumulated as unaligned drifting clots.',
    },
  },
  'case-d-seam-failure': {
    seed: 604104,
    worldName: 'Demonstration World (Anon-D)',
    isCanonicalWorld: false,
    requiredBandMass: 280.0,
    segmentCount: 36,
    harvestRatePerTick: 1.48,
    renderRatePerTick: 1.44,
    extrusionRatePerTick: 1.4,
    shapingRatePerTick: 1.5,
    ribTemplatingRate: 0.0082,
    coolingRate: 0.014,
    interruption: {
      kind: 'seam-gap',
      atTick: 175,
      description: 'Seam-sector deposition & orbital convergence arrested at T+175, leaving dense partial arcs separated by an open breach.',
    },
  },
  'case-e-fragile-closure': {
    seed: 604105,
    worldName: 'Demonstration World (Anon-E)',
    isCanonicalWorld: false,
    requiredBandMass: 280.0,
    segmentCount: 36,
    harvestRatePerTick: 1.48,
    renderRatePerTick: 1.44,
    extrusionRatePerTick: 1.4,
    shapingRatePerTick: 1.52,
    ribTemplatingRate: 0.0082,
    coolingRate: 0.0145,
    interruption: {
      kind: 'rib-starve',
      atTick: 120,
      description: 'Drakken stabilization-rib templating & compression failed at T+120; the band closed geometrically around the equator yet remained void-ridden and structurally incomplete.',
    },
  },
};

export const FORENSIC_CASES: ForensicCaseMetadata[] = [
  {
    scenarioId: 'case-a-feedstock-starved',
    specimenCode: 'SPECIMEN CASE A',
    planetLabel: 'Demonstration World · Sector Testbed A',
    distantAppearanceSummary: 'Sparse, disconnected crimson crescents covering less than half of the equatorial orbit.',
    actualCauseTitle: 'A. Prepared material becomes unavailable',
    causalChainSummary:
      'Gorevault collection and separation stalled at tick 105. Ringthroat drained the remaining refined feedstock queue cleanly, leaving zero inventory in transit and only early partial deposits in orbit.',
    diagnosticOptions: [
      'A. Prepared material becomes unavailable',
      'B. Atmospheric extrusion is interrupted',
      'C. Orbital deposits accumulate without sufficient alignment',
      'D. Partial arcs fail to achieve continuity',
      'E. A geometrically closed band remains structurally incomplete',
    ],
  },
  {
    scenarioId: 'case-b-extrusion-halted',
    specimenCode: 'SPECIMEN CASE B',
    planetLabel: 'Demonstration World · Sector Testbed B',
    distantAppearanceSummary: 'Thin broken arcs resembling Case A from afar, yet accompanied by dense ground reserves and fallen slag.',
    actualCauseTitle: 'B. Atmospheric extrusion is interrupted',
    causalChainSummary:
      'Gorevault continued converting planetary mass into substantial stockpiles of refined feedstock, but Ringthroat atmospheric lift failed at tick 120. Unstabilized rising columns fell back as atmospheric slag.',
    diagnosticOptions: [
      'A. Prepared material becomes unavailable',
      'B. Atmospheric extrusion is interrupted',
      'C. Orbital deposits accumulate without sufficient alignment',
      'D. Partial arcs fail to achieve continuity',
      'E. A geometrically closed band remains structurally incomplete',
    ],
  },
  {
    scenarioId: 'case-c-unaligned-deposits',
    specimenCode: 'SPECIMEN CASE C',
    planetLabel: 'Demonstration World · Sector Testbed C',
    distantAppearanceSummary: 'A wide, hazy crimson belt encircling orbit, lacking crisp solid curvature.',
    actualCauseTitle: 'C. Orbital deposits accumulate without sufficient alignment',
    causalChainSummary:
      'Extrusion delivered near-nominal mass into orbit, but Ringthroat alignment torque failed at tick 115. Material persists primarily as loose clotted debris clouds rather than compressed shaped band.',
    diagnosticOptions: [
      'A. Prepared material becomes unavailable',
      'B. Atmospheric extrusion is interrupted',
      'C. Orbital deposits accumulate without sufficient alignment',
      'D. Partial arcs fail to achieve continuity',
      'E. A geometrically closed band remains structurally incomplete',
    ],
  },
  {
    scenarioId: 'case-d-seam-failure',
    specimenCode: 'SPECIMEN CASE D',
    planetLabel: 'Demonstration World · Sector Testbed D',
    distantAppearanceSummary: 'Well-consolidated solid crimson band wrapping most of the equator with one persistent dark opening.',
    actualCauseTitle: 'D. Partial arcs fail to achieve continuity',
    causalChainSummary:
      'Extruded arcs compacted cleanly across ~85% of the orbit, but convergence across the final seam sector stopped at tick 175. Despite high local thickness elsewhere, continuity across the ring remains broken.',
    diagnosticOptions: [
      'A. Prepared material becomes unavailable',
      'B. Atmospheric extrusion is interrupted',
      'C. Orbital deposits accumulate without sufficient alignment',
      'D. Partial arcs fail to achieve continuity',
      'E. A geometrically closed band remains structurally incomplete',
    ],
  },
  {
    scenarioId: 'case-e-fragile-closure',
    specimenCode: 'SPECIMEN CASE E',
    planetLabel: 'Demonstration World · Sector Testbed E',
    distantAppearanceSummary: 'Visually indistinguishable from a completed ring at planetary distance: a continuous 360-degree red circle.',
    actualCauseTitle: 'E. A geometrically closed band remains structurally incomplete',
    causalChainSummary:
      'Material reached every orbital sector and closed geometrically, yet Drakken stabilization-rib templating ceased at tick 120. Internal voids, fractures, and lack of compression keep structural integrity critically low.',
    diagnosticOptions: [
      'A. Prepared material becomes unavailable',
      'B. Atmospheric extrusion is interrupted',
      'C. Orbital deposits accumulate without sufficient alignment',
      'D. Partial arcs fail to achieve continuity',
      'E. A geometrically closed band remains structurally incomplete',
    ],
  },
];
