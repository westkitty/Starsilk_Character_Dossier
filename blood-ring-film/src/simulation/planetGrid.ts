import { fbmSphere } from './rng';
import type { RegionDescriptor, SourceInventoryTotals } from './types';

export const GRID_WIDTH = 128;
export const GRID_HEIGHT = 64;
export const GRID_CELLS = GRID_WIDTH * GRID_HEIGHT;

/**
 * Authoritative 128x64 spherical grid matching SIMULATION_MODEL.md.
 * Uses Float64 for mass conservation across long multi-seed runs.
 */
export interface PlanetGrid {
  seed: number;
  elevation: Float32Array;
  regionIndex: Uint8Array;
  populationMass: Float64Array;
  animalMass: Float64Array;
  vegetationMass: Float64Array;
  microbialMass: Float64Array;
  organicSoilMass: Float64Array;
  oceanFatsMass: Float64Array;
  mineralMass: Float64Array;
  initialTotalMass: Float64Array;
  harvestedFraction: Float32Array;
  /** 0 = none, 1 = gorevault, 2 = ringthroat */
  destination: Uint8Array;
}

export const REGIONAL_SECTOR_SPECS: Array<{
  id: string;
  name: string;
  biomeLabel: string;
  lonRange: [number, number];
  latRange: [number, number];
  primaryMaterialNote: string;
}> = [
  {
    id: 'sector-01',
    name: 'Sector I — Aurelian Lowlands',
    biomeLabel: 'Metropolitan littoral & river delta',
    lonRange: [0, 42],
    latRange: [16, 36],
    primaryMaterialNote: 'Dense civilian centers, agricultural soils, and coastal estuaries.',
  },
  {
    id: 'sector-02',
    name: 'Sector II — Thalassic Basin',
    biomeLabel: 'Warm equatorial ocean',
    lonRange: [42, 86],
    latRange: [20, 46],
    primaryMaterialNote: 'Pelagic fats, plankton biomass, and marine organic oils.',
  },
  {
    id: 'sector-03',
    name: 'Sector III — Boreal Canopy',
    biomeLabel: 'Sub-arctic timberland & peat',
    lonRange: [0, 64],
    latRange: [4, 20],
    primaryMaterialNote: 'Cellulosic flora, microbial humus, and cold-basin peat reserves.',
  },
  {
    id: 'sector-04',
    name: 'Sector IV — Basalt Plateau',
    biomeLabel: 'Highland settlements & mineral belt',
    lonRange: [86, 128],
    latRange: [18, 42],
    primaryMaterialNote: 'Exposed silicate mineral residue, bone ash yield, and upland fauna.',
  },
  {
    id: 'sector-05',
    name: 'Sector V — Southern Littoral',
    biomeLabel: 'Temperate archipelago & shelf',
    lonRange: [0, 86],
    latRange: [36, 56],
    primaryMaterialNote: 'Mixed marine lipids, inhabited archipelagos, and sedimentary clays.',
  },
  {
    id: 'sector-06',
    name: 'Sector VI — Austral Frost Shelf',
    biomeLabel: 'Polar & sub-polar margin',
    lonRange: [64, 128],
    latRange: [42, 64],
    primaryMaterialNote: 'Cryo-preserved microbial layers, marine fats, and mineral till.',
  },
];

function assignSectorIndex(ix: number, iy: number): number {
  if (iy < 18 && ix < 64) return 2; // Boreal Canopy
  if (iy >= 44 && ix >= 64) return 5; // Austral Frost Shelf
  if (ix < 42 && iy >= 16 && iy < 38) return 0; // Aurelian Lowlands
  if (ix >= 42 && ix < 86 && iy >= 18 && iy < 44) return 1; // Thalassic Basin
  if (ix >= 86 && iy < 44) return 3; // Basalt Plateau
  return 4; // Southern Littoral
}

export function createPlanetGrid(seed: number): PlanetGrid {
  const elevation = new Float32Array(GRID_CELLS);
  const regionIndex = new Uint8Array(GRID_CELLS);
  const populationMass = new Float64Array(GRID_CELLS);
  const animalMass = new Float64Array(GRID_CELLS);
  const vegetationMass = new Float64Array(GRID_CELLS);
  const microbialMass = new Float64Array(GRID_CELLS);
  const organicSoilMass = new Float64Array(GRID_CELLS);
  const oceanFatsMass = new Float64Array(GRID_CELLS);
  const mineralMass = new Float64Array(GRID_CELLS);
  const initialTotalMass = new Float64Array(GRID_CELLS);
  const harvestedFraction = new Float32Array(GRID_CELLS);
  const destination = new Uint8Array(GRID_CELLS);

  // First compute raw weights, then normalize total planet harvestable mass to a clean
  // laboratory model baseline (e.g. 340.0 abstract units, enough for a 280-unit ring + reserve)
  let rawTotal = 0;
  for (let iy = 0; iy < GRID_HEIGHT; iy++) {
    const latNorm = (iy + 0.5) / GRID_HEIGHT;
    const latRad = (latNorm - 0.5) * Math.PI;
    const areaWeight = Math.max(0.18, Math.cos(latRad));
    const temp = Math.max(0.08, 1 - Math.abs(latNorm - 0.5) * 1.75);

    for (let ix = 0; ix < GRID_WIDTH; ix++) {
      const idx = iy * GRID_WIDTH + ix;
      const lonNorm = ix / GRID_WIDTH;
      const n = fbmSphere(lonNorm, latNorm, seed);
      const detail = fbmSphere(lonNorm + 0.37, latNorm * 1.3 + 0.11, seed + 7919);
      const elev = (n - 0.48) * 1.65 + (detail - 0.5) * 0.35;
      elevation[idx] = elev;
      regionIndex[idx] = assignSectorIndex(ix, iy);

      const isLand = elev > 0.0;
      let pop = 0;
      let anim = 0;
      let veg = 0;
      let mic = 0;
      let soil = 0;
      let ocean = 0;
      let min = 0;

      if (isLand) {
        const coastal = Math.max(0, 1 - elev * 2.4);
        const lush = temp * (0.45 + 0.55 * detail);
        pop = areaWeight * (0.28 + 0.72 * coastal * temp) * (elev < 0.45 ? 1.0 : 0.25);
        anim = areaWeight * lush * 0.42;
        veg = areaWeight * lush * 0.78;
        mic = areaWeight * (0.28 + 0.35 * temp);
        soil = areaWeight * (0.32 + 0.42 * (1 - elev));
        min = areaWeight * (0.24 + 0.46 * Math.max(0, elev));
      } else {
        const shelf = Math.max(0.25, 1 + elev * 1.4);
        ocean = areaWeight * shelf * (0.65 + 0.45 * temp);
        mic = areaWeight * shelf * 0.35;
        anim = areaWeight * shelf * 0.22;
        min = areaWeight * 0.14;
      }

      populationMass[idx] = pop;
      animalMass[idx] = anim;
      vegetationMass[idx] = veg;
      microbialMass[idx] = mic;
      organicSoilMass[idx] = soil;
      oceanFatsMass[idx] = ocean;
      mineralMass[idx] = min;
      rawTotal += pop + anim + veg + mic + soil + ocean + min;
    }
  }

  // Scale exact baseline to 340.0 abstract convertible planetary units (LAB MODEL)
  const targetConvertibleBaseline = 340.0;
  const scale = rawTotal > 0 ? targetConvertibleBaseline / rawTotal : 1;

  for (let i = 0; i < GRID_CELLS; i++) {
    populationMass[i] *= scale;
    animalMass[i] *= scale;
    vegetationMass[i] *= scale;
    microbialMass[i] *= scale;
    organicSoilMass[i] *= scale;
    oceanFatsMass[i] *= scale;
    mineralMass[i] *= scale;
    initialTotalMass[i] =
      populationMass[i] +
      animalMass[i] +
      vegetationMass[i] +
      microbialMass[i] +
      organicSoilMass[i] +
      oceanFatsMass[i] +
      mineralMass[i];
  }

  return {
    seed,
    elevation,
    regionIndex,
    populationMass,
    animalMass,
    vegetationMass,
    microbialMass,
    organicSoilMass,
    oceanFatsMass,
    mineralMass,
    initialTotalMass,
    harvestedFraction,
    destination,
  };
}

export function clonePlanetGrid(src: PlanetGrid): PlanetGrid {
  return {
    seed: src.seed,
    elevation: new Float32Array(src.elevation),
    regionIndex: new Uint8Array(src.regionIndex),
    populationMass: new Float64Array(src.populationMass),
    animalMass: new Float64Array(src.animalMass),
    vegetationMass: new Float64Array(src.vegetationMass),
    microbialMass: new Float64Array(src.microbialMass),
    organicSoilMass: new Float64Array(src.organicSoilMass),
    oceanFatsMass: new Float64Array(src.oceanFatsMass),
    mineralMass: new Float64Array(src.mineralMass),
    initialTotalMass: new Float64Array(src.initialTotalMass),
    harvestedFraction: new Float32Array(src.harvestedFraction),
    destination: new Uint8Array(src.destination),
  };
}

export function summarizeGrid(grid: PlanetGrid): {
  totals: SourceInventoryTotals;
  regions: RegionDescriptor[];
} {
  let pop = 0;
  let anim = 0;
  let veg = 0;
  let mic = 0;
  let soil = 0;
  let ocean = 0;
  let min = 0;

  const regStats = REGIONAL_SECTOR_SPECS.map((spec) => ({
    ...spec,
    centerLonLat: [
      ((spec.lonRange[0] + spec.lonRange[1]) * 0.5 / GRID_WIDTH) * 360 - 180,
      90 - ((spec.latRange[0] + spec.latRange[1]) * 0.5 / GRID_HEIGHT) * 180,
    ] as [number, number],
    initialTotalMass: 0,
    currentTotalMass: 0,
    populationMass: 0,
    animalBiomass: 0,
    vegetationMass: 0,
    microbialMass: 0,
    organicSoilMass: 0,
    oceanFatsAndOils: 0,
    mineralResidue: 0,
  }));

  for (let i = 0; i < GRID_CELLS; i++) {
    const r = regStats[grid.regionIndex[i]];
    const cPop = grid.populationMass[i];
    const cAnim = grid.animalMass[i];
    const cVeg = grid.vegetationMass[i];
    const cMic = grid.microbialMass[i];
    const cSoil = grid.organicSoilMass[i];
    const cOcean = grid.oceanFatsMass[i];
    const cMin = grid.mineralMass[i];
    const cellTotal = cPop + cAnim + cVeg + cMic + cSoil + cOcean + cMin;

    pop += cPop;
    anim += cAnim;
    veg += cVeg;
    mic += cMic;
    soil += cSoil;
    ocean += cOcean;
    min += cMin;

    r.initialTotalMass += grid.initialTotalMass[i];
    r.currentTotalMass += cellTotal;
    r.populationMass += cPop;
    r.animalBiomass += cAnim;
    r.vegetationMass += cVeg;
    r.microbialMass += cMic;
    r.organicSoilMass += cSoil;
    r.oceanFatsAndOils += cOcean;
    r.mineralResidue += cMin;
  }

  return {
    totals: {
      populationMass: pop,
      animalBiomass: anim,
      vegetationMass: veg,
      microbialMass: mic,
      organicSoilMass: soil,
      oceanFatsAndOils: ocean,
      mineralResidue: min,
      totalHarvestableMass: pop + anim + veg + mic + soil + ocean + min,
    },
    regions: regStats,
  };
}
