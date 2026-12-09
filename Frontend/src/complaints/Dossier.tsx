import { useEffect, useState } from 'react'
import { Check, CheckCheck, FileSearch } from 'lucide-react'
import { SEVERITY_SCORE, SITES, type FieldKey, type Severity } from './engine'

export interface FieldState {
  value: string
  conf: number
  stamp: number
  delay: number
  confirmed: boolean
  evidence?: string
}
export type Fields = Record<FieldKey, FieldState>

export const emptyFields = (): Fields =>
  Object.fromEntries(
    (['source', 'customer', 'product', 'strength', 'batch', 'qty', 'mfg', 'expiry', 'site', 'npm', 'category', 'summary', 'severity', 'nextAction', 'risk'] as FieldKey[]).map((k) => [
      k,
      { value: '', conf: 0, stamp: 0, delay: 0, confirmed: false },
    ]),
  ) as Fields

export const REQUIRED: FieldKey[] = ['customer', 'product', 'batch', 'qty', 'mfg', 'category', 'summary', 'site', 'severity']
export const isFilled = (f: FieldState) => f.value.trim() !== '' && f.value !== 'Not provided'
export interface LedgerEntry { id: string; product: string; sev: Severity; hash: string; time: string }

export const SEV_COLOR: Record<Severity, string> = { Critical: '#D9411E', Major: '#B7791F', Minor: '#2F6B4F' }

interface Def { key: FieldKey; label: string; kind?: 'select' | 'area'; span?: number; mono?: boolean }
const PRODUCT_DEFS: Def[] = [
  { key: 'customer', label: 'Customer' },
  { key: 'source', label: 'Source' },
  { key: 'product', label: 'Product' },
  { key: 'strength', label: 'Strength / grade' },
  { key: 'batch', label: 'Batch / lot', mono: true },
  { key: 'qty', label: 'Affected quantity' },
  { key: 'mfg', label: 'Manufactured', mono: true },
  { key: 'expiry', label: 'Expiry', mono: true },
  { key: 'site', label: 'Site block', kind: 'select' },
]
const DEFECT_DEFS: Def[] = [
  { key: 'category', label: 'Category', span: 3 },
  { key: 'npm', label: 'Impacted non-product materials', span: 3 },
  { key: 'summary', label: 'Structured defect summary', kind: 'area', span: 6 },
]
const SPAN: Record<number, string> = { 3: 'xl:col-span-3', 6: 'col-span-2 xl:col-span-6' }

function FieldLine({ def, f, onEdit, onActive, onConfirm }: { def: Def; f: FieldState; onEdit: (k: FieldKey, v: string) => void; onActive: (k: FieldKey | null) => void; onConfirm: (k: FieldKey) => void }) {
  const [shown, setShown] = useState(f.value)
  useEffect(() => {
    if (!f.stamp) { setShown(f.value); return }
    let iv: number | undefined
    setShown('')
    const to = window.setTimeout(() => {
      let i = 0
      iv = window.setInterval(() => {
        i += 2
        setShown(f.value.slice(0, i))
        if (i >= f.value.length) window.clearInterval(iv)
      }, 16)
    }, f.delay)
    return () => { window.clearTimeout(to); window.clearInterval(iv) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.stamp])

  const typing = f.stamp !== 0 && shown !== f.value
  const missing = f.value === 'Not provided' || (REQUIRED.includes(def.key) && f.stamp !== 0 && !f.value)
  const low = !missing && f.value !== '' && !f.confirmed && f.conf > 0 && f.conf < 60
  const hasValue = f.value !== ''
  const ink = f.confirmed ? 'text-ink' : 'text-blueink'
  const rule = missing ? 'border-vermil border-dashed' : low ? 'border-ochre border-dashed' : 'border-ink-rule hover:border-ink-dim focus-within:border-ink'
  const common = {
    id: `f-${def.key}`,
    value: shown,
    disabled: typing,
    onFocus: () => onActive(def.key),
    onBlur: () => onActive(null),
    onChange: (e: { target: { value: string } }) => { setShown(e.target.value); onEdit(def.key, e.target.value) },
  }
  const cls = `w-full bg-transparent py-1.5 text-[15px] focus:outline-none disabled:opacity-100 ${ink} ${def.mono ? 'font-mono text-[14px]' : ''} ${typing ? 'cx-caret' : ''}`
  return (
    <div className={`xl:col-span-2 ${def.span ? SPAN[def.span] : ''}`} onMouseEnter={() => onActive(def.key)} onMouseLeave={() => onActive(null)}>
      <div className="flex items-center justify-between">
        <label htmlFor={`f-${def.key}`} className="text-[10px] font-medium uppercase tracking-[0.14em] text-ink-dim">{def.label}</label>
        <span className="flex items-center gap-1.5">
          {missing && <span className="font-mono text-[9px] uppercase text-vermil">missing</span>}
          {low && <span className="font-mono text-[9px] uppercase text-ochre">verify</span>}
          {hasValue && !missing && (
            <button
              type="button"
              onClick={() => onConfirm(def.key)}
              aria-pressed={f.confirmed}
              aria-label={f.confirmed ? `${def.label} confirmed. Click to undo` : `Confirm ${def.label}`}
              title={f.confirmed ? 'Confirmed by reviewer' : `AI ${f.conf}% — click to confirm`}
              className={`flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[9px] transition ${f.confirmed ? 'bg-moss text-paper' : 'border border-blueink/40 text-blueink hover:bg-blueink hover:text-paper'}`}
            >
              {f.confirmed ? <Check className="h-2.5 w-2.5" /> : f.conf}
            </button>
          )}
        </span>
      </div>
      <div className={`border-b transition-colors ${rule}`}>
        {def.kind === 'select' ? (
          <select {...common} className={cls} onChange={(e) => { setShown(e.target.value); onEdit(def.key, e.target.value) }}>
            {!SITES.includes(f.value) && <option value={f.value}>{f.value || '—'}</option>}
            {SITES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        ) : def.kind === 'area' ? (
          <textarea {...common} rows={2} className={cls + ' resize-none text-[14px] leading-relaxed'} />
        ) : (
          <input {...common} className={cls} />
        )}
      </div>
    </div>
  )
}

function Stamp({ severity }: { severity: Severity | null }) {
  if (!severity) {
    return <div className="inline-block -rotate-6 rounded border-[3px] border-dashed border-ink-dim/50 px-4 py-1 font-serif text-2xl uppercase tracking-[0.14em] text-ink-dim">Unrated</div>
  }
  const c = SEV_COLOR[severity]
  return (
    <div key={severity} className="cx-stamp inline-block rounded-md border-[3px] border-double px-4 py-1 font-serif text-[28px] font-semibold uppercase tracking-[0.1em]" style={{ color: c, borderColor: c, mixBlendMode: 'multiply' }}>
      {severity}
    </div>
  )
}

function SourceText({ source, fields, active }: { source: string; fields: Fields; active: FieldKey | null }) {
  const ranges = (Object.keys(fields) as FieldKey[])
    .map((k) => ({ k, ev: fields[k].evidence }))
    .filter((x): x is { k: FieldKey; ev: string } => !!x.ev && source.includes(x.ev))
    .map((x) => ({ k: x.k, s: source.indexOf(x.ev), e: source.indexOf(x.ev) + x.ev.length }))
    .sort((a, b) => a.s - b.s)
  const parts: { t: string; k?: FieldKey }[] = []
  let cur = 0
  for (const r of ranges) {
    if (r.s < cur) continue
    if (r.s > cur) parts.push({ t: source.slice(cur, r.s) })
    parts.push({ t: source.slice(r.s, r.e), k: r.k })
    cur = r.e
  }
  if (cur < source.length) parts.push({ t: source.slice(cur) })
  return (
    <p className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-ink-dim">
      {parts.map((p, i) =>
        p.k ? (
          <mark key={i} className={`px-0.5 transition-colors ${active === p.k ? 'bg-blueink text-paper' : 'bg-blueink/10 text-blueink'}`}>{p.t}</mark>
        ) : <span key={i}>{p.t}</span>,
      )}
    </p>
  )
}

export function Sheet(props: {
  fields: Fields
  busy: boolean
  anyData: boolean
  source: string
  active: FieldKey | null
  showSource: boolean
  caseNo: string
  toConfirm: number
  ready: boolean
  missingCount: number
  onEdit: (k: FieldKey, v: string) => void
  onConfirm: (k: FieldKey) => void
  onActive: (k: FieldKey | null) => void
  onSeverity: (s: Severity) => void
  onConfirmAll: () => void
  onToggleSource: () => void
  onCommit: () => void
}) {
  const { fields: f, busy, anyData, source, active, showSource, toConfirm, ready } = props
  const sev = (f.severity.value as Severity) || null
  const score = sev ? SEVERITY_SCORE[sev] : 0

  const footerNote = busy
    ? 'Aegis is writing in blue…'
    : !anyData
      ? 'Nothing to sign yet.'
      : props.missingCount
        ? `${props.missingCount} required field${props.missingCount > 1 ? 's' : ''} still empty`
        : toConfirm
          ? `${toConfirm} value${toConfirm > 1 ? 's' : ''} still in blue — confirm to sign`
          : 'Every required value is confirmed.'

  return (
    <div className="cx-paper cx-grain relative flex h-full min-h-0 flex-col rounded-sm">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-ink-rule px-8 pb-4 pt-6">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-dim">Customer complaint record · {props.caseNo}</div>
          <h1 className="mt-1 truncate font-serif text-[30px] font-medium leading-tight text-ink">
            {f.product.value || <span className="italic text-ink-dim">New complaint</span>}
          </h1>
        </div>
        <div className="flex items-center gap-2 pb-1">
          <button onClick={props.onToggleSource} disabled={!source} aria-pressed={showSource} className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition disabled:opacity-60 disabled:text-ink-dim ${showSource ? 'border-ink bg-ink text-paper' : 'border-ink-rule text-ink hover:border-ink'}`}>
            <FileSearch className="h-3.5 w-3.5" aria-hidden /> Source
          </button>
          <button onClick={props.onConfirmAll} disabled={!toConfirm || busy} className="inline-flex items-center gap-1.5 rounded-md border border-ink-rule px-2.5 py-1.5 text-xs text-ink transition hover:border-ink disabled:text-ink-dim disabled:opacity-70">
            <CheckCheck className="h-3.5 w-3.5" aria-hidden /> Confirm all{toConfirm ? ` (${toConfirm})` : ''}
          </button>
        </div>
      </header>

      {showSource && (
        <div className="cx-rise absolute inset-x-0 top-[92px] z-10 max-h-[60%] overflow-y-auto border-b border-ink bg-paper px-8 py-5 shadow-[0_18px_30px_-18px_rgba(40,30,10,.4)]">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-blueink">Source text · hover a field below to trace it</div>
          <SourceText source={source} fields={f} active={active} />
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-8 py-4">
        {!anyData && (
          <p className="font-serif text-[15px] italic text-ink-dim">
            Blank record. Paste an email or drop a PDF into the copilot — Aegis fills this in, in blue. You confirm each value, and it turns black.
          </p>
        )}

        <section aria-label="Product and batch">
          <h2 className="mb-2 font-serif text-sm italic text-ink-dim">I · Product &amp; batch</h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 xl:grid-cols-6">
            {PRODUCT_DEFS.map((d) => <FieldLine key={d.key} def={d} f={f[d.key]} onEdit={props.onEdit} onActive={props.onActive} onConfirm={props.onConfirm} />)}
          </div>
        </section>

        <section aria-label="Defect">
          <h2 className="mb-2 font-serif text-sm italic text-ink-dim">II · Defect</h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 xl:grid-cols-6">
            {DEFECT_DEFS.map((d) => <FieldLine key={d.key} def={d} f={f[d.key]} onEdit={props.onEdit} onActive={props.onActive} onConfirm={props.onConfirm} />)}
          </div>
        </section>

        <section aria-label="Assessment" className="border-t border-ink-rule pt-4">
          <h2 className="mb-2 font-serif text-sm italic text-ink-dim">III · Assessment</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr_1.2fr]">
            <div>
              <Stamp severity={sev} />
              <div className="mt-4 h-px w-full bg-ink-rule">
                <div className="h-[3px] -translate-y-px transition-all duration-700" style={{ width: `${score}%`, background: sev ? SEV_COLOR[sev] : 'transparent' }} />
              </div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-ink-dim">
                <span>risk {sev ? score : '—'}/100</span>
                <span className="flex gap-2" role="group" aria-label="Severity">
                  {(['Critical', 'Major', 'Minor'] as Severity[]).map((x) => (
                    <button key={x} onClick={() => props.onSeverity(x)} aria-pressed={sev === x} title={x} className={`transition hover:text-ink ${sev === x ? 'text-ink underline underline-offset-2' : ''}`}>{x.slice(0, 3)}</button>
                  ))}
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-ink-dim">Suggested next action</div>
              <p className={`mt-1 font-serif text-[18px] leading-snug ${f.nextAction.value ? 'text-blueink' : 'text-ink-dim'}`}>{f.nextAction.value || 'Awaiting analysis'}</p>
            </div>
            <div>
              <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-ink-dim">Reasoning</div>
              <p className={`mt-1 text-[13px] leading-relaxed ${f.risk.value ? 'text-blueink' : 'text-ink-dim'}`}>{f.risk.value || 'Awaiting analysis'}</p>
            </div>
          </div>
        </section>
      </div>

      <footer className="flex items-center justify-between gap-4 border-t border-ink-rule px-8 py-4">
        <p className="min-w-0 truncate text-[13px] text-ink-dim" aria-live="polite">{footerNote}</p>
        <button
          onClick={props.onCommit}
          disabled={!ready}
          aria-label="Sign and commit to QMS ledger"
          className="shrink-0 rounded-md bg-ink px-5 py-2.5 font-serif text-[15px] font-medium italic text-paper transition hover:bg-black disabled:cursor-not-allowed disabled:bg-[#D3CDBE] disabled:text-[#5E5D54]"
        >
          Sign &amp; commit →
        </button>
      </footer>
    </div>
  )
}

export function LedgerList({ entries }: { entries: LedgerEntry[] }) {
  return (
    <ul className="divide-y divide-ink-rule">
      {entries.map((e, i) => (
        <li key={e.id} className="cx-rise flex items-center gap-3 py-2.5 text-xs">
          <span className="font-mono font-medium text-ink">{e.id}</span>
          <span className="min-w-0 flex-1 truncate text-ink-dim">{e.product}</span>
          <span className="font-serif italic" style={{ color: SEV_COLOR[e.sev] }}>{e.sev}</span>
          <span className="font-mono text-[10px] text-ink-dim">{e.hash.slice(0, 8)}</span>
          {i === 0 && <span className="font-mono text-[9px] uppercase text-moss">head</span>}
        </li>
      ))}
    </ul>
  )
}
