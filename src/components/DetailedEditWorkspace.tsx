import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Eye,
  EyeOff,
  FastForward,
  Filter,
  Maximize2,
  Mic,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Rewind,
  Search,
  Undo2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { MoodTag, ProjectState } from '../types';
import {
  MOOD_OPTIONS,
  computeIntensityPct,
  formatHHMMSS,
  formatMMSS,
} from '../data/initialProject';
import { EmotionalArcEditor } from './EmotionalArcEditor';
import { MediaImage } from './MediaImage';
import { ExportModal } from './ExportModal';

interface DetailedEditWorkspaceProps {
  project: ProjectState;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onBackToRoughCut: () => void;
  onUpdateProject: (updater: (prev: ProjectState) => ProjectState, recordHistory?: boolean) => void;
  onAddFiles: (files: FileList | File[]) => Promise<void>;
  onRegenerateCut: () => void;
}

type ClipFilterMode = 'all' | 'selected' | 'calm' | 'wonder';

export function DetailedEditWorkspace({
  project,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onBackToRoughCut,
  onUpdateProject,
  onAddFiles,
  onRegenerateCut,
}: DetailedEditWorkspaceProps) {
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<ClipFilterMode>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [playheadSec, setPlayheadSec] = useState(14);
  const [videoLayerVisible, setVideoLayerVisible] = useState(true);
  const [audioLayerMuted, setAudioLayerMuted] = useState(!project.keepSourceAudio);
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);
  const [cutUpdatedFlash, setCutUpdatedFlash] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLElement | null>(null);
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);
  const draggingScrubberRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const totalDur = Math.max(10, project.targetDuration);

  // Sync audio layer mute with project keepSourceAudio
  useEffect(() => {
    setAudioLayerMuted(!project.keepSourceAudio);
  }, [project.keepSourceAudio]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setPlayheadSec((prev) => {
        if (prev + 1 >= totalDur) {
          if (isLooping) return 0;
          setIsPlaying(false);
          return totalDur;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, isLooping, totalDur]);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Determine active clip based on selected clip or section
  const activeClip =
    project.clips.find((c) => c.id === project.previewClipId) ?? project.clips[0] ?? null;

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = isMuted || audioLayerMuted;
    if (isPlaying) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, isMuted, audioLayerMuted, activeClip?.videoUrl]);

  const filteredClips = project.clips.filter((c) => {
    const matchesSearch = c.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (filterMode === 'selected') return c.checked;
    if (filterMode === 'calm') {
      return c.detectedMood.includes('Calm') || c.detectedMood.includes('Quiet');
    }
    if (filterMode === 'wonder') {
      return c.detectedMood.includes('Wonder') || c.detectedMood.includes('Dreamy');
    }
    return true;
  });

  const handleSelectSection = (idx: number) => {
    const sec = project.sections[idx];
    if (!sec) return;
    let startOffset = 0;
    for (let i = 0; i < idx; i++) {
      startOffset += project.sections[i]?.durationSec ?? 0;
    }
    setPlayheadSec(Math.min(totalDur, startOffset + Math.floor(sec.durationSec / 2)));
    onUpdateProject(
      (prev) => ({
        ...prev,
        selectedSectionIdx: idx,
        previewClipId: sec.clipId,
      }),
      false
    );
  };

  const handleSwapSections = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    onUpdateProject((prev) => {
      const next = [...prev.sections];
      const a = next[fromIdx];
      const b = next[toIdx];
      if (!a || !b) return prev;
      next[fromIdx] = {
        ...a,
        title: b.title,
        clipId: b.clipId,
        actualLabel: b.actualLabel,
        thumbs: b.thumbs,
        sub: b.sub,
      };
      next[toIdx] = {
        ...b,
        title: a.title,
        clipId: a.clipId,
        actualLabel: a.actualLabel,
        thumbs: a.thumbs,
        sub: a.sub,
      };
      return {
        ...prev,
        sections: next,
        selectedSectionIdx: toIdx,
      };
    }, true);
  };

  const toggleMood = (mood: MoodTag) => {
    onUpdateProject((prev) => {
      const exists = prev.selectedMoods.includes(mood);
      const selectedMoods = exists
        ? prev.selectedMoods.filter((m) => m !== mood)
        : [...prev.selectedMoods, mood];
      return { ...prev, selectedMoods };
    }, true);
  };

  const appendDirectionPrompt = (sentence: string) => {
    onUpdateProject((prev) => {
      const trimmed = prev.directionNotes.trim();
      const directionNotes = trimmed ? `${trimmed} ${sentence}` : sentence;
      return { ...prev, directionNotes };
    }, true);
  };

  const handleGenerateClick = () => {
    onRegenerateCut();
    setCutUpdatedFlash(true);
    window.setTimeout(() => setCutUpdatedFlash(false), 1800);
  };

  const updatePlayheadFromPointer = (clientX: number) => {
    const track = scrubberTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setPlayheadSec(Math.round(ratio * totalDur));
  };

  const toggleFullscreen = () => {
    if (!previewContainerRef.current) return;
    if (!document.fullscreenElement) {
      previewContainerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const progressPct = Math.max(0, Math.min(100, (playheadSec / totalDur) * 100));

  // Build ruler marks dynamically
  const rulerStep = totalDur <= 20 ? 5 : totalDur <= 45 ? 5 : 10;
  const rulerMarks: number[] = [];
  for (let t = 0; t <= totalDur; t += rulerStep) {
    rulerMarks.push(t);
  }
  if (rulerMarks[rulerMarks.length - 1] !== totalDur) {
    rulerMarks.push(totalDur);
  }

  // Dynamic AI Director summary
  const peakSec = Math.round(project.arc.peakXNorm * totalDur);
  const peakPct = computeIntensityPct(project.arc.peakYNorm);
  const openSec = project.sections[0];
  const midSec = project.sections[1];
  const endSec = project.sections[2];
  const openClipName =
    project.clips.find((c) => c.id === openSec?.clipId)?.name ?? 'Beneath the Surface.mp4';
  const midClipName =
    project.clips.find((c) => c.id === midSec?.clipId)?.name ?? 'Among the Jellies.mp4';
  const endClipName =
    project.clips.find((c) => c.id === endSec?.clipId)?.name ?? 'Last Light.mp4';

  // Section pill layout positions across timeline
  const pillLayouts = [
    { leftPct: 3.5, widthPct: 21 },
    { leftPct: 32, widthPct: 26 },
    { leftPct: 70, widthPct: 23 },
  ];

  // Section boundary ticks on scrubber
  const sec1Ratio =
    project.sections[0] ? (project.sections[0].durationSec / totalDur) * 100 : 27;
  const sec2Ratio =
    project.sections[0] && project.sections[1]
      ? ((project.sections[0].durationSec + project.sections[1].durationSec) / totalDur) * 100
      : 73;

  return (
    <div className="flex h-screen w-screen flex-col gap-[10px] overflow-hidden bg-[#0b0b0f] p-[10px] text-[#f4f4f8]">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* TOP TOOLBAR */}
      <header className="flex h-[70px] shrink-0 items-center justify-between rounded-[18px] border border-white/[0.065] bg-[#141419] px-5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToRoughCut}
            className="inline-flex h-11 items-center gap-2 rounded-[12px] border border-white/[0.11] bg-white/[0.03] pr-[18px] pl-3.5 text-[15px] text-[#e5e5ec] transition-colors hover:bg-white/[0.07] whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <button
            type="button"
            aria-label="Undo"
            title="Undo"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-white/[0.11] bg-white/[0.03] text-[#e5e5ec] transition-colors hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Undo2 className="h-[17px] w-[17px]" />
          </button>

          <button
            type="button"
            aria-label="Redo"
            title="Redo"
            disabled={!canRedo}
            onClick={onRedo}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-white/[0.11] bg-white/[0.03] text-[#e5e5ec] transition-colors hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Redo2 className="h-[17px] w-[17px]" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2.5 text-[13.5px] text-[#a6a6b6] whitespace-nowrap">
          <span className="font-medium text-white">{project.title}</span>
          <span aria-hidden="true">·</span>
          <span>Detailed edit</span>
          <span aria-hidden="true">·</span>
          <span className="mono text-[12.5px]">
            {project.aspectRatio} · {formatMMSS(totalDur)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause' : 'Play'}
            onClick={() => setIsPlaying((p) => !p)}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-[12px] border transition-colors ${
              isPlaying
                ? 'border-[#9b8aff]/40 bg-[#2b2448] text-white'
                : 'border-white/[0.11] bg-white/[0.03] text-[#e5e5ec] hover:bg-white/[0.07]'
            }`}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="inline-flex h-11 items-center rounded-[12px] border border-white/[0.11] bg-white/[0.03] px-5 text-[15px] text-[#f1f1f6] transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0"
          >
            Export
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE GRID */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-[10px] lg:grid-cols-[300px_minmax(0,1fr)_336px] xl:grid-cols-[340px_minmax(0,1fr)_359px] lg:grid-rows-[minmax(0,1fr)_330px] xl:grid-rows-[minmax(0,1fr)_360px]">
        {/* LEFT MEDIA LIBRARY */}
        <aside
          aria-label="Project media"
          className="flex min-h-0 flex-col gap-3 overflow-hidden rounded-[18px] border border-white/[0.065] bg-[#141419] px-[18px] pt-4 pb-3.5 lg:col-start-1 lg:row-start-1"
        >
          <div className="flex items-center justify-between gap-2.5">
            <h1 className="text-[20px] font-normal tracking-[-0.02em] text-[#f5f5f8]">
              Project media
            </h1>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-[34px] rounded-[10px] border border-white/[0.14] bg-white/[0.05] px-3 text-[13px] font-medium text-[#f0f0f6] transition-colors hover:bg-white/[0.1] whitespace-nowrap shrink-0"
            >
              + Add media
            </button>
          </div>

          <div className="relative flex items-center gap-2.5">
            <div className="flex h-10 flex-1 items-center gap-2.5 rounded-[11px] border border-white/[0.1] bg-[#18181f] px-3 text-[14px] text-[#9696a4]">
              <Search className="h-[17px] w-[17px] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clips"
                aria-label="Search clips"
                className="w-full bg-transparent text-[13.5px] text-[#f4f4f8] placeholder:text-[#868696] focus:outline-none"
              />
            </div>

            <button
              type="button"
              aria-label="Filter clips"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((o) => !o)}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border transition-colors ${
                filterMode !== 'all'
                  ? 'border-[#a78bfa]/50 bg-[#28213d] text-[#d6ccff]'
                  : 'border-white/[0.11] bg-white/[0.03] text-[#e5e5ec] hover:bg-white/[0.07]'
              }`}
            >
              <Filter className="h-4 w-4" />
            </button>

            {filterOpen && (
              <div className="absolute top-12 right-0 z-30 flex w-44 flex-col rounded-[12px] border border-white/[0.14] bg-[#1d1d26] p-1.5 shadow-xl">
                {(
                  [
                    { id: 'all', label: 'All clips' },
                    { id: 'selected', label: 'Selected only' },
                    { id: 'calm', label: 'Calm & Quiet' },
                    { id: 'wonder', label: 'Wonder & Dreamy' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setFilterMode(opt.id);
                      setFilterOpen(false);
                    }}
                    className={`rounded-[8px] px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
                      filterMode === opt.id
                        ? 'bg-[#6d28d9]/30 text-white'
                        : 'text-[#c8c8d6] hover:bg-white/[0.07]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-1 flex-col gap-[11px] overflow-y-auto pr-0.5">
            {filteredClips.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed border-white/[0.12] p-6 text-center text-[13px] text-[#9e9eae]">
                <span>No clips match your filter.</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterMode('all');
                  }}
                  className="text-[#a78bfa] hover:text-white"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              filteredClips.map((clip) => {
                const isActive = clip.id === activeClip?.id;
                return (
                  <div
                    key={clip.id}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      onUpdateProject((prev) => ({ ...prev, previewClipId: clip.id }), false)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onUpdateProject((prev) => ({ ...prev, previewClipId: clip.id }), false);
                      }
                    }}
                    className={`shrink-0 cursor-pointer overflow-hidden rounded-[13px] bg-[#1b1b22] transition-colors ${
                      isActive ? 'border-2 border-white' : 'border border-white/[0.08]'
                    }`}
                  >
                    <div className="relative h-[94px] w-full overflow-hidden">
                      <MediaImage
                        src={clip.img}
                        alt={clip.name}
                        className="block h-full w-full object-cover"
                      />
                      <span className="mono absolute top-2 left-2 rounded-[6px] border border-white/[0.16] bg-[#14141a]/80 px-2 py-0.5 text-[11.5px] text-[#f0f0f5]">
                        {clip.durationStr}
                      </span>
                      <button
                        type="button"
                        aria-label={`Include ${clip.name}`}
                        aria-pressed={clip.checked}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateProject(
                            (prev) => ({
                              ...prev,
                              clips: prev.clips.map((x) =>
                                x.id === clip.id ? { ...x, checked: !x.checked } : x
                              ),
                            }),
                            true
                          );
                        }}
                        className={`absolute top-2 right-2 flex h-[22px] w-[22px] items-center justify-center rounded-[6px] border transition-colors ${
                          clip.checked
                            ? 'border-[#a78bfa] bg-[#6d28d9]'
                            : 'border-white/25 bg-[#0e0e14]/80'
                        }`}
                      >
                        {clip.checked && <Check className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-[#18181e]/95 px-2.5 py-2">
                      <span className="truncate text-[13px] text-[#ececf4]">{clip.name}</span>
                      <span className="shrink-0 text-[11px] font-medium text-[#c4b5fd] whitespace-nowrap">
                        {clip.detectedMood}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* CENTER VIDEO PREVIEW */}
        <section
          ref={previewContainerRef}
          aria-label="Video preview"
          className="relative min-h-[280px] overflow-hidden rounded-[18px] border border-white/[0.07] bg-[#111519] lg:col-start-2 lg:row-start-1"
        >
          {activeClip?.videoUrl ? (
            <video
              ref={videoRef}
              src={activeClip.videoUrl}
              className="h-full w-full object-cover"
              playsInline
              loop={isLooping}
            />
          ) : (
            <MediaImage
              src={activeClip?.img ?? ''}
              alt={activeClip?.name ?? 'Underwater jellyfish scene'}
              className={`block h-full w-full object-cover transition-transform duration-1000 ${
                isPlaying ? 'scale-[1.03]' : 'scale-100'
              }`}
            />
          )}

          {/* Aspect ratio mask if non-16:9 */}
          {project.aspectRatio !== '16:9' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`h-full border-[1.5px] border-white/80 shadow-[0_0_0_9999px_rgba(8,8,12,0.58)] ${
                  project.aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-square'
                }`}
              />
            </div>
          )}

          {/* Floating Preview Controls */}
          <div className="absolute right-5 bottom-5 left-5 flex items-center justify-between gap-3">
            {/* Group 1: Play/Pause, Timecode, Mute */}
            <div className="flex h-11 items-center gap-3 rounded-[12px] border border-white/[0.14] bg-[#1a1a22]/80 px-3.5 text-[14px] text-[#f2f2f7] tabular-nums backdrop-blur-sm">
              <button
                type="button"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                onClick={() => setIsPlaying((p) => !p)}
                className="hover:text-[#c4b5fd]"
              >
                {isPlaying ? <Pause className="h-[15px] w-[15px]" /> : <Play className="h-[15px] w-[15px]" />}
              </button>

              <span className="mono text-[13.5px] whitespace-nowrap">
                {formatMMSS(playheadSec)}{' '}
                <span className="text-[#c4c4d4]">/ {formatMMSS(totalDur)}</span>
              </span>

              <button
                type="button"
                aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
                onClick={() => setIsMuted((m) => !m)}
                className="hover:text-[#c4b5fd]"
              >
                {isMuted || audioLayerMuted ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Group 2: Loop, Skip Backward, Skip Forward */}
            <div className="hidden sm:flex h-11 items-center gap-3 rounded-[12px] border border-white/[0.14] bg-[#1a1a22]/80 px-3.5 text-[#f2f2f7] backdrop-blur-sm">
              <button
                type="button"
                aria-label="Toggle loop"
                aria-pressed={isLooping}
                onClick={() => setIsLooping((l) => !l)}
                className={isLooping ? 'text-[#c4b5fd]' : 'text-[#8e8ea0] hover:text-white'}
              >
                <Repeat className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Rewind 3 seconds"
                onClick={() => setPlayheadSec((s) => Math.max(0, s - 3))}
                className="hover:text-[#c4b5fd]"
              >
                <Rewind className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Forward 3 seconds"
                onClick={() => setPlayheadSec((s) => Math.min(totalDur, s + 3))}
                className="hover:text-[#c4b5fd]"
              >
                <FastForward className="h-4 w-4" />
              </button>
            </div>

            {/* Group 3: Segmented Scrubber */}
            <div className="relative flex h-11 flex-1 items-center rounded-[12px] border border-white/[0.14] bg-[#2a2a32]/65 px-4 backdrop-blur-sm">
              <div
                ref={scrubberTrackRef}
                onPointerDown={(e) => {
                  draggingScrubberRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updatePlayheadFromPointer(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (!draggingScrubberRef.current) return;
                  updatePlayheadFromPointer(e.clientX);
                }}
                onPointerUp={(e) => {
                  draggingScrubberRef.current = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                className="relative flex h-5 w-full cursor-pointer items-center touch-none"
              >
                <div className="relative flex h-1 w-full items-center rounded-full bg-white/25">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#b59bff] to-[#9b7dff]"
                    style={{ width: `${progressPct}%` }}
                  />
                  <div
                    className="absolute h-2 w-[2px] rounded-[1px] bg-white/45"
                    style={{ left: `${sec1Ratio}%` }}
                  />
                  <div
                    className="absolute h-2 w-[2px] rounded-[1px] bg-white/45"
                    style={{ left: `${sec2Ratio}%` }}
                  />
                  <div
                    className="absolute flex h-[18px] w-[30px] -translate-x-1/2 items-center justify-center gap-[2px] rounded-full border border-white/55 bg-[#cdc3eb]/90"
                    style={{ left: `${progressPct}%` }}
                  >
                    <span className="h-2 w-[1.5px] rounded-[1px] bg-[#2b2738]" />
                    <span className="h-2 w-[1.5px] rounded-[1px] bg-[#2b2738]" />
                    <span className="h-2 w-[1.5px] rounded-[1px] bg-[#2b2738]" />
                  </div>
                </div>
              </div>
            </div>

            {/* Group 4: Fullscreen */}
            <button
              type="button"
              aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              onClick={toggleFullscreen}
              className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-white/[0.14] bg-[#1a1a22]/80 text-[#f2f2f7] backdrop-blur-sm hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </section>

        {/* BOTTOM AREA: EXPANDED TIMELINE OR COLLAPSED CREATIVE DIRECTION FOCUS */}
        {timelineCollapsed ? (
          <section
            aria-label="Mood presets and emotional arc"
            className="flex min-h-0 flex-col gap-[10px] lg:col-span-2 lg:col-start-1 lg:row-start-2"
          >
            {/* Collapse / Switch Header Bar */}
            <div className="flex h-[46px] shrink-0 items-center justify-between rounded-[18px] border border-white/[0.065] bg-[#141419] px-[18px]">
              <div className="flex items-center gap-3">
                <span className="text-[14px] font-medium text-white">Mood &amp; emotional arc</span>
                <span className="text-[12px] text-[#c4b5fd]">Timeline collapsed</span>
              </div>
              <button
                type="button"
                onClick={() => setTimelineCollapsed(false)}
                className="inline-flex h-[30px] items-center gap-1.5 rounded-[10px] border border-white/[0.14] bg-white/[0.05] px-3 text-[12.5px] font-medium text-[#f0f0f6] transition-colors hover:bg-white/[0.1] whitespace-nowrap"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show timeline</span>
              </button>
            </div>

            {/* Side-by-side Mood Presets + Wide Emotional Arc */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-[10px] md:grid-cols-[360px_1fr] xl:grid-cols-[430px_1fr]">
              {/* Left: Mood presets */}
              <div className="flex h-full flex-col justify-between rounded-[18px] border border-white/[0.065] bg-[#141419] p-[18px]">
                <div className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[20px] font-normal text-[#f4f4f8]">Mood presets</span>
                    <span className="text-[12px] text-[#c4c4d4]">Overall tone</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {MOOD_OPTIONS.map((mood) => {
                      const active = project.selectedMoods.includes(mood);
                      return (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => toggleMood(mood)}
                          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border text-[13px] transition-colors ${
                            active
                              ? 'border-[#a78bfa] bg-[#2b2246] text-white'
                              : 'border-white/[0.1] bg-[#1a1a22] text-[#c8c8d6] hover:border-white/20 hover:text-white'
                          }`}
                        >
                          {active && (
                            <Check className="h-[13px] w-[13px] text-[#c4b5fd]" strokeWidth={2.5} />
                          )}
                          <span>{mood}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/[0.07] pt-3 text-[12.5px] text-[#b4b4c4]">
                  <span>
                    {project.selectedMoods.length > 0
                      ? `Selected: ${project.selectedMoods.join(', ')}`
                      : 'No mood selected'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({ ...prev, selectedMoods: [] }), true)
                    }
                    className="text-[12.5px] text-[#a78bfa] hover:text-[#c4b5fd]"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Right: Wide Interactive Emotional Arc */}
              <EmotionalArcEditor
                arc={project.arc}
                targetDuration={totalDur}
                variant="wide"
                onChange={(nextArc) =>
                  onUpdateProject((prev) => ({ ...prev, arc: nextArc }), false)
                }
              />
            </div>
          </section>
        ) : (
          <section
            aria-label="Story outline"
            className="flex min-h-0 flex-col gap-[10px] lg:col-span-2 lg:col-start-1 lg:row-start-2"
          >
            {/* Ruler Row */}
            <div className="grid h-[58px] shrink-0 grid-cols-[152px_1fr] gap-[10px]">
              <div className="mono flex items-center justify-center rounded-[18px] border border-white/[0.065] bg-[#141419] text-[15px] tracking-[0.02em] text-[#f0f0f5]">
                {formatHHMMSS(playheadSec)}
              </div>

              <div className="flex items-center justify-between gap-4 overflow-hidden rounded-[18px] border border-white/[0.065] bg-[#141419] px-4">
                <div className="mono flex min-w-0 flex-1 items-center justify-between text-[13px] text-[#a6a6b4] whitespace-nowrap">
                  {rulerMarks.map((mark, idx) => (
                    <div key={mark} className="flex items-center gap-2">
                      <span className={idx === 0 || idx === rulerMarks.length - 1 ? 'text-[#b4b4c4]' : ''}>
                        {formatMMSS(mark)}
                      </span>
                      {idx < rulerMarks.length - 1 && (
                        <span className="hidden xl:inline-flex items-center gap-2.5 px-1">
                          <i className="block h-[3px] w-[3px] rounded-full bg-[#5c5c69]" />
                          <i className="block h-[3px] w-[3px] rounded-full bg-[#5c5c69]" />
                          <i className="block h-[3px] w-[3px] rounded-full bg-[#5c5c69]" />
                          <i className="block h-[3px] w-[3px] rounded-full bg-[#5c5c69]" />
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setTimelineCollapsed(true)}
                  className="inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-[10px] border border-white/[0.14] bg-white/[0.05] px-3 text-[12.5px] font-medium text-[#f0f0f6] transition-colors hover:bg-white/[0.1] whitespace-nowrap"
                >
                  <ChevronDown className="h-[13px] w-[13px]" />
                  <span>Collapse timeline</span>
                </button>
              </div>
            </div>

            {/* Tracks Row */}
            <div className="grid min-h-0 flex-1 grid-cols-[152px_1fr] gap-[10px]">
              {/* Left Track Controls */}
              <div className="flex flex-col justify-around rounded-[18px] border border-white/[0.065] bg-[#141419] px-3 py-4">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[12.5px] font-medium text-[#e8e8f2]">Story outline</span>
                  <span className="text-[11px] text-[#b4b4c6]">
                    {project.isGenerated ? 'Generated' : 'Suggested'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setVideoLayerVisible((v) => !v)}
                  className="flex items-center justify-between gap-1.5 text-left text-[12px] text-[#a4a4b2] hover:text-white"
                >
                  <span>Video clips</span>
                  {videoLayerVisible ? (
                    <Eye className="h-[15px] w-[15px]" />
                  ) : (
                    <EyeOff className="h-[15px] w-[15px] text-[#6d6d7e]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setAudioLayerMuted((m) => !m)}
                  className="flex items-center justify-between gap-1.5 text-left text-[12px] text-[#a4a4b2] hover:text-white"
                >
                  <span>Source audio</span>
                  {audioLayerMuted ? (
                    <VolumeX className="h-[15px] w-[15px] text-[#6d6d7e]" />
                  ) : (
                    <Volume2 className="h-[15px] w-[15px]" />
                  )}
                </button>
              </div>

              {/* Right 3-Layer Tracks Area */}
              <div className="relative flex flex-col justify-between overflow-hidden rounded-[18px] border border-white/[0.065] bg-[#141419] py-3.5">
                {/* Connector Lines SVG Overlay */}
                <svg
                  viewBox="0 0 1250 260"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                >
                  <path
                    d="M 180 50 C 180 68, 160 76, 160 94"
                    fill="none"
                    stroke="#8e84b8"
                    strokeWidth="1.4"
                  />
                  <circle cx="160" cy="96" r="3.5" fill="#141419" stroke="#8e84b8" strokeWidth="1.4" />

                  <path
                    d="M 555 40 C 605 40, 625 60, 625 88"
                    fill="none"
                    stroke="#a78bfa"
                    strokeWidth="1.6"
                  />
                  <circle cx="625" cy="90" r="4" fill="#141419" stroke="#a78bfa" strokeWidth="1.6" />

                  <path d="M 1020 50 L 1020 90" fill="none" stroke="#8e84b8" strokeWidth="1.4" />
                  <circle cx="1020" cy="92" r="3.5" fill="#141419" stroke="#8e84b8" strokeWidth="1.4" />

                  <line x1="488" y1="226" x2="704" y2="226" stroke="#8e84b8" strokeWidth="1.4" />
                  <circle cx="488" cy="226" r="3" fill="#141419" stroke="#8e84b8" strokeWidth="1.4" />
                  <circle cx="704" cy="226" r="3" fill="#141419" stroke="#8e84b8" strokeWidth="1.4" />
                </svg>

                {/* Layer 1: Story Outline Section Pills */}
                <div className="relative flex h-12 items-center">
                  {project.sections.slice(0, 3).map((sec, idx) => {
                    const layout = pillLayouts[idx] ?? { leftPct: 5 + idx * 32, widthPct: 24 };
                    const isSelected = project.selectedSectionIdx === idx;
                    return (
                      <div
                        key={sec.id}
                        draggable
                        onClick={() => handleSelectSection(idx)}
                        onDragStart={() => setDragSectionIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragSectionIdx !== null) {
                            handleSwapSections(dragSectionIdx, idx);
                            setDragSectionIdx(null);
                          }
                        }}
                        style={{
                          left: `${layout.leftPct}%`,
                          width: `${layout.widthPct}%`,
                        }}
                        className={`absolute flex h-11 cursor-grab items-center justify-between gap-2 overflow-hidden rounded-[12px] px-3 text-[13px] select-none transition-colors ${
                          isSelected
                            ? 'border-[1.5px] border-white bg-[#252236] text-white'
                            : project.isGenerated
                            ? 'border-[1.5px] border-white/[0.16] bg-[#1d1d24] text-[#e4e4ec]'
                            : 'border-[1.5px] border-dashed border-[#a78bfa]/42 bg-[#1d1d24] text-[#e4e4ec]'
                        }`}
                      >
                        <span className="truncate font-medium">{sec.title}</span>
                        <span className="shrink-0 text-[11px] text-[#b4b4c6] whitespace-nowrap">
                          {project.isGenerated ? sec.actualLabel : 'Suggested'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Layer 2: Video Clips Strip */}
                <div
                  className={`relative flex h-[86px] items-center justify-between px-4 transition-opacity ${
                    videoLayerVisible ? 'opacity-100' : 'opacity-25'
                  }`}
                >
                  {project.sections.slice(0, 3).map((sec, idx) => {
                    const isSelected = project.selectedSectionIdx === idx;
                    const primaryClip =
                      project.clips.find((c) => c.id === sec.clipId) ?? project.clips[0];
                    const secondaryClip =
                      sec.secondaryClipId
                        ? project.clips.find((c) => c.id === sec.secondaryClipId)
                        : project.clips[(idx + 1) % Math.max(1, project.clips.length)];

                    if (isSelected) {
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => handleSelectSection(idx)}
                          className="relative flex h-[78px] items-center gap-1 rounded-[14px] bg-white px-3.5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
                        >
                          <span className="absolute top-1/2 left-1.5 h-6 w-[3px] -translate-y-1/2 rounded-[2px] bg-[#111116]" />
                          {[0, 1, 2].map((frameIdx) => (
                            <MediaImage
                              key={frameIdx}
                              src={primaryClip?.img ?? ''}
                              alt={primaryClip?.shortName ?? 'Selected clip frame'}
                              className="h-[68px] w-[78px] xl:w-[104px] rounded-[6px] object-cover"
                              style={{
                                objectPosition:
                                  frameIdx === 1 ? '65% center' : frameIdx === 2 ? '35% center' : 'center',
                              }}
                            />
                          ))}
                          <span className="absolute top-1/2 right-1.5 h-6 w-[3px] -translate-y-1/2 rounded-[2px] bg-[#111116]" />
                        </button>
                      );
                    }

                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => handleSelectSection(idx)}
                        className="flex h-[70px] items-center gap-[3px] overflow-hidden rounded-[12px] border border-white/[0.14] bg-[#1c1c23] hover:border-white/30"
                      >
                        <MediaImage
                          src={primaryClip?.img ?? ''}
                          alt={primaryClip?.shortName ?? 'Clip'}
                          className="h-full w-[96px] xl:w-[128px] object-cover"
                        />
                        <MediaImage
                          src={secondaryClip?.img ?? primaryClip?.img ?? ''}
                          alt={secondaryClip?.shortName ?? 'Clip'}
                          className="h-full w-[96px] xl:w-[128px] object-cover"
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Layer 3: Audio Waveforms */}
                <div
                  className={`relative flex h-12 items-center transition-opacity ${
                    audioLayerMuted ? 'opacity-35' : 'opacity-100'
                  }`}
                >
                  <div
                    className="absolute flex h-11 items-center gap-2.5 overflow-hidden rounded-[12px] border border-white/[0.12] bg-[#1d1d24] px-3"
                    style={{ left: '5.5%', width: '33%' }}
                  >
                    <div className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] border border-white/[0.1] bg-white/[0.06] text-[#c9c9d4]">
                      <Mic className="h-[13px] w-[13px]" />
                    </div>
                    <svg viewBox="0 0 340 28" className="h-7 flex-1">
                      <path
                        d="M0 14 L8 14 L12 8 L16 20 L20 6 L24 22 L28 11 L32 17 L36 14 L44 10 L48 18 L52 5 L56 23 L60 9 L64 19 L68 14 L78 12 L82 16 L88 4 L92 24 L96 7 L100 21 L104 12 L110 16 L116 14 L124 9 L128 19 L132 14 L142 6 L146 22 L150 10 L154 18 L160 14 L170 11 L176 17 L182 5 L186 23 L190 8 L194 20 L200 14 L210 12 L216 16 L222 7 L226 21 L230 14 L240 9 L246 19 L252 14 L262 6 L268 22 L274 11 L280 17 L286 14 L296 10 L302 18 L308 14 L318 8 L324 20 L330 14 L340 14"
                        fill="none"
                        stroke="#9b7dc4"
                        strokeWidth="1.2"
                      />
                    </svg>
                  </div>

                  <div
                    className="absolute flex h-11 items-center gap-2.5 overflow-hidden rounded-[12px] border border-white/[0.12] bg-[#1d1d24] px-3"
                    style={{ left: '56%', width: '40%' }}
                  >
                    <div className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] border border-white/[0.1] bg-white/[0.06] text-[#c9c9d4]">
                      <Mic className="h-[13px] w-[13px]" />
                    </div>
                    <svg viewBox="0 0 430 28" className="h-7 flex-1">
                      <path
                        d="M0 14 L10 14 L14 7 L18 21 L22 10 L26 18 L32 14 L42 6 L46 22 L50 9 L54 19 L60 14 L70 11 L76 17 L82 5 L86 23 L92 14 L104 8 L110 20 L116 14 L126 6 L132 22 L138 10 L144 18 L152 14 L162 11 L168 17 L176 5 L182 23 L188 14 L198 9 L204 19 L212 14 L222 7 L228 21 L234 11 L240 17 L248 14 L260 6 L266 22 L272 10 L278 18 L286 14 L298 11 L304 17 L312 6 L318 22 L324 14 L336 9 L342 19 L350 14 L362 7 L368 21 L374 14 L388 10 L394 18 L402 14 L416 11 L422 17 L430 14"
                        fill="none"
                        stroke="#b87db8"
                        strokeWidth="1.2"
                      />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* RIGHT INSPECTOR COLUMN */}
        <aside className="flex min-h-0 flex-col gap-[10px] lg:col-start-3 lg:row-span-2 lg:row-start-1">
          {timelineCollapsed ? (
            /* EXPANDED CREATIVE DIRECTION DIALOG */
            <div className="flex flex-1 flex-col justify-between gap-3 overflow-hidden rounded-[18px] border border-white/[0.065] bg-gradient-to-b from-[#141419] via-[#1d1826] to-[#1c1f29] p-[18px]">
              <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#a78bfa]">Creative direction</span>
                  <span className="text-[#c4c4d4]">{project.title}</span>
                </div>

                <div className="text-[24px] leading-[1.25] font-normal tracking-[-0.02em] text-[#f5f5f8]">
                  How should this cut feel?
                </div>

                {/* AI Director Plan Bubble */}
                <div className="rounded-[13px] border border-[#a78bfa]/25 bg-[#a78bfa]/[0.08] px-3.5 py-3 text-[13px] leading-[1.5] text-[#e9e6f8]">
                  <div className="mb-1 text-[11.5px] font-medium text-[#c4b5fd]">
                    AI Director · Rough cut plan
                  </div>
                  Opening with{' '}
                  <strong className="font-medium text-white">{openClipName}</strong> (
                  {openSec?.rangeStr ?? '00:00–00:08'}) for a{' '}
                  {(project.selectedMoods[0] ?? 'calm').toLowerCase()} descent, peaking at{' '}
                  <strong className="font-medium text-white tabular-nums">
                    {formatMMSS(peakSec)}
                  </strong>{' '}
                  ({peakPct}%) in <strong className="font-medium text-white">{midClipName}</strong>,
                  and settling into{' '}
                  <strong className="font-medium text-white">{endClipName}</strong>.
                </div>

                {/* 3 Clickable Writing Prompts with subtitles */}
                <div className="mt-1 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      appendDirectionPrompt('Start with a quiet descent beneath the surface.')
                    }
                    className="flex w-full items-center gap-2.5 rounded-[12px] border border-white/[0.09] bg-white/[0.035] px-3 py-2.5 text-left transition-colors hover:border-[#a78bfa]/35 hover:bg-[#a78bfa]/[0.09]"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/[0.1] bg-white/[0.05] text-[#d6d6e2]">
                      <Plus className="h-[15px] w-[15px]" />
                    </div>
                    <div>
                      <div className="text-[13.5px] text-[#f0f0f6]">Set the opening mood</div>
                      <div className="text-[11.5px] text-[#a2a2b4]">
                        Anchor the first {openSec?.durationSec ?? 8} seconds
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      appendDirectionPrompt('Let the first jellyfish bring a moment of wonder.')
                    }
                    className="flex w-full items-center gap-2.5 rounded-[12px] border border-white/[0.09] bg-white/[0.035] px-3 py-2.5 text-left transition-colors hover:border-[#a78bfa]/35 hover:bg-[#a78bfa]/[0.09]"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/[0.1] bg-white/[0.05] text-[#d6d6e2]">
                      <Zap className="h-[15px] w-[15px]" />
                    </div>
                    <div>
                      <div className="text-[13.5px] text-[#f0f0f6]">Describe a turning point</div>
                      <div className="text-[11.5px] text-[#a2a2b4]">
                        Tie intensity to a visual cue
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => appendDirectionPrompt('Then settle into a calm ending.')}
                    className="flex w-full items-center gap-2.5 rounded-[12px] border border-white/[0.09] bg-white/[0.035] px-3 py-2.5 text-left transition-colors hover:border-[#a78bfa]/35 hover:bg-[#a78bfa]/[0.09]"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/[0.1] bg-white/[0.05] text-[#d6d6e2]">
                      <Minus className="h-[15px] w-[15px]" />
                    </div>
                    <div>
                      <div className="text-[13.5px] text-[#f0f0f6]">Shape the ending</div>
                      <div className="text-[11.5px] text-[#a2a2b4]">
                        Control how the cut resolves
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-2.5 border-t border-white/[0.08] pt-3">
                <textarea
                  aria-label="Creative direction notes"
                  value={project.directionNotes}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({ ...prev, directionNotes: e.target.value }), false)
                  }
                  className="min-h-[108px] w-full resize-none rounded-[12px] border border-white/[0.14] bg-white/[0.04] px-3 py-2.5 text-[13px] leading-[1.45] text-[#f2f2f8]"
                />
                <button
                  type="button"
                  onClick={handleGenerateClick}
                  className="h-[42px] w-full rounded-[11px] border border-[#c4b5fd]/35 bg-[#6d28d9] text-[14px] font-medium text-white transition-colors hover:bg-[#5b21b6]"
                >
                  {cutUpdatedFlash ? 'Rough cut updated' : 'Generate rough cut'}
                </button>
              </div>
            </div>
          ) : (
            /* STANDARD 3-CARD INSPECTOR */
            <>
              {/* Card 1: Mood presets */}
              <div className="flex shrink-0 flex-col gap-3 rounded-[18px] border border-white/[0.065] bg-[#141419] p-[18px]">
                <div className="flex items-baseline justify-between">
                  <span className="text-[20px] font-normal text-[#f4f4f8]">Mood presets</span>
                  <span className="text-[12px] text-[#9e9eae]">Overall tone</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {MOOD_OPTIONS.map((mood) => {
                    const active = project.selectedMoods.includes(mood);
                    return (
                      <button
                        key={mood}
                        type="button"
                        onClick={() => toggleMood(mood)}
                        className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border text-[13px] transition-colors ${
                          active
                            ? 'border-[#a78bfa] bg-[#2b2246] text-white'
                            : 'border-white/[0.1] bg-[#1a1a22] text-[#c8c8d6] hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {active && (
                          <Check className="h-[13px] w-[13px] text-[#c4b5fd]" strokeWidth={2.5} />
                        )}
                        <span>{mood}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Card 2: Emotional arc */}
              <EmotionalArcEditor
                arc={project.arc}
                targetDuration={totalDur}
                variant="compact"
                onChange={(nextArc) =>
                  onUpdateProject((prev) => ({ ...prev, arc: nextArc }), false)
                }
              />

              {/* Card 3: Creative direction */}
              <div className="flex min-h-0 flex-1 flex-col justify-between gap-2.5 overflow-y-auto rounded-[18px] border border-white/[0.065] bg-gradient-to-b from-[#141419] via-[#1d1826] to-[#1c1f29] p-[18px]">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#a78bfa]">Creative direction</span>
                  <span className="text-[#9e9eae]">{project.title}</span>
                </div>

                <div className="text-[21px] leading-[1.25] font-normal tracking-[-0.02em] text-[#f5f5f8]">
                  How should this cut feel?
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      appendDirectionPrompt('Start with a quiet descent beneath the surface.')
                    }
                    className="flex w-full items-center gap-2.5 rounded-[12px] border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-left transition-colors hover:border-[#a78bfa]/35 hover:bg-[#a78bfa]/[0.09]"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-white/[0.1] bg-white/[0.05] text-[#d6d6e2]">
                      <Plus className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-[13px] text-[#f0f0f6]">Set the opening mood</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      appendDirectionPrompt('Let the first jellyfish bring a moment of wonder.')
                    }
                    className="flex w-full items-center gap-2.5 rounded-[12px] border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-left transition-colors hover:border-[#a78bfa]/35 hover:bg-[#a78bfa]/[0.09]"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-white/[0.1] bg-white/[0.05] text-[#d6d6e2]">
                      <Zap className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-[13px] text-[#f0f0f6]">Describe a turning point</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => appendDirectionPrompt('Then settle into a calm ending.')}
                    className="flex w-full items-center gap-2.5 rounded-[12px] border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-left transition-colors hover:border-[#a78bfa]/35 hover:bg-[#a78bfa]/[0.09]"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-white/[0.1] bg-white/[0.05] text-[#d6d6e2]">
                      <Minus className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-[13px] text-[#f0f0f6]">Shape the ending</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2.5">
                  <textarea
                    aria-label="Creative direction notes"
                    value={project.directionNotes}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({ ...prev, directionNotes: e.target.value }), false)
                    }
                    className="min-h-[82px] w-full resize-none rounded-[12px] border border-white/[0.14] bg-white/[0.04] px-3 py-2 text-[13px] leading-[1.45] text-[#f2f2f8]"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateClick}
                    className="h-[42px] w-full rounded-[11px] border border-[#c4b5fd]/35 bg-[#6d28d9] text-[14px] font-medium text-white transition-colors hover:bg-[#5b21b6]"
                  >
                    {cutUpdatedFlash
                      ? 'Rough cut updated'
                      : project.isGenerated
                      ? 'Regenerate rough cut'
                      : 'Generate rough cut'}
                  </button>
                </div>
              </div>
            </>
          )}
        </aside>
      </div>

      {showExportModal && (
        <ExportModal project={project} onClose={() => setShowExportModal(false)} />
      )}
    </div>
  );
}
