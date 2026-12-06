import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AspectRatio, ClipOrderMode, MoodTag, PacingMode, ProjectState } from '../types';
import { INITIAL_CLIPS, MOOD_OPTIONS, formatMMSS } from '../data/initialProject';
import { MediaImage } from './MediaImage';

interface RoughCutWorkspaceProps {
  project: ProjectState;
  saveStatus: 'saved' | 'saving';
  onSaveDraft: () => void;
  onUpdateProject: (updater: (prev: ProjectState) => ProjectState) => void;
  onAddFiles: (files: FileList | File[]) => Promise<void>;
  onRestoreSampleClips: () => void;
  onClearAllClips: () => void;
  onGenerateRoughCut: (onDone?: () => void) => void;
  onGoToDetailedEdit: () => void;
}

const PACING_HELPERS: Record<PacingMode, string> = {
  Slow: 'Longer shots with fewer cuts.',
  Balanced: 'Steady rhythm with natural transitions.',
  Fast: 'Quick cuts with energetic momentum.',
};

export function RoughCutWorkspace({
  project,
  saveStatus,
  onSaveDraft,
  onUpdateProject,
  onAddFiles,
  onRestoreSampleClips,
  onClearAllClips,
  onGenerateRoughCut,
  onGoToDetailedEdit,
}: RoughCutWorkspaceProps) {
  const [showDropzone, setShowDropzone] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'clip' | 'rough'>(project.isGenerated ? 'rough' : 'clip');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(12);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [genStage, setGenStage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const genTimersRef = useRef<number[]>([]);

  const isEmpty = project.clips.length === 0;
  const activeClips = project.clips.filter((c) => c.checked);
  const totalPoolSec = project.clips.reduce((acc, c) => acc + c.durationSec, 0);
  const selectedTotalSec = activeClips.reduce((acc, c) => acc + c.durationSec, 0);

  const activeClipIndex = project.clips.findIndex((c) => c.id === project.previewClipId);
  const currentClip =
    activeClipIndex >= 0 ? project.clips[activeClipIndex] : project.clips[0] ?? null;

  // Determine which clip to display when previewing the assembled rough cut
  const getRoughCutClipAtTime = (sec: number) => {
    if (project.sections.length === 0) return currentClip;
    let cursor = 0;
    for (const secItem of project.sections) {
      cursor += secItem.durationSec;
      if (sec < cursor) {
        return project.clips.find((c) => c.id === secItem.clipId) ?? currentClip;
      }
    }
    const last = project.sections[project.sections.length - 1];
    return project.clips.find((c) => c.id === last.clipId) ?? currentClip;
  };

  const displayClip =
    previewMode === 'rough' && project.isGenerated
      ? getRoughCutClipAtTime(currentTime)
      : currentClip;

  const displayMaxDuration =
    previewMode === 'rough' && project.isGenerated
      ? project.targetDuration
      : currentClip?.durationSec ?? 0;

  useEffect(() => {
    if (!project.isGenerated && previewMode === 'rough') {
      setPreviewMode('clip');
    }
  }, [project.isGenerated, previewMode]);

  useEffect(() => {
    if (!isPlaying || isEmpty || displayMaxDuration <= 0) return;
    const id = window.setInterval(() => {
      setCurrentTime((prev) => (prev + 1) % displayMaxDuration);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, isEmpty, displayMaxDuration]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = isMuted || !project.keepSourceAudio;
    if (isPlaying) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, isMuted, project.keepSourceAudio, displayClip?.videoUrl]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    return () => {
      genTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const handleFilesSelected = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setUploadNotice(`Importing ${files.length} file${files.length > 1 ? 's' : ''}…`);
    await onAddFiles(files);
    setUploadNotice(null);
    setShowDropzone(false);
  };

  const handleStartGeneration = () => {
    if (activeClips.length === 0 || genStage !== null) return;
    genTimersRef.current.forEach((t) => window.clearTimeout(t));
    genTimersRef.current = [];

    setGenStage('Reading footage…');
    genTimersRef.current.push(
      window.setTimeout(() => setGenStage('Selecting moments…'), 550),
      window.setTimeout(() => setGenStage('Assembling rough cut…'), 1100),
      window.setTimeout(() => {
        onGenerateRoughCut(() => {
          setGenStage(null);
          setPreviewMode('rough');
          setCurrentTime(0);
          setIsPlaying(true);
        });
      }, 1650)
    );
  };

  const handleCancelGeneration = () => {
    genTimersRef.current.forEach((t) => window.clearTimeout(t));
    genTimersRef.current = [];
    setGenStage(null);
  };

  const toggleMood = (mood: MoodTag) => {
    onUpdateProject((prev) => {
      const exists = prev.selectedMoods.includes(mood);
      const selectedMoods = exists
        ? prev.selectedMoods.filter((m) => m !== mood)
        : [...prev.selectedMoods, mood];
      return {
        ...prev,
        selectedMoods,
        hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
      };
    });
  };

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      stageRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const dropzoneVisible = isEmpty || showDropzone;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#141419] text-[#f4f4f8]">
      {/* Hidden native file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* TOP PROJECT BAR */}
      <header className="flex h-[74px] shrink-0 items-center justify-between border-b border-white/[0.08] px-6 lg:px-7">
        <div className="flex items-center gap-3.5">
          <span className="text-[18px] font-medium tracking-[-0.01em] text-white whitespace-nowrap shrink-0">
            {project.title}
          </span>
          <span className="rounded-[8px] bg-white/[0.04] px-2.5 py-1 text-[13px] text-[#a6a6b6] whitespace-nowrap shrink-0">
            {saveStatus === 'saving' ? 'Saving…' : 'Draft saved'}
          </span>
          {project.hasUnappliedChanges && (
            <span className="rounded-[8px] bg-[#3b2618] px-2.5 py-1 text-[12.5px] text-[#fdba74] whitespace-nowrap shrink-0">
              Unapplied changes
            </span>
          )}
        </div>

        <nav
          className="flex items-center gap-2.5 rounded-[12px] border border-white/[0.07] bg-[#101015] p-[5px]"
          aria-label="Workflow steps"
        >
          <span
            aria-current="step"
            className="rounded-[8px] border border-[#9b8aff]/40 bg-gradient-to-br from-[#3c336e] to-[#241e46] px-4 py-1.5 text-[14px] font-medium text-white whitespace-nowrap shrink-0"
          >
            Rough cut
          </span>
          {!isEmpty && (
            <>
              <span className="text-[14px] text-[#9e9eae]" aria-hidden="true">
                →
              </span>
              <button
                type="button"
                onClick={onGoToDetailedEdit}
                className="rounded-[8px] px-4 py-1.5 text-[14px] font-medium text-[#9e9eae] transition-colors hover:bg-white/[0.05] hover:text-white whitespace-nowrap shrink-0"
              >
                Detailed edit
              </button>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {!isEmpty && (
            <button
              type="button"
              onClick={onSaveDraft}
              className="inline-flex h-10 items-center gap-2 rounded-[11px] border border-white/[0.11] bg-white/[0.04] px-4 text-[14px] text-[#e4e4ec] transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0"
            >
              Save draft
            </button>
          )}
        </div>
      </header>

      {/* MAIN 3-COLUMN WORKSPACE */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_370px] xl:grid-cols-[340px_minmax(0,1fr)_390px]">
        {/* LEFT: MEDIA PANEL */}
        <aside
          aria-label="Media list"
          className="flex min-h-0 flex-col gap-3 border-b border-white/[0.08] p-[18px] lg:border-r lg:border-b-0"
        >
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (isEmpty) {
                  fileInputRef.current?.click();
                } else {
                  setShowDropzone((s) => !s);
                }
              }}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-[9px] border border-white/[0.12] bg-white/[0.05] px-3.5 text-[13px] font-medium text-[#e8e8f0] transition-colors hover:bg-white/[0.1] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showDropzone && !isEmpty ? 'Show clips' : 'Add media'}</span>
            </button>

            {!isEmpty && (
              <button
                type="button"
                onClick={onClearAllClips}
                title="Clear clips to empty state"
                className="inline-flex h-[34px] items-center rounded-[9px] border border-white/[0.08] bg-transparent px-2.5 text-[12px] text-[#9e9eae] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          <div className="text-center text-[12.5px] text-[#a2a2b2] tabular-nums">
            {project.clips.length} clip{project.clips.length === 1 ? '' : 's'} ·{' '}
            {formatMMSS(totalPoolSec)} total
          </div>

          {dropzoneVisible ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                handleFilesSelected(e.dataTransfer.files);
              }}
              className={`flex flex-1 flex-col items-center justify-center gap-3 rounded-[14px] border-[1.5px] border-dashed p-6 text-center transition-colors ${
                isDraggingOver
                  ? 'border-[#a78bfa] bg-[#a78bfa]/[0.08]'
                  : 'border-white/[0.22] bg-white/[0.02]'
              }`}
            >
              <Upload className="h-8 w-8 text-[#a78bfa]" strokeWidth={1.6} />
              <div className="text-[15px] font-medium text-white">Drop videos here</div>
              <div className="text-[12.5px] text-[#9e9eae]">
                MP4, MOV, or ProRes · Multi-select supported
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 inline-flex h-10 items-center rounded-[11px] border border-white/[0.11] bg-white/[0.04] px-4 text-[14px] text-[#e4e4ec] transition-colors hover:bg-white/[0.08]"
              >
                Choose files
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreSampleClips();
                  setShowDropzone(false);
                }}
                className="text-[12.5px] font-medium text-[#a78bfa] hover:text-[#c4b5fd]"
              >
                Load Tidal Bloom sample ({INITIAL_CLIPS.length} clips)
              </button>
              {uploadNotice && (
                <div className="mt-2 flex w-full items-center justify-between rounded-[8px] bg-[#1a1a22] p-2.5 text-[12px]">
                  <span className="text-[#e4e4ec]">{uploadNotice}</span>
                  <button
                    type="button"
                    onClick={() => setUploadNotice(null)}
                    className="text-[#a78bfa]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
              {project.clips.map((clip) => {
                const isPrev = clip.id === (currentClip?.id ?? '');
                return (
                  <div
                    key={clip.id}
                    className={`group shrink-0 overflow-hidden rounded-[12px] bg-[#1a1a21] transition-colors ${
                      isPrev ? 'border-2 border-white' : 'border border-white/[0.08]'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setPreviewMode('clip');
                        setCurrentTime(clip.id === 'c2' ? 12 : 0);
                        onUpdateProject((prev) => ({ ...prev, previewClipId: clip.id }));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewMode('clip');
                          setCurrentTime(clip.id === 'c2' ? 12 : 0);
                          onUpdateProject((prev) => ({ ...prev, previewClipId: clip.id }));
                        }
                      }}
                      className="relative h-[134px] w-full cursor-pointer overflow-hidden"
                    >
                      <MediaImage
                        src={clip.img}
                        alt={clip.name}
                        className="block h-full w-full object-cover"
                      />
                      <span className="mono absolute left-2 top-2 rounded-[6px] border border-white/[0.15] bg-[#0e0e14]/80 px-1.5 py-0.5 text-[11.5px] text-[#f4f4f8]">
                        {clip.durationStr}
                      </span>

                      <div className="absolute right-2 top-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Remove ${clip.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateProject((prev) => {
                              const nextClips = prev.clips.filter((x) => x.id !== clip.id);
                              const nextPrevId =
                                prev.previewClipId === clip.id
                                  ? nextClips[0]?.id ?? null
                                  : prev.previewClipId;
                              return {
                                ...prev,
                                clips: nextClips,
                                previewClipId: nextPrevId,
                                hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                              };
                            });
                          }}
                          className="flex h-[22px] w-[22px] items-center justify-center rounded-[6px] border border-white/20 bg-[#0e0e14]/80 text-[#d4d4e0] opacity-0 transition-opacity group-hover:opacity-100 hover:text-white focus-visible:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>

                        <button
                          type="button"
                          aria-label={`Include ${clip.name}`}
                          aria-pressed={clip.checked}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateProject((prev) => ({
                              ...prev,
                              clips: prev.clips.map((x) =>
                                x.id === clip.id ? { ...x, checked: !x.checked } : x
                              ),
                              hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                            }));
                          }}
                          className={`flex h-[22px] w-[22px] items-center justify-center rounded-[6px] border transition-colors ${
                            clip.checked
                              ? 'border-[#a78bfa] bg-[#6d28d9]'
                              : 'border-white/25 bg-[#0e0e14]/80'
                          }`}
                        >
                          {clip.checked && <Check className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-1.5 bg-[#191920] px-2.5 py-2">
                      <span className="truncate text-[13px] text-[#ececf2]">{clip.name}</span>
                      {isPrev && (
                        <span className="shrink-0 rounded-[5px] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#0b0b0f]">
                          Previewing
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-center border-t border-white/[0.08] pt-2 text-[12.5px] text-[#b4b4c4] tabular-nums">
            <span>
              {activeClips.length} clip{activeClips.length === 1 ? '' : 's'} selected ·{' '}
              {formatMMSS(selectedTotalSec)}
            </span>
          </div>
        </aside>

        {/* CENTER: VIDEO PREVIEW */}
        <section
          aria-label="Video preview"
          className="flex min-h-0 flex-col justify-center gap-3.5 border-b border-white/[0.08] p-5 lg:border-r lg:border-b-0 lg:p-6"
        >
          {project.isGenerated && !isEmpty && (
            <div className="flex items-center justify-center">
              <div className="inline-flex gap-1 rounded-[10px] border border-white/[0.08] bg-[#0e0e13] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('clip');
                    setCurrentTime(0);
                  }}
                  className={`rounded-[7px] px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    previewMode === 'clip'
                      ? 'bg-[#23232d] text-white'
                      : 'text-[#9e9eae] hover:text-white'
                  }`}
                >
                  Source clip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('rough');
                    setCurrentTime(0);
                  }}
                  className={`rounded-[7px] px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    previewMode === 'rough'
                      ? 'bg-[#23232d] text-[#c4b5fd]'
                      : 'text-[#9e9eae] hover:text-white'
                  }`}
                >
                  Rough cut v{project.roughCutVersion}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-4 text-[13.5px]">
            {isEmpty ? (
              <>
                <span className="font-medium text-[#a2a2b2]">No clip selected</span>
                <span className="mono text-[13px] text-[#848494]">00:00 / 00:00</span>
              </>
            ) : previewMode === 'rough' && project.isGenerated ? (
              <>
                <span className="font-medium text-[#f4f4f8]">
                  {project.title} — Rough cut v{project.roughCutVersion}
                </span>
                <span className="mono text-[13px] text-[#a2a2b2]">
                  {formatMMSS(project.targetDuration)} total
                </span>
              </>
            ) : (
              <>
                <span className="font-medium text-[#f4f4f8]">
                  {currentClip?.name ?? 'No clip selected'}
                </span>
                <span className="mono text-[13px] text-[#a2a2b2]">
                  Clip {String(Math.max(0, activeClipIndex) + 1).padStart(2, '0')} of{' '}
                  {String(project.clips.length).padStart(2, '0')}
                </span>
              </>
            )}
          </div>

          <div
            ref={stageRef}
            className="relative aspect-video w-full overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#0c1014]"
          >
            {isEmpty ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3.5 bg-[radial-gradient(circle_at_50%_45%,rgba(167,139,250,0.06)_0%,rgba(12,16,20,0)_65%)] p-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-[16px] border border-[#a78bfa]/25 bg-[#a78bfa]/10">
                  <Film className="h-[26px] w-[26px] text-[#a78bfa]" strokeWidth={1.6} />
                </div>
                <div className="text-[18px] font-medium text-[#f4f4f8]">No footage added yet</div>
                <p className="max-w-[360px] text-[13.5px] leading-relaxed text-[#a2a2b2]">
                  Add video clips on the left to preview your footage and generate a rough cut.
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-[11px] border border-white/[0.11] bg-white/[0.04] px-4 text-[14px] text-[#e4e4ec] transition-colors hover:bg-white/[0.08]"
                  >
                    + Add media
                  </button>
                  <button
                    type="button"
                    onClick={onRestoreSampleClips}
                    className="inline-flex h-10 items-center rounded-[11px] border border-[#a78bfa]/35 bg-[#6d28d9]/25 px-4 text-[13.5px] font-medium text-[#e9ddff] transition-colors hover:bg-[#6d28d9]/40"
                  >
                    Load Tidal Bloom sample
                  </button>
                </div>
              </div>
            ) : (
              <>
                {displayClip?.videoUrl ? (
                  <video
                    ref={videoRef}
                    src={displayClip.videoUrl}
                    className="h-full w-full object-cover"
                    playsInline
                    loop
                  />
                ) : (
                  <MediaImage
                    src={displayClip?.img ?? ''}
                    alt={`Preview of ${displayClip?.name ?? 'clip'}`}
                    className={`h-full w-full object-cover transition-transform duration-1000 ${
                      isPlaying ? 'scale-[1.03]' : 'scale-100'
                    }`}
                  />
                )}

                {/* Aspect ratio framing mask */}
                {project.aspectRatio !== '16:9' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div
                      className={`h-full border-[1.5px] border-white/80 shadow-[0_0_0_9999px_rgba(8,8,12,0.58)] ${
                        project.aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-square'
                      }`}
                    />
                  </div>
                )}

                {/* Floating Player Bar */}
                <div className="absolute right-5 bottom-[18px] left-5 flex h-[46px] items-center gap-3.5 rounded-[12px] border border-white/[0.14] bg-[#16161d]/82 px-4 backdrop-blur-sm">
                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    title={isPlaying ? 'Pause' : 'Play'}
                    onClick={() => setIsPlaying((p) => !p)}
                    className="text-white hover:text-[#c4b5fd]"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current" />
                    )}
                  </button>

                  <span className="mono text-[13px] text-[#f4f4f8] whitespace-nowrap">
                    {formatMMSS(currentTime)}{' '}
                    <span className="text-[#b4b4c4]">/ {formatMMSS(displayMaxDuration)}</span>
                  </span>

                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, displayMaxDuration)}
                    value={Math.min(currentTime, Math.max(1, displayMaxDuration))}
                    aria-label="Playback progress"
                    onChange={(e) => setCurrentTime(Number(e.target.value))}
                    className="h-1 flex-1 cursor-pointer accent-[#a78bfa]"
                  />

                  <button
                    type="button"
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    title={isMuted ? 'Unmute' : 'Mute'}
                    onClick={() => setIsMuted((m) => !m)}
                    className="text-[#e4e4ec] hover:text-white"
                  >
                    {isMuted || !project.keepSourceAudio ? (
                      <VolumeX className="h-[17px] w-[17px]" />
                    ) : (
                      <Volume2 className="h-[17px] w-[17px]" />
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
                    title={isFullscreen ? 'Exit full screen' : 'Full screen'}
                    onClick={toggleFullscreen}
                    className="text-[#e4e4ec] hover:text-white"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </section>

        {/* RIGHT: CUT SETTINGS & MOOD */}
        <aside aria-label="Cut settings" className="flex min-h-0 flex-col overflow-hidden">
          <div className="flex flex-1 flex-col gap-[18px] overflow-y-auto px-[22px] py-5">
            <h2 className="text-center text-[16px] font-medium text-white">Cut settings</h2>

            {/* Target duration */}
            <div className="flex flex-col gap-2">
              <div className="text-center text-[13px] font-medium text-[#c8c8d6]">
                Target duration
              </div>
              <div className="grid grid-cols-4 gap-[5px] rounded-[10px] border border-white/[0.08] bg-[#0e0e13] p-1">
                {(
                  [
                    { id: '15', label: '15 sec', val: 15 },
                    { id: '30', label: '30 sec', val: 30 },
                    { id: '60', label: '60 sec', val: 60 },
                    { id: 'custom', label: 'Custom', val: null },
                  ] as const
                ).map((item) => {
                  const active = project.durationPreset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onUpdateProject((prev) => ({
                          ...prev,
                          durationPreset: item.id,
                          targetDuration: item.val ?? prev.targetDuration,
                          hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                        }));
                      }}
                      className={`rounded-[7px] px-1.5 py-[7px] text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'border border-[#a78bfa]/45 bg-[#2b2448] text-white'
                          : 'border border-transparent text-[#a4a4b4] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {project.durationPreset === 'custom' && (
                <div className="mt-1 flex items-center justify-center gap-2">
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={project.targetDuration}
                    aria-label="Custom duration in seconds"
                    onChange={(e) => {
                      const val = Math.max(5, Math.min(180, Number(e.target.value) || 30));
                      onUpdateProject((prev) => ({
                        ...prev,
                        targetDuration: val,
                        hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                      }));
                    }}
                    className="h-[34px] w-[90px] rounded-[8px] border border-white/[0.16] bg-[#101015] px-2.5 text-[13px] text-white tabular-nums"
                  />
                  <span className="text-[13px] text-[#a2a2b2]">sec</span>
                </div>
              )}
            </div>

            {/* Aspect ratio */}
            <div className="flex flex-col gap-2">
              <div className="text-center text-[13px] font-medium text-[#c8c8d6]">Aspect ratio</div>
              <div className="grid grid-cols-[1.25fr_1fr_0.95fr] gap-[5px] rounded-[10px] border border-white/[0.08] bg-[#0e0e13] p-1">
                {(
                  [
                    { id: '16:9', label: '16:9 Landscape', iconClass: 'w-[14px] h-[9px]' },
                    { id: '9:16', label: '9:16 Portrait', iconClass: 'w-[8px] h-[13px]' },
                    { id: '1:1', label: '1:1 Square', iconClass: 'w-[11px] h-[11px]' },
                  ] as { id: AspectRatio; label: string; iconClass: string }[]
                ).map((ar) => {
                  const active = project.aspectRatio === ar.id;
                  return (
                    <button
                      key={ar.id}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          aspectRatio: ar.id,
                          hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                        }))
                      }
                      className={`inline-flex items-center justify-center gap-1 rounded-[7px] px-1.5 py-[7px] text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'border border-[#a78bfa]/45 bg-[#2b2448] text-white'
                          : 'border border-transparent text-[#a4a4b4] hover:text-white'
                      }`}
                    >
                      <span
                        className={`inline-block shrink-0 rounded-[2px] border-[1.5px] border-current ${ar.iconClass}`}
                      />
                      <span>{ar.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pacing */}
            <div className="flex flex-col gap-2">
              <div className="text-center text-[13px] font-medium text-[#c8c8d6]">Pacing</div>
              <div className="grid grid-cols-3 gap-[5px] rounded-[10px] border border-white/[0.08] bg-[#0e0e13] p-1">
                {(['Slow', 'Balanced', 'Fast'] as PacingMode[]).map((pace) => {
                  const active = project.pacing === pace;
                  return (
                    <button
                      key={pace}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          pacing: pace,
                          hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                        }))
                      }
                      className={`rounded-[7px] px-1.5 py-[7px] text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'border border-[#a78bfa]/45 bg-[#2b2448] text-white'
                          : 'border border-transparent text-[#a4a4b4] hover:text-white'
                      }`}
                    >
                      {pace}
                    </button>
                  );
                })}
              </div>
              <span className="text-center text-[12px] text-[#9e9eae]">
                {PACING_HELPERS[project.pacing]}
              </span>
            </div>

            {/* Clip order */}
            <div className="flex flex-col gap-2">
              <div className="text-center text-[13px] font-medium text-[#c8c8d6]">Clip order</div>
              <div className="grid grid-cols-2 gap-[5px] rounded-[10px] border border-white/[0.08] bg-[#0e0e13] p-1">
                {(['Allow reordering', 'Keep original order'] as ClipOrderMode[]).map((mode) => {
                  const active = project.clipOrder === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          clipOrder: mode,
                          hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                        }))
                      }
                      className={`rounded-[7px] px-1.5 py-[7px] text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'border border-[#a78bfa]/45 bg-[#2b2448] text-white'
                          : 'border border-transparent text-[#a4a4b4] hover:text-white'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Keep source audio */}
            <div className="flex items-center justify-center gap-4 rounded-[10px] border border-white/[0.08] bg-[#101015] px-3 py-2.5">
              <span className="text-[13.5px] text-[#e8e8f2]">Keep source audio</span>
              <button
                type="button"
                role="switch"
                aria-checked={project.keepSourceAudio}
                aria-label="Keep source audio"
                onClick={() =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    keepSourceAudio: !prev.keepSourceAudio,
                    hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                  }))
                }
                className={`relative h-6 w-[42px] rounded-full transition-colors ${
                  project.keepSourceAudio ? 'bg-[#6d28d9]' : 'bg-[#2c2c38]'
                }`}
              >
                <span
                  className={`absolute top-[3px] left-[3px] h-[18px] w-[18px] rounded-full bg-white transition-transform ${
                    project.keepSourceAudio ? 'translate-x-[18px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="h-px bg-white/[0.08]" />

            {/* Mood & direction */}
            <div className="flex flex-col gap-1.5">
              <h2 className="text-center text-[16px] font-medium text-white">Mood &amp; direction</h2>
              <p className="text-center text-[13px] text-[#a2a2b2]">
                How should the finished cut feel?
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center gap-3 text-[13px] font-medium text-[#c8c8d6]">
                <span>Mood presets</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      selectedMoods: [],
                      hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                    }))
                  }
                  className="text-[12px] text-[#a78bfa] hover:text-[#c4b5fd]"
                >
                  Clear selection
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {MOOD_OPTIONS.map((mood) => {
                  const active = project.selectedMoods.includes(mood);
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => toggleMood(mood)}
                      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[9px] border text-[13px] transition-colors ${
                        active
                          ? 'border-[#a78bfa] bg-[#28213d] text-white'
                          : 'border-white/[0.1] bg-[#1a1a22] text-[#c8c8d6] hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {active && <Check className="h-[13px] w-[13px] text-[#c4b5fd]" strokeWidth={2.5} />}
                      <span>{mood}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="rough-mood-textarea" className="text-center text-[13px] font-medium text-[#c8c8d6]">
                Describe the mood
              </label>
              <textarea
                id="rough-mood-textarea"
                value={project.directionNotes}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    directionNotes: e.target.value,
                    hasUnappliedChanges: prev.isGenerated ? true : prev.hasUnappliedChanges,
                  }))
                }
                placeholder="Describe how you want the beginning, turning point, or ending to feel…"
                className="min-h-[72px] w-full resize-y rounded-[10px] border border-white/[0.12] bg-[#101015] px-3 py-2 text-center text-[13px] leading-[1.45] text-[#f4f4f8] placeholder:text-[#78788a]"
              />
              {project.selectedMoods.length === 0 && !project.directionNotes.trim() && (
                <span className="text-center text-[12px] text-[#a2a2b2]">
                  The cut will follow the mood of your footage.
                </span>
              )}
            </div>
          </div>

          {/* PINNED BOTTOM FOOTER */}
          <div className="flex shrink-0 flex-col gap-2 border-t border-white/[0.08] bg-[#141419] px-4 pt-2.5 pb-3.5">
            <div className="mono text-center text-[12.5px] text-[#b4b4c4]">
              {activeClips.length} clip{activeClips.length === 1 ? '' : 's'} · {project.targetDuration}{' '}
              sec · {project.aspectRatio}
            </div>

            {genStage && (
              <div className="flex items-center justify-between rounded-[8px] border border-[#a78bfa]/35 bg-[#1d192b] px-3 py-2 text-[13px]">
                <span className="text-[#f0ecff]">{genStage}</span>
                <button
                  type="button"
                  onClick={handleCancelGeneration}
                  className="text-[12.5px] text-[#c4b5fd] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}

            {project.isGenerated ? (
              <>
                <button
                  type="button"
                  disabled={activeClips.length === 0 || genStage !== null}
                  onClick={onGoToDetailedEdit}
                  className="inline-flex h-[46px] w-full items-center justify-center rounded-[11px] border border-[#c4b5fd]/35 bg-[#6d28d9] text-[15px] font-medium text-white transition-colors hover:bg-[#5b21b6] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Continue to detailed edit
                </button>
                <button
                  type="button"
                  disabled={activeClips.length === 0 || genStage !== null}
                  onClick={handleStartGeneration}
                  className="inline-flex h-10 w-full items-center justify-center rounded-[11px] border border-white/[0.11] bg-white/[0.04] text-[14px] text-[#e4e4ec] transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Generate another version
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={activeClips.length === 0 || genStage !== null}
                onClick={handleStartGeneration}
                className="inline-flex h-[46px] w-full items-center justify-center rounded-[11px] border border-[#c4b5fd]/35 bg-[#6d28d9] text-[15px] font-medium text-white transition-colors hover:bg-[#5b21b6] disabled:cursor-not-allowed disabled:border-white/[0.12] disabled:bg-[#232033] disabled:text-[#a8a8ba]"
              >
                Generate rough cut
              </button>
            )}

            {activeClips.length === 0 && (
              <span className="text-center text-[12px] text-[#fca5a5]">
                Add at least one clip to generate a rough cut.
              </span>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
