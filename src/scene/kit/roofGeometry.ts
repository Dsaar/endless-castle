import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Shape, Vector2 } from 'three'
import { mergeAndDispose, splitByUpFacing, texturedBox, uvOffsets } from './geometry'

const PROFILE_STEPS = 28 // per slope
const LENGTH_STEPS = 36
/** Roof tile texture footprint in meters (along the ridge, down the slope). */
const TILE_UV = 0.6

export interface RoofGeometry {
  /** The whole roof: tiles and ridge cap in group 0, cedar underneath in group 1. */
  shell: BufferGeometry
  dispose: () => void
}

/**
 * A gabled temple roof, [width across the slopes, rise to the ridge, length along the ridge]
 * in meters, with its origin under the middle of the ridge at the height of the eave tips.
 * One geometry with two material groups: 0 for the tiles on top and the ridge cap, 1 for the
 * cedar underneath. Two draw calls per roof.
 */
export function buildRoof(width: number, rise: number, length: number, seed: number): RoofGeometry {
  const hw = width / 2
  const hl = length / 2
  const thick = Math.max(0.12, width * 0.03)
  const tipLift = rise * 0.08
  const cornerLift = rise * 0.15

  // Height of the top surface at t = |x| / hw. Concave, plus a lift right at the tip.
  const top = (t: number) => {
    const flick = Math.max(0, (t - 0.82) / 0.18)
    return rise * Math.pow(1 - t, 1.35) + tipLift * flick * flick
  }
  // The shell thins toward the eaves.
  const thickness = (t: number) => thick * (1 - 0.45 * t)

  const pts: Vector2[] = []
  for (let i = -PROFILE_STEPS; i <= PROFILE_STEPS; i++) {
    const t = Math.abs(i) / PROFILE_STEPS
    pts.push(new Vector2((i / PROFILE_STEPS) * hw, top(t)))
  }
  for (let i = PROFILE_STEPS; i >= -PROFILE_STEPS; i--) {
    const t = Math.abs(i) / PROFILE_STEPS
    pts.push(new Vector2((i / PROFILE_STEPS) * hw, top(t) - thickness(t)))
  }
  const extruded = new ExtrudeGeometry(new Shape(pts), {
    depth: length,
    steps: LENGTH_STEPS,
    bevelEnabled: false,
  })
  extruded.translate(0, 0, -hl)

  // Bend: lift the eaves toward the corners, and write UVs (U along the ridge, V down the slope).
  const pos = extruded.attributes.position
  const uv = extruded.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const tx = Math.abs(x) / hw
    const tz = Math.abs(z) / hl
    pos.setY(i, pos.getY(i) + cornerLift * tz * tz * tz * tx * tx)
    uv.setXY(i, z / TILE_UV, Math.abs(x) / TILE_UV)
  }
  extruded.computeVertexNormals()
  const shell = splitByUpFacing(extruded, 0.2)

  // Ridge cap and end blocks (onigawara).
  const off = uvOffsets(seed)
  const rw = Math.max(0.18, width * 0.045)
  const ridgeParts = [
    texturedBox([rw, rw * 1.1, length + rw], [0, rise + rw * 0.3, 0], { grain: 2, uvOffset: off() }),
    texturedBox([rw * 1.6, rw * 2.2, rw * 0.7], [0, rise + rw * 0.8, hl + rw * 0.2], { uvOffset: off() }),
    texturedBox([rw * 1.6, rw * 2.2, rw * 0.7], [0, rise + rw * 0.8, -hl - rw * 0.2], { uvOffset: off() }),
  ]
  const roof = withRidge(shell, mergeAndDispose(ridgeParts))

  return { shell: roof, dispose: () => roof.dispose() }
}

/**
 * Splices the ridge cap into the shell's tile group (both use the tile material), so a roof
 * draws in two calls instead of three. Disposes both inputs.
 */
function withRidge(shell: BufferGeometry, indexedRidge: BufferGeometry): BufferGeometry {
  const ridge = indexedRidge.toNonIndexed()
  indexedRidge.dispose()
  const tiles = shell.groups[0].count
  const out = new BufferGeometry()
  for (const name of Object.keys(shell.attributes)) {
    const a = shell.attributes[name]
    const r = ridge.attributes[name]
    const size = a.itemSize
    const data = new Float32Array((a.count + r.count) * size)
    data.set((a.array as Float32Array).subarray(0, tiles * size), 0)
    data.set(r.array as Float32Array, tiles * size)
    data.set((a.array as Float32Array).subarray(tiles * size), (tiles + r.count) * size)
    out.setAttribute(name, new BufferAttribute(data, size))
  }
  out.addGroup(0, tiles + ridge.attributes.position.count, 0)
  out.addGroup(tiles + ridge.attributes.position.count, shell.attributes.position.count - tiles, 1)
  shell.dispose()
  ridge.dispose()
  return out
}
