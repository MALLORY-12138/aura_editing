import type { ArcPreset, ArcState, ClipOrderMode, MediaClip, MoodTag, PacingMode, ProjectState, StorySection } from '../types';
import beneathSurfaceImg from '../assets/images/tidal_beneath_surface_1796541930708.jpg';
import amongJelliesImg from '../assets/images/tidal_among_jellies_1796541931879.jpg';
import driftingFigureImg from '../assets/images/tidal_drifting_figure_1796541931953.jpg';
import lastLightImg from '../assets/images/tidal_last_light_1796541932827.jpg';

export const MOOD_OPTIONS: MoodTag[] = [
  'Calm',
  'Dreamy',
  'Warm',
  'Curious',
  'Tense',
  'Uplifting',
];

export const INITIAL_CLIPS: MediaClip[] = [
  {
    id: 'c1',
    name: 'Beneath the Surface.mp4',
    shortName: 'Beneath the Surface',
    durationSec: 42,
    durationStr: '00:42',
    img: beneathSurfaceImg,
    detectedMood: 'Detected · Calm',
    checked: true,
  },
  {
    id: 'c2',
    name: 'Among the Jellies.mp4',
    shortName: 'Among the Jellies',
    durationSec: 58,
    durationStr: '00:58',
    img: amongJelliesImg,
    detectedMood: 'Detected · Wonder',
    checked: true,
  },
  {
    id: 'c3',
    name: 'Drifting Figure.mp4',
    shortName: 'Drifting Figure',
    durationSec: 64,
    durationStr: '01:04',
    img: driftingFigureImg,
    detectedMood: 'Detected · Dreamy',
    checked: true,
  },
  {
    id: 'c4',
    name: 'Last Light.mp4',
    shortName: 'Last Light',
    durationSec: 42,
    durationStr: '00:42',
    img: lastLightImg,
    detectedMood: 'Detected · Quiet',
    checked: true,
  },
];

export function formatMMSS(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatHHMMSS(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getArcPresetCoordinates(preset: ArcPreset): Pick<ArcState, 'peakXNorm' | 'peakYNorm'> {
  if (preset === 'gentle') {
    return { peakXNorm: 0.72, peakYNorm: 0.33 };
  }
  if (preset === 'release') {
    return { peakXNorm: 0.27, peakYNorm: 0.22 };
  }
  return { peakXNorm: 0.5, peakYNorm: 0.24 };
}

export function computeIntensityPct(peakYNorm: number): number {
  const pct = Math.round(((0.85 - peakYNorm) / (0.85 - 0.11)) * 100);
  return Math.max(12, Math.min(99, pct));
}

export function buildSectionsFromClips(
  clips: MediaClip[],
  targetDuration: number,
  pacing: PacingMode,
  clipOrder: ClipOrderMode,
  selectedMoods: MoodTag[]
): StorySection[] {
  const checked = clips.filter((c) => c.checked);
  const pool = checked.length > 0 ? checked : clips;

  if (pool.length === 0) {
    return [];
  }

  const ordered =
    clipOrder === 'Keep original order'
      ? [...pool]
      : [...pool].sort((a, b) => {
          const priority = (c: MediaClip) => {
            if (c.id === 'c1') return 0;
            if (c.id === 'c2') return 1;
            if (c.id === 'c3') return 2;
            if (c.id === 'c4') return 3;
            return 4;
          };
          return priority(a) - priority(b);
        });

  const cOpen = ordered[0];
  const cMid = ordered[Math.min(1, ordered.length - 1)];
  const cMidAlt = ordered.length > 2 ? ordered[2] : undefined;
  const cEnd = ordered[ordered.length - 1];

  const openRatio = pacing === 'Slow' ? 0.27 : pacing === 'Balanced' ? 0.25 : 0.22;
  const midRatio = pacing === 'Slow' ? 0.46 : pacing === 'Balanced' ? 0.5 : 0.54;

  const d1 = Math.max(2, Math.round(targetDuration * openRatio));
  const d2 = Math.max(2, Math.round(targetDuration * midRatio));
  const d3 = Math.max(2, targetDuration - d1 - d2);

  const t1End = d1;
  const t2End = d1 + d2;
  const t3End = d1 + d2 + d3;

  const primaryMood = selectedMoods[0] ?? 'Calm';
  const secondaryMood = selectedMoods[1] ?? 'Wonder';

  return [
    {
      id: 'sec-open',
      title: `Opening · ${primaryMood}`,
      detailTitle: 'Opening · Slow descent',
      sub: cOpen.shortName,
      clipId: cOpen.id,
      secondaryClipId: cMidAlt?.id,
      durationSec: d1,
      rangeStr: `${formatMMSS(0)}–${formatMMSS(t1End)}`,
      actualLabel: `${cOpen.shortName} · ${formatMMSS(d1)}`,
      thumbs: [cOpen.img],
    },
    {
      id: 'sec-mid',
      title: `Reveal · ${secondaryMood === 'Dreamy' ? 'Wonder' : secondaryMood}`,
      detailTitle: 'Middle · A moment of wonder',
      sub: cMidAlt && cMidAlt.id !== cMid.id ? `${cMid.shortName} / ${cMidAlt.shortName}` : cMid.shortName,
      clipId: cMid.id,
      secondaryClipId: cMidAlt?.id,
      durationSec: d2,
      rangeStr: `${formatMMSS(t1End)}–${formatMMSS(t2End)}`,
      actualLabel: `${cMid.shortName} · ${formatMMSS(d2)}`,
      thumbs: cMidAlt && cMidAlt.id !== cMid.id ? [cMid.img, cMidAlt.img] : [cMid.img],
    },
    {
      id: 'sec-end',
      title: 'Ending · Quiet',
      detailTitle: 'Ending · Quiet return',
      sub: cEnd.shortName,
      clipId: cEnd.id,
      durationSec: d3,
      rangeStr: `${formatMMSS(t2End)}–${formatMMSS(t3End)}`,
      actualLabel: `${cEnd.shortName} · ${formatMMSS(d3)}`,
      thumbs: [cEnd.img],
    },
  ];
}

export const INITIAL_PROJECT_STATE: ProjectState = {
  title: 'Tidal Bloom',
  clips: INITIAL_CLIPS,
  previewClipId: 'c2',
  targetDuration: 30,
  durationPreset: '30',
  aspectRatio: '16:9',
  pacing: 'Slow',
  clipOrder: 'Allow reordering',
  keepSourceAudio: true,
  selectedMoods: ['Calm', 'Dreamy'],
  directionNotes:
    'Start with a slow descent beneath the surface. Let the jellyfish bring a brief moment of wonder, then settle into a quiet ending.',
  arc: {
    preset: 'midpoint',
    peakXNorm: 0.5,
    peakYNorm: 0.24,
  },
  sections: buildSectionsFromClips(INITIAL_CLIPS, 30, 'Slow', 'Allow reordering', ['Calm', 'Dreamy']),
  selectedSectionIdx: 1,
  isGenerated: false,
  roughCutVersion: 1,
  hasUnappliedChanges: false,
};

export async function createClipFromFile(file: File, index: number): Promise<MediaClip> {
  const isVideo = file.type.startsWith('video/');
  const objectUrl = URL.createObjectURL(file);
  const cleanName = file.name || `Clip ${index + 1}.mp4`;
  const shortName = cleanName.replace(/\.[^/.]+$/, '');

  let durationSec = 24;
  let thumbImg = INITIAL_CLIPS[index % INITIAL_CLIPS.length].img;

  if (isVideo) {
    try {
      const metadata = await new Promise<{ duration: number; thumb: string }>((resolve) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.src = objectUrl;
        const timeout = window.setTimeout(() => resolve({ duration: 28, thumb: thumbImg }), 2500);
        video.onloadeddata = () => {
          video.currentTime = Math.min(1, (video.duration || 10) * 0.15);
        };
        video.onseeked = () => {
          window.clearTimeout(timeout);
          const dur = Number.isFinite(video.duration) && video.duration > 1 ? Math.round(video.duration) : 28;
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 480;
            canvas.height = 270;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              resolve({ duration: dur, thumb: canvas.toDataURL('image/jpeg', 0.8) });
              return;
            }
          } catch {
            // fallback thumbnail if canvas draw fails
          }
          resolve({ duration: dur, thumb: thumbImg });
        };
        video.onerror = () => {
          window.clearTimeout(timeout);
          resolve({ duration: 28, thumb: thumbImg });
        };
      });
      durationSec = metadata.duration;
      thumbImg = metadata.thumb;
    } catch {
      // keep default metadata
    }
  } else if (file.type.startsWith('image/')) {
    thumbImg = objectUrl;
    durationSec = 18;
  }

  const moodLabels = ['Detected · Calm', 'Detected · Wonder', 'Detected · Dreamy', 'Detected · Quiet'];

  return {
    id: `upload-${Date.now()}-${index}`,
    name: cleanName,
    shortName,
    durationSec,
    durationStr: formatMMSS(durationSec),
    img: thumbImg,
    videoUrl: isVideo ? objectUrl : undefined,
    detectedMood: moodLabels[index % moodLabels.length],
    checked: true,
  };
}
