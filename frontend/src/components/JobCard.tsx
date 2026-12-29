import { Bookmark, Building2, Clock, ExternalLink, MapPin } from 'lucide-react'
import { formatRelativeDate } from '../lib/api'
import { sourceLabel } from '../lib/constants'
import type { JobItem } from '../lib/types'

interface JobCardProps {
  job: JobItem
  onOpen: (job: JobItem) => void
  onToggleSave: (job: JobItem) => void
}

function recStyle(score: number): string {
  if (score >= 80) return 'bg-[#F9EBEB] text-[#9E2A2B] border-[#E5B8B8]'
  if (score >= 65) return 'bg-[#EFE6DC] text-[#241712] border-[#D9C8B9]'
  if (score >= 45) return 'bg-amber-50 text-amber-800 border-amber-200'
  return 'bg-stone-100 text-stone-600 border-stone-200'
}

export function JobCard({ job, onOpen, onToggleSave }: JobCardProps) {
  const platforms = Array.from(
    new Set((job.sources || []).map((s) => s.platform).concat(job.primary_source))
  ).filter(Boolean)

  const initials = (job.company || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')

  return (
    <article
      onClick={() => onOpen(job)}
      className="group cursor-pointer rounded-lg border border-[#DECFC2] bg-white p-5 transition hover:border-[#9E2A2B]/50 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          {job.company_logo ? (
            <img
              src={job.company_logo}
              alt={job.company}
              className="h-10 w-10 shrink-0 rounded-md border border-[#DECFC2] object-contain bg-white p-0.5"
              onError={(e) => {
                ;(e.currentTarget as HTMLImageElement).style.display = 'none'
              }}
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#DECFC2] bg-[#EFE6DC] text-xs font-semibold text-[#5C453B]">
              {initials || <Building2 className="h-4 w-4" />}
            </div>
          )}

          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold text-[#241712] transition group-hover:text-[#9E2A2B]">
              {job.title}
            </h3>
            <p className="mt-0.5 text-sm font-medium text-[#5C453B]">{job.company}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8A6F62]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {job.location || 'Location not listed'}
              </span>
              {job.work_mode !== 'unknown' && (
                <span className="capitalize text-[#5C453B]">{job.work_mode}</span>
              )}
              {job.employment_type !== 'unknown' && (
                <span className="capitalize text-[#5C453B]">{job.employment_type}</span>
              )}
              {job.experience_text && <span>{job.experience_text}</span>}
            </div>
          </div>
        </div>

        {/* AI Match Indicator */}
        <div className="flex shrink-0 flex-col items-end gap-1">
          <div
            className={`tabular-nums inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${recStyle(job.match_score)}`}
          >
            <span>{job.match_score}%</span>
            <span className="font-normal opacity-80">match</span>
          </div>
          <span className="text-[11px] font-medium text-[#8A6F62]">{job.recommendation}</span>
        </div>
      </div>

      {/* Salary + Source + Dates */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
        {job.salary_text ? (
          <span className="tabular-nums rounded bg-[#EFE6DC] px-2 py-0.5 font-medium text-[#241712]">
            {job.salary_text}
          </span>
        ) : (
          <span className="text-[#8A6F62]">Salary not disclosed</span>
        )}
        <span className="text-[#CFC0B1]">&bull;</span>
        {platforms.map((p) => (
          <span
            key={p}
            className="rounded border border-[#DECFC2] bg-[#F6F1EC] px-2 py-0.5 font-medium text-[#5C453B]"
          >
            {sourceLabel(p)}
          </span>
        ))}
        <span className="ml-auto inline-flex items-center gap-1 text-[#8A6F62]">
          <Clock className="h-3 w-3" />
          {job.posted_at ? `Posted ${formatRelativeDate(job.posted_at)}` : 'Posted date N/A'}
        </span>
      </div>

      {/* Short description / AI reason */}
      {(job.why_matches || job.description) && (
        <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-[#5C453B]">
          {job.why_matches || job.description}
        </p>
      )}

      {/* Footer actions */}
      <div
        className="mt-4 flex items-center justify-between border-t border-[#EADFD4] pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {job.matched_skills.slice(0, 3).map((sk) => (
            <span
              key={sk}
              className="rounded bg-[#F9EBEB] px-2 py-0.5 text-[11px] font-medium text-[#9E2A2B]"
            >
              {sk}
            </span>
          ))}
          {job.missing_skills.slice(0, 2).map((sk) => (
            <span
              key={sk}
              className="rounded bg-[#EFE6DC] px-2 py-0.5 text-[11px] text-[#5C453B]"
            >
              Missing: {sk}
            </span>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSave(job)}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              job.is_saved
                ? 'border-[#E5B8B8] bg-[#F9EBEB] text-[#9E2A2B]'
                : 'border-[#DECFC2] bg-white text-[#5C453B] hover:bg-[#EFE6DC]'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${job.is_saved ? 'fill-[#9E2A2B]' : ''}`} />
            {job.is_saved ? 'Saved' : 'Save'}
          </button>
          <a
            href={job.original_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md bg-[#9E2A2B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#7E1F20]"
          >
            View Job
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  )
}
