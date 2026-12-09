import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

function makeResponse(ok: boolean, body: unknown, status = ok ? 200 : 500) {
  const serialized = JSON.stringify(body)
  return {
    ok,
    status,
    text: async () => serialized,
    json: async () => body,
  }
}

describe('App', () => {
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('loads the investigation list and renders the split-pane GMPilot UI', async () => {
    const fetchMock = vi.fn().mockResolvedValue(makeResponse(true, []))
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    expect(screen.getByRole('heading', { name: 'Log Deviation & RCA' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'GMPilot' })).toBeInTheDocument()
    expect(screen.getByText('Pending Triage')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeDisabled()
    expect(screen.queryByLabelText(/Audit name/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Deviation code \*/)).not.toBeInTheDocument()

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:8000/investigations')

    fireEvent.click(screen.getByRole('button', { name: /Investigations \(0\)/ }))
    expect(await screen.findByText('No saved investigations yet. Analyze a source and save it to view it here.')).toBeInTheDocument()
  })

  it('does not show a popup on passive mount failure, but shows timed error popup when user fetches data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(false, { detail: 'Database is not configured.' }, 503)),
    )

    render(<App />)

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.getByRole('alert')).toHaveTextContent('Database is not configured.')

    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it('previews AI analysis before saving, requires missing deviation code, and saves edited preview', async () => {
    const previewResponse = {
      source_type: 'TEXT',
      raw_input_text: 'Pressure dropped during the run.',
      investigation_fields: {
        deviation_code: null,
        title: 'Pressure excursion',
        api_name: 'API-Alpha',
        batch_number: null,
        equipment_id: null,
        severity: 'Major',
      },
      selected_method: 'BOTH',
      analysis_summary: 'Drafted 5 Whys & Fishbone from pressure drop report.',
      five_whys: [
        {
          question: 'Why did pressure drop?',
          answer: 'Inlet valve gasket leaked.',
          evidence_ref: 'Log line 12',
        },
      ],
      fishbone: { Machine: ['Inlet valve gasket wear'] },
      root_causes: [
        {
          id: 'cause-1',
          text: 'Worn inlet valve gasket.',
          evidence_ref: 'Log line 12',
          is_ai_suggested: true,
          verification_status: 'UNVERIFIED',
        },
      ],
      contributing_factors: ['Delayed preventive check'],
      missing_evidence: ['Gasket inspection log'],
      capa_items: [
        {
          capa_type: 'CORRECTIVE',
          description: 'Replace inlet valve gasket.',
          rationale: 'Restores pressure seal.',
          owner_name: null,
          due_date: null,
          effectiveness_criteria: 'Zero leaks over 3 batches.',
          is_ai_suggested: true,
        },
      ],
      ai_raw_output: {
        investigation_fields: {
          deviation_code: null,
          title: 'Pressure excursion',
          api_name: 'API-Alpha',
          batch_number: null,
          equipment_id: null,
          severity: 'Major',
        },
        selected_method: 'BOTH',
        analysis_summary: 'Drafted 5 Whys & Fishbone from pressure drop report.',
        five_whys: [],
        fishbone: { Machine: ['Inlet valve gasket wear'] },
        root_causes: [],
        contributing_factors: [],
        missing_evidence: [],
        capa_items: [],
      },
    }

    const savedDetail = {
      id: 'case-1',
      deviation_code: 'DEV-UI-001',
      title: 'Reviewed pressure excursion',
      api_name: 'API-Alpha',
      batch_number: null,
      severity: 'Major',
      status: 'AI_POPULATED',
      source_type: 'TEXT',
      created_at: '2026-12-06T10:00:00Z',
      equipment_id: null,
      raw_input_text: 'Pressure dropped during the run.',
      ai_raw_output: previewResponse.ai_raw_output,
      reviewed_by: null,
      approved_at: null,
      rca_analysis: {
        id: 'rca-1',
        investigation_id: 'case-1',
        selected_method: 'BOTH',
        five_whys: previewResponse.five_whys,
        fishbone: { Machine: ['Inlet valve gasket wear'] },
        root_causes: previewResponse.root_causes,
        contributing_factors: previewResponse.contributing_factors,
        missing_evidence: previewResponse.missing_evidence,
        updated_at: '2026-12-06T10:01:00Z',
      },
      capa_items: [
        {
          id: 'capa-1',
          investigation_id: 'case-1',
          capa_type: 'CORRECTIVE',
          description: 'Replace inlet valve gasket.',
          rationale: 'Restores pressure seal.',
          owner_name: 'Engineering',
          due_date: null,
          effectiveness_criteria: 'Zero leaks over 3 batches.',
          is_ai_suggested: true,
          is_approved: false,
        },
      ],
      audit_logs: [
        {
          id: 'audit-1',
          investigation_id: 'case-1',
          actor_name: 'n8n',
          action_type: 'AI_GENERATED',
          before_state: null,
          after_state: {},
          created_at: '2026-12-06T10:01:00Z',
        },
        {
          id: 'audit-2',
          investigation_id: 'case-1',
          actor_name: 'Riya Shah',
          action_type: 'USER_EDITED',
          before_state: {},
          after_state: {},
          created_at: '2026-12-06T10:01:00Z',
        },
      ],
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(true, []))
      .mockResolvedValueOnce(makeResponse(true, previewResponse))
      .mockResolvedValueOnce(makeResponse(true, savedDetail, 201))
      .mockResolvedValueOnce(makeResponse(true, [savedDetail]))
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    const sendButton = screen.getByRole('button', { name: 'Send for AI analysis' })
    expect(sendButton).toBeDisabled()

    const chatInput = screen.getByLabelText('Incident text')
    fireEvent.change(chatInput, {
      target: { value: 'Pressure dropped during the run.' },
    })
    expect(sendButton).toBeEnabled()
    fireEvent.change(screen.getByLabelText('RCA method'), { target: { value: 'BOTH' } })
    fireEvent.click(sendButton)

    expect(chatInput).toHaveValue('')
    expect(await screen.findByText('Draft Review')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeDisabled()
    expect(screen.queryByText(/AI draft ready/i)).not.toBeInTheDocument()
    expect(screen.getByText('Confirm & save')).toBeInTheDocument()
    expect(screen.queryByText(/Neon|n8n|JSON/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Machine factor 1')).toHaveValue('Inlet valve gasket wear')
    expect(screen.getByText(/Missing from source or empty/)).toBeInTheDocument()
    expect(screen.getByText('AI suggested · Unverified')).toBeInTheDocument()
    expect(screen.getByText('AI suggested · Not approved')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)

    fireEvent.change(screen.getByLabelText('Machine factor 1'), {
      target: { value: 'Worn inlet valve gasket seal' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save reviewed investigation' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Deviation code is required before saving.')
    expect(fetchMock).toHaveBeenCalledTimes(2)

    fireEvent.change(screen.getByLabelText('Deviation code *'), { target: { value: 'DEV-UI-001' } })
    fireEvent.change(screen.getByLabelText('Title *'), { target: { value: 'Reviewed pressure excursion' } })

    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:mock-rca')
    const revokeObjectUrlSpy = vi.fn()
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: revokeObjectUrlSpy,
    })
    fireEvent.click(screen.getByRole('button', { name: 'Download Report' }))
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1)
    const exportedBlob = createObjectUrlSpy.mock.calls[0]?.[0] as Blob
    const exportedText = await exportedBlob.text()
    expect(exportedText).toContain('Deviation Code: DEV-UI-001')
    expect(exportedText).toContain('Title: Reviewed pressure excursion')
    expect(exportedText).toContain('5. FISHBONE BREAKDOWN (6M)')
    expect(exportedText).toContain('Worn inlet valve gasket seal')
    expect(exportedText).toContain('9. PROPOSED CAPA ITEMS')

    fireEvent.click(screen.getByRole('button', { name: 'Save reviewed investigation' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4))
    expect(fetchMock.mock.calls[2]?.[0]).toBe('http://localhost:8000/investigations/reviewed')
    const saveOptions = fetchMock.mock.calls[2]?.[1] as RequestInit
    expect(new Headers(saveOptions.headers).get('X-Actor-Name')).toBe('QA Reviewer')
    expect(JSON.parse(String(saveOptions.body))).toMatchObject({
      deviation_code: 'DEV-UI-001',
      title: 'Reviewed pressure excursion',
      selected_method: 'BOTH',
      fishbone: {
        Machine: ['Worn inlet valve gasket seal'],
      },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Reviewed investigation DEV-UI-001 saved.')
    expect(screen.getByRole('heading', { name: 'Reviewed pressure excursion' })).toBeInTheDocument()
  })

  it('surfaces n8n preview errors without saving and supports PDF intake', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(true, []))
      .mockResolvedValueOnce(makeResponse(false, { detail: 'The n8n webhook timed out.' }, 502))
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    const pdfFile = new File(['%PDF-1.4'], 'deviation.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Deviation PDF'), { target: { files: [pdfFile] } })
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The n8n webhook timed out.')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://localhost:8000/investigations/analysis-preview')
    const previewInit = fetchMock.mock.calls[1]?.[1] as RequestInit | undefined
    const previewBody = previewInit?.body as FormData
    expect(previewBody.get('source_type')).toBe('PDF')
    expect(previewBody.get('file')).toBe(pdfFile)
    expect(screen.getByText('Pending Triage')).toBeInTheDocument()
    expect(screen.queryByText('Draft Review')).not.toBeInTheDocument()
  })

  it('keeps the left form unmodified and read-only when n8n returns random/no-deviation refusal', async () => {
    const refusalMessage =
      'No valid deviation data was provided in the source text. The input consists of random characters, making it impossible to perform a meaningful root cause analysis or extract any investigation metadata.'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(true, []))
      .mockResolvedValueOnce(
        makeResponse(
          true,
          {
            source_type: 'TEXT',
            raw_input_text: 'just random unrelated words',
            investigation_fields: {
              deviation_code: null,
              title: null,
              api_name: null,
              batch_number: null,
              equipment_id: null,
              severity: null,
            },
            selected_method: 'BOTH',
            analysis_summary: refusalMessage,
            five_whys: [],
            fishbone: { Method: ['No data provided'] },
            root_causes: [],
            contributing_factors: [],
            missing_evidence: [],
            capa_items: [],
            ai_raw_output: {},
          },
          200,
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.change(screen.getByLabelText('Incident text'), {
      target: { value: 'just random unrelated words' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(refusalMessage)
    expect(screen.getByRole('log')).toHaveTextContent(refusalMessage)
    expect(screen.queryByText('Draft review populated on the left')).not.toBeInTheDocument()
    expect(screen.getByText('Pending Triage')).toBeInTheDocument()
    expect(screen.queryByText('Draft Review')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Product Name (API/FDF)')).toHaveAttribute('readonly')
  })

  it('allows switching between all 7 saved themes including light and dark', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse(true, [])))

    render(<App />)

    const themeButton = screen.getByRole('button', { name: /Theme: Soft Iris & Mulberry/ })
    fireEvent.click(themeButton)

    const options = screen.getAllByRole('menuitemradio')
    expect(options).toHaveLength(7)
    for (const label of [
      'Soft Iris & Mulberry',
      'Mineral Clay & Jade',
      'Nordic Steel Mist',
      'Alabaster Lab Ledger',
      'Botanical Sage & Clay',
      'Crisp Light',
      'Midnight Dark',
    ]) {
      expect(screen.getByRole('menuitemradio', { name: new RegExp(label) })).toBeInTheDocument()
    }

    fireEvent.click(screen.getByRole('menuitemradio', { name: /Midnight Dark/ }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.style.getPropertyValue('--bg-workspace')).toBe('#0F172A')
    expect(window.localStorage.getItem('pharma-rca-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: /Theme: Midnight Dark/ })).toBeInTheDocument()
  })

  it('switches send button to square cancel button while running and posts cancellation message', async () => {
    let capturedSignal: AbortSignal | undefined
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(true, []))
      .mockImplementationOnce((_url: string, init?: RequestInit) => {
        capturedSignal = init?.signal ?? undefined
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The user aborted a request.', 'AbortError'))
          })
        })
      })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.change(screen.getByLabelText('Incident text'), {
      target: { value: 'Dryer excursion during Batch B-101.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))

    const cancelButton = await screen.findByRole('button', { name: 'Cancel query' })
    expect(cancelButton).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Send for AI analysis' })).not.toBeInTheDocument()

    fireEvent.click(cancelButton)

    expect(capturedSignal?.aborted).toBe(true)
    expect(await screen.findByText('you cancelled the query!')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send for AI analysis' })).toBeDisabled()
    expect(screen.getByText('Pending Triage')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('scopes preview, form rendering, TXT export, and save strictly to FIVE_WHYS when selected', async () => {
    const previewResponse = {
      source_type: 'TEXT',
      raw_input_text: 'Tablet hardness out of spec on press #2.',
      investigation_fields: {
        deviation_code: 'DEV-5W-001',
        title: 'Tablet hardness excursion',
        api_name: 'API-Beta',
        batch_number: 'B-501',
        equipment_id: 'PRESS-02',
        severity: 'Major',
      },
      selected_method: 'FIVE_WHYS',
      analysis_summary: 'Drafted 5 Whys only.',
      five_whys: [
        {
          question: 'Why did tablet hardness drop?',
          answer: 'Compression force drifted below limit.',
          evidence_ref: 'Press log 14:20',
        },
      ],
      fishbone: {},
      root_causes: [
        {
          id: 'cause-1',
          text: 'Unadjusted turret pre-compression spring.',
          evidence_ref: 'Press log 14:20',
          is_ai_suggested: true,
          verification_status: 'UNVERIFIED',
        },
      ],
      contributing_factors: [],
      missing_evidence: [],
      capa_items: [],
      ai_raw_output: {
        selected_method: 'FIVE_WHYS',
        five_whys: [{ question: 'Q1', answer: 'A1', evidence_ref: null }],
        fishbone: { Machine: ['Should stay hidden'] },
      },
    }

    const savedDetail = {
      id: 'case-5w',
      deviation_code: 'DEV-5W-001',
      title: 'Tablet hardness excursion',
      api_name: 'API-Beta',
      batch_number: 'B-501',
      severity: 'Major',
      status: 'AI_POPULATED',
      source_type: 'TEXT',
      created_at: '2026-12-06T10:00:00Z',
      equipment_id: 'PRESS-02',
      raw_input_text: 'Tablet hardness out of spec on press #2.',
      ai_raw_output: previewResponse.ai_raw_output,
      reviewed_by: null,
      approved_at: null,
      rca_analysis: {
        id: 'rca-5w',
        investigation_id: 'case-5w',
        selected_method: 'FIVE_WHYS',
        five_whys: previewResponse.five_whys,
        fishbone: {},
        root_causes: previewResponse.root_causes,
        contributing_factors: [],
        missing_evidence: [],
        updated_at: '2026-12-06T10:01:00Z',
      },
      capa_items: [],
      audit_logs: [],
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(true, []))
      .mockResolvedValueOnce(makeResponse(true, previewResponse))
      .mockResolvedValueOnce(makeResponse(true, savedDetail))
      .mockResolvedValueOnce(
        makeResponse(true, [
          {
            id: 'case-5w',
            deviation_code: 'DEV-5W-001',
            title: 'Tablet hardness excursion',
            api_name: 'API-Beta',
            batch_number: 'B-501',
            severity: 'Major',
            status: 'AI_POPULATED',
            source_type: 'TEXT',
            created_at: '2026-12-06T10:00:00Z',
          },
        ]),
      )
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.change(screen.getByLabelText('Incident text'), {
      target: { value: 'Tablet hardness out of spec on press #2.' },
    })
    fireEvent.change(screen.getByLabelText('RCA method'), { target: { value: 'FIVE_WHYS' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))

    expect(await screen.findByText('Draft Review')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Why did tablet hardness drop?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add why' })).toBeInTheDocument()
    expect(screen.queryByText(/Fishbone Breakdown/)).not.toBeInTheDocument()
    expect(screen.queryByText('Man')).not.toBeInTheDocument()

    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:mock-5w')
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: vi.fn(),
    })
    fireEvent.click(screen.getByRole('button', { name: 'Download Report' }))
    const exportedBlob5w = createObjectUrlSpy.mock.calls[0][0] as Blob
    const exportedText = await exportedBlob5w.text()
    expect(exportedText).toContain('4. 5 WHYS ANALYSIS')
    expect(exportedText).not.toContain('FISHBONE BREAKDOWN')

    fireEvent.click(screen.getByRole('button', { name: 'Save reviewed investigation' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4))
    const saveCall5w = fetchMock.mock.calls[2][1] as RequestInit
    const saveBody = JSON.parse(String(saveCall5w.body))
    expect(saveBody.selected_method).toBe('FIVE_WHYS')
    expect(saveBody.fishbone).toEqual({})
    expect(saveBody.five_whys).toHaveLength(1)
  })

  it('scopes preview, form rendering, TXT export, and save strictly to FISHBONE when selected', async () => {
    const previewResponse = {
      source_type: 'TEXT',
      raw_input_text: 'Filter integrity failed post-sterilization.',
      investigation_fields: {
        deviation_code: 'DEV-FB-001',
        title: 'Filter integrity test failure',
        api_name: 'API-Gamma',
        batch_number: 'B-602',
        equipment_id: 'FILT-04',
        severity: 'Critical',
      },
      selected_method: 'FISHBONE',
      analysis_summary: 'Drafted Fishbone 6M only.',
      five_whys: [],
      fishbone: {
        Method: ['Inadequate wetting flush duration'],
      },
      root_causes: [],
      contributing_factors: [],
      missing_evidence: [],
      capa_items: [],
      ai_raw_output: {
        selected_method: 'FISHBONE',
        five_whys: [{ question: 'Should stay hidden', answer: 'Hidden', evidence_ref: null }],
        fishbone: { Method: ['Inadequate wetting flush duration'] },
      },
    }

    const savedDetail = {
      id: 'case-fb',
      deviation_code: 'DEV-FB-001',
      title: 'Filter integrity test failure',
      api_name: 'API-Gamma',
      batch_number: 'B-602',
      severity: 'Critical',
      status: 'AI_POPULATED',
      source_type: 'TEXT',
      created_at: '2026-12-06T10:00:00Z',
      equipment_id: 'FILT-04',
      raw_input_text: 'Filter integrity failed post-sterilization.',
      ai_raw_output: previewResponse.ai_raw_output,
      reviewed_by: null,
      approved_at: null,
      rca_analysis: {
        id: 'rca-fb',
        investigation_id: 'case-fb',
        selected_method: 'FISHBONE',
        five_whys: [],
        fishbone: previewResponse.fishbone,
        root_causes: [],
        contributing_factors: [],
        missing_evidence: [],
        updated_at: '2026-12-06T10:01:00Z',
      },
      capa_items: [],
      audit_logs: [],
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(true, []))
      .mockResolvedValueOnce(makeResponse(true, previewResponse))
      .mockResolvedValueOnce(makeResponse(true, savedDetail))
      .mockResolvedValueOnce(
        makeResponse(true, [
          {
            id: 'case-fb',
            deviation_code: 'DEV-FB-001',
            title: 'Filter integrity test failure',
            api_name: 'API-Gamma',
            batch_number: 'B-602',
            severity: 'Critical',
            status: 'AI_POPULATED',
            source_type: 'TEXT',
            created_at: '2026-12-06T10:00:00Z',
          },
        ]),
      )
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.change(screen.getByLabelText('Incident text'), {
      target: { value: 'Filter integrity failed post-sterilization.' },
    })
    fireEvent.change(screen.getByLabelText('RCA method'), { target: { value: 'FISHBONE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))

    expect(await screen.findByText('Draft Review')).toBeInTheDocument()
    expect(screen.getByLabelText('Method factor 1')).toHaveValue('Inadequate wetting flush duration')
    expect(screen.queryByRole('button', { name: 'Add why' })).not.toBeInTheDocument()
    expect(screen.queryByText(/5 Whys Chain/)).not.toBeInTheDocument()

    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:mock-fb')
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: vi.fn(),
    })
    fireEvent.click(screen.getByRole('button', { name: 'Download Report' }))
    const exportedBlobFb = createObjectUrlSpy.mock.calls[0][0] as Blob
    const exportedText = await exportedBlobFb.text()
    expect(exportedText).toContain('4. FISHBONE BREAKDOWN (6M)')
    expect(exportedText).not.toContain('5 WHYS ANALYSIS')

    fireEvent.click(screen.getByRole('button', { name: 'Save reviewed investigation' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4))
    const saveCallFb = fetchMock.mock.calls[2][1] as RequestInit
    const saveBody = JSON.parse(String(saveCallFb.body))
    expect(saveBody.selected_method).toBe('FISHBONE')
    expect(saveBody.five_whys).toEqual([])
    expect(saveBody.fishbone).toEqual({
      Man: [],
      Machine: [],
      Material: [],
      Method: ['Inadequate wetting flush duration'],
      Measurement: [],
      Environment: [],
    })
  })

  it('rejects clearly invalid short/non-text input locally with an invalid-input message', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(makeResponse(true, []))
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.change(screen.getByLabelText('Incident text'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send for AI analysis' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Invalid user input/i)
    expect(screen.getByRole('log')).toHaveTextContent(/Invalid user input/i)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('refreshes saved investigations and selected investigation details with status feedback', async () => {
    const initialSummary = {
      id: 'case-ref-1',
      deviation_code: 'DEV-REF-001',
      title: 'Initial title',
      api_name: 'API-Alpha',
      batch_number: 'B-101',
      severity: 'Major',
      status: 'AI_POPULATED',
      source_type: 'TEXT',
      created_at: '2026-12-06T10:00:00Z',
    }
    const updatedSummary = {
      ...initialSummary,
      title: 'Updated server title',
    }
    const initialDetail = {
      ...initialSummary,
      equipment_id: null,
      raw_input_text: 'Pressure drop observed.',
      ai_raw_output: null,
      reviewed_by: null,
      approved_at: null,
      rca_analysis: null,
      capa_items: [],
      audit_logs: [],
    }
    const updatedDetail = {
      ...initialDetail,
      title: 'Updated server title',
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(makeResponse(true, []))
      .mockResolvedValueOnce(makeResponse(true, [updatedSummary]))
      .mockResolvedValueOnce(makeResponse(true, initialDetail))
      .mockResolvedValueOnce(makeResponse(true, [updatedSummary]))
      .mockResolvedValueOnce(makeResponse(true, updatedDetail))
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Synced 1 saved investigation.')
    expect(screen.getByRole('button', { name: 'Investigations (1)' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Investigations (1)' }))
    fireEvent.click(await screen.findByRole('button', { name: /DEV-REF-001/ }))
    expect(await screen.findByRole('heading', { name: 'Initial title' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Refreshed DEV-REF-001 and synced 1 saved investigation.',
    )
    expect(screen.getByRole('heading', { name: 'Updated server title' })).toBeInTheDocument()
  })
})
