import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Check,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  Palette,
  Paperclip,
  Plus,
  RefreshCw,
  SendHorizontal,
  Square,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react'
import {
  applyTheme,
  getInitialThemeId,
  getThemeById,
  THEMES,
  type ThemeId,
} from './lib/themes'
import {
  analyzePreview,
  apiRequest,
  getInvestigation,
  getInvestigations,
  saveReviewedInvestigation,
  type AnalysisPreview,
  type CapaItem,
  type CapaType,
  type Investigation,
  type InvestigationStatus,
  type InvestigationSummary,
  type RootCauseItem,
  type SelectedMethod,
  type SourceType,
  type WhyItem,
} from './lib/api'
import './App.css'

interface CapaDraft {
  id?: string
  capa_type: CapaType
  description: string
  rationale: string
  owner_name: string
  due_date: string
  effectiveness_criteria: string
  is_ai_suggested: boolean
  is_approved: boolean
}

interface PreviewFieldDraft {
  deviation_code: string
  title: string
  api_name: string
  batch_number: string
  equipment_id: string
  severity: string
}

interface CopilotMessage {
  id: string
  role: 'assistant' | 'user' | 'error'
  text: string
  meta?: string
  attachmentName?: string
}

type FishboneMap = Record<string, string[]>

const STANDARD_FISHBONE_CATEGORIES = [
  'Man',
  'Machine',
  'Material',
  'Method',
  'Measurement',
  'Environment',
] as const

const DEFAULT_ACTOR_NAME = 'QA Reviewer'

const emptyPreviewFields: PreviewFieldDraft = {
  deviation_code: '',
  title: '',
  api_name: '',
  batch_number: '',
  equipment_id: '',
  severity: '',
}

const INITIAL_COPILOT_MESSAGE: CopilotMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Ready to analyze new deviations. You can paste incident notes or an email below, or attach a selectable-text PDF and choose an investigation method. I will extract the key details and draft 5 Whys, Fishbone factors, candidate root causes, and proposed CAPA actions.',
}

function emptyFishbone(): FishboneMap {
  return {
    Man: [],
    Machine: [],
    Material: [],
    Method: [],
    Measurement: [],
    Environment: [],
  }
}

function extractReadableFactor(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    for (const key of ['text', 'factor', 'description', 'cause', 'label', 'name']) {
      if (typeof obj[key] === 'string' && obj[key].trim()) {
        return obj[key].trim()
      }
    }
    return Object.values(obj)
      .filter((entry) => typeof entry === 'string' && entry.trim())
      .map((entry) => (entry as string).trim())
      .join(' — ')
  }
  return ''
}

function normalizeFishbone(raw: Record<string, unknown> | null | undefined): FishboneMap {
  const result = emptyFishbone()
  if (!raw || typeof raw !== 'object') return result

  for (const [category, value] of Object.entries(raw)) {
    const cleanCategory = category.trim()
    if (!cleanCategory) continue
    if (Array.isArray(value)) {
      result[cleanCategory] = value.map(extractReadableFactor).filter(Boolean)
    } else {
      const single = extractReadableFactor(value)
      result[cleanCategory] = single ? [single] : []
    }
  }
  return result
}

function serializeFishbone(fishbone: FishboneMap): Record<string, string[]> {
  const output: Record<string, string[]> = {}
  for (const [category, items] of Object.entries(fishbone)) {
    const cleaned = items.map((item) => item.trim()).filter(Boolean)
    if (cleaned.length > 0 || STANDARD_FISHBONE_CATEGORIES.includes(category as (typeof STANDARD_FISHBONE_CATEGORIES)[number])) {
      output[category] = cleaned
    }
  }
  return output
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong while processing your request.'
}

function linesFrom(values: string[]): string {
  return values.join('\n')
}

function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean)
}

function methodLabel(method: SelectedMethod): string {
  if (method === 'FIVE_WHYS') return '5 Whys'
  if (method === 'FISHBONE') return 'Fishbone'
  return '5 Whys + Fishbone'
}

function sourceTypeLabel(sourceType: SourceType): string {
  if (sourceType === 'EMAIL') return 'Email'
  if (sourceType === 'PDF') return 'PDF Report'
  return 'Incident Notes'
}

function formatStatusLabel(status: InvestigationStatus): string {
  if (status === 'AI_POPULATED') return 'AI Drafted'
  if (status === 'UNDER_REVIEW') return 'Under Review'
  if (status === 'APPROVED') return 'Approved'
  return 'Draft'
}

function formatAuditAction(action: string): string {
  if (action === 'AI_GENERATED') return 'AI Draft Generated'
  if (action === 'USER_EDITED') return 'Reviewed & Edited'
  if (action === 'CAUSE_VERIFIED') return 'Root Cause Verified'
  if (action === 'QA_APPROVED') return 'QA Approved'
  return action.replaceAll('_', ' ')
}

function formatAuditActor(actorName: string): string {
  if (actorName.toLowerCase() === 'n8n') return 'GMPilot'
  return actorName
}

const INVALID_USER_INPUT_MESSAGE =
  'Invalid user input. Please enter a clear pharmaceutical deviation, complaint, or incident description (at least a short sentence describing what happened).'

const REFUSAL_PHRASES = [
  'invalid input',
  'invalid user input',
  'not valid',
  'not a valid',
  'no valid deviation',
  'no deviation event',
  'no deviation details',
  'no deviation',
  'not a deviation',
  'not a pharmaceutical',
  'no factual extraction',
  'impossible to perform',
  'random characters',
  'meaningless',
  'nonsense',
  'unintelligible',
  'cannot extract',
  'cannot perform',
  'cannot analyze',
  'unable to analyze',
  'cannot determine',
  'cannot identify',
  'cannot generate',
  'insufficient information',
  'no incident details',
  'unable to perform',
  'does not describe',
  'does not contain',
  'no actionable',
  'please provide',
  'unrelated',
]

function validateIncidentInput(text: string): string | null {
  const stripped = text.trim()
  if (!stripped) {
    return 'Paste incident or email text before running AI analysis.'
  }
  const alphaWords = stripped.match(/[A-Za-z]{2,}/g) ?? []
  if (stripped.length < 10 || alphaWords.length < 2) {
    return INVALID_USER_INPUT_MESSAGE
  }
  return null
}

function hasPreviewContent(result: AnalysisPreview): boolean {
  const fields = result.investigation_fields
  const hasField = Boolean(
    fields.deviation_code ||
      fields.title ||
      fields.api_name ||
      fields.batch_number ||
      fields.equipment_id ||
      fields.severity,
  )
  const summaryLower = (result.analysis_summary || '').toLowerCase()
  if (!hasField && REFUSAL_PHRASES.some((phrase) => summaryLower.includes(phrase))) {
    return false
  }
  const hasFishbone = Object.values(normalizeFishbone(result.fishbone)).some(
    (items) => items.length > 0,
  )
  return (
    hasField ||
    result.five_whys.length > 0 ||
    hasFishbone ||
    result.root_causes.length > 0 ||
    result.capa_items.length > 0
  )
}

interface InvestigationTxtInput {
  deviationCode: string
  title: string
  apiName: string
  batchNumber: string
  equipmentId: string
  severity: string
  sourceType: SourceType | null
  statusLabel: string
  selectedMethod: SelectedMethod
  analysisSummary?: string
  rawInputText: string
  fiveWhys: WhyItem[]
  fishbone: FishboneMap
  rootCauses: RootCauseItem[]
  contributingFactors: string[]
  missingEvidence: string[]
  capaItems: CapaDraft[]
}

function formatInvestigationTxt(data: InvestigationTxtInput): string {
  const lines: string[] = [
    '============================================================',
    'PHARMA RCA WORKBENCH — INVESTIGATION REPORT',
    '============================================================',
    `Generated: ${new Date().toISOString()}`,
    '',
    '1. INVESTIGATION & BATCH IDENTIFICATION',
    `Deviation Code: ${data.deviationCode.trim() || 'Not specified'}`,
    `Title: ${data.title.trim() || 'Not specified'}`,
    `Product Name (API/FDF): ${data.apiName.trim() || 'Not provided'}`,
    `Batch / Lot Number: ${data.batchNumber.trim() || 'Not provided'}`,
    `Equipment ID: ${data.equipmentId.trim() || 'Not provided'}`,
    `Severity: ${data.severity.trim() || 'Not provided'}`,
    `Source Type: ${data.sourceType ? sourceTypeLabel(data.sourceType) : 'Not specified'}`,
    `RCA Method: ${methodLabel(data.selectedMethod)}`,
    `Workflow Status: ${data.statusLabel}`,
    '',
  ]

  if (data.analysisSummary?.trim()) {
    lines.push('2. AI ANALYSIS SUMMARY', data.analysisSummary.trim(), '')
  }

  lines.push(
    '3. SOURCE MATERIAL',
    data.rawInputText.trim() || 'None provided.',
  )

  const includeFiveWhys = data.selectedMethod === 'FIVE_WHYS' || data.selectedMethod === 'BOTH'
  const includeFishbone = data.selectedMethod === 'FISHBONE' || data.selectedMethod === 'BOTH'

  if (includeFiveWhys) {
    lines.push('', '4. 5 WHYS ANALYSIS')
    if (data.fiveWhys.length === 0) {
      lines.push('None recorded.')
    } else {
      data.fiveWhys.forEach((item, index) => {
        lines.push(
          `Why ${index + 1}: ${item.question.trim() || '-'}`,
          `Answer: ${item.answer.trim() || '-'}`,
          `Evidence Reference: ${item.evidence_ref?.trim() || 'None'}`,
          '',
        )
      })
    }
  }

  if (includeFishbone) {
    lines.push('', includeFiveWhys ? '5. FISHBONE BREAKDOWN (6M)' : '4. FISHBONE BREAKDOWN (6M)')
    const fishboneEntries = Object.entries(serializeFishbone(data.fishbone))
    if (fishboneEntries.length === 0) {
      lines.push('None recorded.')
    } else {
      for (const [category, factors] of fishboneEntries) {
        lines.push(`${category}:`)
        if (factors.length === 0) {
          lines.push('  - None identified')
        } else {
          factors.forEach((factor) => lines.push(`  - ${factor}`))
        }
      }
    }
  }

  lines.push('', '6. CANDIDATE ROOT CAUSES')
  if (data.rootCauses.length === 0) {
    lines.push('None recorded.')
  } else {
    data.rootCauses.forEach((cause, index) => {
      lines.push(
        `${index + 1}. [${cause.verification_status}] ${cause.text.trim() || '-'}`,
        `   Origin: ${cause.is_ai_suggested ? 'AI suggested' : 'Added by reviewer'}`,
        `   Evidence Reference: ${cause.evidence_ref?.trim() || 'None'}`,
      )
    })
  }

  lines.push('', '7. CONTRIBUTING FACTORS')
  if (data.contributingFactors.length === 0) {
    lines.push('None recorded.')
  } else {
    data.contributingFactors.forEach((factor) => lines.push(`- ${factor}`))
  }

  lines.push('', '8. MISSING EVIDENCE')
  if (data.missingEvidence.length === 0) {
    lines.push('None recorded.')
  } else {
    data.missingEvidence.forEach((item) => lines.push(`- ${item}`))
  }

  lines.push('', '9. PROPOSED CAPA ITEMS')
  if (data.capaItems.length === 0) {
    lines.push('None recorded.')
  } else {
    data.capaItems.forEach((capa, index) => {
      lines.push(
        `${index + 1}. [${capa.capa_type}] ${capa.description.trim() || '-'}`,
        `   Rationale: ${capa.rationale.trim() || 'None'}`,
        `   Owner: ${capa.owner_name.trim() || 'Unassigned'}`,
        `   Due Date: ${capa.due_date || 'Not set'}`,
        `   Effectiveness Criteria: ${capa.effectiveness_criteria.trim() || 'Not specified'}`,
        `   Status: ${capa.is_ai_suggested ? 'AI suggested' : 'Reviewer added'} | ${capa.is_approved ? 'Approved' : 'Not approved'}`,
      )
    })
  }

  lines.push('')
  return lines.join('\n')
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

interface RcaSectionsProps {
  selectedMethod: SelectedMethod
  fiveWhys: WhyItem[]
  onFiveWhysChange: (next: WhyItem[]) => void
  fishbone: FishboneMap
  onFishboneChange: (next: FishboneMap) => void
  rootCauses: RootCauseItem[]
  onRootCausesChange: (next: RootCauseItem[]) => void
  contributingText: string
  onContributingTextChange: (next: string) => void
  missingEvidenceText: string
  onMissingEvidenceTextChange: (next: string) => void
  capaDrafts: CapaDraft[]
  onCapaDraftsChange: (next: CapaDraft[]) => void
  allowCauseVerification: boolean
  allowCapaRemoval: boolean
  disabled?: boolean
  rcaFooter?: React.ReactNode
  capaFooter?: React.ReactNode
}

function RcaAndCapaEditors({
  selectedMethod,
  fiveWhys,
  onFiveWhysChange,
  fishbone,
  onFishboneChange,
  rootCauses,
  onRootCausesChange,
  contributingText,
  onContributingTextChange,
  missingEvidenceText,
  onMissingEvidenceTextChange,
  capaDrafts,
  onCapaDraftsChange,
  allowCauseVerification,
  allowCapaRemoval,
  disabled = false,
  rcaFooter,
  capaFooter,
}: RcaSectionsProps) {
  function updateCause(id: string, patch: Partial<RootCauseItem>) {
    onRootCausesChange(
      rootCauses.map((cause) => (cause.id === id ? { ...cause, ...patch } : cause)),
    )
  }

  function updateCapa(index: number, patch: Partial<CapaDraft>) {
    onCapaDraftsChange(
      capaDrafts.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    )
  }

  function addFishboneFactor(category: string) {
    onFishboneChange({
      ...fishbone,
      [category]: [...(fishbone[category] ?? []), ''],
    })
  }

  function updateFishboneFactor(category: string, index: number, value: string) {
    const current = fishbone[category] ?? []
    onFishboneChange({
      ...fishbone,
      [category]: current.map((item, i) => (i === index ? value : item)),
    })
  }

  function removeFishboneFactor(category: string, index: number) {
    const current = fishbone[category] ?? []
    onFishboneChange({
      ...fishbone,
      [category]: current.filter((_, i) => i !== index),
    })
  }

  const fishboneCategories = Array.from(
    new Set([...STANDARD_FISHBONE_CATEGORIES, ...Object.keys(fishbone)]),
  )

  const showFiveWhys = selectedMethod === 'FIVE_WHYS' || selectedMethod === 'BOTH'
  const showFishbone = selectedMethod === 'FISHBONE' || selectedMethod === 'BOTH'
  const sectionFourTitle =
    selectedMethod === 'FIVE_WHYS'
      ? '4. 5 Whys Analysis'
      : selectedMethod === 'FISHBONE'
        ? '4. Fishbone Analysis (6M)'
        : '4. 5 Whys & Fishbone Analysis'

  return (
    <>
      <section className="dossier-section">
        <div className="section-bar">
          <h2 className="section-kicker">{sectionFourTitle}</h2>
          {showFiveWhys && (
            <button
              type="button"
              className="secondary small"
              disabled={disabled}
              onClick={() => onFiveWhysChange([...fiveWhys, { question: '', answer: '', evidence_ref: null }])}
            >
              Add why
            </button>
          )}
        </div>
        {showFiveWhys && (
          fiveWhys.length === 0 ? (
            <p className="placeholder-box">No 5 Whys entries yet. Use &ldquo;Add why&rdquo; to record causal steps.</p>
          ) : (
            <div className="card-stack">
              {fiveWhys.map((item, index) => (
                <div className="why-row" key={`why-${index}`}>
                  <label>
                    Why {index + 1}
                    <input
                      disabled={disabled}
                      value={item.question}
                      onChange={(event) =>
                        onFiveWhysChange(
                          fiveWhys.map((row, i) => (i === index ? { ...row, question: event.target.value } : row)),
                        )
                      }
                    />
                  </label>
                  <label>
                    Answer
                    <textarea
                      disabled={disabled}
                      rows={2}
                      value={item.answer}
                      onChange={(event) =>
                        onFiveWhysChange(
                          fiveWhys.map((row, i) => (i === index ? { ...row, answer: event.target.value } : row)),
                        )
                      }
                    />
                  </label>
                  <label>
                    Evidence reference
                    <input
                      disabled={disabled}
                      value={item.evidence_ref ?? ''}
                      onChange={(event) =>
                        onFiveWhysChange(
                          fiveWhys.map((row, i) =>
                            i === index ? { ...row, evidence_ref: event.target.value || null } : row,
                          ),
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="danger small"
                    disabled={disabled}
                    onClick={() => onFiveWhysChange(fiveWhys.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )
        )}

        {showFishbone && (
          <div className="fishbone-section">
            {showFiveWhys && (
              <div className="section-bar">
                <h3 className="subsection-title">Fishbone Breakdown (6M)</h3>
              </div>
            )}
            <div className="fishbone-grid">
              {fishboneCategories.map((category) => {
                const items = fishbone[category] ?? []
                return (
                  <div className="fishbone-card" key={category}>
                    <div className="fishbone-card-header">
                      <strong>{category}</strong>
                      <button
                        type="button"
                        className="secondary small"
                        disabled={disabled}
                        onClick={() => addFishboneFactor(category)}
                      >
                        + Add
                      </button>
                    </div>
                    {items.length === 0 ? (
                      <p className="muted">No factors identified.</p>
                    ) : (
                      <div className="fishbone-list">
                        {items.map((factor, idx) => (
                          <div className="fishbone-item" key={`${category}-${idx}`}>
                            <input
                              aria-label={`${category} factor ${idx + 1}`}
                              disabled={disabled}
                              value={factor}
                              placeholder={`Enter ${category.toLowerCase()} factor…`}
                              onChange={(event) =>
                                updateFishboneFactor(category, idx, event.target.value)
                              }
                            />
                            <button
                              type="button"
                              className="icon-clear"
                              aria-label={`Remove ${category} factor ${idx + 1}`}
                              disabled={disabled}
                              onClick={() => removeFishboneFactor(category, idx)}
                            >
                              <X className="icon-xs" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </section>

      <section className="dossier-section">
        <div className="section-bar">
          <h2 className="section-kicker">5. Root Causes &amp; Evidence</h2>
          <button
            type="button"
            className="secondary small"
            disabled={disabled}
            onClick={() =>
              onRootCausesChange([
                ...rootCauses,
                {
                  id: `manual-${Date.now()}`,
                  text: '',
                  evidence_ref: null,
                  is_ai_suggested: false,
                  verification_status: 'UNVERIFIED',
                },
              ])
            }
          >
            Add cause
          </button>
        </div>
        {!allowCauseVerification && rootCauses.length > 0 && (
          <p className="muted">
            AI-suggested root causes remain unverified until reviewed after saving.
          </p>
        )}
        {rootCauses.length === 0 ? (
          <p className="placeholder-box">No candidate root causes recorded yet.</p>
        ) : (
          <div className="card-stack">
            {rootCauses.map((cause) => (
              <div className="cause-row" key={cause.id}>
                <label>
                  Cause
                  <textarea
                    disabled={disabled}
                    rows={2}
                    value={cause.text}
                    onChange={(event) => updateCause(cause.id, { text: event.target.value })}
                  />
                </label>
                <label>
                  Evidence reference
                  <input
                    disabled={disabled}
                    value={cause.evidence_ref ?? ''}
                    onChange={(event) => updateCause(cause.id, { evidence_ref: event.target.value || null })}
                  />
                </label>
                {allowCauseVerification ? (
                  <label>
                    Verification
                    <select
                      disabled={disabled}
                      value={cause.verification_status}
                      onChange={(event) =>
                        updateCause(cause.id, {
                          verification_status: event.target.value as RootCauseItem['verification_status'],
                        })
                      }
                    >
                      <option value="UNVERIFIED">Unverified</option>
                      <option value="VERIFIED">Verified</option>
                      <option value="REJECTED">Rejected</option>
                    </select>
                  </label>
                ) : (
                  <div className="badge-field">
                    <span className="field-label">Verification</span>
                    <span className="pill pill-pending">Unverified</span>
                  </div>
                )}
                <button
                  type="button"
                  className="danger small"
                  disabled={disabled}
                  onClick={() => onRootCausesChange(rootCauses.filter((item) => item.id !== cause.id))}
                >
                  Remove
                </button>
                <small>
                  {cause.is_ai_suggested ? 'AI suggested · Unverified' : 'Added by reviewer'}
                </small>
              </div>
            ))}
          </div>
        )}
        <div className="two-col">
          <label>
            Contributing factors (one per line)
            <textarea
              disabled={disabled}
              rows={3}
              placeholder="List contributing factors…"
              value={contributingText}
              onChange={(event) => onContributingTextChange(event.target.value)}
            />
          </label>
          <label>
            Missing evidence (one per line)
            <textarea
              disabled={disabled}
              rows={3}
              placeholder="List any missing logs or evidence…"
              value={missingEvidenceText}
              onChange={(event) => onMissingEvidenceTextChange(event.target.value)}
            />
          </label>
        </div>
        {rcaFooter && <div className="section-actions">{rcaFooter}</div>}
      </section>

      <section className="dossier-section">
        <div className="section-bar">
          <h2 className="section-kicker">6. CAPA Suggestions</h2>
          <button
            type="button"
            className="secondary small"
            disabled={disabled}
            onClick={() =>
              onCapaDraftsChange([
                ...capaDrafts,
                {
                  capa_type: 'CORRECTIVE',
                  description: '',
                  rationale: '',
                  owner_name: '',
                  due_date: '',
                  effectiveness_criteria: '',
                  is_ai_suggested: false,
                  is_approved: false,
                },
              ])
            }
          >
            Add CAPA
          </button>
        </div>
        {!allowCauseVerification && capaDrafts.length > 0 && (
          <p className="muted">AI-suggested CAPAs remain unapproved.</p>
        )}
        {capaDrafts.length === 0 ? (
          <p className="placeholder-box">No corrective or preventive actions recorded yet.</p>
        ) : (
          <div className="card-stack">
            {capaDrafts.map((item, index) => (
              <div className="capa-row" key={item.id ?? `new-${index}`}>
                <div className="two-col">
                  <label>
                    Type
                    <select
                      disabled={disabled}
                      value={item.capa_type}
                      onChange={(event) => updateCapa(index, { capa_type: event.target.value as CapaType })}
                    >
                      <option value="CORRECTION">Correction</option>
                      <option value="CORRECTIVE">Corrective</option>
                      <option value="PREVENTIVE">Preventive</option>
                    </select>
                  </label>
                  <label>
                    Owner
                    <input
                      disabled={disabled}
                      value={item.owner_name}
                      placeholder="Unassigned"
                      onChange={(event) => updateCapa(index, { owner_name: event.target.value })}
                    />
                  </label>
                </div>
                <label>
                  Description
                  <textarea
                    disabled={disabled}
                    rows={2}
                    value={item.description}
                    onChange={(event) => updateCapa(index, { description: event.target.value })}
                  />
                </label>
                <label>
                  Rationale
                  <textarea
                    disabled={disabled}
                    rows={2}
                    value={item.rationale}
                    onChange={(event) => updateCapa(index, { rationale: event.target.value })}
                  />
                </label>
                <div className="two-col">
                  <label>
                    Due date
                    <input
                      disabled={disabled}
                      type="date"
                      value={item.due_date}
                      onChange={(event) => updateCapa(index, { due_date: event.target.value })}
                    />
                  </label>
                  <label>
                    Effectiveness criteria
                    <input
                      disabled={disabled}
                      value={item.effectiveness_criteria}
                      onChange={(event) =>
                        updateCapa(index, { effectiveness_criteria: event.target.value })
                      }
                    />
                  </label>
                </div>
                <div className="actions">
                  <span className="muted">
                    {item.is_ai_suggested ? 'AI suggested' : 'Reviewer added'} ·{' '}
                    {item.is_approved ? 'Approved' : 'Not approved'}
                  </span>
                  {allowCapaRemoval && (
                    <button
                      type="button"
                      className="danger small"
                      disabled={disabled}
                      onClick={() => onCapaDraftsChange(capaDrafts.filter((_, i) => i !== index))}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {capaFooter && <div className="section-actions">{capaFooter}</div>}
      </section>
    </>
  )
}

function App() {
  const [investigations, setInvestigations] = useState<InvestigationSummary[]>([])
  const [selected, setSelected] = useState<Investigation | null>(null)
  const [showRecords, setShowRecords] = useState(false)
  const [themeId, setThemeId] = useState<ThemeId>(getInitialThemeId)
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const themePickerRef = useRef<HTMLDivElement>(null)

  // Copilot source-first intake state
  const [intakeSourceType, setIntakeSourceType] = useState<SourceType>('TEXT')
  const [intakeText, setIntakeText] = useState('')
  const [intakePdf, setIntakePdf] = useState<File | null>(null)
  const [intakeMethod, setIntakeMethod] = useState<SelectedMethod>('BOTH')
  const [dragActive, setDragActive] = useState(false)
  const [messages, setMessages] = useState<CopilotMessage[]>([INITIAL_COPILOT_MESSAGE])
  const pdfInputRef = useRef<HTMLInputElement>(null)
  const previewAbortRef = useRef<AbortController | null>(null)
  const previewRequestIdRef = useRef(0)

  // Unsaved AI preview state
  const [preview, setPreview] = useState<AnalysisPreview | null>(null)
  const [previewFields, setPreviewFields] = useState<PreviewFieldDraft>(emptyPreviewFields)
  const [previewSourceText, setPreviewSourceText] = useState('')
  const [previewMethod, setPreviewMethod] = useState<SelectedMethod>('BOTH')
  const [previewFiveWhys, setPreviewFiveWhys] = useState<WhyItem[]>([])
  const [previewFishbone, setPreviewFishbone] = useState<FishboneMap>(emptyFishbone)
  const [previewRootCauses, setPreviewRootCauses] = useState<RootCauseItem[]>([])
  const [previewContributingText, setPreviewContributingText] = useState('')
  const [previewMissingEvidenceText, setPreviewMissingEvidenceText] = useState('')
  const [previewCapaDrafts, setPreviewCapaDrafts] = useState<CapaDraft[]>([])

  // Saved investigation detail editor state
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null)
  const [selectedMethod, setSelectedMethod] = useState<SelectedMethod>('BOTH')
  const [rawText, setRawText] = useState('')
  const [fiveWhys, setFiveWhys] = useState<WhyItem[]>([])
  const [fishbone, setFishbone] = useState<FishboneMap>(emptyFishbone)
  const [rootCauses, setRootCauses] = useState<RootCauseItem[]>([])
  const [contributingText, setContributingText] = useState('')
  const [missingEvidenceText, setMissingEvidenceText] = useState('')
  const [capaDrafts, setCapaDrafts] = useState<CapaDraft[]>([])

  const [loadingList, setLoadingList] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [listError, setListError] = useState('')
  const [analyzingPreview, setAnalyzingPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const reloadList = useCallback(async () => {
    setLoadingList(true)
    setListError('')
    try {
      setInvestigations(await getInvestigations())
    } catch (requestError) {
      const msg = messageFrom(requestError)
      setListError(msg)
      setError(msg)
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    applyTheme(themeId)
  }, [themeId])

  useEffect(() => {
    if (!themeMenuOpen) return
    function handleOutsideClick(event: MouseEvent) {
      if (themePickerRef.current && !themePickerRef.current.contains(event.target as Node)) {
        setThemeMenuOpen(false)
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setThemeMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [themeMenuOpen])

  useEffect(() => {
    let active = true
    getInvestigations()
      .then((rows) => {
        if (active) {
          setInvestigations(rows)
          setListError('')
        }
      })
      .catch((requestError) => {
        if (active) setListError(messageFrom(requestError))
      })
      .finally(() => {
        if (active) setLoadingList(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!error) return
    const timer = window.setTimeout(() => setError(''), 6000)
    return () => window.clearTimeout(timer)
  }, [error])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const installDetail = useCallback((detail: Investigation) => {
    setPreview(null)
    setSelected(detail)
    setRawText(detail.raw_input_text ?? '')
    const rca = detail.rca_analysis
    const method = rca?.selected_method ?? 'BOTH'
    setSelectedMethod(method)
    setFiveWhys(method === 'FISHBONE' ? [] : (rca?.five_whys ?? []))
    setFishbone(method === 'FIVE_WHYS' ? emptyFishbone() : normalizeFishbone(rca?.fishbone))
    setRootCauses(rca?.root_causes ?? [])
    setContributingText(linesFrom(rca?.contributing_factors ?? []))
    setMissingEvidenceText(linesFrom(rca?.missing_evidence ?? []))
    setCapaDrafts(
      detail.capa_items.map((item) => ({
        id: item.id,
        capa_type: item.capa_type,
        description: item.description,
        rationale: item.rationale ?? '',
        owner_name: item.owner_name ?? '',
        due_date: item.due_date ?? '',
        effectiveness_criteria: item.effectiveness_criteria ?? '',
        is_ai_suggested: item.is_ai_suggested,
        is_approved: item.is_approved,
      })),
    )
  }, [])

  const installPreview = useCallback((result: AnalysisPreview) => {
    setSelected(null)
    setPreview(result)
    setPreviewFields({
      deviation_code: result.investigation_fields.deviation_code ?? '',
      title: result.investigation_fields.title ?? '',
      api_name: result.investigation_fields.api_name ?? '',
      batch_number: result.investigation_fields.batch_number ?? '',
      equipment_id: result.investigation_fields.equipment_id ?? '',
      severity: result.investigation_fields.severity ?? '',
    })
    setPreviewSourceText(result.raw_input_text)
    setPreviewMethod(result.selected_method)
    setPreviewFiveWhys(result.selected_method === 'FISHBONE' ? [] : result.five_whys)
    setPreviewFishbone(
      result.selected_method === 'FIVE_WHYS' ? emptyFishbone() : normalizeFishbone(result.fishbone),
    )
    setPreviewRootCauses(
      result.root_causes.map((cause) => ({
        ...cause,
        verification_status: 'UNVERIFIED',
      })),
    )
    setPreviewContributingText(linesFrom(result.contributing_factors))
    setPreviewMissingEvidenceText(linesFrom(result.missing_evidence))
    setPreviewCapaDrafts(
      result.capa_items.map((item) => ({
        capa_type: item.capa_type,
        description: item.description,
        rationale: item.rationale ?? '',
        owner_name: item.owner_name ?? '',
        due_date: item.due_date ?? '',
        effectiveness_criteria: item.effectiveness_criteria ?? '',
        is_ai_suggested: item.is_ai_suggested,
        is_approved: false,
      })),
    )
  }, [])

  function startNewInvestigation() {
    setSelected(null)
    setPreview(null)
    setPreviewFields(emptyPreviewFields)
    setPreviewSourceText('')
    setError('')
    setNotice('')
  }

  function appendMessage(message: Omit<CopilotMessage, 'id'>) {
    setMessages((current) => [
      ...current,
      { ...message, id: `${Date.now()}-${current.length}` },
    ])
  }

  async function refreshSelected(id: string) {
    const detail = await getInvestigation(id)
    installDetail(detail)
    await reloadList()
  }

  async function runAction(action: () => Promise<void>) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await action()
    } catch (requestError) {
      setError(messageFrom(requestError))
    } finally {
      setBusy(false)
    }
  }

  function handlePickPdf(file: File | null) {
    if (!file) return
    setIntakePdf(file)
    setIntakeSourceType('PDF')
    setError('')
  }

  async function submitPreviewRequest() {
    if (intakeSourceType === 'PDF' && !intakePdf) {
      setError('Choose a selectable-text PDF before running AI analysis.')
      return
    }
    if (intakeSourceType !== 'PDF' && !intakeText.trim()) {
      setError('Paste incident or email text before running AI analysis.')
      return
    }

    const userSnippet =
      intakeSourceType === 'PDF' && intakePdf
        ? `Uploaded PDF for ${methodLabel(intakeMethod)} analysis.`
        : intakeText.trim()

    if (intakeSourceType !== 'PDF') {
      const inputError = validateIncidentInput(intakeText)
      if (inputError) {
        appendMessage({
          role: 'user',
          text: userSnippet,
          meta: `${sourceTypeLabel(intakeSourceType)} · ${methodLabel(intakeMethod)}`,
        })
        setIntakeText('')
        setError(inputError)
        setNotice('')
        appendMessage({
          role: 'error',
          text: inputError,
        })
        return
      }
    }

    const formData = new FormData()
    formData.append('source_type', intakeSourceType)
    formData.append('selected_method', intakeMethod)
    if (intakeSourceType === 'PDF' && intakePdf) {
      formData.append('file', intakePdf)
    } else {
      formData.append('raw_input_text', intakeText)
    }

    appendMessage({
      role: 'user',
      text: userSnippet,
      meta: `${sourceTypeLabel(intakeSourceType)} · ${methodLabel(intakeMethod)}`,
      attachmentName: intakeSourceType === 'PDF' && intakePdf ? intakePdf.name : undefined,
    })

    setIntakeText('')
    setIntakePdf(null)
    if (intakeSourceType === 'PDF') {
      setIntakeSourceType('TEXT')
    }
    setError('')
    setNotice('')
    const controller = new AbortController()
    previewAbortRef.current = controller
    const requestId = ++previewRequestIdRef.current
    setAnalyzingPreview(true)
    setBusy(true)
    try {
      const result = await analyzePreview(formData, controller.signal)
      if (requestId !== previewRequestIdRef.current) return
      if (!hasPreviewContent(result)) {
        const refusalMsg =
          result.analysis_summary ||
          'No deviation details could be extracted from the provided input.'
        setError(refusalMsg)
        appendMessage({
          role: 'error',
          text: refusalMsg,
        })
        return
      }
      installPreview(result)
      appendMessage({
        role: 'assistant',
        text: result.analysis_summary,
        meta: 'Draft review populated on the left',
      })
    } catch (requestError) {
      if (
        requestId !== previewRequestIdRef.current ||
        (requestError instanceof Error && requestError.name === 'AbortError')
      ) {
        return
      }
      const msg = messageFrom(requestError)
      setError(msg)
      appendMessage({
        role: 'error',
        text: msg,
      })
    } finally {
      if (requestId === previewRequestIdRef.current) {
        previewAbortRef.current = null
        setAnalyzingPreview(false)
        setBusy(false)
      }
    }
  }

  function cancelPreviewRequest() {
    if (!analyzingPreview) return
    previewRequestIdRef.current += 1
    previewAbortRef.current?.abort()
    previewAbortRef.current = null
    setAnalyzingPreview(false)
    setBusy(false)
    appendMessage({
      role: 'assistant',
      text: 'you cancelled the query!',
    })
  }

  function handleComposerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitPreviewRequest()
  }

  async function saveReviewedPreview() {
    if (!preview) return
    if (!previewFields.deviation_code.trim()) {
      setError('Deviation code is required before saving.')
      return
    }
    if (!previewFields.title.trim()) {
      setError('Title is required before saving.')
      return
    }
    if (!previewSourceText.trim()) {
      setError('Source text cannot be blank.')
      return
    }
    if (
      previewMethod !== 'FISHBONE' &&
      previewFiveWhys.some((item) => !item.question.trim() || !item.answer.trim())
    ) {
      setError('Every 5 Whys row requires both a question and an answer.')
      return
    }
    if (previewRootCauses.some((cause) => !cause.text.trim())) {
      setError('Every root cause must have non-empty text.')
      return
    }
    if (previewCapaDrafts.some((item) => !item.description.trim())) {
      setError('Every CAPA item must have a description.')
      return
    }

    await runAction(async () => {
      const saved = await saveReviewedInvestigation(
        {
          deviation_code: previewFields.deviation_code.trim(),
          title: previewFields.title.trim(),
          api_name: previewFields.api_name.trim() || null,
          batch_number: previewFields.batch_number.trim() || null,
          equipment_id: previewFields.equipment_id.trim() || null,
          severity: previewFields.severity.trim() || null,
          source_type: preview.source_type,
          raw_input_text: previewSourceText,
          selected_method: previewMethod,
          five_whys: previewMethod === 'FISHBONE' ? [] : previewFiveWhys,
          fishbone: previewMethod === 'FIVE_WHYS' ? {} : serializeFishbone(previewFishbone),
          root_causes: previewRootCauses.map((cause) => ({
            ...cause,
            verification_status: cause.is_ai_suggested ? 'UNVERIFIED' : cause.verification_status,
          })),
          contributing_factors: splitLines(previewContributingText),
          missing_evidence: splitLines(previewMissingEvidenceText),
          capa_items: previewCapaDrafts.map((item) => ({
            capa_type: item.capa_type,
            description: item.description,
            rationale: item.rationale.trim() || null,
            owner_name: item.owner_name.trim() || null,
            due_date: item.due_date || null,
            effectiveness_criteria: item.effectiveness_criteria.trim() || null,
            is_ai_suggested: item.is_ai_suggested,
          })),
          ai_raw_output: preview.ai_raw_output,
        },
        DEFAULT_ACTOR_NAME,
      )
      installDetail(saved)
      await reloadList()
      setNotice(`Reviewed investigation ${saved.deviation_code} saved.`)
    })
  }

  async function uploadSelectedPdf() {
    if (!selected || !selectedPdf) {
      setError('Choose a PDF before uploading.')
      return
    }
    await runAction(async () => {
      const upload = new FormData()
      upload.append('file', selectedPdf)
      const detail = await apiRequest<Investigation>(
        `/investigations/${selected.id}/intake/pdf`,
        { method: 'POST', body: upload },
        DEFAULT_ACTOR_NAME,
      )
      installDetail(detail)
      setSelectedPdf(null)
      setNotice('PDF text extracted and saved.')
    })
  }

  async function saveSource() {
    if (!selected) {
      setError('Select an investigation before saving source text.')
      return
    }
    await runAction(async () => {
      const updated = await apiRequest<Investigation>(
        `/investigations/${selected.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            raw_input_text: rawText,
            source_type: selected.source_type ?? 'TEXT',
          }),
        },
        DEFAULT_ACTOR_NAME,
      )
      installDetail(updated)
      setNotice('Source text saved.')
      await reloadList()
    })
  }

  async function runAnalysis() {
    if (!selected) return
    await runAction(async () => {
      const result = await apiRequest<{ analysis_summary: string; investigation: Investigation }>(
        `/investigations/${selected.id}/analyze`,
        {
          method: 'POST',
          body: JSON.stringify({ selected_method: selectedMethod }),
        },
      )
      installDetail(result.investigation)
      setNotice(result.analysis_summary)
      await reloadList()
    })
  }

  async function saveRca() {
    if (!selected) {
      setError('Select an investigation before saving RCA changes.')
      return
    }
    await runAction(async () => {
      const detail = await apiRequest<Investigation>(
        `/investigations/${selected.id}/analysis`,
        {
          method: 'PUT',
          body: JSON.stringify({
            selected_method: selectedMethod,
            five_whys: selectedMethod === 'FISHBONE' ? [] : fiveWhys,
            fishbone: selectedMethod === 'FIVE_WHYS' ? {} : serializeFishbone(fishbone),
            root_causes: rootCauses,
            contributing_factors: splitLines(contributingText),
            missing_evidence: splitLines(missingEvidenceText),
          }),
        },
        DEFAULT_ACTOR_NAME,
      )
      installDetail(detail)
      setNotice('RCA changes saved to the investigation record.')
      await reloadList()
    })
  }

  async function saveCapas() {
    if (!selected) {
      setError('Select an investigation before saving CAPA changes.')
      return
    }
    await runAction(async () => {
      for (const item of capaDrafts) {
        const payload = {
          capa_type: item.capa_type,
          description: item.description,
          rationale: item.rationale || null,
          owner_name: item.owner_name || null,
          due_date: item.due_date || null,
          effectiveness_criteria: item.effectiveness_criteria || null,
          is_ai_suggested: item.is_ai_suggested,
        }
        if (item.id) {
          await apiRequest<CapaItem>(
            `/investigations/${selected.id}/capa-items/${item.id}`,
            { method: 'PUT', body: JSON.stringify(payload) },
            DEFAULT_ACTOR_NAME,
          )
        } else {
          await apiRequest<CapaItem>(
            `/investigations/${selected.id}/capa-items`,
            { method: 'POST', body: JSON.stringify(payload) },
            DEFAULT_ACTOR_NAME,
          )
        }
      }
      await refreshSelected(selected.id)
      setNotice('CAPA items saved.')
    })
  }

  async function submitReview() {
    if (!selected) return
    await runAction(async () => {
      const detail = await apiRequest<Investigation>(
        `/investigations/${selected.id}/submit-review`,
        { method: 'POST' },
        DEFAULT_ACTOR_NAME,
      )
      installDetail(detail)
      await reloadList()
      setNotice('Submitted for QA review.')
    })
  }

  const headerStatusText = analyzingPreview
    ? 'Analyzing Source…'
    : preview
      ? 'Draft Review'
      : selected
        ? formatStatusLabel(selected.status)
        : 'Pending Triage'

  const headerStatusClass = analyzingPreview
    ? 'pill pill-active'
    : preview
      ? 'pill pill-pending'
      : selected
        ? `pill pill-${selected.status.toLowerCase()}`
        : 'pill pill-pending'

  const canSubmitIntake =
    !busy && (intakeSourceType === 'PDF' ? intakePdf !== null : intakeText.trim().length > 0)

  function downloadPreviewTxt() {
    if (!preview) return
    const safeCode = (previewFields.deviation_code.trim() || 'reviewed-investigation').replace(
      /[^a-zA-Z0-9_-]+/g,
      '_',
    )
    const content = formatInvestigationTxt({
      deviationCode: previewFields.deviation_code,
      title: previewFields.title,
      apiName: previewFields.api_name,
      batchNumber: previewFields.batch_number,
      equipmentId: previewFields.equipment_id,
      severity: previewFields.severity,
      sourceType: preview.source_type,
      statusLabel: 'Draft Review (Unsaved)',
      selectedMethod: previewMethod,
      analysisSummary: preview.analysis_summary,
      rawInputText: previewSourceText,
      fiveWhys: previewFiveWhys,
      fishbone: previewFishbone,
      rootCauses: previewRootCauses,
      contributingFactors: splitLines(previewContributingText),
      missingEvidence: splitLines(previewMissingEvidenceText),
      capaItems: previewCapaDrafts,
    })
    downloadTextFile(`${safeCode}_RCA.txt`, content)
  }

  function downloadSavedTxt() {
    if (!selected) return
    const safeCode = selected.deviation_code.replace(/[^a-zA-Z0-9_-]+/g, '_')
    const summaryFromRaw =
      selected.ai_raw_output && typeof selected.ai_raw_output.analysis_summary === 'string'
        ? selected.ai_raw_output.analysis_summary
        : undefined
    const content = formatInvestigationTxt({
      deviationCode: selected.deviation_code,
      title: selected.title,
      apiName: selected.api_name ?? '',
      batchNumber: selected.batch_number ?? '',
      equipmentId: selected.equipment_id ?? '',
      severity: selected.severity ?? '',
      sourceType: selected.source_type,
      statusLabel: formatStatusLabel(selected.status),
      selectedMethod,
      analysisSummary: summaryFromRaw,
      rawInputText: rawText,
      fiveWhys,
      fishbone,
      rootCauses,
      contributingFactors: splitLines(contributingText),
      missingEvidence: splitLines(missingEvidenceText),
      capaItems: capaDrafts,
    })
    downloadTextFile(`${safeCode}_RCA.txt`, content)
  }

  function toggleRecordsDrawer() {
    const next = !showRecords
    setShowRecords(next)
    if (next && listError) {
      void reloadList()
    }
  }

  async function handleManualRefresh() {
    if (loadingList || refreshing) return
    setRefreshing(true)
    setLoadingList(true)
    setListError('')
    setError('')
    try {
      const activeId = selected?.id
      const [rows, refreshedDetail] = await Promise.all([
        getInvestigations(),
        activeId ? getInvestigation(activeId) : Promise.resolve(null),
      ])
      setInvestigations(rows)
      if (refreshedDetail) {
        installDetail(refreshedDetail)
        setNotice(
          `Refreshed ${refreshedDetail.deviation_code} and synced ${rows.length} saved investigation${rows.length === 1 ? '' : 's'}.`,
        )
      } else if (rows.length === 0) {
        setNotice('Synced with server — no saved investigations yet.')
      } else {
        setNotice(`Synced ${rows.length} saved investigation${rows.length === 1 ? '' : 's'}.`)
      }
    } catch (requestError) {
      const msg = messageFrom(requestError)
      setListError(msg)
      setError(msg)
    } finally {
      setLoadingList(false)
      setRefreshing(false)
    }
  }

  const activeTheme = getThemeById(themeId)

  return (
    <div className="split-shell">
      <main className="dossier-pane">
        <header className="dossier-header">
          <div>
            <h1>
              {selected
                ? selected.title
                : preview
                  ? previewFields.title.trim() || 'Review AI Investigation'
                  : 'Log Deviation & RCA'}
            </h1>
            <p className="subtitle">
              {selected
                ? `${selected.deviation_code} · API & FDF Quality Assurance Module`
                : 'API & FDF Quality Assurance Module'}
            </p>
          </div>
          <div className="header-controls">
            <span className={headerStatusClass}>{headerStatusText}</span>
            <div className="theme-picker" ref={themePickerRef}>
              <button
                type="button"
                className="secondary small"
                aria-haspopup="menu"
                aria-expanded={themeMenuOpen}
                aria-label={`Theme: ${activeTheme.name}`}
                onClick={() => setThemeMenuOpen((open) => !open)}
              >
                <Palette className="icon-xs" aria-hidden />
                <span>{activeTheme.name}</span>
              </button>
              {themeMenuOpen && (
                <div className="theme-menu" role="menu" aria-label="Choose color theme">
                  {THEMES.map((theme) => {
                    const isActive = theme.id === themeId
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        className={isActive ? 'theme-option active' : 'theme-option'}
                        onClick={() => {
                          setThemeId(theme.id)
                          setThemeMenuOpen(false)
                        }}
                      >
                        <span className="theme-option-meta">
                          <strong>{theme.name}</strong>
                          <small>{theme.description}</small>
                        </span>
                        <span className="theme-swatches" aria-hidden>
                          {theme.swatches.map((color, idx) => (
                            <span
                              key={`${theme.id}-swatch-${idx}`}
                              className="theme-swatch"
                              style={{ background: color }}
                            />
                          ))}
                          {isActive && <Check className="icon-xs" />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="records-toolbar">
          <div className="toolbar-left">
            <button
              type="button"
              className="secondary small"
              onClick={toggleRecordsDrawer}
            >
              {showRecords ? 'Hide investigations' : `Investigations (${investigations.length})`}
            </button>
            <button
              type="button"
              className="secondary small"
              aria-label="Refresh"
              onClick={() => void handleManualRefresh()}
              disabled={loadingList || refreshing}
            >
              <RefreshCw className={refreshing ? 'icon-xs spin' : 'icon-xs'} aria-hidden />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            {(selected || preview) && (
              <button
                type="button"
                className="secondary small"
                onClick={startNewInvestigation}
              >
                <Plus className="icon-xs" aria-hidden />
                New investigation
              </button>
            )}
          </div>
        </div>

        {showRecords && (
          <section className="records-drawer" aria-label="Saved investigations">
            {loadingList ? (
              <p className="muted">Loading investigations…</p>
            ) : listError ? (
              <p className="muted">Could not load saved investigations: {listError}</p>
            ) : investigations.length === 0 ? (
              <p className="muted">No saved investigations yet. Analyze a source and save it to view it here.</p>
            ) : (
              <ul className="investigation-grid">
                {investigations.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={selected?.id === item.id ? 'record-chip selected' : 'record-chip'}
                      onClick={() =>
                        void runAction(async () => {
                          installDetail(await getInvestigation(item.id))
                          setShowRecords(false)
                        })
                      }
                    >
                      <strong>{item.deviation_code}</strong>
                      <span>{item.title}</span>
                      <small>{formatStatusLabel(item.status)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {(error || notice) && (
          <div className="toast-stack">
            {error && (
              <div className="message error" role="alert">
                <span>{error}</span>
                <button
                  type="button"
                  className="toast-close"
                  aria-label="Dismiss error"
                  onClick={() => setError('')}
                >
                  <X className="icon-xs" />
                </button>
              </div>
            )}
            {notice && (
              <div className="message success" role="status">
                <span>{notice}</span>
                <button
                  type="button"
                  className="toast-close"
                  aria-label="Dismiss notice"
                  onClick={() => setNotice('')}
                >
                  <X className="icon-xs" />
                </button>
              </div>
            )}
          </div>
        )}

        {selected ? (
          <div className="dossier-body">
            <section className="dossier-section">
              <h2 className="section-kicker">1. Investigation &amp; Batch Identification</h2>
              <div className="two-col">
                <label>
                  Deviation code
                  <input disabled value={selected.deviation_code} />
                </label>
                <label>
                  Title
                  <input disabled value={selected.title} />
                </label>
                <label>
                  Product Name (API/FDF)
                  <input disabled value={selected.api_name ?? ''} placeholder="Not provided" />
                </label>
                <label>
                  Batch / Lot Number
                  <input disabled value={selected.batch_number ?? ''} placeholder="Not provided" />
                </label>
              </div>
            </section>

            <section className="dossier-section">
              <h2 className="section-kicker">2. Equipment &amp; Severity</h2>
              <div className="two-col">
                <label>
                  Equipment ID
                  <input disabled value={selected.equipment_id ?? ''} placeholder="Not provided" />
                </label>
                <label>
                  Severity
                  <input disabled value={selected.severity ?? ''} placeholder="Not provided" />
                </label>
              </div>
            </section>

            <section className="dossier-section">
              <h2 className="section-kicker">3. Source Evidence &amp; Re-Analysis</h2>
              <label>
                Source text
                <textarea rows={5} value={rawText} onChange={(event) => setRawText(event.target.value)} />
              </label>
              <div className="upload-row">
                <label>
                  Attach/replace source PDF
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(event) => setSelectedPdf(event.target.files?.[0] ?? null)}
                  />
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || !selectedPdf}
                  onClick={() => void uploadSelectedPdf()}
                >
                  Upload PDF
                </button>
              </div>
              <div className="actions">
                <button type="button" className="secondary" disabled={busy} onClick={() => void saveSource()}>
                  Save source
                </button>
                <label className="method-select">
                  RCA method
                  <select
                    value={selectedMethod}
                    onChange={(event) => setSelectedMethod(event.target.value as SelectedMethod)}
                  >
                    <option value="BOTH">5 Whys + Fishbone</option>
                    <option value="FIVE_WHYS">5 Whys</option>
                    <option value="FISHBONE">Fishbone</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="primary-btn"
                  disabled={busy || selected.status === 'APPROVED'}
                  onClick={() => void runAnalysis()}
                >
                  {busy ? 'Working…' : 'Run AI analysis'}
                </button>
              </div>
            </section>

            {selected.rca_analysis && (
              <RcaAndCapaEditors
                selectedMethod={selectedMethod}
                fiveWhys={fiveWhys}
                onFiveWhysChange={setFiveWhys}
                fishbone={fishbone}
                onFishboneChange={setFishbone}
                rootCauses={rootCauses}
                onRootCausesChange={setRootCauses}
                contributingText={contributingText}
                onContributingTextChange={setContributingText}
                missingEvidenceText={missingEvidenceText}
                onMissingEvidenceTextChange={setMissingEvidenceText}
                capaDrafts={capaDrafts}
                onCapaDraftsChange={setCapaDrafts}
                allowCauseVerification={true}
                allowCapaRemoval={false}
                disabled={busy}
                rcaFooter={
                  <button type="button" className="primary-btn" disabled={busy} onClick={() => void saveRca()}>
                    Save RCA changes
                  </button>
                }
                capaFooter={
                  <button type="button" className="primary-btn" disabled={busy} onClick={() => void saveCapas()}>
                    Save CAPA changes
                  </button>
                }
              />
            )}

            <section className="dossier-section">
              <div className="section-bar">
                <h2 className="section-kicker">7. Workflow &amp; Activity History</h2>
                <div className="actions">
                  <button
                    type="button"
                    className="secondary small"
                    disabled={busy}
                    onClick={downloadSavedTxt}
                  >
                    <Download className="icon-xs" aria-hidden />
                    Download Report
                  </button>
                  <button
                    type="button"
                    className="secondary small"
                    disabled={busy || !selected.rca_analysis || selected.status === 'APPROVED'}
                    onClick={() => void submitReview()}
                  >
                    Submit for QA review
                  </button>
                </div>
              </div>
              <ol className="audit-list">
                {selected.audit_logs.map((entry) => (
                  <li key={entry.id}>
                    <strong>{formatAuditAction(entry.action_type)}</strong>
                    <span>{formatAuditActor(entry.actor_name)}</span>
                    <time>{new Date(entry.created_at).toLocaleString()}</time>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        ) : preview ? (
          <div className="dossier-body">
            <p className="security-note">
              Draft AI review: suggestions are unverified and unapproved. Review and edit the details below, fill in any missing required fields, and select &ldquo;Save reviewed investigation&rdquo; when ready.
            </p>

            <section className="dossier-section">
              <h2 className="section-kicker">1. Investigation &amp; Batch Identification</h2>
              <div className="two-col">
                <div className="field-stack">
                  <label>
                    Deviation code *
                    <input
                      value={previewFields.deviation_code}
                      onChange={(event) =>
                        setPreviewFields({ ...previewFields, deviation_code: event.target.value })
                      }
                      placeholder="Required unique code (e.g. DEV-2026-041)"
                    />
                  </label>
                  {!previewFields.deviation_code.trim() && (
                    <small className="field-warning">
                      Missing from source or empty — enter a unique deviation code before saving.
                    </small>
                  )}
                </div>
                <div className="field-stack">
                  <label>
                    Title *
                    <input
                      value={previewFields.title}
                      onChange={(event) => setPreviewFields({ ...previewFields, title: event.target.value })}
                      placeholder="Short investigation title"
                    />
                  </label>
                  {!previewFields.title.trim() && (
                    <small className="field-warning">Title is required before saving.</small>
                  )}
                </div>
                <label>
                  Product Name (API/FDF)
                  <input
                    value={previewFields.api_name}
                    placeholder="Awaiting AI extraction..."
                    onChange={(event) => setPreviewFields({ ...previewFields, api_name: event.target.value })}
                  />
                </label>
                <label>
                  Batch / Lot Number
                  <input
                    value={previewFields.batch_number}
                    placeholder="Awaiting AI extraction..."
                    onChange={(event) =>
                      setPreviewFields({ ...previewFields, batch_number: event.target.value })
                    }
                  />
                </label>
              </div>
            </section>

            <section className="dossier-section">
              <h2 className="section-kicker">2. Equipment &amp; Severity</h2>
              <div className="two-col">
                <label>
                  Equipment ID
                  <input
                    value={previewFields.equipment_id}
                    placeholder="Awaiting AI extraction..."
                    onChange={(event) =>
                      setPreviewFields({ ...previewFields, equipment_id: event.target.value })
                    }
                  />
                </label>
                <label>
                  Severity
                  <input
                    value={previewFields.severity}
                    placeholder="e.g., Major, Critical, Minor..."
                    onChange={(event) => setPreviewFields({ ...previewFields, severity: event.target.value })}
                  />
                </label>
              </div>
            </section>

            <section className="dossier-section">
              <h2 className="section-kicker">3. Structured Analysis Summary &amp; Source</h2>
              <div className="summary-box">
                <strong>AI analysis summary</strong>
                <p>{preview.analysis_summary}</p>
              </div>
              <label>
                Source text ({sourceTypeLabel(preview.source_type)})
                <textarea
                  rows={4}
                  value={previewSourceText}
                  onChange={(event) => setPreviewSourceText(event.target.value)}
                />
              </label>
            </section>

            <RcaAndCapaEditors
              selectedMethod={previewMethod}
              fiveWhys={previewFiveWhys}
              onFiveWhysChange={setPreviewFiveWhys}
              fishbone={previewFishbone}
              onFishboneChange={setPreviewFishbone}
              rootCauses={previewRootCauses}
              onRootCausesChange={setPreviewRootCauses}
              contributingText={previewContributingText}
              onContributingTextChange={setPreviewContributingText}
              missingEvidenceText={previewMissingEvidenceText}
              onMissingEvidenceTextChange={setPreviewMissingEvidenceText}
              capaDrafts={previewCapaDrafts}
              onCapaDraftsChange={setPreviewCapaDrafts}
              allowCauseVerification={false}
              allowCapaRemoval={true}
            />

            <section className="save-bar">
              <div>
                <strong>Confirm &amp; save</strong>
                <p className="muted">
                  Saves the reviewed investigation, root cause analysis, proposed CAPAs, and activity log.
                </p>
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => setPreview(null)}
                >
                  Discard draft
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={downloadPreviewTxt}
                >
                  <Download className="icon-xs" aria-hidden />
                  Download Report
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  disabled={busy}
                  onClick={() => void saveReviewedPreview()}
                >
                  Save reviewed investigation
                </button>
              </div>
            </section>
          </div>
        ) : (
          <div className="dossier-body">
            <section className="dossier-section">
              <h2 className="section-kicker">1. Product &amp; Batch Identification</h2>
              <div className="two-col">
                <label>
                  Product Name (API/FDF)
                  <input readOnly value="" placeholder="Awaiting AI extraction..." />
                </label>
                <label>
                  Batch / Lot Number
                  <input readOnly value="" placeholder="Awaiting AI extraction..." />
                </label>
                <label>
                  Deviation Code
                  <input readOnly value="" placeholder="Awaiting AI extraction or reviewer input..." />
                </label>
                <label>
                  Investigation Title
                  <input readOnly value="" placeholder="Awaiting AI extraction..." />
                </label>
              </div>
            </section>

            <section className="dossier-section">
              <h2 className="section-kicker">2. Equipment &amp; Severity Impact</h2>
              <div className="two-col">
                <label>
                  Equipment ID
                  <input readOnly value="" placeholder="Awaiting AI classification..." />
                </label>
                <label>
                  Severity Classification
                  <input readOnly value="" placeholder="e.g., Major, Critical, Minor..." />
                </label>
              </div>
            </section>

            <section className="dossier-section">
              <h2 className="section-kicker">3. Defect &amp; Root Cause Summary</h2>
              <label>
                Structured RCA Summary
                <textarea
                  readOnly
                  rows={4}
                  value=""
                  placeholder={`AI will synthesize the deviation into an editable ${methodLabel(intakeMethod)} and CAPA draft before saving...`}
                />
              </label>
            </section>
          </div>
        )}
      </main>

      <aside
        className="copilot-pane"
        aria-label="GMPilot"
        onDragOver={(event) => {
          event.preventDefault()
          setDragActive(true)
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setDragActive(false)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setDragActive(false)
          handlePickPdf(event.dataTransfer.files?.[0] ?? null)
        }}
      >
        <header className="copilot-header">
          <div className="copilot-title-row">
            <FlaskConical className="copilot-brand-icon" aria-hidden />
            <div>
              <h2>GMPilot</h2>
              <p>Drop deviation files or paste text below.</p>
            </div>
          </div>
          <span
            className={analyzingPreview ? 'status-dot busy' : 'status-dot'}
            title={analyzingPreview ? 'Analyzing with AI' : 'Ready'}
          />
        </header>

        <div className="copilot-stream" role="log" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={`chat-row chat-${message.role}`}>
              {message.role !== 'user' && (
                <div className={message.role === 'error' ? 'chat-avatar error-avatar' : 'chat-avatar'} aria-hidden>
                  <Zap className="icon-sm" />
                </div>
              )}
              <div className={`chat-bubble bubble-${message.role}`}>
                {message.attachmentName && (
                  <div className="attachment-chip">
                    <FileText className="icon-xs" aria-hidden />
                    <span>{message.attachmentName}</span>
                  </div>
                )}
                <p>{message.text}</p>
                {message.meta && <small>{message.meta}</small>}
              </div>
            </div>
          ))}

          {analyzingPreview && (
            <div className="chat-row chat-assistant">
              <div className="chat-avatar" aria-hidden>
                <Loader2 className="icon-sm spin" />
              </div>
              <div className="chat-bubble bubble-assistant">
                <p>Analyzing source material… Extracting investigation details and drafting root cause and CAPA suggestions. Nothing has been saved yet.</p>
              </div>
            </div>
          )}
        </div>

        <form className="composer-wrap" onSubmit={handleComposerSubmit}>
          <div className="composer-options">
            <label>
              Source type
              <select
                value={intakeSourceType}
                onChange={(event) => setIntakeSourceType(event.target.value as SourceType)}
              >
                <option value="TEXT">Text</option>
                <option value="PDF">PDF</option>
              </select>
            </label>
            <label>
              RCA method
              <select
                value={intakeMethod}
                onChange={(event) => setIntakeMethod(event.target.value as SelectedMethod)}
              >
                <option value="BOTH">5 Whys + Fishbone</option>
                <option value="FIVE_WHYS">5 Whys</option>
                <option value="FISHBONE">Fishbone</option>
              </select>
            </label>
          </div>

          {intakeSourceType === 'PDF' && intakePdf && (
            <div className="selected-file-bar">
              <FileText className="icon-xs" aria-hidden />
              <span>{intakePdf.name}</span>
              <button
                type="button"
                className="icon-clear"
                aria-label="Remove PDF"
                onClick={() => setIntakePdf(null)}
              >
                <X className="icon-xs" />
              </button>
            </div>
          )}

          <div className="composer-box">
            <button
              type="button"
              className="attach-btn"
              aria-label="Attach PDF"
              disabled={busy}
              onClick={() => pdfInputRef.current?.click()}
            >
              <Paperclip className="icon-sm" aria-hidden />
            </button>
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf"
              aria-label="Deviation PDF"
              className="sr-only"
              onChange={(event) => {
                handlePickPdf(event.target.files?.[0] ?? null)
                event.target.value = ''
              }}
            />
            <textarea
              rows={2}
              aria-label={intakeSourceType === 'EMAIL' ? 'Email text' : 'Incident text'}
              disabled={busy}
              value={intakeText}
              onChange={(event) => {
                setIntakeText(event.target.value)
                if (intakeSourceType === 'PDF' && event.target.value.trim()) {
                  setIntakeSourceType('TEXT')
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void submitPreviewRequest()
                }
              }}
              placeholder={
                intakeSourceType === 'PDF'
                  ? 'PDF attached (or click the paperclip to pick a selectable-text PDF)…'
                  : intakeSourceType === 'EMAIL'
                    ? 'Paste the deviation notification or escalation email…'
                    : 'Type a message or paste an incident…'
              }
            />
            {analyzingPreview ? (
              <button
                type="button"
                className="send-btn cancel-btn"
                aria-label="Cancel query"
                title="Cancel query"
                onClick={cancelPreviewRequest}
              >
                <Square className="icon-sm" fill="currentColor" aria-hidden />
              </button>
            ) : (
              <button
                type="submit"
                className="send-btn"
                aria-label="Send for AI analysis"
                disabled={!canSubmitIntake}
              >
                <SendHorizontal className="icon-sm" aria-hidden />
              </button>
            )}
          </div>
          <p className="copilot-footnote">
            AI-ASSISTED RCA · SELECTABLE-TEXT PDFS ONLY · REVIEW BEFORE SAVING
          </p>
        </form>

        {dragActive && (
          <div className="drop-overlay" aria-hidden>
            <UploadCloud className="icon-lg" />
            <span>Drop deviation PDF to attach</span>
          </div>
        )}
      </aside>
    </div>
  )
}

export default App
