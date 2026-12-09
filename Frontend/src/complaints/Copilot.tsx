import { useEffect, useRef, useState } from 'react'
import { ArrowUp, FileText, Paperclip, UploadCloud } from 'lucide-react'
import { SAMPLE_EMAIL } from './engine'

export interface Msg {
  id: number
  role: 'user' | 'ai'
  text?: string
  file?: { name: string; size: number }
  trace?: string[]
}

function StreamText({ text }: { text: string }) {
  const words = text.split(' ')
  const [n, setN] = useState(0)
  useEffect(() => {
    if (n >= words.length) return
    const t = window.setTimeout(() => setN(n + 1), 20)
    return () => window.clearTimeout(t)
  }, [n, words.length])
  return <>{words.slice(0, n).join(' ')}</>
}

export function Copilot({
  messages,
  thinking,
  busy,
  onSend,
  onFile,
}: {
  messages: Msg[]
  thinking: string[] | null
  busy: boolean
  onSend: (t: string) => void
  onFile: (f: { name: string; size: number }) => void
}) {
  const [draft, setDraft] = useState('')
  const [drag, setDrag] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, thinking])

  const submit = () => {
    const t = draft.trim()
    if (!t || busy) return
    setDraft('')
    onSend(t)
  }
  const take = (f?: File | null) => f && !busy && onFile({ name: f.name, size: f.size })

  return (
    <section
      aria-label="Copilot"
      className="relative flex min-h-[520px] flex-col min-[1000px]:h-full min-[1000px]:min-h-0"
      onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false) }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]) }}
    >
      <header className="flex items-baseline justify-between px-6 pb-3 pt-5">
        <h2 className="font-serif text-xl font-medium italic text-ink">Copilot</h2>
        <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-dim">
          <span className={`h-1.5 w-1.5 rounded-full ${busy ? 'animate-pulse bg-blueink' : 'bg-ink-rule'}`} />
          {busy ? 'reading' : 'idle'}
        </span>
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-4" role="log" aria-live="polite" aria-label="Conversation">
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="cx-rise pl-8">
              <div className="mb-1 text-right font-mono text-[10px] uppercase tracking-widest text-ink-dim">You</div>
              {m.file ? (
                <div className="ml-auto flex w-fit items-center gap-2.5 rounded-lg border border-ink-rule bg-paper px-3 py-2">
                  <FileText className="h-4 w-4 text-vermil" aria-hidden />
                  <div>
                    <div className="max-w-[210px] truncate text-[13px] font-medium">{m.file.name}</div>
                    <div className="font-mono text-[10px] text-ink-dim">PDF · {m.file.size ? `${Math.max(1, Math.round(m.file.size / 1024))} KB` : '184 KB'}</div>
                  </div>
                </div>
              ) : (
                <p className="ml-auto w-fit max-w-full rounded-lg border border-ink-rule bg-paper px-3.5 py-2.5 text-[13px] leading-relaxed text-ink">{m.text}</p>
              )}
            </div>
          ) : (
            <div key={m.id} className="cx-rise border-l-2 border-blueink pl-4">
              <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-blueink">Aegis</div>
              <p className="text-[14px] leading-relaxed text-ink">
                <StreamText text={m.text ?? ''} />
              </p>
              {m.trace && <p className="mt-2 font-mono text-[10px] leading-relaxed text-ink-dim">{m.trace.join(' → ')}</p>}
            </div>
          ),
        )}

        {thinking && (
          <div className="cx-rise border-l-2 border-ink-rule pl-4" aria-label="Working">
            <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-ink-dim">Aegis</div>
            <ul className="space-y-0.5 font-mono text-[11px] text-ink-dim">
              {thinking.map((s) => <li key={s} className="cx-rise">✓ {s}</li>)}
              <li className="cx-caret text-ink">working</li>
            </ul>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {messages.length <= 1 && !busy && (
        <div className="space-y-1.5 px-6 pb-3 text-[13px]">
          <button onClick={() => onSend(SAMPLE_EMAIL)} className="block text-ink underline decoration-ink-rule underline-offset-4 hover:decoration-blueink">
            → Use a sample customer email
          </button>
          <button onClick={() => onFile({ name: 'Zenith_Life_Sciences_Complaint_CC-2026-00154.pdf', size: 188_416 })} className="block text-ink underline decoration-ink-rule underline-offset-4 hover:decoration-blueink">
            → Use a sample complaint PDF
          </button>
        </div>
      )}

      <div className="px-5 pb-5 pt-2">
        <div className="flex items-end gap-1 rounded-xl border border-ink-rule bg-paper p-1.5 focus-within:border-ink">
          <button type="button" aria-label="Attach PDF" onClick={() => fileRef.current?.click()} className="rounded-lg p-2 text-ink-dim hover:bg-desk hover:text-ink">
            <Paperclip className="h-4 w-4" />
          </button>
          <input ref={fileRef} type="file" accept="application/pdf" className="hidden" aria-label="PDF file input" onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
          <textarea
            rows={1}
            value={draft}
            disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }}
            placeholder={busy ? 'Reading…' : 'Paste a complaint, or say “batch number is …”'}
            aria-label="Message to copilot"
            className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent px-1 py-2 text-[13px] text-ink placeholder:text-ink-dim/70 focus:outline-none"
          />
          <button type="button" aria-label="Send" disabled={!draft.trim() || busy} onClick={submit} className="rounded-lg bg-ink p-2 text-paper transition hover:bg-black disabled:bg-[#D3CDBE] disabled:text-[#5E5D54]">
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
      </div>

      {drag && (
        <div className="absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink bg-desk/90" aria-hidden>
          <UploadCloud className="h-7 w-7 text-ink" />
          <span className="font-serif text-xl italic">Drop the complaint PDF</span>
        </div>
      )}
    </section>
  )
}
