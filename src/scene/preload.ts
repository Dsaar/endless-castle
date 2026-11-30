import { FIGURES } from '../world/figures'
import { getEyesTexture, getGlowTexture, getSilhouetteTexture } from './figures/silhouettes'
import { getCordGeometry, getLanternShape } from './kit/lanternGeometry'
import {
  getFloorMaterial,
  getInstancedLanternPaperMaterial,
  getRoofTileMaterial,
  getShojiDarkMaterial,
  getShojiLitMaterial,
  getTatamiGlowMaterial,
  getWoodMaterial,
} from './kit/materials'
import { getPaperTexture, getRoofTileTexture, getTatamiTexture, getWoodTexture } from './kit/textures'

/**
 * Everything the castle draws on a canvas or builds once and shares, in the order it is
 * needed. Each getter caches its result, so running these now means the scene finds them
 * ready instead of drawing them while it mounts (a long stall on a slow phone).
 */
const TASKS: (() => unknown)[] = [
  getWoodTexture,
  getTatamiTexture,
  getPaperTexture,
  getRoofTileTexture,
  getGlowTexture,
  ...FIGURES.flatMap((f) => [() => getSilhouetteTexture(f.pose), () => getEyesTexture(f.pose)]),
  () => getLanternShape('standing'),
  () => getLanternShape('hanging'),
  getCordGeometry,
  getWoodMaterial,
  getFloorMaterial,
  getShojiLitMaterial,
  getShojiDarkMaterial,
  getTatamiGlowMaterial,
  getRoofTileMaterial,
  getInstancedLanternPaperMaterial,
]

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/**
 * Runs the tasks one per frame, so the loading screen's line can move between them.
 * `onProgress` gets 0 … 1. Resolves when all are done. `signal` stops it early (unmount).
 */
export async function prepareCastle(onProgress: (share: number) => void, signal?: AbortSignal) {
  onProgress(0)
  for (let i = 0; i < TASKS.length; i++) {
    await nextFrame()
    if (signal?.aborted) return
    TASKS[i]()
    onProgress((i + 1) / TASKS.length)
  }
}
