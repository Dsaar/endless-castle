import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useLoadingStore } from '../state/useLoadingStore'

/** Frames drawn before the castle counts as ready: shader compiles and texture uploads land in the first. */
const READY_FRAMES = 3

/** Tells the loading screen (`useLoadingStore`) when the canvas has drawn its first frames. */
export default function SceneReady() {
  const frames = useRef(0)
  useFrame(() => {
    if (frames.current > READY_FRAMES) return
    if (++frames.current > READY_FRAMES) useLoadingStore.getState().sceneReady()
  })
  return null
}
