import { useCallback, useEffect, useRef, useState } from 'react'
import { Database } from 'lucide-react'
import { Copilot, type Msg } from './Copilot'
import { LedgerList, REQUIRED, Sheet, SEV_COLOR, emptyFields, isFilled, type Fields, type LedgerEntry } from './Dossier'
import { PDF_TEXT, SAMPLE_EMAIL, analysePdf, analyseText, applyCorrection, replyForAnalysis, type FieldKey, type Patch, type Severity } from './engine'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const INTRO: Msg = {
  id: 1,
  role: 'ai',
  text: 'Ready for a new complaint. Paste the customer email or drop the PDF — I will fill the record in blue, and you confirm what is right.',
}

function hash(s: string): string {
  let out = ''
  for (let seed = 0; seed < 8; seed++) {
    let h = 2166136261 ^ (seed * 16777619)
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    out += (h >>> 0).toString(16).padStart(8, '0')
  }
  return out
}

const SEED: LedgerEntry[] = [
  { id: 'CC-2026-00153', product: 'Paracetamol Tablets 500 mg', sev: 'Minor', hash: hash('CC-2026-00153'), time: '09:12' },
  { id: 'CC-2026-00152', product: 'Atorvastatin Calcium API', sev: 'Major', hash: hash('CC-2026-00152'), time: '08:40' },
]

const STAGES = ['Checking every required field', 'Sealing with integrity hash', 'Entering into the QMS ledger']

export default function ComplaintsApp() {
  const [fields, setFields] = useState<Fields>(emptyFields)
  const [messages, setMessages] = useState<Msg[]>([INTRO])
  const [thinking, setThinking] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState('')
  const [active, setActive] = useState<FieldKey | null>(null)
  const [showSource, setShowSource] = useState(false)
  const [showLedger, setShowLedger] = useState(false)
  const [ledger, setLedger] = useState<LedgerEntry[]>(SEED)
  const [commit, setCommit] = useState<{ stage: number; done: boolean; id: string; hash: string } | null>(null)
  const idRef = useRef(10)
  const nid = () => ++idRef.current
  const push = (m: Omit<Msg, 'id'>) => setMessages((x) => [...x, { ...m, id: nid() }])

  const apply = useCallback((patch: Patch, confirmed = false) => {
    const now = Date.now()
    setFields((prev) => {
      const next = { ...prev }
      Object.entries(patch).forEach(([k, v], i) => {
        if (!v) return
        next[k as FieldKey] = { value: v.value, conf: v.conf, stamp: now + i, delay: i * 260, confirmed, evidence: v.evidence ?? prev[k as FieldKey].evidence }
      })
      return next
    })
  }, [])

  const think = async (steps: string[]) => {
    setThinking([])
    for (const s of steps) {
      await sleep(480)
      setThinking((t) => [...(t ?? []), s])
    }
    await sleep(560)
  }

  const finish = async (patch: Patch, reply: string, trace: string[], confirmed = false) => {
    setThinking(null)
    apply(patch, confirmed)
    push({ role: 'ai', text: reply, trace })
    await sleep(Object.keys(patch).length * 260 + 500)
    setBusy(false)
  }

  const send = async (text: string) => {
    if (busy) return
    setBusy(true)
    push({ role: 'user', text })
    const hasData = Object.values(fields).some((f) => f.value)
    const fix = hasData ? applyCorrection(text) : null
    if (fix) {
      const trace = ['parse_correction', 'update_form_fields']
      await think(trace)
      await finish(fix.patch, `Done. I updated ${fix.fields.join(' and ')} and marked them as confirmed by you.`, trace, true)
    } else if (text.length > 40) {
      const trace = ['extract_entities', 'map_batch_record', 'classify_defect', 'score_risk']
      await think(trace)
      const patch = analyseText(text)
      setSource(text)
      await finish(patch, replyForAnalysis(patch, false), trace)
    } else {
      await think(['intent_check'])
      setThinking(null)
      push({ role: 'ai', text: 'I could not map that to a field. Paste the full complaint, or correct one directly — e.g. “batch number is AMX240602 and quantity is 48 capsules”.' })
      setBusy(false)
    }
  }

  const sendFile = async (file: { name: string; size: number }) => {
    if (busy) return
    setBusy(true)
    push({ role: 'user', file })
    const trace = ['parse_pdf', 'ocr_layout', 'extract_entities', 'classify_defect', 'score_risk']
    await think(trace)
    const patch = analysePdf()
    setSource(PDF_TEXT)
    await finish(patch, replyForAnalysis(patch, true), trace)
  }

  const edit = (k: FieldKey, v: string) =>
    setFields((p) => ({ ...p, [k]: { ...p[k], value: v, stamp: 0, delay: 0, conf: 100, confirmed: true } }))
  const confirm = (k: FieldKey) => setFields((p) => ({ ...p, [k]: { ...p[k], confirmed: !p[k].confirmed } }))
  const setSeverity = (s: Severity) => setFields((p) => ({ ...p, severity: { ...p.severity, value: s, stamp: 0, conf: 100, confirmed: true } }))
  const confirmAll = () =>
    setFields((p) => {
      const n = { ...p }
      ;(Object.keys(n) as FieldKey[]).forEach((k) => { if (isFilled(n[k])) n[k] = { ...n[k], confirmed: true } })
      return n
    })

  const anyData = Object.values(fields).some((f) => f.value)
  const missingCount = REQUIRED.filter((k) => !isFilled(fields[k])).length
  const toConfirm = REQUIRED.filter((k) => isFilled(fields[k]) && !fields[k].confirmed).length
  const ready = anyData && !busy && missingCount === 0 && toConfirm === 0
  const committed = commit?.done
  const nextNo = 154 + ledger.length - SEED.length
  const caseNo = commit?.done ? commit.id : `CC-2026-${String(nextNo).padStart(5, '0')} · draft`

  const stepIdx = committed ? 3 : ready ? 2 : anyData ? 1 : 0
  const steps = ['Intake', 'Triage', 'Review', 'Signed']

  const startCommit = async () => {
    if (!ready) return
    const id = `CC-2026-${String(nextNo).padStart(5, '0')}`
    const h = hash(JSON.stringify(Object.entries(fields).map(([k, f]) => [k, f.value])) + ledger[0].hash)
    setCommit({ stage: 0, done: false, id, hash: h })
    for (let i = 1; i <= STAGES.length; i++) {
      await sleep(750)
      setCommit((c) => (c ? { ...c, stage: i } : c))
    }
    await sleep(300)
    setCommit((c) => (c ? { ...c, done: true } : c))
    setLedger((l) => [{ id, product: fields.product.value, sev: fields.severity.value as Severity, hash: h, time: new Date().toTimeString().slice(0, 5) }, ...l])
  }

  const reset = useCallback(() => {
    setFields(emptyFields())
    setMessages([{ ...INTRO, id: ++idRef.current }])
    setSource('')
    setCommit(null)
    setShowSource(false)
    setBusy(false)
    setThinking(null)
  }, [])

  useEffect(() => {
    if (!commit?.done) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && reset()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [commit?.done, reset])

  // ?demo=email | pdf auto-runs a sample (handy for demos and screenshots)
  const demoRan = useRef(false)
  useEffect(() => {
    if (demoRan.current) return
    const d = new URLSearchParams(window.location.search).get('demo')
    if (d) demoRan.current = true
    if (d === 'email') void send(SAMPLE_EMAIL)
    if (d === 'pdf') void sendFile({ name: 'Zenith_Life_Sciences_Complaint_CC-2026-00154.pdf', size: 188_416 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex min-h-full flex-col bg-desk text-ink min-[1000px]:h-screen min-[1000px]:overflow-hidden">
      <header className="flex items-center justify-between gap-4 border-b border-ink-rule px-6 py-3">
        <div className="flex items-baseline gap-3">
          <span className="font-serif text-xl font-semibold tracking-tight">Aegis</span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-ink-dim sm:inline">QA · complaints</span>
        </div>
        <ol className="flex items-center gap-3 text-[12px]" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} className={`flex items-center gap-3 ${i === stepIdx ? 'font-medium text-ink' : i < stepIdx ? 'text-ink-dim line-through decoration-ink-rule' : 'text-ink-dim/60'}`}>
              <span className={i === stepIdx ? 'border-b border-ink pb-0.5' : ''}>{s}</span>
              {i < steps.length - 1 && <span className="text-ink-rule" aria-hidden>/</span>}
            </li>
          ))}
        </ol>
        <div className="relative">
          <button onClick={() => setShowLedger((v) => !v)} aria-expanded={showLedger} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-ink-dim transition hover:bg-paper hover:text-ink">
            <Database className="h-3.5 w-3.5" aria-hidden /> Ledger <span className="font-mono">{ledger.length}</span>
          </button>
          {showLedger && (
            <div className="cx-rise cx-paper absolute right-0 top-full z-30 mt-2 w-[420px] max-w-[90vw] rounded-md p-4">
              <div className="mb-1 font-serif text-sm italic text-ink-dim">Recent ledger entries</div>
              <LedgerList entries={ledger} />
            </div>
          )}
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 min-[1000px]:min-h-0 min-[1000px]:grid-cols-[minmax(340px,34%)_1fr]">
        <aside className="border-ink-rule bg-desk min-[1000px]:min-h-0 min-[1000px]:border-r">
          <Copilot messages={messages} thinking={thinking} busy={busy} onSend={send} onFile={sendFile} />
        </aside>
        <main className="min-w-0 p-4 min-[1000px]:min-h-0 min-[1000px]:p-6">
          <div className="mx-auto h-full max-w-[940px] min-[1000px]:min-h-0">
            <Sheet
              fields={fields}
              busy={busy}
              anyData={anyData}
              source={source}
              active={active}
              showSource={showSource}
              caseNo={caseNo}
              toConfirm={toConfirm}
              missingCount={missingCount}
              ready={ready}
              onEdit={edit}
              onConfirm={confirm}
              onActive={setActive}
              onSeverity={setSeverity}
              onConfirmAll={confirmAll}
              onToggleSource={() => setShowSource((v) => !v)}
              onCommit={startCommit}
            />
          </div>
        </main>
      </div>

      {commit && (
        <div role="dialog" aria-modal="true" aria-label="Sign and commit" className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]">
          <div className="cx-paper cx-grain cx-rise relative w-full max-w-md rounded-sm p-8">
            {!commit.done ? (
              <>
                <h2 className="font-serif text-2xl font-medium italic">Signing…</h2>
                <ul className="mt-6 space-y-2.5 font-mono text-[12px]">
                  {STAGES.map((s, i) => (
                    <li key={s} className={i <= commit.stage ? 'text-ink' : 'text-ink-dim/60'}>
                      <span className="mr-2">{i < commit.stage ? '✓' : i === commit.stage ? '›' : '·'}</span>{s}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div>
                <div className="cx-stamp mb-5 inline-block rounded-md border-[3px] border-double px-4 py-1 font-serif text-2xl font-semibold uppercase tracking-[0.14em]" style={{ color: '#2F6B4F', borderColor: '#2F6B4F', mixBlendMode: 'multiply' }}>Recorded</div>
                <h2 className="font-serif text-3xl font-medium leading-tight">{fields.product.value}</h2>
                <p className="mt-1 font-mono text-sm text-ink-dim">{commit.id} · Batch {fields.batch.value}</p>
                <p className="mt-1 font-serif text-lg italic" style={{ color: SEV_COLOR[fields.severity.value as Severity] }}>{fields.severity.value} severity</p>
                <div className="mt-6 border-t border-ink-rule pt-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-dim">Integrity hash</div>
                  <div className="mt-1 break-all font-mono text-[11px] leading-relaxed text-ink">{commit.hash}</div>
                </div>
                <button autoFocus onClick={reset} className="mt-7 w-full rounded-md bg-ink py-3 font-serif text-[15px] font-medium italic text-paper hover:bg-black">Log another complaint →</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
