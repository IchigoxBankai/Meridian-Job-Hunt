import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loader2, Send, Trash2 } from 'lucide-react'
import { ApiKeyGuideCard } from '../components/ApiKeyGuideCard'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'
import type { AssistantMessage, JobItem } from '../lib/types'

const STARTERS = [
  'What other job titles should I search for based on my resume?',
  'Which skills should I improve to qualify for more React Developer jobs?',
  'How can I make my resume stronger for frontend roles?',
  'Which career paths fit my current projects and skills?',
]

export function AssistantPage() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const attachedJobId = params.get('job') || ''
  const [attachedJob, setAttachedJob] = useState<JobItem | null>(null)
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const res = await apiFetch<{ messages: AssistantMessage[] }>('/api/assistant/messages')
        setMessages(res.messages)
        if (attachedJobId) {
          const jr = await apiFetch<{ job: JobItem }>(`/api/jobs/${attachedJobId}`)
          setAttachedJob(jr.job)
          setInput(`Why am I getting a ${jr.job.match_score}% match for ${jr.job.title} at ${jr.job.company}?`)
        }
      } catch {
        // ignore missing job
      } finally {
        setLoading(false)
      }
    })()
  }, [attachedJobId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const send = async (text: string) => {
    if (!text.trim() || sending) return
    setSending(true)
    setInput('')
    try {
      const res = await apiFetch<{ user_message: AssistantMessage; assistant_message: AssistantMessage }>(
        '/api/assistant/chat',
        {
          method: 'POST',
          body: JSON.stringify({ message: text.trim(), job_id: attachedJob?.id || '' }),
        }
      )
      setMessages((prev) => [...prev, res.user_message, res.assistant_message])
    } finally {
      setSending(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void send(input)
  }

  const clear = async () => {
    await apiFetch('/api/assistant/messages', { method: 'DELETE' })
    setMessages([])
  }

  return (
    <div className="flex h-[calc(100vh-120px)] flex-col">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">AI Career Assistant</h1>
          <p className="mt-1 text-sm text-[#5C453B]">
            Grounded in your resume, preferences, and matched listings. Ask about gaps, search titles, or career paths.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => void clear()}
            className="inline-flex items-center gap-1 rounded-md border border-[#DECFC2] bg-white px-3 py-1.5 text-xs font-medium text-[#5C453B] hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear chat
          </button>
        )}
      </div>

      {!user?.has_gemini_key && (
        <div className="mb-3">
          <ApiKeyGuideCard compact />
        </div>
      )}

      {attachedJob && (
        <div className="mb-3 rounded-md border border-[#E5B8B8] bg-[#F9EBEB] px-4 py-2 text-xs text-[#9E2A2B]">
          Context attached: <strong>{attachedJob.title}</strong> at {attachedJob.company} ({attachedJob.match_score}% match)
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-[#DECFC2] bg-white">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#241712]">Ask anything about your job discovery results</p>
              <div className="mx-auto mt-5 grid max-w-2xl gap-2 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => void send(s)}
                    className="rounded-md border border-[#DECFC2] bg-[#F6F1EC] px-3.5 py-2.5 text-left text-xs font-medium text-[#5C453B] transition hover:border-[#9E2A2B] hover:text-[#9E2A2B]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] whitespace-pre-wrap rounded-lg px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#9E2A2B] text-white'
                      : 'border border-[#DECFC2] bg-[#F6F1EC] text-[#241712]'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#DECFC2] bg-[#F6F1EC] px-4 py-2.5 text-xs text-[#5C453B]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9E2A2B]" />
                Thinking...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2 border-t border-[#DECFC2] bg-[#F6F1EC] p-3">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask why a job matched, missing skills, or better role titles..."
            className="flex-1 rounded-md border border-[#DECFC2] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-4 py-2 text-sm font-medium text-white hover:bg-[#7E1F20] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  )
}
