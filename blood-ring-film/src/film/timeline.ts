export type ChapterId =
  | 'opening'
  | 'lesson-1'
  | 'lesson-2'
  | 'lesson-3'
  | 'lesson-4'
  | 'lesson-5'
  | 'lesson-6'
  | 'conclusion';

export type VisualStageId =
  | 'projector-leader'
  | 'title-card'
  | 'classroom-intro'
  | 'lesson-1-inventory'
  | 'lesson-2-drakken-plates'
  | 'lesson-3-ascent'
  | 'lesson-4-orbital-closure'
  | 'lesson-5-specimen'
  | 'lesson-6-forensic-lab'
  | 'conclusion-classroom'
  | 'conclusion-sky'
  | 'closing-card';

export interface ChapterDefinition {
  id: ChapterId;
  shortLabel: string;
  roman: string;
  title: string;
  subtitle: string;
  startSec: number;
  endSec: number;
  simTickStart: number;
  simTickEnd: number;
}

export interface NarrationCue {
  id: string;
  chapterId: ChapterId;
  audioPath: string;
  startSec: number;
  durationSec: number;
  endSec: number;
  speakerLabel: string;
  transcript: string;
}

export const TOTAL_FILM_DURATION_SEC = 254.5;

export const CHAPTERS: ChapterDefinition[] = [
  {
    id: 'opening',
    shortLabel: 'OPEN',
    roman: 'REEL I',
    title: 'Opening Reel & Classroom Primer',
    subtitle: 'Office of Approved Scientific Instruction · Fallenstar Prime',
    startSec: 0,
    endSec: 29.5,
    simTickStart: 0,
    simTickEnd: 0,
  },
  {
    id: 'lesson-1',
    shortLabel: 'I',
    roman: 'LESSON I',
    title: 'The World as Inventory',
    subtitle: 'Source Material Accounting & Planetary Conversion',
    startSec: 29.5,
    endSec: 55.5,
    simTickStart: 0,
    simTickEnd: 38,
  },
  {
    id: 'lesson-2',
    shortLabel: 'II',
    roman: 'LESSON II',
    title: 'Two Specialized Drakken',
    subtitle: 'Gorevault Rendering & Ringthroat Extrusion Architecture',
    startSec: 55.5,
    endSec: 92.0,
    simTickStart: 38,
    simTickEnd: 96,
  },
  {
    id: 'lesson-3',
    shortLabel: 'III',
    roman: 'LESSON III',
    title: 'From Surface to Sky',
    subtitle: 'Atmospheric Extrusion & Early Orbital Accumulation',
    startSec: 92.0,
    endSec: 128.0,
    simTickStart: 96,
    simTickEnd: 172,
  },
  {
    id: 'lesson-4',
    shortLabel: 'IV',
    roman: 'LESSON IV',
    title: 'Closing the Ring',
    subtitle: 'Seam Convergence, Stabilization Ribs & Vitrification',
    startSec: 128.0,
    endSec: 166.0,
    simTickStart: 172,
    simTickEnd: 264,
  },
  {
    id: 'lesson-5',
    shortLabel: 'V',
    roman: 'LESSON V',
    title: 'Examining the Finished Article',
    subtitle: 'Five-Scale Structural Inspection & Material History',
    startSec: 166.0,
    endSec: 198.0,
    simTickStart: 264,
    simTickEnd: 312,
  },
  {
    id: 'lesson-6',
    shortLabel: 'VI',
    roman: 'LESSON VI',
    title: 'Incomplete Articles',
    subtitle: 'Forensic Laboratory on Demonstration Worlds',
    startSec: 198.0,
    endSec: 224.0,
    simTickStart: 312,
    simTickEnd: 344,
  },
  {
    id: 'conclusion',
    shortLabel: 'END',
    roman: 'CONCLUSION',
    title: 'Approved Summary & Surface Prospect',
    subtitle: 'Year 3 of the Blood Eclipse War · Fallenstar Prime',
    startSec: 224.0,
    endSec: TOTAL_FILM_DURATION_SEC,
    simTickStart: 344,
    simTickEnd: 360,
  },
];

// Measured exact durations from public/audio/*.mp3 (total 197.09s speech).
// Notice deliberate 4.68s complete silence between cue-05 (151.62s) and cue-06 (156.30s)
// calibrated directly over the final orbital seam closure (simTick ~241).
export const NARRATION_CUES: NarrationCue[] = [
  {
    id: 'cue-01-opening',
    chapterId: 'opening',
    audioPath: './audio/cue-01-opening.mp3',
    startSec: 3.0,
    durationSec: 24.97,
    endSec: 27.97,
    speakerLabel: 'Approved Instructor',
    transcript:
      'The Administration presents: A Citizen’s Guide to the Manufacture of a Blood Ring. Issued by the Office of Approved Scientific Instruction for classroom exhibition. Today we examine how the single monumental ring orbiting Fallenstar Prime was constructed in Year 3 of the Blood Eclipse War—not as a natural satellite, nor as ornament, but as an engineered remnant of planetary matter.',
  },
  {
    id: 'cue-02-lesson1',
    chapterId: 'lesson-1',
    audioPath: './audio/cue-02-lesson1.mp3',
    startSec: 30.5,
    durationSec: 20.14,
    endSec: 50.64,
    speakerLabel: 'Approved Instructor',
    transcript:
      'Lesson One: The World as Inventory. Before an orbital structure can exist above a surface, its mass must first be accounted for below. Living populations, fauna, canopy timber, microbes, fertile loam, oceanic fats, and mineral strata represent convertible planetary stock. Nothing enters orbit unless first withdrawn from these finite pools.',
  },
  {
    id: 'cue-03-lesson2',
    chapterId: 'lesson-2',
    audioPath: './audio/cue-03-lesson2.mp3',
    startSec: 56.5,
    durationSec: 26.46,
    endSec: 82.96,
    speakerLabel: 'Approved Instructor',
    transcript:
      'Lesson Two: Two Specialized Drakken. Conversion proceeds through two distinct physiological classes. First, the Gorevault gathers raw biospheric inventory, separates slurry, oils, bone ash, and mineral residue, and stabilizes them into vitrification feedstock over cycles of days to months. Second, the Ringthroat accepts prepared feedstock and drives it skyward in pressurized extrusion streams.',
  },
  {
    id: 'cue-04-lesson3',
    chapterId: 'lesson-3',
    audioPath: './audio/cue-04-lesson3.mp3',
    startSec: 93.0,
    durationSec: 25.91,
    endSec: 118.91,
    speakerLabel: 'Approved Instructor',
    transcript:
      'Lesson Three: From Surface to Sky. Rising from the Ringthroat corridor, semi-molten red-black composite ascends in braided atmospheric columns. Upon reaching upper altitude, extruded packets disperse along the equatorial plane—forming loose drifting debris before orbital torque compacts them into broken, early partial arcs. At no stage does an unseen ring simply appear.',
  },
  {
    id: 'cue-05-lesson4a',
    chapterId: 'lesson-4',
    audioPath: './audio/cue-05-lesson4a.mp3',
    startSec: 129.0,
    durationSec: 22.62,
    endSec: 151.62,
    speakerLabel: 'Approved Instructor',
    transcript:
      'Lesson Four: Closing the Ring. Watch closely as adjacent arcs lengthen across each angular sector while fresh extruded streams feed the remaining breach. Only when every sector achieves sufficient coverage and rotational continuity does the final seam draw shut across the planet’s equator. Observe the closure without interruption.',
  },
  {
    id: 'cue-06-lesson4b',
    chapterId: 'lesson-4',
    audioPath: './audio/cue-06-lesson4b.mp3',
    startSec: 156.3,
    durationSec: 3.29,
    endSec: 159.59,
    speakerLabel: 'Approved Instructor',
    transcript:
      'Notice that the seam closes before the structure settles.',
  },
  {
    id: 'cue-07-lesson5',
    chapterId: 'lesson-5',
    audioPath: './audio/cue-07-lesson5.mp3',
    startSec: 167.0,
    durationSec: 23.43,
    endSec: 190.43,
    speakerLabel: 'Approved Instructor',
    transcript:
      'Lesson Five: Examining the Finished Article. From classroom specimen tray to whole orbital halo, this vitrified crimson glass bears no natural glow; it shines solely by reflected starlight along thin amber fracture edges. Within its layers lie cooled glaze, ash suspension, clot-vein bands, trapped voids, and dense Drakken stabilization ribs.',
  },
  {
    id: 'cue-08-lesson6',
    chapterId: 'lesson-6',
    audioPath: './audio/cue-08-lesson6.mp3',
    startSec: 199.0,
    durationSec: 22.88,
    endSec: 221.88,
    speakerLabel: 'Approved Instructor',
    transcript:
      'Lesson Six: Incomplete Articles. Leaving Fallenstar Prime unaltered, our forensic laboratory examines five interrupted demonstration cases. From afar, a failed ring may resemble a slow one—or even appear closed. Only inspecting upstream feedstock reserves, extrusion streams, loose debris ratios, and internal rib density reveals precisely where manufacture failed.',
  },
  {
    id: 'cue-09-conclusion',
    chapterId: 'conclusion',
    audioPath: './audio/cue-09-conclusion.mp3',
    startSec: 224.8,
    durationSec: 25.78,
    endSec: 250.58,
    speakerLabel: 'Approved Instructor',
    transcript:
      'In conclusion, citizen, remember the distinction between two doctrines. Drakken doctrine states plainly: Your sky is built from your dead. Beneath the irregular crimson arch of Fallenstar Prime, our citizens look upward at an irreversible monument of matter once lived upon. Approved instruction reminds every household why civic order endures.',
  },
  {
    id: 'cue-10-closing',
    chapterId: 'conclusion',
    audioPath: './audio/cue-10-closing.mp3',
    startSec: 251.0,
    durationSec: 1.59,
    endSec: 252.59,
    speakerLabel: 'Administration Endplate',
    transcript: 'Your fate is in our hands.',
  },
];

export const SILENCE_WINDOW = {
  startSec: 151.62,
  endSec: 156.3,
  // Target simTick 241 (canonical seamClosedTick!) lands cleanly at ~153.8s right in the silence window!
};

export function getChapterAtTime(filmTimeSec: number): ChapterDefinition {
  for (let i = CHAPTERS.length - 1; i >= 0; i--) {
    if (filmTimeSec >= CHAPTERS[i].startSec) {
      return CHAPTERS[i];
    }
  }
  return CHAPTERS[0];
}

export function getVisualStageAtTime(filmTimeSec: number): {
  stage: VisualStageId;
  chapter: ChapterDefinition;
  chapterProgress: number;
  splicePulse: number;
  dissolveAlpha: number;
} {
  const chapter = getChapterAtTime(filmTimeSec);
  const span = Math.max(0.01, chapter.endSec - chapter.startSec);
  const chapterProgress = Math.min(1, Math.max(0, (filmTimeSec - chapter.startSec) / span));

  let stage: VisualStageId = 'classroom-intro';
  if (filmTimeSec < 2.5) {
    stage = 'projector-leader';
  } else if (filmTimeSec < 9.5) {
    stage = 'title-card';
  } else if (filmTimeSec < 29.5) {
    stage = 'classroom-intro';
  } else if (chapter.id === 'lesson-1') {
    stage = 'lesson-1-inventory';
  } else if (chapter.id === 'lesson-2') {
    stage = 'lesson-2-drakken-plates';
  } else if (chapter.id === 'lesson-3') {
    stage = 'lesson-3-ascent';
  } else if (chapter.id === 'lesson-4') {
    stage = 'lesson-4-orbital-closure';
  } else if (chapter.id === 'lesson-5') {
    stage = 'lesson-5-specimen';
  } else if (chapter.id === 'lesson-6') {
    stage = 'lesson-6-forensic-lab';
  } else if (filmTimeSec < 236.0) {
    stage = 'conclusion-classroom';
  } else if (filmTimeSec < 250.6) {
    stage = 'conclusion-sky';
  } else {
    stage = 'closing-card';
  }

  // Optical splice & cross-dissolve pulses around chapter boundaries
  let splicePulse = 0;
  let dissolveAlpha = 0;
  const boundaries = [2.5, 9.5, 29.5, 55.5, 92.0, 128.0, 166.0, 198.0, 224.0, 236.0, 250.6];
  for (const b of boundaries) {
    const dt = Math.abs(filmTimeSec - b);
    if (dt < 0.22) {
      splicePulse = Math.max(splicePulse, 1 - dt / 0.22);
    }
    if (dt < 0.75) {
      dissolveAlpha = Math.max(dissolveAlpha, (1 - dt / 0.75) * 0.42);
    }
  }

  return { stage, chapter, chapterProgress, splicePulse, dissolveAlpha };
}

/**
 * Deterministic filmTimeSec -> canonical simulation tick mapping.
 * Ensures:
 *  - Lesson 4 begins at tick 172 (open arcs + gap)
 *  - Seam closure tick 241 arrives around ~153.6s inside the exact 151.62–156.30s silent gap!
 *  - Completion tick 258 arrives around ~163.0s near the end of Lesson 4!
 */
export function getTargetSimTickForFilmTime(filmTimeSec: number): number {
  const t = Math.max(0, Math.min(TOTAL_FILM_DURATION_SEC, filmTimeSec));
  if (t <= 29.5) return 0;
  if (t <= 128.0) {
    const ch = getChapterAtTime(t);
    const local = (t - ch.startSec) / (ch.endSec - ch.startSec);
    return Math.round(ch.simTickStart + local * (ch.simTickEnd - ch.simTickStart));
  }
  if (t <= 166.0) {
    // Piece-wise Lesson 4 curve so tick 241 hits cleanly at 153.6s (right inside 151.62–156.3s silence!)
    if (t < 151.62) {
      const f = (t - 128.0) / (151.62 - 128.0);
      return Math.round(172 + f * (237 - 172));
    }
    if (t <= 156.3) {
      const f = (t - 151.62) / (156.3 - 151.62);
      return Math.round(237 + f * (246 - 237)); // crosses seamClosedTick = 241 cleanly at ~153.7s!
    }
    const f = (t - 156.3) / (166.0 - 156.3);
    return Math.round(246 + f * (264 - 246)); // crosses completedTick = 258 at ~162.8s!
  }
  const ch = getChapterAtTime(t);
  const local = (t - ch.startSec) / Math.max(0.01, ch.endSec - ch.startSec);
  return Math.round(ch.simTickStart + local * (ch.simTickEnd - ch.simTickStart));
}

export function getActiveCueAtTime(filmTimeSec: number): NarrationCue | null {
  for (const cue of NARRATION_CUES) {
    if (filmTimeSec >= cue.startSec && filmTimeSec <= cue.endSec) {
      return cue;
    }
  }
  return null;
}

export function isInSilenceWindow(filmTimeSec: number): boolean {
  return filmTimeSec >= SILENCE_WINDOW.startSec && filmTimeSec <= SILENCE_WINDOW.endSec;
}
