import { Check } from 'lucide-react'
import { Badge } from '@/components/ui/primitives'
import { EditableText } from '@/components/shared/EditableText'
import { StatusPill } from '@/components/shared/StatusPill'
import { cn } from '@/lib/utils'
import type { DeviationField } from '@/lib/types'

export function DeviationDetails({
  fields,
  onChange,
}: {
  fields: DeviationField[]
  onChange: (key: string, patch: Partial<DeviationField>) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map((f) => (
        <div
          key={f.key}
          className={cn(
            'rounded-lg border p-3 transition-colors',
            f.verified ? 'border-emerald-line bg-emerald-soft/40' : 'border-line bg-white',
            f.wide && 'sm:col-span-2',
          )}
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">{f.label}</span>
            <div className="flex items-center gap-1.5">
              <StatusPill status={f.verified ? 'verified' : 'unverified'} short />
              <button
                type="button"
                aria-label={`${f.verified ? 'Unverify' : 'Verify'} ${f.label}`}
                aria-pressed={f.verified}
                onClick={() => onChange(f.key, { verified: !f.verified })}
                className={cn(
                  'rounded-md border p-1',
                  f.verified
                    ? 'border-emerald-qa bg-emerald-qa text-white'
                    : 'border-line text-slate-400 hover:border-teal hover:text-teal',
                )}
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {f.key === 'sev' ? (
            <div className="flex items-center gap-2 px-2 py-1">
              <Badge tone="crimson" className="text-xs">{f.value}</Badge>
              <select
                aria-label="Severity"
                value={f.value}
                onChange={(e) => onChange(f.key, { value: e.target.value, verified: true })}
                className="rounded-md border border-line bg-white px-2 py-1 text-xs"
              >
                {['Critical', 'Major', 'Minor'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          ) : (
            <EditableText
              value={f.value}
              label={f.label}
              mono={f.mono}
              multiline={f.multiline}
              onChange={(v) => onChange(f.key, { value: v, verified: true })}
            />
          )}
        </div>
      ))}
    </div>
  )
}
