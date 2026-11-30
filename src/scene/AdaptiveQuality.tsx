import { useEffect, useState } from 'react'
import { PerformanceMonitor } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { dprFor, useQualityStore } from '../state/useQualityStore'

/** Seconds to wait after the canvas mounts before judging: shader compiles and uploads come first. */
const SETTLE_DELAY = 4

/**
 * [decline below, incline at or above] in fps, from the fastest rate seen. Aims at 60 fps on a
 * 60 Hz screen (and holds a fast screen to 60 at least).
 */
const bounds = (refreshrate: number): [number, number] => (refreshrate > 100 ? [60, 100] : [48, 58])

/**
 * Watches the frame rate with drei's `PerformanceMonitor` and moves the quality level
 * (`useQualityStore`) down when frames are slow and back up when there is headroom. The store
 * counts the back-and-forth itself and settles after three reversals (drei's own `flipflops`
 * counts every verdict, so a fast device that keeps "inclining" at high would fall back to
 * low). Sets the canvas's pixel ratio from the level; bloom, MSAA and particles follow it.
 */
export default function AdaptiveQuality() {
  const setDpr = useThree((s) => s.setDpr)
  const [watching, setWatching] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setWatching(true), SETTLE_DELAY * 1000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    setDpr(dprFor(useQualityStore.getState().level))
    return useQualityStore.subscribe((s, prev) => {
      if (s.level !== prev.level) setDpr(dprFor(s.level))
    })
  }, [setDpr])

  if (!watching) return null
  return (
    <PerformanceMonitor
      // Each verdict looks at 10 samples of 250 ms: 8 of them under the lower bound is a
      // decline, 8 at or over the upper bound an incline.
      bounds={bounds}
      onDecline={() => useQualityStore.getState().lower()}
      onIncline={() => useQualityStore.getState().raise()}
    />
  )
}
