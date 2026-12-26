// =============================================================================
// PlanPanel.tsx - the plan the AI builder proposes before it builds (FR17).
// The user reads it and chooses: approve and build, ask for changes (the AI
// writes a new plan), or reject it (nothing is built).
// =============================================================================
import { useId, useState, type FormEvent } from 'react'
import { ArrowRight } from './icons'

interface Props {
  plan: string
  /** True while a request is being sent or another job is running. */
  disabled: boolean
  onApprove: () => void
  onRevise: (changes: string) => void
  onReject: () => void
}

export function PlanPanel({ plan, disabled, onApprove, onRevise, onReject }: Props) {
  const [changes, setChanges] = useState('')
  const id = useId()

  /** "Ask for changes" pressed: send the user's words, then clear the box. */
  function revise(e: FormEvent) {
    e.preventDefault()
    if (!changes.trim()) return
    onRevise(changes.trim())
    setChanges('')
  }

  return (
    <section aria-labelledby={`${id}-plan`} className="panel stack-16 plan-panel">
      <div className="stack-4">
        <h2 id={`${id}-plan`} className="eyebrow">
          Plan
        </h2>
        <p className="muted">This is what the AI builder will make. Nothing is built until you approve it.</p>
      </div>
      <p className="plan-text">{plan}</p>
      <div className="row-8">
        <button type="button" className="btn-primary compact" disabled={disabled} onClick={onApprove}>
          Approve and build
          <ArrowRight size={16} />
        </button>
        <button type="button" className="btn-ghost compact" disabled={disabled} onClick={onReject}>
          Reject
        </button>
      </div>
      <form className="stack-8" onSubmit={revise}>
        <label htmlFor={`${id}-changes`}>Want something different?</label>
        <textarea
          id={`${id}-changes`}
          className="input textarea"
          rows={2}
          maxLength={2000}
          placeholder="Only one page, and use dark green instead of brown"
          value={changes}
          onChange={(e) => setChanges(e.target.value)}
        />
        <div>
          <button type="submit" className="btn-ghost compact" disabled={disabled || !changes.trim()}>
            Ask for changes
          </button>
        </div>
      </form>
    </section>
  )
}
