import { useEffect } from 'react'
import { QUALITY_PRESETS, useQualityStore } from '../state/useQualityStore'

/**
 * Calls `apply(n)` with how many of `count` particles the current quality level draws, now
 * and whenever the level changes. Particle layers pass it to `setDrawRange` or `instanceCount`,
 * so no buffer is rebuilt: their seeds are random, so the first `n` are an even sample.
 */
export function useParticleShare(count: number, apply: (n: number) => void) {
  useEffect(() => {
    const set = (level: number) => apply(Math.round(count * QUALITY_PRESETS[level].particles))
    set(useQualityStore.getState().level)
    return useQualityStore.subscribe((s, prev) => {
      if (s.level !== prev.level) set(s.level)
    })
  }, [count, apply])
}
