import type { Analysis, EmailDraft, Person } from './types'

export const SAMPLE_INCIDENT =
  'During routine stability testing of Batch B-2026-089 (API Batch), an out-of-specification assay result was observed: 98.2% against a limit of 99.0–101.0%. Deviation DEV-API-014, severity Critical.'

export const EMAILS: EmailDraft[] = [
  {
    id: 'e1',
    subject: 'URGENT: OOS assay result – B-2026-089 stability pull',
    sender: 'r.menon@lab.pharmaco.example',
    timestamp: '2026-11-21 08:42',
    preview: 'Assay came back at 98.2% on the 6-month stability pull. Limit is 99.0–101.0%. Please advise on next steps…',
  },
  {
    id: 'e2',
    subject: 'FW: HPLC column change log – Line 3 QC',
    sender: 'qc.systems@pharmaco.example',
    timestamp: '2026-11-21 10:15',
    preview: 'Attaching the column usage log. Note column HPLC-C18-07 exceeded its injection count before replacement…',
  },
  {
    id: 'e3',
    subject: 'Shift handover notes – API Suite B, night shift',
    sender: 'a.okafor@pharmaco.example',
    timestamp: '2026-11-20 23:58',
    preview: 'Sample prep for stability set delayed ~40 min due to balance recalibration. Samples left on bench…',
  },
]

export const PEOPLE: Person[] = [
  { id: 'p1', name: 'Priya Raman', role: 'QA Lead' },
  { id: 'p2', name: 'Daniel Okafor', role: 'QC Manager' },
  { id: 'p3', name: 'Mei Tanaka', role: 'Validation' },
  { id: 'p4', name: 'Luis Ortega', role: 'Production' },
  { id: 'p5', name: 'Sara Haddad', role: 'Training' },
]

export const FACTOR_CATEGORIES = ['Man', 'Machine', 'Material', 'Method', 'Measurement', 'Environment'] as const

export function buildAnalysis(): Analysis {
  return {
    fields: [
      { key: 'batch', label: 'Batch number', value: 'B-2026-089', verified: false, mono: true },
      { key: 'dev', label: 'Deviation ID', value: 'DEV-API-014', verified: false, mono: true },
      { key: 'date', label: 'Date detected', value: '2026-11-21 08:30', verified: false, mono: true },
      { key: 'product', label: 'Product', value: 'Atorvastatin Calcium API', verified: false },
      { key: 'line', label: 'Line / area', value: 'API Suite B – QC Stability Lab', verified: false },
      { key: 'sev', label: 'Severity', value: 'Critical', verified: false },
      { key: 'by', label: 'Detected by', value: 'R. Menon, QC Analyst II', verified: false },
      { key: 'result', label: 'Result vs limit', value: 'Assay 98.2% (limit 99.0–101.0%)', verified: false, mono: true },
      {
        key: 'desc',
        label: 'Description',
        value:
          'During routine 6-month stability testing of Batch B-2026-089 an out-of-specification assay result of 98.2% was observed against a limit of 99.0–101.0%. Retest by a second analyst is pending. Batch is on quarantine hold.',
        verified: false,
        multiline: true,
        wide: true,
      },
    ],
    whys: [
      { id: 'w1', label: 'Why 1', text: 'The stability sample showed lower measured API content (98.2%) than the specification requires.', evidence: 'Chromatogram summary p.1', verified: false },
      { id: 'w2', label: 'Why 2', text: 'Peak area response was suppressed relative to the reference standard.', evidence: 'Batch record p.4', verified: false },
      { id: 'w3', label: 'Why 3', text: 'The HPLC column showed peak broadening consistent with column degradation.', evidence: 'Column log HPLC-C18-07', verified: false },
      { id: 'w4', label: 'Why 4', text: 'Column replacement was not triggered at the injection-count limit.', evidence: 'Instrument log p.12', verified: false },
      { id: 'w5', label: 'Root Cause', text: 'No automated injection-count lockout exists, and SOP QC-HPLC-021 relies on manual tracking of column life.', evidence: 'SOP QC-HPLC-021 §6.3', verified: false, isRoot: true },
    ],
    factors: [
      { id: 'f1', category: 'Man', text: 'Night-shift analyst not trained on column life tracking', verified: false, fromAI: true },
      { id: 'f2', category: 'Man', text: 'Handover omitted column status', verified: false, fromAI: true },
      { id: 'f3', category: 'Machine', text: 'HPLC column exceeded injection limit', verified: false, fromAI: true },
      { id: 'f4', category: 'Machine', text: 'No lockout in CDS for column usage', verified: false, fromAI: true },
      { id: 'f5', category: 'Material', text: 'Reference standard lot near expiry', verified: false, fromAI: true },
      { id: 'f6', category: 'Method', text: 'SOP relies on manual column log', verified: false, fromAI: true },
      { id: 'f7', category: 'Method', text: 'System suitability criteria too permissive on tailing', verified: false, fromAI: true },
      { id: 'f8', category: 'Measurement', text: 'Balance recalibration delayed sample prep ~40 min', verified: false, fromAI: true },
      { id: 'f9', category: 'Environment', text: 'Samples left on bench (ambient light/temp)', verified: false, fromAI: true },
    ],
    causes: [
      {
        id: 'c1',
        title: 'Inadequate control of HPLC column lifecycle (no injection-count lockout; manual tracking in SOP)',
        rationale:
          'Column log shows HPLC-C18-07 exceeded its validated injection count by 212 injections. Peak tailing in the stability run is consistent with column degradation, and SOP QC-HPLC-021 has no enforced replacement trigger.',
        evidenceRefs: ['Column log HPLC-C18-07', 'Chromatogram summary p.1', 'SOP QC-HPLC-021 §6.3'],
        confidence: 86,
        status: 'unverified',
      },
      {
        id: 'c2',
        title: 'Analyst error during standard preparation',
        rationale:
          'Possible weighing mistake by the analyst. No direct evidence found; inferred only from the fact that results were low. Operator interview notes are not available.',
        evidenceRefs: [],
        confidence: 31,
        status: 'unverified',
      },
    ],
    contributing: [
      'Balance recalibration delay',
      'Reference standard near expiry',
      'Handover notes lack instrument status',
      'Permissive system-suitability limits',
    ],
    capas: [
      {
        id: 'k1',
        action: 'Implement injection-count lockout for HPLC columns in the CDS',
        rationale: 'Prevents use of columns beyond validated life; removes dependence on manual tracking identified as the root cause.',
        owner: '',
        due: '',
        priority: 'High',
        verified: false,
        fromAI: true,
      },
      {
        id: 'k2',
        action: 'Revise SOP QC-HPLC-021 to add column lifecycle checks and tighter tailing criterion',
        rationale: 'Closes the procedural gap and tightens system suitability so degradation is caught pre-run.',
        owner: '',
        due: '',
        priority: 'Medium',
        verified: false,
        fromAI: true,
      },
      {
        id: 'k3',
        action: 'Retrain QC analysts on column life tracking and shift handover content',
        rationale: 'Addresses the Man contributing factors: handover omission and unfamiliarity with tracking.',
        owner: '',
        due: '',
        priority: 'Low',
        verified: false,
        fromAI: true,
      },
    ],
    gaps: [
      { id: 'g1', label: 'HPLC chromatogram missing', required: true, checked: false, note: '' },
      { id: 'g2', label: 'Batch manufacturing record not attached', required: true, checked: false, note: '' },
      { id: 'g3', label: 'Operator interview notes missing', required: true, checked: false, note: '' },
      { id: 'g4', label: 'Reference standard CoA not provided', required: false, checked: false, note: '' },
    ],
  }
}
