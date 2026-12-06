import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectState, WorkspaceStage } from './types';
import {
  INITIAL_CLIPS,
  INITIAL_PROJECT_STATE,
  buildSectionsFromClips,
  createClipFromFile,
} from './data/initialProject';
import { RoughCutWorkspace } from './components/RoughCutWorkspace';
import { DetailedEditWorkspace } from './components/DetailedEditWorkspace';
import { fetchProjectDraft, saveProjectDraftToServer } from './api/projectClient';

const STORAGE_KEY = 'tidal_bloom_draft_v1';

const BUNDLED_IMAGE_BY_ID = new Map(INITIAL_CLIPS.map((clip) => [clip.id, clip.img]));

function normalizeProjectAssets(parsed: ProjectState): ProjectState {
  const normalizedClips = parsed.clips.map((c) => {
    const bundledImg = BUNDLED_IMAGE_BY_ID.get(c.id);
    return bundledImg ? { ...c, img: bundledImg } : c;
  });
  const normalizedSections = (parsed.sections ?? []).map((s) => {
    const primaryImg = BUNDLED_IMAGE_BY_ID.get(s.clipId);
    const secondaryImg = s.secondaryClipId ? BUNDLED_IMAGE_BY_ID.get(s.secondaryClipId) : undefined;
    const thumbs = [primaryImg, secondaryImg].filter((t): t is string => Boolean(t));
    return thumbs.length > 0 ? { ...s, thumbs } : s;
  });
  return {
    ...parsed,
    clips: normalizedClips,
    sections: normalizedSections,
  };
}

function loadInitialProject(): ProjectState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PROJECT_STATE;
    const parsed = JSON.parse(raw) as ProjectState;
    if (parsed && Array.isArray(parsed.clips)) {
      return normalizeProjectAssets(parsed);
    }
  } catch {
    // ignore corrupted local storage
  }
  return INITIAL_PROJECT_STATE;
}

export default function App() {
  const [stage, setStage] = useState<WorkspaceStage>('rough-cut');
  const [project, setProject] = useState<ProjectState>(loadInitialProject);
  const [past, setPast] = useState<ProjectState[]>([]);
  const [future, setFuture] = useState<ProjectState[]>([]);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 960,
  });
  const hasLocalMutationRef = useRef(false);
  const skipFirstServerSyncRef = useRef(true);

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Hydrate latest draft from Express backend when running against full-stack server
  useEffect(() => {
    let cancelled = false;
    void fetchProjectDraft().then((serverDraft) => {
      if (cancelled || !serverDraft || hasLocalMutationRef.current) return;
      skipFirstServerSyncRef.current = true;
      setProject(normalizeProjectAssets(serverDraft));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save draft silently to localStorage and debounce-sync to Express backend
  useEffect(() => {
    try {
      const serializable: ProjectState = {
        ...project,
        clips: project.clips.map((c) => ({ ...c, videoUrl: undefined })),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // ignore storage quota errors
    }

    if (skipFirstServerSyncRef.current) {
      skipFirstServerSyncRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      void saveProjectDraftToServer(project);
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [project]);

  const handleSaveDraft = useCallback(() => {
    setSaveStatus('saving');
    try {
      const serializable: ProjectState = {
        ...project,
        clips: project.clips.map((c) => ({ ...c, videoUrl: undefined })),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // ignore
    }
    void saveProjectDraftToServer(project).finally(() => {
      window.setTimeout(() => setSaveStatus('saved'), 350);
    });
  }, [project]);

  const handleUpdateProject = useCallback(
    (updater: (prev: ProjectState) => ProjectState, recordHistory = true) => {
      hasLocalMutationRef.current = true;
      setProject((prev) => {
        const next = updater(prev);
        if (recordHistory && next !== prev) {
          setPast((p) => [...p.slice(-19), prev]);
          setFuture([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    hasLocalMutationRef.current = true;
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setFuture((f) => [project, ...f]);
      setProject(previous);
      return p.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    hasLocalMutationRef.current = true;
    setFuture((f) => {
      if (f.length === 0) return f;
      const nextState = f[0];
      setPast((p) => [...p, project]);
      setProject(nextState);
      return f.slice(1);
    });
  }, [project]);

  const handleAddFiles = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    const imported = await Promise.all(
      fileArray.map((file, idx) => createClipFromFile(file, idx))
    );

    handleUpdateProject((prev) => {
      const nextClips = [...prev.clips, ...imported];
      const nextSections = buildSectionsFromClips(
        nextClips,
        prev.targetDuration,
        prev.pacing,
        prev.clipOrder,
        prev.selectedMoods
      );
      return {
        ...prev,
        clips: nextClips,
        previewClipId: prev.previewClipId ?? imported[0]?.id ?? null,
        sections: nextSections,
        hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
      };
    }, true);
  }, [handleUpdateProject]);

  const handleRestoreSampleClips = useCallback(() => {
    handleUpdateProject((prev) => {
      const nextSections = buildSectionsFromClips(
        INITIAL_CLIPS,
        prev.targetDuration,
        prev.pacing,
        prev.clipOrder,
        prev.selectedMoods
      );
      return {
        ...prev,
        clips: INITIAL_CLIPS,
        previewClipId: 'c2',
        sections: nextSections,
        hasUnappliedChanges: false,
      };
    }, true);
  }, [handleUpdateProject]);

  const handleClearAllClips = useCallback(() => {
    handleUpdateProject((prev) => ({
      ...prev,
      clips: [],
      previewClipId: null,
      sections: [],
      isGenerated: false,
      hasUnappliedChanges: false,
    }), true);
  }, [handleUpdateProject]);

  const handleGenerateRoughCut = useCallback(
    (onDone?: () => void) => {
      handleUpdateProject((prev) => {
        const nextSections = buildSectionsFromClips(
          prev.clips,
          prev.targetDuration,
          prev.pacing,
          prev.clipOrder,
          prev.selectedMoods
        );
        return {
          ...prev,
          sections: nextSections,
          isGenerated: true,
          roughCutVersion: prev.isGenerated ? prev.roughCutVersion + 1 : 1,
          hasUnappliedChanges: false,
        };
      }, true);
      onDone?.();
    },
    [handleUpdateProject]
  );

  const scale = Math.min(viewport.width / 1440, viewport.height / 960);

  return (
    <div className="flex h-screen w-screen items-center justify-center overflow-hidden bg-[#0b0b0f]">
      <div
        style={{ width: 1440 * scale, height: 960 * scale }}
        className="relative shrink-0 overflow-hidden bg-[#0b0b0f]"
      >
        <div
          style={{
            width: 1440,
            height: 960,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
          className="relative overflow-hidden bg-[#0b0b0f]"
        >
          {stage === 'detailed-edit' ? (
            <DetailedEditWorkspace
              project={project}
              canUndo={past.length > 0}
              canRedo={future.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onBackToRoughCut={() => setStage('rough-cut')}
              onUpdateProject={handleUpdateProject}
              onAddFiles={handleAddFiles}
              onRegenerateCut={() => handleGenerateRoughCut()}
            />
          ) : (
            <RoughCutWorkspace
              project={project}
              saveStatus={saveStatus}
              onSaveDraft={handleSaveDraft}
              onUpdateProject={(updater) => handleUpdateProject(updater, true)}
              onAddFiles={handleAddFiles}
              onRestoreSampleClips={handleRestoreSampleClips}
              onClearAllClips={handleClearAllClips}
              onGenerateRoughCut={handleGenerateRoughCut}
              onGoToDetailedEdit={() => setStage('detailed-edit')}
            />
          )}
        </div>
      </div>
    </div>
  );
}
