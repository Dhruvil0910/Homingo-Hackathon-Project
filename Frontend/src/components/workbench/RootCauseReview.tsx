import { useState } from 'react'
import { BadgeCheck, Pencil, Plus, Undo2, X, XCircle, Paperclip } from 'lucide-react'
import { Button, Dialog, DialogContent, Badge, inputCls } from '@/components/ui/primitives'
import { EditableText } from '@/components/shared/EditableText'
import { StatusPill } from '@/components/shared/StatusPill'
import { cn } from '@/lib/utils'
import type { RootCause } from '@/lib/types'

export function RootCauseReview({
  causes,
  contributing,
  onCause,
  onContributing,
}: {
  causes: RootCause[]
  contributing: string[]
  onCause: (id: string, patch: Partial<RootCause>) => void
  onContributing: (next: string[]) => void
}) {
  const [verifyId, setVerifyId] = useState<string | null>(null)
  const [rejectId, setRejectId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [newChip, setNewChip] = useState('')

  const verifying = causes.find((c) => c.id === verifyId)
  const rejecting = causes.find((c) => c.id === rejectId)

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {causes.map((c) => {
          const editing = editId === c.id
          return (
            <li
              key={c.id}
              className={cn(
                'rounded-lg border p-4 transition-colors',
                c.status === 'verified' && 'border-emerald-line bg-emerald-soft/50',
                c.status === 'rejected' && 'border-slate-200 bg-slate-100 opacity-70',
                c.status === 'unverified' && 'border-amber-line bg-white',
              )}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="slate" className="font-mono">RC-{c.id.slice(1).padStart(2, '0')}</Badge>
                  <span className="text-xs text-muted">AI confidence <span className="font-mono">{c.confidence}%</span></span>
                </div>
                <StatusPill status={c.status} />
              </div>

              {editing ? (
                <div className="space-y-2">
                  <EditableText multiline label="Cause title" value={c.title} className="border-line font-medium" onChange={(v) => onCause(c.id, { title: v })} />
                  <EditableText multiline label="Cause rationale" value={c.rationale} className="border-line" onChange={(v) => onCause(c.id, { rationale: v })} />
                  <Button size="sm" variant="outline" onClick={() => setEditId(null)}>Done editing</Button>
                </div>
              ) : (
                <>
                  <h3 className={cn('text-sm font-semibold text-slate-900', c.status === 'rejected' && 'line-through')}>{c.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{c.rationale}</p>
                </>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 text-muted" aria-hidden />
                {c.evidenceRefs.length ? (
                  c.evidenceRefs.map((r) => (
                    <span key={r} className="rounded-full border border-line bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600">{r}</span>
                  ))
                ) : (
                  <span className="rounded-full border border-amber-line bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber-ai">
                    No supporting evidence found
                  </span>
                )}
              </div>

              {c.status === 'rejected' && c.rejectReason && (
                <p className="mt-2 rounded-md bg-white/70 px-2 py-1 text-xs text-slate-600">
                  <span className="font-medium">Rejected:</span> {c.rejectReason}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                {c.status === 'rejected' ? (
                  <Button size="sm" variant="outline" onClick={() => onCause(c.id, { status: 'unverified', rejectReason: undefined })}>
                    <Undo2 className="h-3.5 w-3.5" aria-hidden /> Restore
                  </Button>
                ) : (
                  <>
                    <Button size="sm" disabled={c.status === 'verified'} onClick={() => setVerifyId(c.id)}>
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verify with Evidence
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditId(editing ? null : c.id)
                        // editing a verified cause invalidates verification
                        if (!editing && c.status === 'verified') onCause(c.id, { status: 'unverified' })
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setRejectId(c.id)}>
                      <XCircle className="h-3.5 w-3.5" aria-hidden /> Reject
                    </Button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Contributing factors</h3>
        <ul className="flex flex-wrap gap-1.5">
          {contributing.map((t, i) => (
            <li key={`${t}-${i}`} className="flex items-center gap-1 rounded-full border border-line bg-white py-0.5 pl-3 pr-1 text-xs text-slate-700">
              {t}
              <button
                aria-label={`Remove contributing factor ${t}`}
                onClick={() => onContributing(contributing.filter((_, j) => j !== i))}
                className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-crimson"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
          <li>
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault()
                const t = newChip.trim()
                if (t) onContributing([...contributing, t])
                setNewChip('')
              }}
            >
              <input aria-label="Add contributing factor" placeholder="Add…" value={newChip} onChange={(e) => setNewChip(e.target.value)} className={cn(inputCls, 'h-7 w-32 rounded-full py-0 text-xs')} />
              <button type="submit" aria-label="Add contributing factor" className="rounded-full border border-line p-1 text-slate-600 hover:text-teal">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </li>
        </ul>
      </div>

      {/* Verify sheet — keyed so its local state resets per cause */}
      <Dialog open={!!verifying} onOpenChange={(o) => !o && setVerifyId(null)}>
        {verifying && (
          <VerifySheet
            key={verifying.id}
            cause={verifying}
            onConfirm={(refs) => {
              onCause(verifying.id, { status: 'verified', evidenceRefs: refs })
              setVerifyId(null)
            }}
          />
        )}
      </Dialog>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejectId(null)}>
        {rejecting && (
          <RejectDialog
            key={rejecting.id}
            cause={rejecting}
            onConfirm={(reason) => {
              onCause(rejecting.id, { status: 'rejected', rejectReason: reason })
              setRejectId(null)
              setEditId(null)
            }}
          />
        )}
      </Dialog>
    </div>
  )
}

function VerifySheet({ cause, onConfirm }: { cause: RootCause; onConfirm: (refs: string[]) => void }) {
  const [refs, setRefs] = useState<string[]>(cause.evidenceRefs)
  const [draft, setDraft] = useState('')
  const [ack, setAck] = useState(false)
  const addRef = () => {
    const t = draft.trim()
    if (t) setRefs([...refs, t])
    setDraft('')
  }
  const canConfirm = refs.length > 0 && ack
  return (
    <DialogContent sheet title="Verify with Evidence" description="Attach or confirm supporting evidence. At least one reference is required.">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="rounded-lg border border-line bg-slate-50 p-3 text-sm text-slate-700">{cause.title}</div>
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Evidence references</div>
          {refs.length === 0 && <p className="mb-2 text-sm text-amber-ai">No evidence attached yet.</p>}
          <ul className="mb-2 flex flex-wrap gap-1.5">
            {refs.map((r) => (
              <li key={r} className="flex items-center gap-1 rounded-full border border-line bg-white py-0.5 pl-2 pr-1 font-mono text-[11px]">
                {r}
                <button aria-label={`Remove ${r}`} onClick={() => setRefs(refs.filter((x) => x !== r))} className="rounded-full p-0.5 hover:bg-slate-100">
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addRef() }}>
            <input aria-label="Evidence reference" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Batch record p.7, Interview – A. Okafor" className={inputCls} />
            <Button type="submit" variant="outline" size="sm" className="h-auto"><Plus className="h-4 w-4" aria-hidden />Attach</Button>
          </form>
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 h-4 w-4 accent-teal" />
          I have reviewed the attached evidence and confirm it supports this cause.
        </label>
      </div>
      <div className="flex justify-end gap-2 border-t border-line p-4">
        <Button disabled={!canConfirm} onClick={() => onConfirm(refs)}>Confirm &amp; Verify</Button>
      </div>
    </DialogContent>
  )
}

function RejectDialog({ cause, onConfirm }: { cause: RootCause; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  return (
    <DialogContent title="Reject AI-suggested cause" description={cause.title}>
      <div className="space-y-2 p-4">
        <label htmlFor="reject-reason" className="text-sm font-medium text-slate-700">Reason for rejection (required)</label>
        <textarea id="reject-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="e.g. No evidence; contradicted by column log." />
      </div>
      <div className="flex justify-end gap-2 border-t border-line p-4">
        <Button variant="danger" disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>Reject cause</Button>
      </div>
    </DialogContent>
  )
}
