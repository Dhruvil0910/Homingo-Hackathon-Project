import { ShieldCheck, ShieldAlert } from 'lucide-react'
import { Button, Tooltip } from '@/components/ui/primitives'

export interface GuardrailCounts {
  causes: number
  capas: number
  gaps: number
  noRoot?: boolean
}

/** Single source of truth for what blocks approval. Empty array = approvable. */
export function guardrailReasons(c: GuardrailCounts, analysed: boolean): string[] {
  if (!analysed) return ['Run AI Analysis first']
  const r: string[] = []
  if (c.causes) r.push(`${c.causes} AI-suggested cause${c.causes > 1 ? 's' : ''} still need QA verification`)
  if (c.noRoot) r.push('No verified root cause — every cause was rejected')
  if (c.capas) r.push(`${c.capas} CAPA${c.capas > 1 ? 's' : ''} unassigned or unverified (owner, due date, verification)`)
  if (c.gaps) r.push(`${c.gaps} required evidence gap${c.gaps > 1 ? 's' : ''} open`)
  return r
}

export function GuardrailFooter({
  counts,
  analysed,
  openGaps,
  onApprove,
}: {
  counts: GuardrailCounts
  analysed: boolean
  openGaps: number
  onApprove: () => void
}) {
  const reasons = guardrailReasons(counts, analysed)
  const blocked = reasons.length > 0
  return (
    <div
      role="region"
      aria-label="Approval guardrail"
      aria-live="polite"
      className="sticky bottom-0 z-30 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white px-4 py-3"
    >
      <div className="flex min-w-0 items-start gap-2 text-sm">
        {blocked ? (
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-ai" aria-hidden />
        ) : (
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-qa" aria-hidden />
        )}
        <div className="min-w-0">
          {blocked ? (
            <ul className="space-y-0.5">
              {reasons.map((r) => (
                <li key={r} className={analysed ? 'text-slate-700' : 'text-muted'}>{r}</li>
              ))}
              {analysed && openGaps > counts.gaps && (
                <li className="text-xs text-muted">{openGaps - counts.gaps} optional evidence gap(s) open (non-blocking)</li>
              )}
            </ul>
          ) : (
            <span className="font-medium text-emerald-qa">All AI outputs QA-verified — ready to approve</span>
          )}
        </div>
      </div>
      <Tooltip content={blocked ? `Approval blocked: ${reasons.join('; ')}.` : 'Everything is verified. Approve to save.'}>
        {/* span wrapper so the tooltip still fires on a disabled button */}
        <span tabIndex={blocked ? 0 : -1}>
          <Button disabled={blocked} onClick={onApprove} aria-label="Approve and save investigation">
            Approve &amp; Save Investigation
          </Button>
        </span>
      </Tooltip>
    </div>
  )
}
