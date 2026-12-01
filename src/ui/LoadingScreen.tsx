import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { loadCastle } from '../scene/loadCastle'
import { TEXTURE_SHARE, useLoadingStore } from '../state/useLoadingStore'
import './LoadingScreen.css'

const FADE_OUT = 0.9

/**
 * Between the title screen and the castle: the void, 無限城 faint above a thin bronze line
 * that fills as the textures are drawn (`prepareCastle`), then as the scene draws its first
 * frames. Once those have drawn it fades out over the castle and unmounts itself.
 *
 * It first waits for the castle chunk (`loadCastle`; usually already fetched on the title
 * screen). If that fails, it says so and offers to reload, instead of waiting forever.
 */
export default function LoadingScreen() {
  const rootRef = useRef<HTMLDivElement>(null)
  const stage = useLoadingStore((s) => s.stage)
  const progress = useLoadingStore((s) => s.progress)
  const [gone, setGone] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (useLoadingStore.getState().stage !== 'textures') return
    const controller = new AbortController()
    const { setProgress, texturesReady } = useLoadingStore.getState()
    loadCastle()
      .then(({ prepareCastle }) => prepareCastle((share) => setProgress(share * TEXTURE_SHARE), controller.signal))
      .then(
        () => {
          if (!controller.signal.aborted) texturesReady()
        },
        (error: unknown) => {
          if (controller.signal.aborted) return
          console.error('The castle could not be loaded.', error)
          setFailed(true)
        },
      )
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (stage !== 'done' || !rootRef.current) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tween = gsap.to(rootRef.current, {
      autoAlpha: 0,
      duration: reduced ? 0.2 : FADE_OUT,
      delay: reduced ? 0 : 0.25,
      ease: 'power1.inOut',
      onComplete: () => setGone(true),
    })
    return () => {
      tween.kill()
    }
  }, [stage])

  if (gone) return null

  if (failed) {
    return (
      <div className="loading-screen" role="alert">
        <div className="loading-screen__glow" aria-hidden="true" />
        <p className="loading-screen__kanji kanji" lang="ja" aria-hidden="true">
          無限城
        </p>
        <p className="loading-screen__label label">The castle could not be reached</p>
        {/* A reload also picks up a newer deploy, if this tab outlived the files it asked for. */}
        <button type="button" className="loading-screen__retry label" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    )
  }

  const percent = Math.round(progress * 100)
  return (
    <div
      ref={rootRef}
      className="loading-screen"
      role="progressbar"
      aria-label="Preparing the castle"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div className="loading-screen__glow" aria-hidden="true" />
      <p className="loading-screen__kanji kanji" lang="ja" aria-hidden="true">
        無限城
      </p>
      <div className="loading-screen__track" aria-hidden="true">
        <div className="loading-screen__fill" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <p className="loading-screen__label label" aria-hidden="true">
        {stage === 'textures' ? 'Preparing the castle' : 'Lighting the lanterns'}
      </p>
    </div>
  )
}
