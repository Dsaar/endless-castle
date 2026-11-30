import { create } from 'zustand'

/** 0 low, 1 medium, 2 high. */
export type QualityLevel = 0 | 1 | 2

export interface QualityPreset {
  name: 'low' | 'medium' | 'high'
  /** Highest device pixel ratio the canvas renders at (never above the screen's own). */
  maxDpr: number
  /** Bloom's working resolution, as a share of the canvas (its luminance pass and mip chain). */
  bloomScale: number
  /** Bloom's mip levels: fewer is a tighter glow and fewer passes. */
  bloomLevels: number
  /** MSAA samples in the composer. */
  multisampling: number
  /** Share of each particle layer (dust, embers, stars, the Fall's streaks) that is drawn. */
  particles: number
}

export const QUALITY_PRESETS: readonly QualityPreset[] = [
  { name: 'low', maxDpr: 1, bloomScale: 0.5, bloomLevels: 6, multisampling: 0, particles: 0.35 },
  { name: 'medium', maxDpr: 1.5, bloomScale: 0.75, bloomLevels: 7, multisampling: 2, particles: 0.65 },
  { name: 'high', maxDpr: 2, bloomScale: 1, bloomLevels: 8, multisampling: 4, particles: 1 },
]

/** The canvas's pixel ratio at `level` on this screen. */
export function dprFor(level: QualityLevel): number {
  return Math.max(1, Math.min(window.devicePixelRatio || 1, QUALITY_PRESETS[level].maxDpr))
}

/** Phones and tablets (a coarse pointer, no hover) start at medium; everything else at high. */
function initialLevel(): QualityLevel {
  const touchOnly = window.matchMedia('(pointer: coarse) and (hover: none)').matches
  return touchOnly ? 1 : 2
}

/** After this many reversals (down then up, or up then down) the level stops changing. */
const MAX_REVERSALS = 3

interface QualityState {
  level: QualityLevel
  /** True once the level stops changing: pinned in the dev panel, or after too many reversals. */
  settled: boolean
  /** How many times the monitor lowered or raised the level (dev panel). */
  changes: number
  /** The direction of the last change (-1 down, 1 up, 0 none yet), and how often it reversed. */
  lastStep: -1 | 0 | 1
  reversals: number
  /** Frames are slow: one level down. */
  lower: () => void
  /** Frames have headroom: one level up. Does nothing at high (a fast device just stays there). */
  raise: () => void
  /** Dev panel: pin a level. */
  setLevel: (level: QualityLevel) => void
}

/**
 * How much the renderer may spend: pixel ratio, bloom resolution, MSAA and particle counts.
 * Driven by drei's `PerformanceMonitor` (see `AdaptiveQuality`), read by the canvas, the
 * post-processing stack and the particle layers. The light pool and geometry never change.
 *
 * Only real changes count toward settling: once the level has gone back and forth
 * MAX_REVERSALS times, it stays at the lower of the two levels it was swinging between.
 */
export const useQualityStore = create<QualityState>()((set) => ({
  level: initialLevel(),
  settled: false,
  changes: 0,
  lastStep: 0,
  reversals: 0,
  lower: () =>
    set((s) => {
      if (s.settled || s.level === 0) return s
      const reversals = s.reversals + (s.lastStep === 1 ? 1 : 0)
      return {
        level: (s.level - 1) as QualityLevel,
        changes: s.changes + 1,
        lastStep: -1,
        reversals,
        settled: reversals >= MAX_REVERSALS,
      }
    }),
  raise: () =>
    set((s) => {
      if (s.settled || s.level === 2) return s
      const reversals = s.reversals + (s.lastStep === -1 ? 1 : 0)
      // Going up again would only bring the next drop: stay at this (the lower) level.
      if (reversals >= MAX_REVERSALS) return { reversals, settled: true }
      return { level: (s.level + 1) as QualityLevel, changes: s.changes + 1, lastStep: 1, reversals }
    }),
  setLevel: (level) => set({ level, settled: true }),
}))

/** The current preset (outside React). */
export function qualityPreset(): QualityPreset {
  return QUALITY_PRESETS[useQualityStore.getState().level]
}
