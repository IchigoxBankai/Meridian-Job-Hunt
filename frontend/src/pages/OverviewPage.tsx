import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  Loader2,
  Search,
} from 'lucide-react'
import { ApiKeyGuideCard } from '../components/ApiKeyGuideCard'
import { JobCard } from '../components/JobCard'
import { JobDrawer } from '../components/JobDrawer'
import { useAuth } from '../context/AuthContext'
import { apiFetch, formatRelativeDate } from '../lib/api'
import { sourceLabel } from '../lib/constants'
import type { DashboardData, JobItem, SearchRecord, TrackingStatus } from '../lib/types'

function greeting(): string {
  const hr = new Date().getHours()
  if (hr < 12) return 'Good morning'
  if (hr < 17) return 'Good afternoon'
  return 'Good evening'
}

export function OverviewPage() {
  const { user } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [searching, setSearching] = useState(false)
  const [activeSearch, setActiveSearch] = useState<SearchRecord | null>(null)
  const [selectedJob, setSelectedJob] = useState<JobItem | null>(null)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    try {
      const [dash, status] = await Promise.all([
        apiFetch<DashboardData>('/api/dashboard'),
        apiFetch<{ running: boolean; latest: SearchRecord | null }>('/api/discovery/status'),
      ])
      setData(dash)
      setSearching(status.running)
      setActiveSearch(status.latest)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  useEffect(() => {
    if (!searching) return
    const id = window.setInterval(async () => {
      try {
        const res = await apiFetch<{ running: boolean; latest: SearchRecord | null }>('/api/discovery/status')
        setActiveSearch(res.latest)
        if (!res.running) {
          setSearching(false)
          await loadDashboard()
        }
      } catch {
        // ignore transient poll blip
      }
    }, 1500)
    return () => window.clearInterval(id)
  }, [searching, loadDashboard])

  const startSearch = async () => {
    setError('')
    try {
      const res = await apiFetch<{ search: SearchRecord }>('/api/discovery/start', { method: 'POST' })
      setActiveSearch(res.search)
      setSearching(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start job search.')
    }
  }

  const handleToggleSave = async (job: JobItem) => {
    if (job.is_saved) {
      await apiFetch(`/api/saved/${job.id}`, { method: 'DELETE' })
    } else {
      await apiFetch(`/api/saved/${job.id}`, { method: 'POST', body: JSON.stringify({}) })
    }
    await loadDashboard()
    setSelectedJob((prev) => (prev?.id === job.id ? { ...prev, is_saved: !job.is_saved } : prev))
  }

  const handleTrack = async (job: JobItem, status: TrackingStatus) => {
    const res = await apiFetch<{ job: JobItem }>(`/api/tracker/${job.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    })
    setSelectedJob(res.job)
    await loadDashboard()
  }

  const handleRematch = async (jobId: string) => {
    const res = await apiFetch<{ job: JobItem }>(`/api/jobs/${jobId}/rematch`, { method: 'POST' })
    setSelectedJob(res.job)
    await loadDashboard()
  }

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-lg border border-[#DECFC2] bg-white" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg border border-[#DECFC2] bg-white" />
          ))}
        </div>
      </div>
    )
  }

  const firstName = (data.user.full_name || 'there').split(/\s+/)[0]

  return (
    <div className="space-y-7">
      {/* Welcome & Primary CTA */}
      <section className="rounded-lg border border-[#DECFC2] bg-white p-6 sm:p-7">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">
              {greeting()}, {firstName}
            </h1>
            <p className="mt-1.5 text-sm text-[#5C453B]">
              Meridian is ready to search Naukri, LinkedIn, and Indeed using your saved resume and job preferences.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8A6F62]">
              <span>
                Last search:{' '}
                <strong className="font-medium text-[#241712]">
                  {data.last_search?.started_at ? formatRelativeDate(data.last_search.started_at) : 'Not run yet'}
                </strong>
              </span>
              <span>&bull;</span>
              <span>
                Profile: <strong className="font-medium text-[#241712]">{data.completion.percentage}% complete</strong>
              </span>
              <span>&bull;</span>
              <span>
                Resume:{' '}
                <strong className="font-medium text-[#241712]">
                  {data.resume_status.uploaded ? data.resume_status.filename : 'Not uploaded'}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void startSearch()}
              disabled={searching}
              className="inline-flex items-center gap-2 rounded-md bg-[#9E2A2B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7E1F20] disabled:opacity-65"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {searching ? 'Searching...' : "FIND TODAY'S JOBS"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Real-time Backend Search Event Feed */}
        {activeSearch && (searching || activeSearch.status === 'failed' || activeSearch.events.length > 0) && (
          <div className="mt-5 rounded-md border border-[#DECFC2] bg-[#F6F1EC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#241712]">
                {searching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9E2A2B]" />
                ) : activeSearch.status === 'completed' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#9E2A2B]" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                )}
                <span>{searching ? activeSearch.stage : activeSearch.status === 'completed' ? 'Latest search complete' : 'Search failed'}</span>
              </div>
              {activeSearch.status === 'completed' && (
                <span className="tabular-nums text-xs text-[#5C453B]">
                  {activeSearch.unique_count} unique jobs ({activeSearch.new_count} new, {activeSearch.strong_count} strong matches)
                </span>
              )}
            </div>

            {searching && (
              <ul className="mt-3 space-y-1.5 border-t border-[#DECFC2] pt-3">
                {activeSearch.events.map((ev, i) => (
                  <li key={i} className="flex items-center gap-2 text-xs text-[#5C453B]">
                    {ev.status === 'done' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#9E2A2B]" />
                    ) : ev.status === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                    ) : (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9E2A2B]" />
                    )}
                    <span className={ev.status === 'active' ? 'font-semibold text-[#241712]' : ''}>{ev.stage}</span>
                  </li>
                ))}
              </ul>
            )}

            {activeSearch.source_statuses && Object.keys(activeSearch.source_statuses).length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.values(activeSearch.source_statuses).map((st) => (
                  <span
                    key={st.source}
                    title={st.note || st.error || ''}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium ${
                      st.status === 'connected'
                        ? 'border-[#E5B8B8] bg-[#F9EBEB] text-[#9E2A2B]'
                        : st.status === 'partial'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : st.status === 'disabled'
                            ? 'border-[#DECFC2] bg-white text-[#8A6F62]'
                            : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {sourceLabel(st.source)}: {st.status} ({st.count})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Metrics */}
      {!user?.has_gemini_key && <ApiKeyGuideCard compact />}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Discovered today', value: data.metrics.discovered_today },
          { label: 'Highly relevant (75%+)', value: data.metrics.highly_relevant },
          { label: 'Saved jobs', value: data.metrics.saved_count },
          { label: 'New opportunities', value: data.metrics.new_opportunities },
        ].map((m) => (
          <div key={m.label} className="rounded-lg border border-[#DECFC2] bg-white p-4">
            <div className="tabular-nums text-2xl font-semibold text-[#241712]">{m.value}</div>
            <div className="mt-1 text-xs font-medium text-[#8A6F62]">{m.label}</div>
          </div>
        ))}
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Top AI Recommendations */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#241712]">Top AI Recommendations</h2>
            <Link to="/discover" className="inline-flex items-center gap-1 text-xs font-medium text-[#9E2A2B] hover:underline">
              View all jobs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.top_recommendations.length > 0 ? (
            <div className="space-y-3">
              {data.top_recommendations.map((job) => (
                <JobCard key={job.id} job={job} onOpen={setSelectedJob} onToggleSave={(j) => void handleToggleSave(j)} />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#CFC0B1] bg-white p-10 text-center">
              <p className="text-sm font-medium text-[#241712]">No recommendations yet</p>
              <p className="mt-1 text-xs text-[#8A6F62]">
                Click <strong>FIND TODAY&apos;S JOBS</strong> above to pull real listings from Naukri, LinkedIn, and Indeed.
              </p>
            </div>
          )}
        </div>

        {/* Right: Completion, Resume Status, Companies, Suggestions */}
        <div className="space-y-4 lg:col-span-4">
          {/* Profile Completion */}
          <div className="rounded-lg border border-[#DECFC2] bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#241712]">Profile Completion</h3>
              <span className="tabular-nums text-xs font-semibold text-[#9E2A2B]">{data.completion.percentage}%</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EADFD4]">
              <div className="h-full rounded-full bg-[#9E2A2B]" style={{ width: `${data.completion.percentage}%` }} />
            </div>
            {data.completion.missing.length > 0 ? (
              <p className="mt-3 text-xs text-[#5C453B]">
                Missing: {data.completion.missing.slice(0, 3).join(', ')}.{' '}
                <Link to="/profile" className="font-medium text-[#9E2A2B] hover:underline">
                  Complete profile
                </Link>
              </p>
            ) : (
              <p className="mt-3 text-xs text-[#9E2A2B]">Your profile is ready for peak match accuracy.</p>
            )}
          </div>

          {/* Resume Status */}
          <div className="rounded-lg border border-[#DECFC2] bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#241712]">Resume Status</h3>
              <FileText className="h-4 w-4 text-[#8A6F62]" />
            </div>
            <p className="mt-2 text-xs text-[#5C453B]">
              {data.resume_status.uploaded
                ? `${data.resume_status.filename} — ${data.resume_status.analysis_status}`
                : 'No resume uploaded yet.'}
            </p>
            <Link to="/resume" className="mt-3 inline-block text-xs font-semibold text-[#9E2A2B] hover:underline">
              {data.resume_status.uploaded ? 'View & edit AI analysis →' : 'Upload resume →'}
            </Link>
          </div>

          {/* Recommended Companies */}
          {data.recommended_companies.length > 0 && (
            <div className="rounded-lg border border-[#DECFC2] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#241712]">Recommended Companies</h3>
              <ul className="mt-3 space-y-2">
                {data.recommended_companies.map((c) => (
                  <li key={c.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-[#241712]">
                      <Building2 className="h-3.5 w-3.5 text-[#8A6F62]" />
                      {c.name}
                    </span>
                    <span className="rounded bg-[#EFE6DC] px-2 py-0.5 text-[11px] text-[#5C453B]">
                      {c.count} {c.count === 1 ? 'role' : 'roles'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Suggestions */}
          {data.profile_suggestions.length > 0 && (
            <div className="rounded-lg border border-[#DECFC2] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#241712]">Profile Suggestions</h3>
              <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs text-[#5C453B]">
                {data.profile_suggestions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <JobDrawer
        job={selectedJob}
        onClose={() => setSelectedJob(null)}
        onToggleSave={(j) => void handleToggleSave(j)}
        onTrack={(j, st) => void handleTrack(j, st)}
        onRematch={handleRematch}
      />
    </div>
  )
}
