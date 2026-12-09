import { useCallback, useEffect, useRef, useState } from 'react'

export const ANALYSIS_STEPS = [
  'Parsing PDF',
  'Extracting Deviation Facts',
  'Building 5 Whys & Fishbone',
  'Drafting CAPA',
]
export const REANALYSIS_STEPS = ['Reading added information', 'Re-checking evidence gaps', 'Updating cause confidence']

export interface RunState {
  kind: 'analysis' | 'reanalysis' | null
  steps: string[]
  /** index of the step in progress; equals steps.length when finished */
  step: number
  running: boolean
}

const IDLE: RunState = { kind: null, steps: [], step: 0, running: false }

/** Fakes a stepped AI pipeline with timers. */
export function useRunner() {
  const [state, setState] = useState<RunState>(IDLE)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const start = useCallback((kind: 'analysis' | 'reanalysis', onDone: () => void) => {
    const steps = kind === 'analysis' ? ANALYSIS_STEPS : REANALYSIS_STEPS
    window.clearTimeout(timer.current)
    setState({ kind, steps, step: 0, running: true })
    let i = 0
    const tick = () => {
      i += 1
      if (i >= steps.length) {
        setState({ kind, steps, step: steps.length, running: false })
        onDone()
        return
      }
      setState({ kind, steps, step: i, running: true })
      timer.current = window.setTimeout(tick, 800)
    }
    timer.current = window.setTimeout(tick, 800)
  }, [])

  return { state, start }
}
