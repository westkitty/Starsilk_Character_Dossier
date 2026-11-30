import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createSimulation, runScenarioToTick } from '../simulation/engine';
import { ClassroomDiorama } from './ClassroomDiorama';
import { Lesson1InventoryPanel } from './Lesson1InventoryPanel';
import { Lesson2DrakkenPlates } from './Lesson2DrakkenPlates';
import { Lesson5SpecimenInspector } from './Lesson5SpecimenInspector';
import { Lesson6ForensicLab } from './Lesson6ForensicLab';
import { TranscriptDrawer } from './TranscriptDrawer';

describe('Rendered Component Canon & Educational Integrity', () => {
  it('renders opening title card, classroom model, and exact closing card wording', () => {
    const baseState = createSimulation('canonical-success').state;
    const doneState = runScenarioToTick('canonical-success', 340).state;

    const titleHtml = renderToStaticMarkup(
      <ClassroomDiorama mode="title-card" progress={0.5} simState={baseState} />
    );
    expect(titleHtml).toContain('THE ADMINISTRATION PRESENTS');
    expect(titleHtml).toContain('Citizen’s Guide to the Manufacture of a Blood Ring');
    expect(titleHtml.toUpperCase()).toContain('OFFICE OF APPROVED SCIENTIFIC INSTRUCTION');

    const closingHtml = renderToStaticMarkup(
      <ClassroomDiorama mode="closing-card" progress={0.5} simState={doneState} />
    );
    expect(closingHtml).toContain('THE ADMINISTRATION');
    expect(closingHtml).toContain('Your fate is in our hands.');
    expect(titleHtml.toLowerCase()).not.toContain('starsilk');
    expect(closingHtml.toLowerCase()).not.toContain('starsilk');
  });

  it('renders Lesson 1 & Lesson 2 plates with canon taxonomies, cutaways, and zero casualty score', () => {
    const midState = runScenarioToTick('canonical-success', 80).state;

    const l1Html = renderToStaticMarkup(
      <Lesson1InventoryPanel
        simState={midState}
        selectedRegionIndex={0}
        selectedBatchId="BATCH-01"
        onSelectRegion={() => {}}
        onSelectBatch={() => {}}
      />
    );
    expect(l1Html).toContain('Convertible Source Pools');
    expect(l1Html).toContain('ILLUSTRATIVE LAB MODEL');
    expect(l1Html.toLowerCase()).not.toContain('casualty');

    const l2Html = renderToStaticMarkup(
      <Lesson2DrakkenPlates
        simState={midState}
        activeCutaway="none"
        selectedBatchId="BATCH-01"
        onSelectCutaway={() => {}}
        onSelectBatch={() => {}}
      />
    );
    expect(l2Html).toContain('GOREVAULT');
    expect(l2Html).toContain('GEO C · ATMO D · BIO S');
    expect(l2Html).toContain('RINGTHROAT');
    expect(l2Html).toContain('GEO B · ATMO A · BIO C');

    const l2CutawayHtml = renderToStaticMarkup(
      <Lesson2DrakkenPlates
        simState={midState}
        activeCutaway="gorevault"
        selectedBatchId="BATCH-01"
        onSelectCutaway={() => {}}
        onSelectBatch={() => {}}
      />
    );
    expect(l2CutawayHtml).toContain('ILLUSTRATIVE RECONSTRUCTION — INTERNAL LAYOUT NOT CANON');
  });

  it('renders Lesson 5 cross-section with all 9 canonical labels and irreversibility warning', () => {
    const doneState = runScenarioToTick('canonical-success', 300).state;
    const l5Html = renderToStaticMarkup(
      <Lesson5SpecimenInspector
        simState={doneState}
        selectedSectorIndex={17}
        onSelectSector={() => {}}
        lightAzimuthDeg={45}
        onChangeLightAzimuth={() => {}}
        sectionCutAngleDeg={170}
        onChangeSectionCutAngle={() => {}}
      />
    );

    const requiredLabels = [
      'Outer vitrified glaze',
      'Ash suspension belt',
      'Clot-vein structural band',
      'Drakken stabilization ribs',
      'Dense core mass',
      'Void pockets',
      'Spin-striation direction',
      'Fracture-seal zones',
      'Thin amber edge',
    ];
    for (const label of requiredLabels) {
      expect(l5Html).toContain(label);
    }
    expect(l5Html).toContain('IRREVERSIBLE IN CANON');
    expect(l5Html).toContain('biological or physical restoration is impossible');
  });

  it('renders Lesson 6 Forensic Lab and Accessible Transcript without Starsilk', () => {
    const doneState = runScenarioToTick('canonical-success', 340).state;
    const l6Html = renderToStaticMarkup(<Lesson6ForensicLab canonicalTick={340} />);
    expect(l6Html).toContain('SPECIMEN CASE A');
    expect(l6Html).toContain('FALLENSTAR PRIME (T+340) UNALTERED');
    expect(l6Html).toContain('CAUSE CONCEALED');

    const transcriptHtml = renderToStaticMarkup(
      <TranscriptDrawer filmTimeSec={154.0} simState={doneState} onJumpToCue={() => {}} />
    );
    expect(transcriptHtml).toContain('DELIBERATE SILENCE');
    expect(transcriptHtml).toContain('Your sky is built from your dead.');
    expect(transcriptHtml.toLowerCase()).not.toContain('starsilk');
  });
});
