import { useState } from 'react'
import { ArrowDown, Check, Link2, Plus, X } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger, Badge, inputCls } from '@/components/ui/primitives'
import { EditableText } from '@/components/shared/EditableText'
import { StatusPill } from '@/components/shared/StatusPill'
import { FACTOR_CATEGORIES } from '@/lib/mockData'
import { cn } from '@/lib/utils'
import type { Factor, SixM, WhyStep } from '@/lib/types'

export function InvestigationCanvas({
  whys,
  factors,
  onWhy,
  onFactors,
}: {
  whys: WhyStep[]
  factors: Factor[]
  onWhy: (id: string, patch: Partial<WhyStep>) => void
  onFactors: (next: Factor[]) => void
}) {
  return (
    <Tabs defaultValue="whys">
      <TabsList>
        <TabsTrigger value="whys">5 Whys Builder</TabsTrigger>
        <TabsTrigger value="fish">Fishbone (6M)</TabsTrigger>
      </TabsList>
      <TabsContent value="whys" className="pt-4">
        <ol className="mx-auto max-w-2xl">
          {whys.map((w, i) => (
            <li key={w.id}>
              <div
                className={cn(
                  'rounded-lg border p-3',
                  w.verified ? 'border-emerald-line bg-emerald-soft/40' : w.isRoot ? 'border-amber-line bg-amber-soft' : 'border-line bg-white',
                  w.isRoot && 'border-l-4',
                )}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className={cn('text-xs font-semibold uppercase tracking-wide', w.isRoot ? 'text-teal' : 'text-muted')}>
                    {w.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <StatusPill status={w.verified ? 'verified' : 'unverified'} short={false} />
                    <button
                      type="button"
                      aria-label={`${w.verified ? 'Unverify' : 'Verify'} ${w.label}`}
                      aria-pressed={w.verified}
                      onClick={() => onWhy(w.id, { verified: !w.verified })}
                      className={cn(
                        'rounded-md border p-1',
                        w.verified ? 'border-emerald-qa bg-emerald-qa text-white' : 'border-line text-slate-400 hover:border-teal hover:text-teal',
                      )}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <EditableText
                  multiline
                  label={`${w.label} text`}
                  value={w.text}
                  onChange={(v) => onWhy(w.id, { text: v, verified: true })}
                />
                <div className="mt-1 flex items-center gap-1.5 px-2">
                  <Link2 className="h-3 w-3 text-muted" aria-hidden />
                  <input
                    aria-label={`${w.label} linked evidence`}
                    value={w.evidence}
                    onChange={(e) => onWhy(w.id, { evidence: e.target.value })}
                    className="rounded-full border border-line bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 hover:border-slate-300 focus:border-teal"
                    size={Math.max(12, w.evidence.length)}
                  />
                </div>
              </div>
              {i < whys.length - 1 && (
                <div className="flex justify-center py-1" aria-hidden>
                  <ArrowDown className="h-4 w-4 text-slate-300" />
                </div>
              )}
            </li>
          ))}
        </ol>
      </TabsContent>

      <TabsContent value="fish" className="pt-4">
        <Fishbone factors={factors} onFactors={onFactors} />
      </TabsContent>
    </Tabs>
  )
}

function Fishbone({ factors, onFactors }: { factors: Factor[]; onFactors: (f: Factor[]) => void }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const add = (cat: SixM) => {
    const t = (drafts[cat] ?? '').trim()
    if (!t) return
    onFactors([...factors, { id: `f-${Date.now()}`, category: cat, text: t, verified: true, fromAI: false }])
    setDrafts({ ...drafts, [cat]: '' })
  }
  const patch = (id: string, p: Partial<Factor>) => onFactors(factors.map((f) => (f.id === id ? { ...f, ...p } : f)))

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {FACTOR_CATEGORIES.map((cat) => (
        <section key={cat} aria-label={cat} className="rounded-lg border border-line bg-white p-3">
          <h3 className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-700">
            {cat}
            <Badge>{factors.filter((f) => f.category === cat).length}</Badge>
          </h3>
          <ul className="space-y-1.5">
            {factors.filter((f) => f.category === cat).map((f) => (
              <li
                key={f.id}
                className={cn(
                  'group flex items-start gap-1 rounded-lg border px-2 py-1.5 text-sm',
                  f.verified ? 'border-emerald-line bg-emerald-soft text-emerald-900' : 'border-amber-line bg-amber-soft text-slate-800',
                )}
              >
                <button
                  type="button"
                  aria-label={`${f.verified ? 'Unverify' : 'Verify'} factor: ${f.text}`}
                  aria-pressed={f.verified}
                  onClick={() => patch(f.id, { verified: !f.verified })}
                  className={cn(
                    'mt-0.5 shrink-0 rounded border p-0.5',
                    f.verified ? 'border-emerald-qa bg-emerald-qa text-white' : 'border-amber-line bg-white text-amber-ai hover:border-teal hover:text-teal',
                  )}
                >
                  <Check className="h-3 w-3" />
                </button>
                <EditableText
                  multiline
                  label={`Factor ${f.text}`}
                  value={f.text}
                  className="px-1 py-0 text-[13px]"
                  onChange={(v) => patch(f.id, { text: v, verified: true })}
                />
                <button
                  type="button"
                  aria-label={`Remove factor: ${f.text}`}
                  onClick={() => onFactors(factors.filter((x) => x.id !== f.id))}
                  className="mt-0.5 shrink-0 rounded p-0.5 text-slate-400 hover:bg-white hover:text-crimson"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          {factors.some((f) => f.category === cat && !f.verified) && (
            <p className="mt-2 text-[11px] text-amber-ai">AI Suggested — Unverified items in amber</p>
          )}
          <form
            className="mt-2 flex gap-1"
            onSubmit={(e) => {
              e.preventDefault()
              add(cat)
            }}
          >
            <input
              aria-label={`Add ${cat} factor`}
              placeholder="Add factor…"
              value={drafts[cat] ?? ''}
              onChange={(e) => setDrafts({ ...drafts, [cat]: e.target.value })}
              className={cn(inputCls, 'py-1 text-xs')}
            />
            <button
              type="submit"
              aria-label={`Add ${cat} factor`}
              className="rounded-lg border border-line px-2 text-slate-600 hover:border-teal hover:text-teal"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </section>
      ))}
    </div>
  )
}
