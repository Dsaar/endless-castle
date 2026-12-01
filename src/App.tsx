import { lazy, Suspense } from 'react'
import AudioDirector from './audio/AudioDirector'
import { loadCastle } from './scene/loadCastle'
import { resetSession } from './state/session'
import { useGameStore } from './state/useGameStore'
import { useLoadingStore } from './state/useLoadingStore'
import FinaleOverlay from './ui/FinaleOverlay'
import GuideScroll from './ui/GuideScroll'
import HUD from './ui/HUD'
import IntroOverlay from './ui/IntroOverlay'
import LoadingScreen from './ui/LoadingScreen'
import TitleScreen from './ui/TitleScreen'

const AUTHOR = 'Dsaar'

// The 3D scene lives in its own chunk, loaded on entering (`scene/loadCastle.ts`). By the time
// this renders, the loading screen has already awaited that chunk, so it resolves at once.
const CastleCanvas = lazy(() => loadCastle().then((m) => ({ default: m.CastleCanvas })))

// `import.meta.env.DEV` is replaced with `false` in production builds, so this import
// (and leva with it) is dropped from the bundle.
const DevPanel = import.meta.env.DEV ? lazy(() => import('./ui/DevPanel')) : null

// `?kit` opens the building-kit dev view instead of the game (dev builds only).
const KitView =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('kit')
    ? lazy(() => import('./scene/KitView'))
    : null

/** Every visit starts from a clean slate: the castle is not mounted yet, so nothing sees the reset. */
function enterCastle() {
  resetSession()
  useGameStore.getState().enter()
}

export default function App() {
  const entered = useGameStore((s) => s.entered)
  // The castle mounts once its textures are drawn, under the loading screen.
  const texturesReady = useLoadingStore((s) => s.stage !== 'textures')

  if (KitView) {
    return (
      <Suspense fallback={null}>
        <KitView />
        {DevPanel && <DevPanel />}
      </Suspense>
    )
  }

  // The finale comes back here: the castle unmounts and the title screen fades in again.
  if (!entered) return <TitleScreen author={AUTHOR} onEnter={enterCastle} />

  return (
    <>
      {texturesReady && (
        <>
          <Suspense fallback={null}>
            <CastleCanvas />
          </Suspense>
          <AudioDirector />
          <IntroOverlay />
          <HUD />
          <GuideScroll />
          <FinaleOverlay />
        </>
      )}
      <LoadingScreen />
      {DevPanel && (
        <Suspense fallback={null}>
          <DevPanel />
        </Suspense>
      )}
    </>
  )
}
