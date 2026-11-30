import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useGameStore } from '../state/useGameStore'
import { dprFor, useQualityStore } from '../state/useQualityStore'
import { useWorldStore } from '../state/useWorldStore'
import Backdrop from '../world/Backdrop'
import { INTRO_START } from '../world/segments/gate/layout'
import World from '../world/World'
import { WorldGenerator } from '../world/WorldGenerator'
import AdaptiveQuality from './AdaptiveQuality'
import Atmosphere from './Atmosphere'
import AudioListenerBinding from './AudioListenerBinding'
import DistantCastle from './distant/DistantCastle'
import DriftingMotes from './DriftingMotes'
import FallDirector from './fall/FallDirector'
import FallStreaks from './fall/FallStreaks'
import FigureWatcher from './figures/FigureWatcher'
import { WORLD_GROUP_NAME } from './figures/occlusion'
import ForkDirector from './fork/ForkDirector'
import IntroCameraRig from './IntroCameraRig'
import InvertDirector from './invert/InvertDirector'
import LightPool from './lighting/LightPool'
import Player from './Player'
import PostEffects from './PostEffects'
import { GL_OPTIONS } from './renderer'
import RenderStats from './RenderStats'
import SceneReady from './SceneReady'
import ShiftDirector from './shift/ShiftDirector'
import LanternGutterDirector from './signs/LanternGutterDirector'
import PresenceDirector from './signs/PresenceDirector'
import Starfield from './Starfield'
import './CastleCanvas.css'

// Dev only: `?perf` shows r3f-perf's panel (FPS, draw calls, GPU and CPU time) bottom left.
const Perf =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('perf')
    ? lazy(() => import('r3f-perf').then((m) => ({ default: m.Perf })))
    : null

/** `?seed=123` pins the castle's layout; otherwise every visit builds a new one. */
function worldSeed() {
  const param = new URLSearchParams(window.location.search).get('seed')
  const n = param === null ? Number.NaN : Number(param)
  return Number.isInteger(n) ? n >>> 0 : (Math.random() * 2 ** 32) >>> 0
}

/** The full-screen WebGL layer. Sits behind every HTML overlay. Dims and blurs while the guide is open. */
export default function CastleCanvas() {
  const rootRef = useRef<HTMLDivElement>(null)
  // The starting pixel ratio; `AdaptiveQuality` changes it on the live canvas afterwards.
  const [dpr] = useState(() => dprFor(useQualityStore.getState().level))
  const [generator] = useState(() => {
    const seed = worldSeed()
    useWorldStore.getState().setSeed(seed)
    return new WorldGenerator(seed, { forcedKind: () => useWorldStore.getState().forcedKind })
  })

  // Toggled with a class, not React state, so opening the guide doesn't re-render the scene.
  useEffect(() => {
    const apply = (dimmed: boolean) => rootRef.current?.classList.toggle('castle-canvas--dimmed', dimmed)
    apply(useGameStore.getState().guideOpen)
    return useGameStore.subscribe((s) => apply(s.guideOpen))
  }, [])

  return (
    <div ref={rootRef} className="castle-canvas" aria-hidden="true">
      <Canvas
        dpr={dpr}
        gl={GL_OPTIONS}
        // IntroCameraRig takes over the position and aim before the first frame, then Player.
        camera={{ fov: 55, near: 0.1, far: 1500, position: INTRO_START }}
      >
        {/* Lowers (or raises) the pixel ratio, bloom resolution, MSAA and particles to hold the frame rate. */}
        <AdaptiveQuality />
        {/* Tells the loading screen when the first frames have drawn. */}
        <SceneReady />
        <Atmosphere />
        <Starfield />
        {/* Dust: many faint, slow motes that never bloom. */}
        <DriftingMotes count={500} volume={[14, 8, 14]} rise={0.05} size={0.035} brightness={0.35} flicker={0} seed={2} />
        {/* Embers: a few bright, flickering sparks that rise faster and glow. */}
        <DriftingMotes count={160} volume={[16, 10, 16]} rise={0.22} size={0.07} brightness={2.5} flicker={1} seed={3} />
        {/* Embers streaking upward past the camera, only during the Fall. */}
        <FallStreaks />
        {/* Every lantern borrows one of these lights; the count never changes, so shaders compile once. */}
        <LightPool />
        <Backdrop />
        {/* Towers and rooms floating all around, 40 to 300 m out, recycled as you move. */}
        <DistantCastle generator={generator} />
        {/* The Gate, then the endless castle: about 3 segments ahead and 1 behind, with any hidden figures. */}
        <group name={WORLD_GROUP_NAME}>
          <World generator={generator} />
        </group>
        <IntroCameraRig />
        {/* Takes the camera over from the intro rig once it arrives. */}
        <Player path={generator.path} />
        {/* Where the walk divides: stops you, asks which way, carries you round the turn. */}
        <ForkDirector generator={generator} />
        {/* The scripted drop after the first Threshold: owns the camera while it runs. */}
        <FallDirector generator={generator} />
        {/* The Inverted Chamber: rolls the camera over onto the ceiling and back. */}
        <InvertDirector generator={generator} />
        {/* The biwa: the rooms ahead shift when you stand still, or at random. */}
        <ShiftDirector generator={generator} />
        {/* Finds a hidden figure that is looked at long enough. */}
        <FigureWatcher />
        {/* The signs: a hidden figure's presence (heartbeat, warp, ripples) and lanterns guttering. */}
        <PresenceDirector />
        <LanternGutterDirector />
        <PostEffects />
        {/* Lantern crackles and doors are placed around this camera. */}
        <AudioListenerBinding />
        {import.meta.env.DEV && <RenderStats />}
        {Perf && (
          <Suspense fallback={null}>
            <Perf position="bottom-left" minimal={false} />
          </Suspense>
        )}
      </Canvas>
    </div>
  )
}
