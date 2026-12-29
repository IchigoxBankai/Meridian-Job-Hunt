import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { ApiKeyGuideCard } from '../components/ApiKeyGuideCard'
import { TagInput } from '../components/TagInput'
import { useAuth } from '../context/AuthContext'
import { apiFetch, getToken } from '../lib/api'
import { EXPERIENCE_LEVELS, ROLE_SUGGESTIONS, SKILL_SUGGESTIONS } from '../lib/constants'
import type { ResumeAnalysis, ResumeRecord } from '../lib/types'

export function ResumePage() {
  const { user, refreshUser } = useAuth()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [resume, setResume] = useState<ResumeRecord | null>(null)
  const [analysis, setAnalysis] = useState<ResumeAnalysis>({})
  const [summary, setSummary] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [reanalyzing, setReanalyzing] = useState(false)
  const [applying, setApplying] = useState(false)
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null)

  const notify = (msg: string, err = false) => {
    setToast({ msg, err })
    window.setTimeout(() => setToast(null), 4000)
  }

  const load = async () => {
    try {
      const res = await apiFetch<{ resume: ResumeRecord | null }>('/api/resume')
      setResume(res.resume)
      setAnalysis(res.resume?.analysis || {})
      setSummary(res.resume?.ai_summary || '')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const handleUpload = async (file: File) => {
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await apiFetch<{ resume: ResumeRecord }>('/api/resume/upload', {
        method: 'POST',
        body: fd,
      })
      setResume(res.resume)
      setAnalysis(res.resume.analysis || {})
      setSummary(res.resume.ai_summary || '')
      await refreshUser()
      notify(`Uploaded & analyzed ${file.name}. Review the extracted details below.`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', true)
    } finally {
      setUploading(false)
    }
  }

  const handleSaveAnalysis = async () => {
    setSaving(true)
    try {
      const res = await apiFetch<{ resume: ResumeRecord }>('/api/resume/analysis', {
        method: 'PUT',
        body: JSON.stringify({ analysis, ai_summary: summary }),
      })
      setResume(res.resume)
      notify('Saved reviewed resume analysis.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', true)
    } finally {
      setSaving(false)
    }
  }

  const handleReanalyze = async () => {
    setReanalyzing(true)
    try {
      const res = await apiFetch<{ resume: ResumeRecord }>('/api/resume/reanalyze', { method: 'POST' })
      setResume(res.resume)
      setAnalysis(res.resume.analysis || {})
      setSummary(res.resume.ai_summary || '')
      notify('Re-analyzed resume with AI.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Re-analysis failed.', true)
    } finally {
      setReanalyzing(false)
    }
  }

  const handleApplyToProfile = async () => {
    setApplying(true)
    try {
      await apiFetch('/api/resume/analysis', {
        method: 'PUT',
        body: JSON.stringify({ analysis, ai_summary: summary }),
      })
      await apiFetch('/api/resume/apply-to-profile', { method: 'POST' })
      await refreshUser()
      notify('Applied extracted skills and suggested roles to your Profile & Preferences!')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to apply.', true)
    } finally {
      setApplying(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm('Delete your uploaded resume and its AI analysis?')) return
    await apiFetch('/api/resume', { method: 'DELETE' })
    setResume(null)
    setAnalysis({})
    setSummary('')
    await refreshUser()
    notify('Resume deleted.')
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
      </div>
    )
  }

  const isPdf = resume?.original_filename?.toLowerCase().endsWith('.pdf')
  const previewUrl = `/api/resume/file?token=${encodeURIComponent(getToken())}`

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">Resume &amp; AI Analysis</h1>
          <p className="mt-1 text-sm text-[#5C453B]">
            Upload your PDF or DOCX resume. AI extracts grounded facts to recommend matching job titles and rank listings.
          </p>
        </div>
        {resume && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void handleReanalyze()}
              disabled={reanalyzing}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-xs font-medium text-[#241712] hover:bg-[#EFE6DC] disabled:opacity-60"
            >
              {reanalyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Re-analyze with AI
            </button>
            <button
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )}
      </div>

      {toast && (
        <div
          className={`rounded-md border px-4 py-2.5 text-sm font-medium ${
            toast.err ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-[#E5B8B8] bg-[#F9EBEB] text-[#9E2A2B]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {!user?.has_gemini_key && <ApiKeyGuideCard compact />}

      {/* Upload Box */}
      <div
        onClick={() => inputRef.current?.click()}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#C6B19F] bg-white p-8 text-center transition hover:border-[#9E2A2B] hover:bg-[#F9EBEB]/25"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf,.docx,.doc,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void handleUpload(f)
            e.target.value = ''
          }}
        />
        {uploading ? (
          <Loader2 className="h-7 w-7 animate-spin text-[#9E2A2B]" />
        ) : resume ? (
          <CheckCircle2 className="h-7 w-7 text-[#9E2A2B]" />
        ) : (
          <Upload className="h-7 w-7 text-[#8A6F62]" />
        )}
        <div className="mt-2 text-sm font-semibold text-[#241712]">
          {uploading
            ? 'Extracting text and running AI analysis...'
            : resume
              ? `${resume.original_filename} (${(resume.file_size / 1024).toFixed(0)} KB)`
              : 'Click to upload your resume (PDF or DOCX)'}
        </div>
        <p className="mt-1 text-xs text-[#8A6F62]">
          {resume
            ? `Uploaded ${new Date(resume.uploaded_at).toLocaleString()} · Click to replace`
            : 'Max 10 MB · Stored privately for your account'}
        </p>
      </div>

      {resume && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Reviewable AI Extraction */}
          <div className="space-y-5 rounded-lg border border-[#DECFC2] bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EADFD4] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#9E2A2B]" />
                <h2 className="text-sm font-semibold text-[#241712]">Review Extracted Information</h2>
              </div>
              <span className="rounded bg-[#EFE6DC] px-2 py-0.5 text-[11px] font-medium text-[#5C453B]">
                {resume.analysis_status === 'reviewed'
                  ? 'Reviewed'
                  : resume.analysis_status === 'completed'
                    ? 'AI Extracted'
                    : 'Local Fallback'}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">
                Professional AI Summary
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm text-[#241712] outline-none focus:border-[#9E2A2B]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Extracted Name</label>
                <input
                  value={analysis.full_name || ''}
                  onChange={(e) => setAnalysis({ ...analysis, full_name: e.target.value })}
                  className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Experience Level</label>
                <select
                  value={analysis.experience_level || 'fresher'}
                  onChange={(e) => setAnalysis({ ...analysis, experience_level: e.target.value })}
                  className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                >
                  {EXPERIENCE_LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <TagInput
              label="Potential Job Roles (Suggested from Resume)"
              values={analysis.potential_job_roles || []}
              onChange={(v) => setAnalysis({ ...analysis, potential_job_roles: v })}
              suggestions={ROLE_SUGGESTIONS}
            />
            <TagInput
              label="Technical Skills"
              values={analysis.technical_skills || []}
              onChange={(v) => setAnalysis({ ...analysis, technical_skills: v })}
              suggestions={SKILL_SUGGESTIONS}
            />
            <TagInput
              label="Programming Languages"
              values={analysis.programming_languages || []}
              onChange={(v) => setAnalysis({ ...analysis, programming_languages: v })}
            />
            <TagInput
              label="Frameworks"
              values={analysis.frameworks || []}
              onChange={(v) => setAnalysis({ ...analysis, frameworks: v })}
            />
            <TagInput
              label="Tools"
              values={analysis.tools || []}
              onChange={(v) => setAnalysis({ ...analysis, tools: v })}
            />
            <TagInput
              label="Projects"
              values={analysis.projects || []}
              onChange={(v) => setAnalysis({ ...analysis, projects: v })}
            />
            <TagInput
              label="Education"
              values={analysis.education || []}
              onChange={(v) => setAnalysis({ ...analysis, education: v })}
            />
            <TagInput
              label="Certifications"
              values={analysis.certifications || []}
              onChange={(v) => setAnalysis({ ...analysis, certifications: v })}
            />

            <div className="flex flex-wrap items-center gap-2 border-t border-[#EADFD4] pt-4">
              <button
                onClick={() => void handleSaveAnalysis()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DECFC2] bg-white px-4 py-2 text-xs font-semibold text-[#241712] hover:bg-[#EFE6DC]"
              >
                <Save className="h-3.5 w-3.5" />
                Save Changes
              </button>
              <button
                onClick={() => void handleApplyToProfile()}
                disabled={applying}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E1F20]"
              >
                {applying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Apply to Profile &amp; Preferences
              </button>
              <button
                onClick={() => navigate('/overview')}
                className="ml-auto text-xs font-semibold text-[#9E2A2B] hover:underline"
              >
                Go to Overview &rarr;
              </button>
            </div>
          </div>

          {/* Inline Resume Preview */}
          <div className="flex flex-col rounded-lg border border-[#DECFC2] bg-white p-4 lg:col-span-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#241712]">
              <FileText className="h-4 w-4 text-[#8A6F62]" />
              Document Preview
            </div>
            {isPdf && resume.has_file ? (
              <iframe
                src={previewUrl}
                title="Resume preview"
                className="h-[600px] w-full rounded border border-[#DECFC2]"
              />
            ) : (
              <div className="max-h-[600px] flex-1 overflow-y-auto whitespace-pre-line rounded border border-[#DECFC2] bg-[#F6F1EC] p-4 text-xs leading-relaxed text-[#5C453B]">
                {resume.extracted_preview || 'No preview text extracted.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
