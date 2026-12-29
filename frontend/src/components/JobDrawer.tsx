import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  X,
} from 'lucide-react'
import { formatRelativeDate } from '../lib/api'
import { sourceLabel, TRACKING_META } from '../lib/constants'
import type { JobItem, TrackingStatus } from '../lib/types'

interface JobDrawerProps {
  job: JobItem | null
  onClose: () => void
  onToggleSave: (job: JobItem) => void
  onTrack: (job: JobItem, status: TrackingStatus) => void
  onRematch: (jobId: string) => Promise<void>
}

export function JobDrawer({ job, onClose, onToggleSave, onTrack, onRematch }: JobDrawerProps) {
  const [rematching, setRematching] = useState(false)
  const navigate = useNavigate()

  if (!job) return null

  const handleRematch = async () => {
    setRematching(true)
    try {
      await onRematch(job.id)
    } finally {
      setRematching(false)
    }
  }

  const breakdownEntries = Object.entries(job.breakdown || {})

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-[#241712]/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#DECFC2] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DECFC2] px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums rounded-md border border-[#E5B8B8] bg-[#F9EBEB] px-2.5 py-0.5 text-xs font-semibold text-[#9E2A2B]">
                {job.match_score}% &middot; {job.recommendation}
              </span>
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#8A6F62]">
                {job.match_source === 'ai' ? 'Gemini AI Analysis' : 'Local Weighted Score'}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-[#241712]">{job.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#5C453B]">
              <span className="font-medium">{job.company}</span>
              <span className="inline-flex items-center gap-1 text-xs text-[#8A6F62]">
                <MapPin className="h-3.5 w-3.5" />
                {job.location || 'Not listed'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[#8A6F62]">
                <Clock className="h-3.5 w-3.5" />
                {job.posted_at ? `Posted ${formatRelativeDate(job.posted_at)}` : 'Posting date N/A'}
                {' · '}Discovered {formatRelativeDate(job.discovered_at)}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-[#8A6F62] hover:bg-[#EFE6DC] hover:text-[#241712]"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Quick facts */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Work mode', value: job.work_mode === 'unknown' ? 'Not stated' : job.work_mode },
              { label: 'Type', value: job.employment_type === 'unknown' ? 'Not stated' : job.employment_type },
              { label: 'Experience', value: job.experience_text || 'Not stated' },
              { label: 'Salary', value: job.salary_text || 'Not disclosed' },
            ].map((f) => (
              <div key={f.label} className="rounded-md border border-[#DECFC2] bg-[#F6F1EC] p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A6F62]">
                  {f.label}
                </div>
                <div className="mt-1 text-xs font-semibold capitalize text-[#241712]">{f.value}</div>
              </div>
            ))}
          </div>

          {/* Why it matches */}
          <section className="rounded-lg border border-[#E5B8B8] bg-[#F9EBEB]/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#9E2A2B]">Why this job matches you</h3>
              <button
                type="button"
                onClick={handleRematch}
                disabled={rematching}
                className="inline-flex items-center gap-1 rounded border border-[#E5B8B8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#9E2A2B] hover:bg-[#F9EBEB] disabled:opacity-60"
              >
                {rematching ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                Recalculate AI Match
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#241712]">
              {job.why_matches || 'No detailed explanation available yet.'}
            </p>

            {/* Skills */}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#9E2A2B]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Matching Skills
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {job.matched_skills.length > 0 ? (
                    job.matched_skills.map((s) => (
                      <span key={s} className="rounded bg-white px-2 py-0.5 text-xs font-medium text-[#9E2A2B] border border-[#E5B8B8]">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#8A6F62]">None explicitly matched</span>
                  )}
                </div>
              </div>
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#5C453B]">
                  Missing Skills
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {job.missing_skills.length > 0 ? (
                    job.missing_skills.map((s) => (
                      <span key={s} className="rounded bg-white px-2 py-0.5 text-xs font-medium text-[#5C453B] border border-[#DECFC2]">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#8A6F62]">No major gaps flagged</span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Concerns */}
          {job.concerns.length > 0 && (
            <section className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                Potential Concerns
              </div>
              <ul className="list-disc space-y-1 pl-4 text-xs text-amber-900">
                {job.concerns.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Weighted Breakdown */}
          {breakdownEntries.length > 0 && (
            <section>
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[#8A6F62]">
                Compatibility Breakdown
              </h3>
              <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {breakdownEntries.map(([k, val]) => (
                  <div key={k}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="capitalize text-[#5C453B]">{k.replace('_', ' ')}</span>
                      <span className="tabular-nums font-semibold text-[#241712]">{val}/100</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EADFD4]">
                      <div
                        className="h-full rounded-full bg-[#9E2A2B]"
                        style={{ width: `${Math.max(0, Math.min(100, Number(val)))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Source links (all verified platforms if deduplicated) */}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#8A6F62]">
              Verified Source Links
            </h3>
            <div className="flex flex-wrap gap-2">
              {(job.sources?.length ? job.sources : [{ platform: job.primary_source, url: job.original_url }]).map(
                (src, idx) => (
                  <a
                    key={`${src.platform}-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DECFC2] bg-[#F6F1EC] px-3 py-1.5 text-xs font-medium text-[#241712] hover:border-[#9E2A2B] hover:text-[#9E2A2B]"
                  >
                    Open on {sourceLabel(src.platform)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )
              )}
            </div>
          </section>

          {/* Description */}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#8A6F62]">
              Job Description
            </h3>
            <div className="whitespace-pre-line rounded-md border border-[#DECFC2] bg-[#F6F1EC] p-4 text-sm leading-relaxed text-[#5C453B]">
              {job.description ||
                'Full description was not returned by the source platform. Use the original link above to view complete requirements.'}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DECFC2] bg-[#F6F1EC] px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleSave(job)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-xs font-medium text-[#241712] hover:bg-[#EFE6DC]"
            >
              <Bookmark className={`h-3.5 w-3.5 ${job.is_saved ? 'fill-[#9E2A2B] text-[#9E2A2B]' : ''}`} />
              {job.is_saved ? 'Saved' : 'Save Job'}
            </button>
            <select
              value={job.tracking_status || ''}
              onChange={(e) => {
                if (e.target.value) onTrack(job, e.target.value as TrackingStatus)
              }}
              className="rounded-md border border-[#DECFC2] bg-white px-2.5 py-2 text-xs font-medium text-[#241712] outline-none focus:border-[#9E2A2B]"
            >
              <option value="">Track status...</option>
              {(Object.keys(TRACKING_META) as TrackingStatus[]).map((st) => (
                <option key={st} value={st}>
                  {TRACKING_META[st].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                onClose()
                navigate(`/assistant?job=${job.id}`)
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-xs font-medium text-[#5C453B] hover:text-[#9E2A2B]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Ask AI
            </button>
          </div>
          <a
            href={job.original_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E1F20]"
          >
            View on {sourceLabel(job.primary_source)}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </aside>
    </div>
  )
}
