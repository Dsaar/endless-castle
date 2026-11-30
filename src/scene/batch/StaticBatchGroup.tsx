import { useEffect, useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import { batchStats } from '../frameStats'
import { batchStatic } from './staticBatch'

/** Wait at most this long (ms) for an idle moment before merging anyway. */
const IDLE_TIMEOUT = 400

/**
 * A group whose static kit meshes are merged into one mesh per material once its children
 * have mounted (see `batchStatic`). The merge waits for an idle moment, so a segment that
 * mounts mid-walk draws a frame or two unbatched instead of stalling one. Undone on unmount.
 */
export default function StaticBatchGroup({ children }: { children: ReactNode }) {
  const ref = useRef<Group>(null)

  // Children's layout effects (instance matrices) have run by the time this passive effect does.
  useEffect(() => {
    const root = ref.current
    if (!root) return
    let batch: ReturnType<typeof batchStatic> = null
    const run = () => {
      batch = batchStatic(root)
      if (batch) {
        batchStats.groups++
        batchStats.before += batch.stats.before
        batchStats.after += batch.stats.after
        batchStats.lastMs = batch.stats.ms
      }
    }
    const idle = typeof requestIdleCallback === 'function'
    const handle = idle ? requestIdleCallback(run, { timeout: IDLE_TIMEOUT }) : window.setTimeout(run, 0)
    return () => {
      if (idle) cancelIdleCallback(handle)
      else window.clearTimeout(handle)
      if (batch) {
        batchStats.groups--
        batchStats.before -= batch.stats.before
        batchStats.after -= batch.stats.after
        batch.dispose()
      }
    }
  }, [])

  return <group ref={ref}>{children}</group>
}
