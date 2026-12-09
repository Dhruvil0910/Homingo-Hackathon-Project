import { useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw, StickyNote } from 'lucide-react'
import { Badge, Button, inputCls } from '@/components/ui/primitives'
import type { EvidenceGap } from '@/lib/types'

export function MissingEvidencePanel({
  gaps,
  analysed,
  running,
  onChange,
  onReanalyse,
}: {
  gaps: EvidenceGap[]
  analysed: boolean
  running: boolean
  onChange: (id: string, patch: Partial<EvidenceGap>) => void
  onReanalyse: () => void
}) {
  const [openNote, setOpenNote] = useState<string | null>(null)
  const open = gaps.filter((g) => !g.checked).length
  const hasAddedInfo = gaps.some((g) => g.checked || g.note.trim())

  return (
    <section aria-label="Missing evidence" className="rounded-lg border border-amber-line bg-amber-soft p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-ai">
          <AlertTriangle className="h-4 w-4" aria-hidden /> Missing Evidence
        </h2>
        <Badge tone="amber" aria-label={`${open} open gaps`}>{open} open</Badge>
      </div>

      {!analysed ? (
        <p className="text-sm text-slate-600">Evidence gaps will be flagged here after AI analysis.</p>
      ) : (
        <>
          <ul className="space-y-2">
            {gaps.map((g) => (
              <li key={g.id} className="rounded-lg border border-amber-line bg-white p-3">
                <div className="flex items-start gap-2">
                  <input
                    id={`gap-${g.id}`}
                    type="checkbox"
                    checked={g.checked}
                    onChange={(e) => onChange(g.id, { checked: e.target.checked })}
                    className="mt-0.5 h-4 w-4 accent-teal"
                  />
                  <label
                    htmlFor={`gap-${g.id}`}
                    className={`flex-1 text-sm ${g.checked ? 'text-slate-400 line-through' : 'text-slate-800'}`}
                  >
                    {g.label}
                    {g.required && <span className="ml-1.5 text-[11px] font-medium text-amber-ai no-underline">required</span>}
                  </label>
                  <button
                    type="button"
                    onClick={() => setOpenNote(openNote === g.id ? null : g.id)}
                    aria-expanded={openNote === g.id}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted hover:bg-slate-100"
                  >
                    <StickyNote className="h-3 w-3" aria-hidden />
                    {g.note ? 'Edit note' : 'Add clarifying note'}
                  </button>
                </div>
                {(openNote === g.id || g.note) && openNote === g.id && (
                  <textarea
                    value={g.note}
                    onChange={(e) => onChange(g.id, { note: e.target.value })}
                    rows={2}
                    placeholder="Describe what was found or where the document lives…"
                    className={`${inputCls} mt-2`}
                    aria-label={`Clarifying note for ${g.label}`}
                  />
                )}
                {openNote !== g.id && g.note && (
                  <p className="mt-1.5 pl-6 text-xs italic text-muted">“{g.note}”</p>
                )}
              </li>
            ))}
          </ul>
          <Button
            variant="amber"
            className="mt-3 w-full"
            disabled={running || !hasAddedInfo}
            onClick={onReanalyse}
            aria-label="Re-analyse with added info"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />}
            Re-analyse with Added Info
          </Button>
          {!hasAddedInfo && <p className="mt-1.5 text-center text-xs text-muted">Check off an item or add a note to re-analyse.</p>}
        </>
      )}
    </section>
  )
}
