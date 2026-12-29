import { useEffect, useState } from 'react'
import { BriefcaseBusiness, ExternalLink, Loader2, Trash2 } from 'lucide-react'
import { apiFetch, formatRelativeDate } from '../lib/api'
import { sourceLabel, TRACKING_META } from '../lib/constants'
import type { JobItem, TrackingStatus } from '../lib/types'

export function TrackerPage() {
  const [jobs, setJobs] = useState<JobItem[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    try {
      const res = await apiFetch<{ jobs: JobItem[]; counts: Record<string, number> }>('/api/tracker')
      setJobs(res.jobs)
      setCounts(res.counts)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const updateRow = async (jobId: string, status: TrackingStatus, notes?: string) => {
    await apiFetch(`/api/tracker/${jobId}`, {
      method: 'PUT',
      body: JSON.stringify({ status, notes }),
    })
    await load()
  }

  const remove = async (jobId: string) => {
    await apiFetch(`/api/tracker/${jobId}`, { method: 'DELETE' })
    await load()
  }

  const visible = jobs.filter((j) => statusFilter === 'all' || j.tracking_status === statusFilter)

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">Job Tracker</h1>
        <p className="mt-1 text-sm text-[#5C453B]">
          Manually track jobs you are exploring or applied to independently. Meridian never submits applications for you.
        </p>
      </div>

      {/* Status Filter Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setStatusFilter('all')}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            statusFilter === 'all' ? 'border-[#9E2A2B] bg-[#F9EBEB] text-[#9E2A2B]' : 'border-[#DECFC2] bg-white text-[#5C453B]'
          }`}
        >
          All ({jobs.length})
        </button>
        {(Object.keys(TRACKING_META) as TrackingStatus[]).map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
              statusFilter === st ? 'border-[#9E2A2B] bg-[#F9EBEB] text-[#9E2A2B]' : 'border-[#DECFC2] bg-white text-[#5C453B]'
            }`}
          >
            {TRACKING_META[st].label} ({counts[st] || 0})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CFC0B1] bg-white p-14 text-center">
          <BriefcaseBusiness className="mx-auto h-6 w-6 text-[#8A6F62]" />
          <p className="mt-3 text-sm font-medium text-[#241712]">Nothing tracked yet</p>
          <p className="mt-1 text-xs text-[#8A6F62]">Open any job from Discover Jobs and pick a tracking status.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#DECFC2] bg-white">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-[#DECFC2] bg-[#F6F1EC] text-[11px] font-semibold uppercase tracking-wide text-[#8A6F62]">
              <tr>
                <th className="px-4 py-3">Role &amp; Company</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Notes</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EADFD4]">
              {visible.map((job) => {
                const st = (job.tracking_status || 'interested') as TrackingStatus
                return (
                  <tr key={job.id} className="hover:bg-[#F6F1EC]/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#241712]">{job.title}</div>
                      <div className="text-xs text-[#8A6F62]">
                        {job.company} &middot; {job.location}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5C453B]">{sourceLabel(job.primary_source)}</td>
                    <td className="px-4 py-3">
                      <select
                        value={st}
                        onChange={(e) => void updateRow(job.id, e.target.value as TrackingStatus, job.tracking_notes)}
                        className={`rounded-md border px-2 py-1 text-xs font-medium outline-none ${TRACKING_META[st].style}`}
                      >
                        {(Object.keys(TRACKING_META) as TrackingStatus[]).map((key) => (
                          <option key={key} value={key}>
                            {TRACKING_META[key].label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        defaultValue={job.tracking_notes || ''}
                        onBlur={(e) => {
                          if (e.target.value !== (job.tracking_notes || '')) {
                            void updateRow(job.id, st, e.target.value)
                          }
                        }}
                        placeholder="Add note..."
                        className="w-44 rounded border border-transparent bg-transparent px-2 py-1 text-xs text-[#5C453B] outline-none focus:border-[#DECFC2] focus:bg-white"
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#8A6F62]">
                      {job.tracking_date || formatRelativeDate(job.tracking_updated_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <a href={job.original_url} target="_blank" rel="noreferrer" className="text-[#9E2A2B] hover:underline">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button onClick={() => void remove(job.id)} className="text-rose-600 hover:text-rose-800">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
