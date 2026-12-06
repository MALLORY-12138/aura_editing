import { useEffect, useState } from 'react';
import { CheckCircle2, Download, X } from 'lucide-react';
import type { ProjectState } from '../types';
import { formatMMSS } from '../data/initialProject';

interface ExportModalProps {
  project: ProjectState;
  onClose: () => void;
}

export function ExportModal({ project, onClose }: ExportModalProps) {
  const [resolution, setResolution] = useState<'1080p' | '4k' | '720p'>('1080p');
  const [format, setFormat] = useState<'mp4' | 'prores' | 'edl'>('mp4');
  const [includeAudio, setIncludeAudio] = useState(project.keepSourceAudio);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exported, setExported] = useState(false);

  useEffect(() => {
    if (exportProgress === null || exported) return;
    if (exportProgress >= 100) {
      setExported(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setExportProgress((p) => (p === null ? null : Math.min(100, p + 25)));
    }, 280);
    return () => window.clearTimeout(timer);
  }, [exportProgress, exported]);

  const activeClips = project.clips.filter((c) => c.checked);

  const handleDownloadManifest = () => {
    const payload = {
      project: project.title,
      version: `v${project.roughCutVersion}`,
      aspectRatio: project.aspectRatio,
      targetDurationSec: project.targetDuration,
      pacing: project.pacing,
      resolution,
      format,
      includeAudio,
      moods: project.selectedMoods,
      directionNotes: project.directionNotes,
      emotionalArc: project.arc,
      sections: project.sections.map((s) => ({
        title: s.title,
        range: s.rangeStr,
        durationSec: s.durationSec,
        clipId: s.clipId,
        sub: s.sub,
      })),
      clips: activeClips.map((c) => ({
        id: c.id,
        name: c.name,
        duration: c.durationStr,
        detectedMood: c.detectedMood,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/\s+/g, '_')}_cut_v${project.roughCutVersion}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStartExport = () => {
    if (format === 'edl') {
      handleDownloadManifest();
      setExportProgress(100);
      setExported(true);
      return;
    }
    setExported(false);
    setExportProgress(15);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-[460px] rounded-[18px] border border-white/[0.1] bg-[#141419] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="export-modal-title" className="text-[18px] font-medium text-white">
              Export {project.title}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#a2a2b2] tabular-nums">
              {project.aspectRatio} · {formatMMSS(project.targetDuration)} · {activeClips.length}{' '}
              clips
            </p>
          </div>
          <button
            type="button"
            aria-label="Close export modal"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/[0.1] text-[#b4b4c4] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-4">
          <div>
            <div className="mb-2 text-[13px] font-medium text-[#c8c8d6]">Resolution</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#0e0e13] p-1">
              {(
                [
                  { id: '720p', label: '720p Web' },
                  { id: '1080p', label: '1080p HD' },
                  { id: '4k', label: '4K UHD' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setResolution(r.id)}
                  className={`rounded-[7px] py-2 text-[12.5px] font-medium transition-colors ${
                    resolution === r.id
                      ? 'border border-[#a78bfa]/45 bg-[#2b2448] text-white'
                      : 'text-[#a4a4b4] hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-[13px] font-medium text-[#c8c8d6]">Format</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#0e0e13] p-1">
              {(
                [
                  { id: 'mp4', label: 'MP4 H.264' },
                  { id: 'prores', label: 'ProRes 422' },
                  { id: 'edl', label: 'EDL JSON' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFormat(f.id)}
                  className={`rounded-[7px] py-2 text-[12.5px] font-medium transition-colors ${
                    format === f.id
                      ? 'border border-[#a78bfa]/45 bg-[#2b2448] text-white'
                      : 'text-[#a4a4b4] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[10px] border border-white/[0.08] bg-[#101015] px-3.5 py-2.5">
            <span className="text-[13.5px] text-[#e8e8f2]">Include source audio mix</span>
            <button
              type="button"
              role="switch"
              aria-checked={includeAudio}
              onClick={() => setIncludeAudio((a) => !a)}
              className={`relative h-6 w-[42px] rounded-full transition-colors ${
                includeAudio ? 'bg-[#6d28d9]' : 'bg-[#2c2c38]'
              }`}
            >
              <span
                className={`absolute top-[3px] left-[3px] h-[18px] w-[18px] rounded-full bg-white transition-transform ${
                  includeAudio ? 'translate-x-[18px]' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {exportProgress !== null && (
            <div className="rounded-[12px] border border-[#a78bfa]/30 bg-[#1a1826] p-3.5">
              <div className="flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-2 text-white">
                  {exported && <CheckCircle2 className="h-4 w-4 text-[#a78bfa]" />}
                  {exported ? 'Export ready' : 'Rendering sequence…'}
                </span>
                <span className="mono text-[12px] text-[#c4b5fd]">{exportProgress}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8b5cf6] to-[#c4b5fd] transition-all duration-200"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
              {exported && (
                <button
                  type="button"
                  onClick={handleDownloadManifest}
                  className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#c4b5fd] hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download cut manifest (.json)</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[11px] border border-white/[0.11] bg-white/[0.04] px-4 text-[14px] text-[#e4e4ec] hover:bg-white/[0.08]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleStartExport}
            className="h-10 rounded-[11px] border border-[#c4b5fd]/35 bg-[#6d28d9] px-5 text-[14px] font-medium text-white hover:bg-[#5b21b6]"
          >
            {format === 'edl' ? 'Download EDL' : exported ? 'Re-export' : 'Start export'}
          </button>
        </div>
      </div>
    </div>
  );
}
