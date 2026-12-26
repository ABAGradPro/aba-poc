// =============================================================================
// CodePanel.tsx - the Code panel (FR5): shows the code ABA generated, one tab
// per file, and a button to download the current version as a .zip.
// It reloads the files whenever a new version is saved.
// =============================================================================
import { useEffect, useId, useState } from 'react'
import { api, ApiError, type CodeFile } from './server-requests'

export function CodePanel({ projectId, versionSha }: { projectId: string; versionSha: string | null }) {
  const [files, setFiles] = useState<CodeFile[]>([])
  const [open, setOpen] = useState('index.html')
  const [error, setError] = useState('')
  const id = useId()

  // ----- Load the files for the current version -----
  useEffect(() => {
    if (!versionSha) return
    api
      .codeFiles(projectId)
      .then((list) => {
        setFiles(list)
        setError('')
      })
      .catch((err: unknown) => setError(err instanceof ApiError ? err.message : 'Could not reach the server.'))
  }, [projectId, versionSha])

  const shown = files.find((f) => f.name === open) ?? files[0]

  // ----- The panel -----
  return (
    <section aria-labelledby={`${id}-code`} className="panel stack-16">
      <div className="history-head">
        <h2 id={`${id}-code`} className="eyebrow">
          Code
        </h2>
        {versionSha && (
          // A normal link: the browser sends the session cookie and saves the .zip.
          <a className="btn-ghost compact" href={api.downloadUrl(projectId)} download>
            Download .zip
          </a>
        )}
      </div>
      {!versionSha ? (
        <p className="muted">No code yet. Build your app first.</p>
      ) : (
        <>
          <div className="code-tabs" role="tablist" aria-label="Files">
            {files.map((f) => (
              <button
                key={f.name}
                type="button"
                role="tab"
                aria-selected={shown?.name === f.name}
                className={`code-tab${shown?.name === f.name ? ' on' : ''}`}
                onClick={() => setOpen(f.name)}
              >
                {f.name}
              </button>
            ))}
          </div>
          {shown && (
            <pre className="code-view" tabIndex={0} aria-label={`Contents of ${shown.name}`}>
              <code>{shown.content || '(empty file)'}</code>
            </pre>
          )}
        </>
      )}
      <p className="error" role="alert">
        {error}
      </p>
    </section>
  )
}
