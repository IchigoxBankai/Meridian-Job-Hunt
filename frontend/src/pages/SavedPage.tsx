import { useEffect, useState } from 'react'
import { Bookmark, Check, ExternalLink, Loader2, Trash2 } from 'lucide-react'
import { JobDrawer } from '../components/JobDrawer'
import { apiFetch, formatRelativeDate } from '../lib/api'
import { sourceLabel } from '../lib/constants'
import type { JobItem, TrackingStatus } from '../lib/types'

export function SavedPage() {
  const [jobs, setJobs] = useState<JobItem[]>([])
  const [filter, setFilter] = useState<'all' | 'unviewed' | 'applied'>('all')
  const [loading, setLoading] = useState(true)
  const [selectedJob, setSelectedJob] = useState<JobItem | null>(null)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

  const load = async () => {
    try {
      const res = await apiFetch<{ jobs: JobItem[] }>('/api/saved')
      setJobs(res.jobs)
      const drafts: Record<string, string> = {}
      res.jobs.forEach((j) => {
        drafts[j.id] = j.saved_notes || ''
      })
      setNoteDrafts(drafts)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const remove = async (jobId: string) => {
    await apiFetch(`/api/saved/${jobId}`, { method: 'DELETE' })
    setJobs((prev) => prev.filter((j) => j.id !== jobId))
    if (selectedJob?.id === jobId) setSelectedJob(null)
  }

  const updateSaved = async (jobId: string, body: { notes?: string; viewed?: boolean; applied_externally?: boolean }) => {
    const res = await apiFetch<{ job: JobItem }>(`/api/saved/${jobId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
    setJobs((prev) => prev.map((j) => (j.id === jobId ? res.job : j)))
  }

  const handleTrack = async (job: JobItem, status: TrackingStatus) => {
    const res = await apiFetch<{ job: JobItem }>(`/api/tracker/${job.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    })
    setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)))
    setSelectedJob(res.job)
  }

  const visible = jobs.filter((j) => {
    if (filter === 'unviewed') return !j.is_viewed
    if (filter === 'applied') return j.applied_externally || j.tracking_status === 'applied'
    return true
  })

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">Saved Jobs</h1>
          <p className="mt-1 text-sm text-[#5C453B]">Keep notes and track opportunities you plan to apply to externally.</p>
        </div>
        <div className="flex rounded-md border border-[#DECFC2] bg-white p-0.5 text-xs font-medium">
          {[
            { id: 'all', label: `All (${jobs.length})` },
            { id: 'unviewed', label: 'Unviewed' },
            { id: 'applied', label: 'Applied Externally' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id as typeof filter)}
              className={`rounded px-3 py-1.5 transition ${
                filter === t.id ? 'bg-[#F9EBEB] text-[#9E2A2B]' : 'text-[#5C453B]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CFC0B1] bg-white p-14 text-center">
          <Bookmark className="mx-auto h-6 w-6 text-[#8A6F62]" />
          <p className="mt-3 text-sm font-medium text-[#241712]">No saved jobs in this view</p>
          <p className="mt-1 text-xs text-[#8A6F62]">Bookmark promising roles from Discover Jobs to keep them here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((job) => (
            <div key={job.id} className="rounded-lg border border-[#DECFC2] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <button
                    onClick={() => setSelectedJob(job)}
                    className="text-left text-[15px] font-semibold text-[#241712] hover:text-[#9E2A2B]"
                  >
                    {job.title}
                  </button>
                  <p className="mt-0.5 text-xs text-[#5C453B]">
                    {job.company} &middot; {job.location} &middot; {sourceLabel(job.primary_source)} &middot; Saved{' '}
                    {formatRelativeDate(job.saved_at)}
                  </p>
                </div>
                <span className="tabular-nums rounded border border-[#E5B8B8] bg-[#F9EBEB] px-2.5 py-0.5 text-xs font-semibold text-[#9E2A2B]">
                  {job.match_score}% match
                </span>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  value={noteDrafts[job.id] ?? ''}
                  onChange={(e) => setNoteDrafts({ ...noteDrafts, [job.id]: e.target.value })}
                  placeholder="Add a personal note (e.g. ask referral, update portfolio project)..."
                  className="flex-1 rounded-md border border-[#DECFC2] px-3 py-1.5 text-xs outline-none focus:border-[#9E2A2B]"
                />
                <button
                  onClick={() => void updateSaved(job.id, { notes: noteDrafts[job.id] ?? '' })}
                  className="rounded-md border border-[#DECFC2] bg-[#F6F1EC] px-3 py-1.5 text-xs font-medium text-[#241712] hover:bg-[#EFE6DC]"
                >
                  Save Note
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EADFD4] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => void updateSaved(job.id, { applied_externally: !job.applied_externally })}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                      job.applied_externally
                        ? 'border-[#E5B8B8] bg-[#F9EBEB] text-[#9E2A2B]'
                        : 'border-[#DECFC2] text-[#5C453B] hover:bg-[#EFE6DC]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {job.applied_externally ? 'Applied externally' : 'Mark applied externally'}
                  </button>
                  <button
                    onClick={() => void remove(job.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
                <a
                  href={job.original_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-[#9E2A2B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#7E1F20]"
                >
                  View Job <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      <JobDrawer
        job={selectedJob}
        onClose={() => setSelectedJob(null)}
        onToggleSave={(j) => void remove(j.id)}
        onTrack={(j, st) => void handleTrack(j, st)}
        onRematch={async (id) => {
          const res = await apiFetch<{ job: JobItem }>(`/api/jobs/${id}/rematch`, { method: 'POST' })
          setSelectedJob(res.job)
          await load()
        }}
      />
    </div>
  )
}
