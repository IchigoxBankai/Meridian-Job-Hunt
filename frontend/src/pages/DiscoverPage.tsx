import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Loader2, Search, SlidersHorizontal } from 'lucide-react'
import { JobCard } from '../components/JobCard'
import { JobDrawer } from '../components/JobDrawer'
import { apiFetch } from '../lib/api'
import type { JobItem, SearchRecord, TrackingStatus } from '../lib/types'

export function DiscoverPage() {
  const [params] = useSearchParams()
  const [jobs, setJobs] = useState<JobItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [searching, setSearching] = useState(false)
  const [selectedJob, setSelectedJob] = useState<JobItem | null>(null)
  const [showFilters, setShowFilters] = useState(true)

  // Filters
  const [q, setQ] = useState(params.get('q') || '')
  const [location, setLocation] = useState('')
  const [workMode, setWorkMode] = useState('all')
  const [employmentType, setEmploymentType] = useState('all')
  const [experience, setExperience] = useState('all')
  const [skill, setSkill] = useState('')
  const [company, setCompany] = useState('')
  const [source, setSource] = useState('all')
  const [postingAge, setPostingAge] = useState(0)
  const [minScore, setMinScore] = useState(0)
  const [salaryMin, setSalaryMin] = useState('')
  const [sort, setSort] = useState('best_match')

  const loadJobs = useCallback(async () => {
    setLoading(true)
    try {
      const sp = new URLSearchParams({
        q,
        location,
        work_mode: workMode,
        employment_type: employmentType,
        experience,
        skill,
        company,
        source,
        posting_age_days: String(postingAge),
        min_score: String(minScore),
        sort,
        page: String(page),
        page_size: '12',
      })
      if (salaryMin.trim()) sp.set('salary_min', salaryMin.trim())
      const res = await apiFetch<{ jobs: JobItem[]; total: number; total_pages: number }>(`/api/jobs?${sp.toString()}`)
      setJobs(res.jobs)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } finally {
      setLoading(false)
    }
  }, [q, location, workMode, employmentType, experience, skill, company, source, postingAge, minScore, salaryMin, sort, page])

  useEffect(() => {
    void loadJobs()
  }, [loadJobs])

  useEffect(() => {
    const queryParam = params.get('q')
    if (queryParam !== null) {
      setQ(queryParam)
      setPage(1)
    }
  }, [params])

  const triggerFreshSearch = async () => {
    setSearching(true)
    try {
      await apiFetch<{ search: SearchRecord }>('/api/discovery/start', { method: 'POST' })
      const poll = window.setInterval(async () => {
        const s = await apiFetch<{ running: boolean }>('/api/discovery/status')
        if (!s.running) {
          window.clearInterval(poll)
          setSearching(false)
          setPage(1)
          await loadJobs()
        }
      }, 1500)
    } catch {
      setSearching(false)
    }
  }

  const handleToggleSave = async (job: JobItem) => {
    if (job.is_saved) {
      await apiFetch(`/api/saved/${job.id}`, { method: 'DELETE' })
    } else {
      await apiFetch(`/api/saved/${job.id}`, { method: 'POST', body: JSON.stringify({}) })
    }
    setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, is_saved: !j.is_saved } : j)))
    setSelectedJob((prev) => (prev?.id === job.id ? { ...prev, is_saved: !job.is_saved } : prev))
  }

  const handleTrack = async (job: JobItem, status: TrackingStatus) => {
    const res = await apiFetch<{ job: JobItem }>(`/api/tracker/${job.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    })
    setSelectedJob(res.job)
    setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)))
  }

  const handleRematch = async (jobId: string) => {
    const res = await apiFetch<{ job: JobItem }>(`/api/jobs/${jobId}/rematch`, { method: 'POST' })
    setSelectedJob(res.job)
    setJobs((prev) => prev.map((j) => (j.id === jobId ? res.job : j)))
  }

  const resetFilters = () => {
    setQ('')
    setLocation('')
    setWorkMode('all')
    setEmploymentType('all')
    setExperience('all')
    setSkill('')
    setCompany('')
    setSource('all')
    setPostingAge(0)
    setMinScore(0)
    setSalaryMin('')
    setSort('best_match')
    setPage(1)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">Discover Jobs</h1>
          <p className="mt-1 text-sm text-[#5C453B]">
            {total} {total === 1 ? 'opportunity' : 'opportunities'} matched across Naukri, LinkedIn &amp; Indeed.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters((f) => !f)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-xs font-medium text-[#241712] hover:bg-[#EFE6DC]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showFilters ? 'Hide Filters' : 'Show Filters'}
          </button>
          <button
            onClick={() => void triggerFreshSearch()}
            disabled={searching}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E1F20] disabled:opacity-60"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            {searching ? 'Searching...' : 'Refresh Today’s Jobs'}
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="rounded-lg border border-[#DECFC2] bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1) }}
              placeholder="Job title or keyword..."
              className="rounded-md border border-[#DECFC2] px-3 py-1.5 text-sm outline-none focus:border-[#9E2A2B]"
            />
            <input
              value={location}
              onChange={(e) => { setLocation(e.target.value); setPage(1) }}
              placeholder="Location..."
              className="rounded-md border border-[#DECFC2] px-3 py-1.5 text-sm outline-none focus:border-[#9E2A2B]"
            />
            <input
              value={skill}
              onChange={(e) => { setSkill(e.target.value); setPage(1) }}
              placeholder="Skill (e.g. React)..."
              className="rounded-md border border-[#DECFC2] px-3 py-1.5 text-sm outline-none focus:border-[#9E2A2B]"
            />
            <input
              value={company}
              onChange={(e) => { setCompany(e.target.value); setPage(1) }}
              placeholder="Company..."
              className="rounded-md border border-[#DECFC2] px-3 py-1.5 text-sm outline-none focus:border-[#9E2A2B]"
            />

            <select value={source} onChange={(e) => { setSource(e.target.value); setPage(1) }} className="rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#9E2A2B]">
              <option value="all">All Sources</option>
              <option value="naukri">Naukri</option>
              <option value="linkedin">LinkedIn</option>
              <option value="indeed">Indeed</option>
            </select>
            <select value={workMode} onChange={(e) => { setWorkMode(e.target.value); setPage(1) }} className="rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#9E2A2B]">
              <option value="all">All Work Arrangements</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </select>
            <select value={employmentType} onChange={(e) => { setEmploymentType(e.target.value); setPage(1) }} className="rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#9E2A2B]">
              <option value="all">All Employment Types</option>
              <option value="fulltime">Full-time</option>
              <option value="parttime">Part-time</option>
              <option value="internship">Internship</option>
              <option value="contract">Contract</option>
              <option value="freelance">Freelance</option>
              <option value="temporary">Temporary</option>
            </select>
            <select value={experience} onChange={(e) => { setExperience(e.target.value); setPage(1) }} className="rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#9E2A2B]">
              <option value="all">Any Experience</option>
              <option value="fresher">Fresher / Entry / Intern</option>
              <option value="1_3">1–3 Years</option>
            </select>

            <select value={String(postingAge)} onChange={(e) => { setPostingAge(Number(e.target.value)); setPage(1) }} className="rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#9E2A2B]">
              <option value="0">Any Posting Date</option>
              <option value="1">Last 24 hours</option>
              <option value="3">Last 3 days</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
            <select value={String(minScore)} onChange={(e) => { setMinScore(Number(e.target.value)); setPage(1) }} className="rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#9E2A2B]">
              <option value="0">Any AI Match Score</option>
              <option value="45">45%+ (Partial &amp; above)</option>
              <option value="65">65%+ (Good Match)</option>
              <option value="80">80%+ (Excellent Match)</option>
            </select>
            <input
              type="number"
              value={salaryMin}
              onChange={(e) => { setSalaryMin(e.target.value); setPage(1) }}
              placeholder="Min salary (disclosed)"
              className="rounded-md border border-[#DECFC2] px-3 py-1.5 text-xs outline-none focus:border-[#9E2A2B]"
            />
            <div className="flex items-center gap-2">
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="flex-1 rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#9E2A2B]">
                <option value="best_match">Sort: Best AI Match</option>
                <option value="newest">Sort: Newest First</option>
                <option value="highest_salary">Sort: Highest Salary</option>
                <option value="most_relevant">Sort: Most Relevant</option>
              </select>
              <button onClick={resetFilters} className="text-xs font-medium text-[#5C453B] hover:text-[#9E2A2B]">
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-lg border border-[#DECFC2] bg-white" />
          ))}
        </div>
      ) : jobs.length > 0 ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} onOpen={setSelectedJob} onToggleSave={(j) => void handleToggleSave(j)} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="inline-flex items-center gap-1 rounded-md border border-[#DECFC2] bg-white px-3 py-1.5 text-xs font-medium text-[#241712] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <span className="tabular-nums text-xs text-[#5C453B]">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="inline-flex items-center gap-1 rounded-md border border-[#DECFC2] bg-white px-3 py-1.5 text-xs font-medium text-[#241712] disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-[#CFC0B1] bg-white px-6 py-16 text-center">
          <p className="text-sm font-semibold text-[#241712]">No jobs match your filters</p>
          <p className="mt-1 text-xs text-[#8A6F62]">
            Clear your filters or click <strong>Refresh Today&apos;s Jobs</strong> to fetch fresh listings.
          </p>
        </div>
      )}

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
