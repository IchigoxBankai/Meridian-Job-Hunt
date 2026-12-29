export interface User {
  id: string
  email: string
  full_name: string
  phone: string
  city: string
  state: string
  country: string
  employment_status: string
  highest_qualification: string
  college: string
  graduation_year: string
  onboarding_completed: boolean
  onboarding_step: number
  profile_version: number
  has_gemini_key?: boolean
  created_at: string
  updated_at: string
}

export interface MatchWeights {
  skills: number
  experience: number
  title: number
  education: number
  location: number
  employment_type: number
  salary: number
  work_arrangement: number
}

export interface UserPreferences {
  preferred_job_titles: string[]
  alternative_job_titles: string[]
  preferred_industries: string[]
  employment_types: string[]
  work_arrangements: string[]
  preferred_cities: string[]
  preferred_states: string[]
  anywhere_in_india: boolean
  international_opportunities: boolean
  willing_to_relocate: boolean
  experience_level: string
  min_experience_years: number
  salary_min: number | null
  salary_max: number | null
  salary_currency: string
  salary_period: 'annual' | 'monthly'
  salary_negotiable: boolean
  technical_skills: string[]
  programming_languages: string[]
  frameworks: string[]
  tools: string[]
  soft_skills: string[]
  certifications: string[]
  qualifications: string[]
  preferred_companies: string[]
  excluded_companies: string[]
  notice_period: string
  joining_availability: string
  job_posting_age_days: number
  enabled_sources: string[]
  match_weights: MatchWeights
}

export interface ResumeAnalysis {
  full_name?: string
  email?: string
  phone?: string
  location?: string
  education?: string[]
  work_experience?: string[]
  internship_experience?: string[]
  technical_skills?: string[]
  programming_languages?: string[]
  frameworks?: string[]
  tools?: string[]
  soft_skills?: string[]
  projects?: string[]
  certifications?: string[]
  keywords?: string[]
  potential_job_roles?: string[]
  experience_level?: string
  ai_summary?: string
  source?: 'ai' | 'heuristic'
}

export interface ResumeRecord {
  user_id: string
  original_filename: string
  mime_type: string
  file_size: number
  extracted_preview?: string
  analysis: ResumeAnalysis
  ai_summary: string
  analysis_status: string
  has_file: boolean
  uploaded_at: string
  updated_at: string
}

export interface ProfileCompletion {
  percentage: number
  completed: number
  total: number
  missing: string[]
}

export interface JobSourceLink {
  platform: 'naukri' | 'linkedin' | 'indeed' | string
  url: string
  external_id?: string
}

export type TrackingStatus =
  | 'interested'
  | 'planning'
  | 'applied'
  | 'interview'
  | 'rejected'
  | 'offer'
  | 'not_interested'

export interface JobItem {
  id: string
  title: string
  company: string
  company_logo: string
  location: string
  work_mode: string
  employment_type: string
  experience_text: string
  salary_text: string
  salary_min: number | null
  salary_max: number | null
  salary_currency: string
  description: string
  primary_source: string
  sources: JobSourceLink[]
  original_url: string
  posted_at: string
  discovered_at: string
  match_score: number
  recommendation: string
  match_source: 'ai' | 'heuristic'
  why_matches: string
  matched_skills: string[]
  missing_skills: string[]
  concerns: string[]
  breakdown: Record<string, number>
  is_saved: boolean
  saved_notes?: string
  is_viewed?: boolean
  applied_externally?: boolean
  saved_at?: string
  tracking_status?: TrackingStatus | null
  tracking_notes?: string
  tracking_date?: string
  tracking_updated_at?: string
}

export interface SearchEvent {
  stage: string
  status: 'active' | 'done' | 'error'
  ts: string
}

export interface SourceStatus {
  source: string
  status: string
  count: number
  error?: string
  note?: string
}

export interface SearchRecord {
  id: string
  status: 'running' | 'completed' | 'failed'
  stage: string
  events: SearchEvent[]
  source_statuses: Record<string, SourceStatus>
  total_found: number
  unique_count: number
  new_count: number
  strong_count: number
  error: string
  started_at: string
  finished_at: string
}

export interface NotificationItem {
  id: string
  kind: string
  title: string
  message: string
  is_read: boolean
  created_at: string
}

export interface AssistantMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  job_id: string
  created_at: string
}

export interface DashboardData {
  user: User
  completion: ProfileCompletion
  resume_status: {
    uploaded: boolean
    filename: string
    analysis_status: string
    uploaded_at: string
  }
  last_search: SearchRecord | null
  metrics: {
    discovered_today: number
    highly_relevant: number
    saved_count: number
    new_opportunities: number
    total_discovered: number
  }
  top_recommendations: JobItem[]
  recently_discovered: JobItem[]
  matching_preferred_roles: JobItem[]
  recommended_companies: { name: string; count: number }[]
  profile_suggestions: string[]
}
