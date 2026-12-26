// =============================================================================
// server-requests.ts - every request the GUI sends to the ABA API.
// The screens never call fetch() themselves; they call `api.something()` from
// here. All requests go to /api/..., which Vite forwards to the API on port
// 3000. The session cookie is sent automatically (credentials: 'include').
// =============================================================================

// ----- Shapes of the data the API sends back -----

/** The logged-in user. */
export interface User {
  id: string
  username: string
}

/** One project (GET /api/projects). slug/liveUrl are set once it is published. */
export interface Project {
  id: string
  name: string
  folder: string
  slug: string | null
  liveUrl: string | null
  publishedAt: string | null
  createdAt: string
}

/** A saved version of a project (GET /api/projects/:id/versions). */
export interface Version {
  id: string
  number: number
  kind: string
  summary: string
  commitSha: string
  createdAt: string
}

/** An image in the project's images/ folder (GET /api/projects/:id/images). */
export interface ProjectImage {
  file: string
  caption: string
  /** Fetched by the AI builder from the free photo search (not uploaded by the user). */
  stock: boolean
  size: number
}

/** What a visitor sent through a contact form of the preview. */
export interface SiteMessage {
  id: string
  name: string
  contact: string
  message: string
  fields: Record<string, string>
  createdAt: string
}

/** One generated file for the Code panel (GET /api/projects/:id/code/files). */
export interface CodeFile {
  name: string
  content: string
}

// ----- Addresses -----

/** The preview server: a different origin from this GUI, so generated code cannot reach the session. */
export const PREVIEW_ORIGIN: string =
  (import.meta.env.VITE_PREVIEW_ORIGIN as string | undefined) ?? 'http://localhost:4000'

/** Where published apps appear (the management droplet). */
export const PUBLISH_BASE: string =
  (import.meta.env.VITE_PUBLISH_BASE as string | undefined) ?? 'http://157.230.117.76'

// ----- Build progress -----

/** Where a run (a job given to the AI builder) is up to. */
export type RunStatus =
  | 'queued'
  | 'running'
  | 'awaiting_approval' // the plan is ready and waits for the user (FR17)
  | 'completed'
  | 'failed'
  | 'timeout'
  | 'rejected'

/** A plan from the AI builder that waits for the user's answer (FR17). */
export interface PendingPlan {
  runId: string
  prompt: string
  plan: string
}

/** One step of a run, as streamed by GET /api/runs/:id/events. */
export interface RunEvent {
  type: string
  text?: string
  tool?: string
  status?: RunStatus
  version?: Version
  at: number
}

// ----- Sending a request and handling errors -----

/** Thrown for any non-2xx answer; `message` is safe to show the user. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Sends one request to /api<path> and returns the JSON answer, or throws ApiError. */
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })
  if (res.status === 204) return undefined as T
  const body: unknown = await res.json().catch(() => ({}))
  if (!res.ok) {
    const raw = (body as { message?: string | string[] }).message
    const message = Array.isArray(raw) ? raw.join('. ') : raw
    throw new ApiError(res.status, friendly(res.status, message))
  }
  return body as T
}

/** Turns an error status into a sentence for the user. */
function friendly(status: number, message?: string): string {
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.'
  if (status >= 500) return 'Something went wrong on our side. Please try again.'
  return message ?? 'Something went wrong. Please try again.'
}

/** A POST request with a JSON body. */
const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

// ----- Every API call, grouped by screen -----

export const api = {
  // Login and register
  me: () => call<User>('/auth/me'),
  register: (username: string, password: string) =>
    call<User>('/auth/register', json({ username, password })),
  login: (username: string, password: string) =>
    call<User>('/auth/login', json({ username, password })),
  logout: () => call<void>('/auth/logout', { method: 'POST' }),

  // Projects (dashboard)
  projects: () => call<Project[]>('/projects'),
  project: (id: string) => call<Project>(`/projects/${id}`),
  createProject: (name: string) => call<Project>('/projects', json({ name })),
  renameProject: (id: string, name: string) =>
    call<Project>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  deleteProject: (id: string) => call<void>(`/projects/${id}`, { method: 'DELETE' }),
  versions: (projectId: string) => call<Version[]>(`/projects/${projectId}/versions`),
  // Images panel
  images: (projectId: string) => call<ProjectImage[]>(`/projects/${projectId}/images`),
  uploadImage: (projectId: string, file: File) =>
    call<ProjectImage>(`/projects/${projectId}/images?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': 'application/octet-stream' },
    }),
  captionImage: (projectId: string, file: string, caption: string) =>
    call<ProjectImage>(`/projects/${projectId}/images/${file}`, { method: 'PATCH', body: JSON.stringify({ caption }) }),
  deleteImage: (projectId: string, file: string) =>
    call<void>(`/projects/${projectId}/images/${file}`, { method: 'DELETE' }),
  // Messages panel
  messages: (projectId: string) => call<SiteMessage[]>(`/projects/${projectId}/messages`),
  deleteMessage: (projectId: string, messageId: string) =>
    call<void>(`/projects/${projectId}/messages/${messageId}`, { method: 'DELETE' }),
  // Publish panel
  publish: (projectId: string, slug: string) =>
    call<{ runId: string }>(`/projects/${projectId}/publish`, json({ slug })),
  rollback: (projectId: string) => call<{ runId: string }>(`/projects/${projectId}/rollback`, { method: 'POST' }),
  // Code panel
  codeFiles: (projectId: string) => call<CodeFile[]>(`/projects/${projectId}/code/files`),
  /** Not a request: the address of the .zip, used as a download link. */
  downloadUrl: (projectId: string) => `/api/projects/${projectId}/code/download`,
  // History panel
  restoreVersion: (projectId: string, versionId: string) =>
    call<Version>(`/projects/${projectId}/versions/${versionId}/restore`, { method: 'POST' }),
  // Editing in the preview
  editElement: (projectId: string, id: string, prompt: string) =>
    call<{ runId: string }>(`/projects/${projectId}/edits/element`, json({ id, prompt })),
  moveElement: (projectId: string, id: string, parentId: string | null, beforeId: string | null) =>
    call<Version>(`/projects/${projectId}/edits/move`, json({ id, parentId, beforeId })),
  offsetElement: (projectId: string, id: string, dx: number, dy: number) =>
    call<Version>(`/projects/${projectId}/edits/offset`, json({ id, dx, dy })),
  // Building
  startRun: (projectId: string, prompt: string) =>
    call<{ runId: string }>(`/projects/${projectId}/runs`, json({ prompt })),
  // Plan panel (FR17)
  pendingPlan: (projectId: string) => call<{ pending: PendingPlan | null }>(`/projects/${projectId}/plan`),
  approvePlan: (runId: string) => call<{ runId: string }>(`/runs/${runId}/approve`, { method: 'POST' }),
  revisePlan: (runId: string, changes: string) => call<{ runId: string }>(`/runs/${runId}/revise`, json({ changes })),
  rejectPlan: (runId: string) => call<{ status: RunStatus }>(`/runs/${runId}/reject`, { method: 'POST' }),

  /** Follows a run live. Returns a function that stops listening. */
  followRun(runId: string, onEvent: (e: RunEvent) => void, onEnd: () => void): () => void {
    const source = new EventSource(`/api/runs/${runId}/events`, { withCredentials: true })
    source.onmessage = (m) => onEvent(JSON.parse(m.data as string) as RunEvent)
    source.onerror = () => {
      // The server closes the stream when the run is over.
      source.close()
      onEnd()
    }
    return () => source.close()
  },
}
