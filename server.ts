import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = __dirname;
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const PROJECTS_DIR = path.resolve(ROOT_DIR, 'data', 'projects');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PROJECT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const VALID_ASPECT_RATIOS = new Set(['16:9', '9:16', '1:1']);
const VALID_PACING_MODES = new Set(['Slow', 'Balanced', 'Fast']);
const VALID_CLIP_ORDERS = new Set(['Allow reordering', 'Keep original order']);
const VALID_DURATION_PRESETS = new Set(['15', '30', '60', 'custom']);
const VALID_ARC_PRESETS = new Set(['gentle', 'midpoint', 'release']);
const VALID_MOODS = new Set(['Calm', 'Dreamy', 'Warm', 'Curious', 'Tense', 'Uplifting']);

interface SanitizedClip {
  id: string;
  name: string;
  shortName: string;
  durationSec: number;
  durationStr: string;
  img: string;
  detectedMood: string;
  checked: boolean;
}

interface SanitizedSection {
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

interface StoredProjectPayload {
  title: string;
  clips: SanitizedClip[];
  previewClipId: string | null;
  targetDuration: number;
  durationPreset: '15' | '30' | '60' | 'custom';
  aspectRatio: '16:9' | '9:16' | '1:1';
  pacing: 'Slow' | 'Balanced' | 'Fast';
  clipOrder: 'Allow reordering' | 'Keep original order';
  keepSourceAudio: boolean;
  selectedMoods: string[];
  directionNotes: string;
  arc: {
    preset: 'gentle' | 'midpoint' | 'release';
    peakXNorm: number;
    peakYNorm: number;
  };
  sections: SanitizedSection[];
  selectedSectionIdx: number;
  isGenerated: boolean;
  roughCutVersion: number;
  hasUnappliedChanges: boolean;
  updatedAt: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function safeString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

function safeImageString(val: unknown): string {
  if (typeof val !== 'string') return '';
  if (val.startsWith('blob:')) return '';
  if (
    val.startsWith('/') ||
    val.startsWith('./') ||
    val.startsWith('https://') ||
    val.startsWith('http://') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)
  ) {
    return val.slice(0, 500_000);
  }
  return '';
}

function resolveProjectFile(projectId: string): string | null {
  if (!PROJECT_ID_PATTERN.test(projectId)) {
    return null;
  }
  const resolved = path.resolve(PROJECTS_DIR, `${projectId}.json`);
  if (!resolved.startsWith(PROJECTS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function sanitizeProjectPayload(raw: unknown): StoredProjectPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.clips)) {
    return null;
  }

  const clips: SanitizedClip[] = obj.clips.slice(0, 100).map((item, idx) => {
    const c = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const durationSec =
      typeof c.durationSec === 'number' && Number.isFinite(c.durationSec)
        ? clamp(Math.round(c.durationSec), 1, 3600)
        : 24;
    return {
      id: safeString(c.id, 80, `clip-${idx}`),
      name: safeString(c.name, 160, `Clip ${idx + 1}.mp4`),
      shortName: safeString(c.shortName, 120, `Clip ${idx + 1}`),
      durationSec,
      durationStr: safeString(c.durationStr, 16, '00:24'),
      img: safeImageString(c.img),
      detectedMood: safeString(c.detectedMood, 64, 'Detected · Calm'),
      checked: Boolean(c.checked),
    };
  });

  const sections: SanitizedSection[] = Array.isArray(obj.sections)
    ? obj.sections.slice(0, 12).map((item, idx) => {
        const s = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        const thumbs = Array.isArray(s.thumbs)
          ? s.thumbs.slice(0, 4).map(safeImageString).filter(Boolean)
          : [];
        return {
          id: safeString(s.id, 64, `sec-${idx}`),
          title: safeString(s.title, 120, `Section ${idx + 1}`),
          detailTitle: safeString(s.detailTitle, 140, `Section ${idx + 1}`),
          sub: safeString(s.sub, 140, ''),
          clipId: safeString(s.clipId, 80, clips[0]?.id ?? ''),
          secondaryClipId:
            typeof s.secondaryClipId === 'string' ? safeString(s.secondaryClipId, 80) : undefined,
          durationSec:
            typeof s.durationSec === 'number' && Number.isFinite(s.durationSec)
              ? clamp(Math.round(s.durationSec), 1, 600)
              : 10,
          rangeStr: safeString(s.rangeStr, 32, '00:00–00:10'),
          actualLabel: safeString(s.actualLabel, 120, ''),
          thumbs,
        };
      })
    : [];

  const arcRaw =
    obj.arc && typeof obj.arc === 'object' ? (obj.arc as Record<string, unknown>) : {};
  const arcPreset =
    typeof arcRaw.preset === 'string' && VALID_ARC_PRESETS.has(arcRaw.preset)
      ? (arcRaw.preset as 'gentle' | 'midpoint' | 'release')
      : 'midpoint';

  const durationPreset =
    typeof obj.durationPreset === 'string' && VALID_DURATION_PRESETS.has(obj.durationPreset)
      ? (obj.durationPreset as '15' | '30' | '60' | 'custom')
      : '30';

  const aspectRatio =
    typeof obj.aspectRatio === 'string' && VALID_ASPECT_RATIOS.has(obj.aspectRatio)
      ? (obj.aspectRatio as '16:9' | '9:16' | '1:1')
      : '16:9';

  const pacing =
    typeof obj.pacing === 'string' && VALID_PACING_MODES.has(obj.pacing)
      ? (obj.pacing as 'Slow' | 'Balanced' | 'Fast')
      : 'Slow';

  const clipOrder =
    typeof obj.clipOrder === 'string' && VALID_CLIP_ORDERS.has(obj.clipOrder)
      ? (obj.clipOrder as 'Allow reordering' | 'Keep original order')
      : 'Allow reordering';

  const selectedMoods = Array.isArray(obj.selectedMoods)
    ? obj.selectedMoods.filter((m): m is string => typeof m === 'string' && VALID_MOODS.has(m))
    : ['Calm', 'Dreamy'];

  return {
    title: safeString(obj.title, 120, 'Tidal Bloom'),
    clips,
    previewClipId: typeof obj.previewClipId === 'string' ? safeString(obj.previewClipId, 80) : null,
    targetDuration:
      typeof obj.targetDuration === 'number' && Number.isFinite(obj.targetDuration)
        ? clamp(Math.round(obj.targetDuration), 5, 180)
        : 30,
    durationPreset,
    aspectRatio,
    pacing,
    clipOrder,
    keepSourceAudio: typeof obj.keepSourceAudio === 'boolean' ? obj.keepSourceAudio : true,
    selectedMoods,
    directionNotes: safeString(obj.directionNotes, 2000, ''),
    arc: {
      preset: arcPreset,
      peakXNorm:
        typeof arcRaw.peakXNorm === 'number' && Number.isFinite(arcRaw.peakXNorm)
          ? clamp(arcRaw.peakXNorm, 0.1, 0.9)
          : 0.5,
      peakYNorm:
        typeof arcRaw.peakYNorm === 'number' && Number.isFinite(arcRaw.peakYNorm)
          ? clamp(arcRaw.peakYNorm, 0.12, 0.82)
          : 0.24,
    },
    sections,
    selectedSectionIdx:
      typeof obj.selectedSectionIdx === 'number' && Number.isFinite(obj.selectedSectionIdx)
        ? clamp(Math.round(obj.selectedSectionIdx), 0, Math.max(0, sections.length - 1))
        : 0,
    isGenerated: Boolean(obj.isGenerated),
    roughCutVersion:
      typeof obj.roughCutVersion === 'number' && Number.isFinite(obj.roughCutVersion)
        ? clamp(Math.round(obj.roughCutVersion), 1, 999)
        : 1,
    hasUnappliedChanges: Boolean(obj.hasUnappliedChanges),
    updatedAt: new Date().toISOString(),
  };
}

async function startServer(): Promise<void> {
  await fs.mkdir(PROJECTS_DIR, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'tidal-bloom' });
  });

  app.get('/api/projects/:projectId', async (req: Request, res: Response) => {
    const projectId = String(req.params.projectId ?? '');
    const filePath = resolveProjectFile(projectId);
    if (!filePath) {
      res.status(400).json({ error: 'Invalid project identifier' });
      return;
    }

    try {
      const content = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(content) as StoredProjectPayload;
      res.json({ found: true, project: parsed });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        res.json({ found: false, project: null });
        return;
      }
      res.status(500).json({ error: 'Failed to load project draft' });
    }
  });

  app.put('/api/projects/:projectId', async (req: Request, res: Response) => {
    const projectId = String(req.params.projectId ?? '');
    const filePath = resolveProjectFile(projectId);
    if (!filePath) {
      res.status(400).json({ error: 'Invalid project identifier' });
      return;
    }

    const sanitized = sanitizeProjectPayload(req.body);
    if (!sanitized) {
      res.status(400).json({ error: 'Invalid project payload' });
      return;
    }

    try {
      const tempPath = `${filePath}.${Date.now()}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(sanitized, null, 2), 'utf8');
      await fs.rename(tempPath, filePath);
      res.json({ ok: true, updatedAt: sanitized.updatedAt });
    } catch {
      res.status(500).json({ error: 'Failed to persist project draft' });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON body' });
      return;
    }
    res.status(500).json({ error: 'Internal server error' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: ROOT_DIR,
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (fsSync.existsSync(DIST_DIR)) {
      app.use(express.static(DIST_DIR));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(DIST_DIR, 'index.html'));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Tidal Bloom server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
