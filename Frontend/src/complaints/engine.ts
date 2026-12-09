/** Mock "AI" for the complaints module: regex-driven extraction + canned risk knowledge. No backend. */

export type FieldKey =
  | 'source' | 'customer' | 'product' | 'strength' | 'batch' | 'qty' | 'mfg' | 'expiry'
  | 'site' | 'npm' | 'category' | 'summary' | 'severity' | 'nextAction' | 'risk'

export interface Extract {
  value: string
  conf: number // 0-100; 0 = not found
  evidence?: string // substring of the source text
}
export type Patch = Partial<Record<FieldKey, Extract>>

export type Severity = 'Critical' | 'Major' | 'Minor'

interface DefectKB {
  test: RegExp
  category: string
  phrase: string
  severity: Severity
  next: string
  risk: string
  site: string
  npm: string
}

const KB: DefectKB[] = [
  {
    test: /discolou?r/i,
    category: 'Product Defect – Discoloration',
    phrase: 'discoloration',
    severity: 'Major',
    next: 'Route to QA Investigation & issue replacement',
    risk: 'Potential moisture ingress or primary-packaging seal failure leading to discoloration. Requires retain-sample inspection and stability review.',
    site: 'Block B – Oral Solid Dosage (FDF)',
    npm: 'Primary packaging (HDPE bottle, induction seal)',
  },
  {
    test: /foreign|particle|contaminat|fibre|fiber|metal/i,
    category: 'Product Defect – Foreign Matter Contamination',
    phrase: 'foreign matter contamination',
    severity: 'Critical',
    next: 'Quarantine batch & escalate to Critical Investigation (24h)',
    risk: 'Possible cross-contamination or packaging-material shedding. Patient-safety impact cannot be excluded; hold related lots pending root-cause analysis.',
    site: 'Block A – API Synthesis',
    npm: 'Drum liner, bulk packaging',
  },
  {
    test: /leak|seal|cap loose/i,
    category: 'Packaging Defect – Seal Integrity',
    phrase: 'a seal integrity failure',
    severity: 'Major',
    next: 'Inspect retain samples & review sealing line records',
    risk: 'Seal failure may compromise sterility/moisture barrier. Review induction-seal parameters and line clearance for the batch.',
    site: 'Block C – Packaging Hall',
    npm: 'Closure, induction-seal liner',
  },
  {
    test: /label|mislabel|wrong strength|leaflet/i,
    category: 'Labelling Error',
    phrase: 'a labelling discrepancy',
    severity: 'Critical',
    next: 'Stop distribution & initiate recall assessment',
    risk: 'Mislabelling is a recall-class event. Verify label reconciliation records and line clearance immediately.',
    site: 'Block C – Packaging Hall',
    npm: 'Printed labels, inserts',
  },
]
const FALLBACK: DefectKB = {
  test: /.*/,
  category: 'Uncategorised – Manual triage',
  phrase: 'a quality concern',
  severity: 'Minor',
  next: 'Manual triage by QA reviewer',
  risk: 'Insufficient detail to classify automatically. Request more information from the customer.',
  site: 'Block B – Oral Solid Dosage (FDF)',
  npm: '',
}

export const SITES = [
  'Block A – API Synthesis',
  'Block B – Oral Solid Dosage (FDF)',
  'Block C – Packaging Hall',
  'Warehouse & Distribution',
]

export const SEVERITY_SCORE: Record<Severity, number> = { Critical: 92, Major: 64, Minor: 24 }

const pick = (t: string, re: RegExp, g = 1) => t.match(re)?.[g]?.trim()

export function analyseText(text: string): Patch {
  const p: Patch = {}
  const prod = text.match(
    /(Amoxicillin|Metformin|Atorvastatin|Paracetamol|Ibuprofen|Azithromycin)\s*(Hydrochloride|Calcium)?\s*(API|Capsules|Tablets)?\s*(\d+\s?mg)?/i,
  )
  if (prod) {
    const name = prod[0].replace(/\s+/g, ' ').trim()
    p.product = { value: name.replace(/\s?\d+\s?mg$/i, ''), conf: 97, evidence: prod[0] }
    const str = prod[4]
    p.strength = str ? { value: str.replace(/\s/g, ' '), conf: 95, evidence: str } : { value: 'IP/BP', conf: 55 }
  }
  const batch = pick(text, /batch(?:\s*(?:number|no\.?|\/\s*lot))?\s*(?:is|:|=)?\s*([A-Z]{2,4}\s?\d{5,8}[A-Z]?)/i)
  if (batch) p.batch = { value: batch.replace(/\s/g, ''), conf: 99, evidence: batch }
  const cust = text.match(/(?:^|\.\s+|from\s+)([A-Z][A-Za-z&]+(?:\s[A-Z][A-Za-z&.]+){0,3})\s+(?:has\s+)?(?:reported|raised|complained|flagged)/)
  p.customer = cust ? { value: cust[1], conf: 93, evidence: cust[1] } : { value: '', conf: 0 }
  const mfg = text.match(/manufactur\w*\s+date\s*[:\-]?\s*(\d{0,2}\s?[A-Za-z]+\s\d{4})/i)
  if (mfg) p.mfg = { value: mfg[1].trim(), conf: 96, evidence: mfg[1] }
  const exp = text.match(/expiry\s+date\s*[:\-]?\s*(\d{0,2}\s?[A-Za-z]+\s\d{4})/i)
  p.expiry = exp ? { value: exp[1].trim(), conf: 96, evidence: exp[1] } : { value: 'Not provided', conf: 35 }
  const q = text.match(/(\d[\d,.]*)\s*(?:\w+\s){0,2}?(capsules|tablets|kg|bottles|drums|vials)/i)
  if (q) p.qty = { value: `${q[1]} ${q[2].toLowerCase()}`, conf: 88, evidence: q[0] }

  const kb = KB.find((k) => k.test.test(text)) ?? FALLBACK
  const defectMatch = text.match(kb.test)?.[0]
  p.source = { value: 'Email / pasted text', conf: 100 }
  p.category = { value: kb.category, conf: kb === FALLBACK ? 40 : 91, evidence: defectMatch }
  p.site = { value: kb.site, conf: 78 }
  p.npm = { value: kb.npm, conf: kb.npm ? 74 : 0 }
  p.severity = { value: kb.severity, conf: kb === FALLBACK ? 45 : 86 }
  p.nextAction = { value: kb.next, conf: 82 }
  p.risk = { value: kb.risk, conf: 80 }
  const who = p.customer.value || 'The customer'
  p.summary = {
    value: `${who} reported ${kb.phrase}${p.product ? ` in ${p.product.value}` : ''}${batch ? `, Batch ${batch.replace(/\s/g, '')}` : ''}.${
      p.qty ? ` Affected quantity: ${p.qty.value}.` : ''
    } Customer requests investigation and corrective action.`,
    conf: 84,
  }
  return p
}

export const PDF_TEXT = `ZENITH LIFE SCIENCES – CUSTOMER COMPLAINT REPORT
Ref: CC-2026-00154   Date: 02 Nov 2026
Customer: Zenith Life Sciences
Product: Metformin Hydrochloride API (IP/BP)
Batch No: MFH260712A     Quantity: 25 kg (1 HDPE Drum)
Manufacturing date: 25 June 2026
Observation: Visible foreign matter contamination found in the drum on opening. Dark particles dispersed through the powder.
Requested action: Investigation and replacement.`

export function analysePdf(): Patch {
  return {
    source: { value: 'PDF upload', conf: 100 },
    customer: { value: 'Zenith Life Sciences', conf: 98, evidence: 'Zenith Life Sciences' },
    product: { value: 'Metformin Hydrochloride API', conf: 99, evidence: 'Metformin Hydrochloride API' },
    strength: { value: 'IP/BP', conf: 90, evidence: 'IP/BP' },
    batch: { value: 'MFH260712A', conf: 99, evidence: 'MFH260712A' },
    qty: { value: '25 kg (1 HDPE Drum)', conf: 96, evidence: '25 kg (1 HDPE Drum)' },
    mfg: { value: '25 June 2026', conf: 97, evidence: '25 June 2026' },
    expiry: { value: 'Not provided', conf: 30 },
    site: { value: KB[1].site, conf: 81 },
    npm: { value: 'HDPE drum, drum liner', conf: 72, evidence: 'HDPE Drum' },
    category: { value: KB[1].category, conf: 94, evidence: 'foreign matter contamination' },
    severity: { value: 'Critical', conf: 90 },
    nextAction: { value: KB[1].next, conf: 85 },
    risk: { value: KB[1].risk, conf: 83 },
    summary: {
      value:
        'Zenith Life Sciences (ref. CC-2026-00154) reported foreign matter contamination in a Metformin Hydrochloride API drum, Batch MFH260712A. Affected quantity: 25 kg (1 HDPE Drum). Customer requests investigation and replacement.',
      conf: 89,
    },
  }
}

/** Conversational corrections like "sorry, batch number is CHG260712A and quantity is 50 kg". */
export function applyCorrection(text: string): { patch: Patch; fields: string[] } | null {
  const patch: Patch = {}
  const names: string[] = []
  const batch = pick(text, /batch(?:\s*(?:number|no\.?|\/\s*lot))?\s*(?:is|:|=)\s*([A-Z]{2,4}\s?\d{5,8}[A-Z]?)/i)
  if (batch) {
    const v = batch.replace(/\s/g, '').toUpperCase()
    patch.batch = { value: v, conf: 100 }
    names.push(`Batch / Lot Number → "${v}"`)
  }
  const qty = text.match(/(?:affected\s+)?quantity\s*(?:is|:|=)\s*([^.,\n]+?)(?:\s+and\s+|$|\.)/i)
  if (qty) {
    patch.qty = { value: qty[1].trim(), conf: 100 }
    names.push(`Affected Quantity → "${qty[1].trim()}"`)
  }
  const exp = text.match(/expiry(?:\s+date)?\s*(?:is|:|=)\s*(\d{0,2}\s?[A-Za-z]+\s\d{4})/i)
  if (exp) {
    patch.expiry = { value: exp[1].trim(), conf: 100 }
    names.push(`Expiry Date → "${exp[1].trim()}"`)
  }
  const cust = text.match(/customer(?:\s+name)?\s*(?:is|:|=)\s*([A-Z][^.,\n]+)/i)
  if (cust) {
    patch.customer = { value: cust[1].trim(), conf: 100 }
    names.push(`Customer → "${cust[1].trim()}"`)
  }
  return names.length ? { patch, fields: names } : null
}

export function replyForAnalysis(p: Patch, fromPdf: boolean): string {
  const missing = (['customer', 'batch', 'qty'] as FieldKey[]).filter((k) => !p[k]?.value)
  const base = fromPdf
    ? `PDF analysis complete. I extracted the Zenith Life Sciences complaint report (CC-2026-00154): ${p.category?.value.toLowerCase()} in the ${p.product?.value} drum. Form populated.`
    : `Complaint parsed. I mapped the product, batch and customer details and drafted a risk assessment: ${p.severity?.value} severity, ${p.category?.value}.`
  const low = Object.values(p).filter((e) => e && e.conf > 0 && e.conf < 60).length
  const tail = missing.length
    ? ` I couldn't find: ${missing.join(', ')}. Tell me and I'll fill it in.`
    : low
      ? ` ${low} field${low > 1 ? 's are' : ' is'} low-confidence — please review.`
      : ' Everything looks consistent — review and commit when ready.'
  return base + tail
}

export const SAMPLE_EMAIL =
  'Apollo Pharmacy reported 12 discolored capsules in Amoxicillin Capsules 500 mg. Batch number AMX240602. Manufacturing date March 2026. Expiry date February 2028. Please log this complaint and replace the bottle.'
