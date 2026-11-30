import { useEffect } from 'react'
import { addAfterEffect, addEffect, useThree } from '@react-three/fiber'
import { frameStats } from './frameStats'

/**
 * Dev only: counts draw calls and triangles over a whole frame, post-processing passes
 * included (the renderer's own counter resets on every pass), plus the number of shader
 * programs, which should stay flat while walking. Resets before each frame and reads after
 * it, the same way r3f-perf does (`?perf`), so the two agree and never zero each other.
 */
export default function RenderStats() {
  const get = useThree((s) => s.get)

  useEffect(() => {
    const { gl } = get()
    const { info } = gl
    info.autoReset = false
    const before = addEffect(() => info.reset())
    const after = addAfterEffect(() => {
      frameStats.calls = info.render.calls
      frameStats.triangles = info.render.triangles
      frameStats.programs = info.programs?.length ?? 0
      frameStats.dpr = gl.getPixelRatio()
    })
    return () => {
      before()
      after()
      info.autoReset = true
    }
  }, [get])

  return null
}
