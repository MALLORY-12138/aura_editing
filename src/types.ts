export type WorkspaceStage = 'rough-cut' | 'detailed-edit';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type PacingMode = 'Slow' | 'Balanced' | 'Fast';

export type ClipOrderMode = 'Allow reordering' | 'Keep original order';

export type MoodTag = 'Calm' | 'Dreamy' | 'Warm' | 'Curious' | 'Tense' | 'Uplifting';

export type ArcPreset = 'gentle' | 'midpoint' | 'release';

export interface MediaClip {
  id: string;
  name: string;
  shortName: string;
  durationSec: number;
  durationStr: string;
  img: string;
  videoUrl?: string;
  detectedMood: string;
  checked: boolean;
}

export interface StorySection {
  id: string;
  title: string;
  detailTitle: string;
  sub: string;
  clipId: string;
  secondaryClipId?: string;
  durationSec: number;
  rangeStr: string;
  actualLabel: string;
  thumbs: string[];
}

export interface ArcState {
  preset: ArcPreset;
  /** Normalized X position of the peak in [0.1, 0.9] */
  peakXNorm: number;
  /** Normalized Y position of the peak in [0.12, 0.82] (smaller Y = higher intensity) */
  peakYNorm: number;
}

export interface ProjectState {
  title: string;
  clips: MediaClip[];
  previewClipId: string | null;
  targetDuration: number;
  durationPreset: '15' | '30' | '60' | 'custom';
  aspectRatio: AspectRatio;
  pacing: PacingMode;
  clipOrder: ClipOrderMode;
  keepSourceAudio: boolean;
  selectedMoods: MoodTag[];
  directionNotes: string;
  arc: ArcState;
  sections: StorySection[];
  selectedSectionIdx: number;
  isGenerated: boolean;
  roughCutVersion: number;
  hasUnappliedChanges: boolean;
}
