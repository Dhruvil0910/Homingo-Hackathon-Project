import { BadgeCheck, Info, Plus, Trash2 } from 'lucide-react'
import { Badge, Button, Tooltip } from '@/components/ui/primitives'
import { EditableText } from '@/components/shared/EditableText'
import { PEOPLE } from '@/lib/mockData'
import { cn } from '@/lib/utils'
import type { Capa, Priority } from '@/lib/types'

export const capaComplete = (c: Capa) => !!c.owner && !!c.due && c.verified

const initials = (n: string) => n.split(' ').map((p) => p[0]).join('')

export function CapaTable({ capas, onChange }: { capas: Capa[]; onChange: (next: Capa[]) => void }) {
  const patch = (id: string, p: Partial<Capa>) => onChange(capas.map((c) => (c.id === id ? { ...c, ...p } : c)))
  const add = () =>
    onChange([
      ...capas,
      { id: `k-${Date.now()}`, action: '', rationale: 'Added by QA reviewer', owner: '', due: '', priority: 'Medium', verified: false, fromAI: false },
    ])

  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-muted">
              <th className="p-2 pl-3">Action</th>
              <th className="p-2">Rationale</th>
              <th className="p-2">Owner</th>
              <th className="p-2">Due date</th>
              <th className="p-2">Priority</th>
              <th className="p-2">Status</th>
              <th className="p-2"><span className="sr-only">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {capas.map((c) => {
              const done = capaComplete(c)
              const person = PEOPLE.find((p) => p.id === c.owner)
              return (
                <tr key={c.id} className={cn('border-t border-line align-top', done ? 'bg-emerald-soft/40' : c.fromAI ? 'bg-amber-soft' : 'bg-white')}>
                  <td className="w-[28%] p-2 pl-3">
                    <EditableText multiline label="CAPA action" placeholder="Describe action…" value={c.action} onChange={(v) => patch(c.id, { action: v })} />
                  </td>
                  <td className="p-2">
                    <Tooltip content={c.rationale}>
                      <button type="button" className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted hover:bg-white" aria-label={`Rationale: ${c.rationale}`}>
                        <Info className="h-3.5 w-3.5" aria-hidden /> Why?
                      </button>
                    </Tooltip>
                  </td>
                  <td className="p-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold', person ? 'bg-teal text-white' : 'border border-dashed border-slate-300 text-slate-400')}
                      >
                        {person ? initials(person.name) : '?'}
                      </span>
                      <select
                        aria-label="Owner"
                        value={c.owner}
                        onChange={(e) => patch(c.id, { owner: e.target.value })}
                        className={cn('w-32 rounded-md border bg-white px-1.5 py-1 text-xs', c.owner ? 'border-line' : 'border-amber-line text-amber-ai')}
                      >
                        <option value="">Unassigned</option>
                        {PEOPLE.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="p-2">
                    <input
                      type="date"
                      aria-label="Due date"
                      value={c.due}
                      onChange={(e) => patch(c.id, { due: e.target.value })}
                      className={cn('rounded-md border bg-white px-1.5 py-1 font-mono text-xs', c.due ? 'border-line' : 'border-amber-line')}
                    />
                  </td>
                  <td className="p-2">
                    <select
                      aria-label="Priority"
                      value={c.priority}
                      onChange={(e) => patch(c.id, { priority: e.target.value as Priority })}
                      className="rounded-md border border-line bg-white px-1.5 py-1 text-xs"
                    >
                      {(['High', 'Medium', 'Low'] as Priority[]).map((p) => <option key={p}>{p}</option>)}
                    </select>
                  </td>
                  <td className="p-2">
                    <div className="flex flex-col items-start gap-1">
                      {done ? (
                        <Badge tone="emerald">QA Verified</Badge>
                      ) : (
                        <Badge tone="amber">{c.fromAI ? 'AI Suggested' : 'Draft'}</Badge>
                      )}
                      <Tooltip content={!c.owner || !c.due ? 'Set owner and due date before verifying' : c.verified ? 'Click to unverify' : 'Verify this CAPA'}>
                        <span>
                          <Button
                            size="sm"
                            variant={c.verified ? 'outline' : 'primary'}
                            className="h-7"
                            disabled={!c.owner || !c.due || !c.action.trim()}
                            onClick={() => patch(c.id, { verified: !c.verified })}
                          >
                            <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> {c.verified ? 'Unverify' : 'Verify'}
                          </Button>
                        </span>
                      </Tooltip>
                    </div>
                  </td>
                  <td className="p-2">
                    <button aria-label="Delete CAPA row" onClick={() => onChange(capas.filter((x) => x.id !== c.id))} className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-crimson">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              )
            })}
            {capas.length === 0 && (
              <tr><td colSpan={7} className="p-6 text-center text-sm text-muted">No CAPA actions. Add one below.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Button variant="outline" size="sm" className="mt-3" onClick={add}>
        <Plus className="h-3.5 w-3.5" aria-hidden /> Add CAPA row
      </Button>
    </div>
  )
}
