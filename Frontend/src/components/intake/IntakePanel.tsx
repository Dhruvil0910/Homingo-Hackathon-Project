import { useRef, useState } from 'react'
import { CheckCircle2, FileText, Loader2, Mail, Sparkles, Upload, X, ClipboardPaste } from 'lucide-react'
import { Button, Progress, Tabs, TabsContent, TabsList, TabsTrigger, inputCls } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { EMAILS, SAMPLE_INCIDENT } from '@/lib/mockData'
import type { RunState } from '@/lib/useRunner'

type Mode = 'pdf' | 'text' | 'email'

function fmtSize(b: number) {
  return b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`
}

export function ProgressLog({ run }: { run: RunState }) {
  if (!run.kind) return null
  const pct = Math.round((Math.min(run.step, run.steps.length) / run.steps.length) * 100)
  return (
    <div className="rounded-lg border border-line bg-white p-3" aria-live="polite">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">{run.kind === 'analysis' ? 'AI analysis' : 'Re-analysis'}</span>
        <span className="font-mono text-muted">{pct}%</span>
      </div>
      <Progress value={pct} />
      <ol className="mt-3 space-y-1.5">
        {run.steps.map((s, i) => {
          const done = i < run.step
          const active = i === run.step && run.running
          return (
            <li key={s} className={cn('flex items-center gap-2 text-sm', done || active ? 'text-slate-800' : 'text-slate-400')}>
              {done ? (
                <CheckCircle2 className="h-4 w-4 text-teal" aria-label="done" />
              ) : active ? (
                <Loader2 className="h-4 w-4 animate-spin text-teal" aria-label="in progress" />
              ) : (
                <span className="ml-1 mr-1 h-2 w-2 rounded-full bg-slate-300" aria-hidden />
              )}
              {s}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function IntakePanel({
  run,
  analysed,
  onRun,
}: {
  run: RunState
  analysed: boolean
  onRun: () => void
}) {
  const [mode, setMode] = useState<Mode>('text')
  const [file, setFile] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [text, setText] = useState('')
  const [emailId, setEmailId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const hasInput = mode === 'pdf' ? !!file : mode === 'text' ? text.trim().length > 0 : !!emailId
  const busy = run.running

  const pickFile = (f?: File | null) => {
    if (f) setFile(f)
  }

  return (
    <section aria-label="Intake" className="space-y-3">
      <div className="rounded-lg border border-line bg-white">
        <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
          <TabsList className="px-2">
            <TabsTrigger value="pdf"><Upload className="h-3.5 w-3.5" aria-hidden />Upload PDF</TabsTrigger>
            <TabsTrigger value="text"><ClipboardPaste className="h-3.5 w-3.5" aria-hidden />Paste Text</TabsTrigger>
            <TabsTrigger value="email"><Mail className="h-3.5 w-3.5" aria-hidden />Email Drafts</TabsTrigger>
          </TabsList>

          <TabsContent value="pdf" className="p-4">
            {file ? (
              <div className="flex items-center gap-3 rounded-lg border border-line bg-slate-50 p-3">
                <FileText className="h-5 w-5 text-teal" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{file.name}</div>
                  <div className="font-mono text-xs text-muted">{fmtSize(file.size)}</div>
                </div>
                <button
                  aria-label="Remove file"
                  onClick={() => setFile(null)}
                  className="rounded-md p-1 text-muted hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); pickFile(e.dataTransfer.files[0]) }}
                className={cn(
                  'flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center transition-colors',
                  drag ? 'border-teal bg-teal-soft' : 'border-slate-300 hover:border-teal hover:bg-slate-50',
                )}
                aria-label="Upload PDF: drag and drop or click to browse"
              >
                <Upload className="h-5 w-5 text-muted" aria-hidden />
                <span className="text-sm font-medium text-slate-700">Drag &amp; drop a deviation report PDF</span>
                <span className="text-xs text-muted">or click to browse</span>
              </button>
            )}
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
              aria-label="PDF file input"
            />
          </TabsContent>

          <TabsContent value="text" className="space-y-2 p-4">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder="Paste incident text from the deviation form, email or lab notebook…"
              className={cn(inputCls, 'resize-y leading-relaxed')}
              aria-label="Incident text"
            />
            <Button variant="outline" size="sm" onClick={() => setText(SAMPLE_INCIDENT)}>
              Load sample
            </Button>
          </TabsContent>

          <TabsContent value="email" className="p-2">
            <ul role="listbox" aria-label="Synced email drafts" className="space-y-1">
              {EMAILS.map((m) => {
                const sel = emailId === m.id
                return (
                  <li key={m.id} role="option" aria-selected={sel}>
                    <button
                      type="button"
                      onClick={() => setEmailId(m.id)}
                      className={cn(
                        'w-full rounded-lg border p-3 text-left transition-colors',
                        sel ? 'border-teal bg-teal-soft' : 'border-transparent hover:bg-slate-50',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">{m.subject}</span>
                        {sel && <CheckCircle2 className="h-4 w-4 shrink-0 text-teal" aria-hidden />}
                      </div>
                      <div className="mt-0.5 flex flex-wrap justify-between gap-x-2 text-xs text-muted">
                        <span className="truncate">{m.sender}</span>
                        <span className="font-mono">{m.timestamp}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">{m.preview}</p>
                    </button>
                  </li>
                )
              })}
            </ul>
          </TabsContent>
        </Tabs>
      </div>

      <Button className="w-full" disabled={!hasInput || busy} onClick={onRun} aria-label="Run AI Analysis">
        {busy && run.kind === 'analysis' ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Sparkles className="h-4 w-4" aria-hidden />
        )}
        {analysed ? 'Re-run AI Analysis' : 'Run AI Analysis'}
      </Button>
      {!hasInput && !busy && (
        <p className="text-center text-xs text-muted">Add a PDF, paste text or select an email to begin.</p>
      )}

      <ProgressLog run={run} />
    </section>
  )
}
