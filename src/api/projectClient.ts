import type { ProjectState } from '../types';

const DEFAULT_PROJECT_ID = 'tidal-bloom';

function resolveApiBase(): string | null {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    return '';
  }
  return null;
}

export async function fetchProjectDraft(
  projectId = DEFAULT_PROJECT_ID
): Promise<ProjectState | null> {
  const apiBase = resolveApiBase();
  if (apiBase === null) {
    return null;
  }

  try {
    const response = await fetch(`${apiBase}/api/projects/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as { found?: boolean; project?: ProjectState | null };
    if (payload.found && payload.project && Array.isArray(payload.project.clips)) {
      return payload.project;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveProjectDraftToServer(
  project: ProjectState,
  projectId = DEFAULT_PROJECT_ID
): Promise<boolean> {
  const apiBase = resolveApiBase();
  if (apiBase === null) {
    return false;
  }

  const serializable: ProjectState = {
    ...project,
    clips: project.clips.map((c) => ({ ...c, videoUrl: undefined })),
  };

  try {
    const response = await fetch(`${apiBase}/api/projects/${encodeURIComponent(projectId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(serializable),
    });
    return response.ok;
  } catch {
    return false;
  }
}
