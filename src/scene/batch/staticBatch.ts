import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Matrix4,
  Mesh,
  type InstancedMesh,
  type Material,
  type Object3D,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * `userData` key that keeps an object and everything under it out of the batch. Set it on
 * anything that moves, appears or disappears after it mounts (doors, bobbing pavilions,
 * collapsing planks): `<group userData={{ [NO_BATCH]: true }}>`.
 */
export const NO_BATCH = 'noBatch'

/** An instanced mesh is copied into the batch only if its copies add up to fewer vertices than this. */
const MAX_INSTANCED_VERTICES = 8000
/** The attributes the kit's standard materials read. Anything else is dropped from the batch. */
const ATTRIBUTES = ['position', 'normal', 'uv'] as const

/**
 * Kit materials whose look is the same for every mesh that shares them. Lantern paper is
 * left out: each lantern (or instance) flickers on its own.
 */
function batchable(material: Material): boolean {
  return (
    material.name.startsWith('kit/') &&
    !material.name.includes('lantern') &&
    !material.transparent &&
    !(material as Material & { vertexColors?: boolean }).vertexColors
  )
}

export interface StaticBatchStats {
  /** Draw calls the batched meshes took before (one per material group per mesh). */
  before: number
  /** Draw calls they take now (one per material). */
  after: number
  /** Milliseconds spent merging. */
  ms: number
}

export interface StaticBatch {
  stats: StaticBatchStats
  /** Shows the original meshes again and frees the merged geometry. */
  dispose: () => void
}

interface Candidate {
  mesh: Mesh
  materials: Material[]
}

/**
 * Merges every static kit mesh under `root` into one mesh per material, in `root`'s local
 * frame, and hides the originals. Instanced pieces are copied out instance by instance when
 * they are small. A segment that drew 30 to 40 kit meshes then draws one per material.
 *
 * Call it once the subtree has mounted and its instance matrices are written. Only meshes
 * that will never move relative to `root` may be batched: mark anything else with `NO_BATCH`.
 * Objects added later are simply drawn as usual. Hidden originals drop out of
 * `traverseVisible`, and the merged meshes take their place, so the figures' line-of-sight
 * check (`occlusion.ts`) still sees every wall.
 */
export function batchStatic(root: Object3D): StaticBatch | null {
  const start = performance.now()
  root.updateWorldMatrix(true, true)
  const toRoot = new Matrix4().copy(root.matrixWorld).invert()

  const candidates: Candidate[] = []
  const uses = new Map<Material, number>()
  collect(root, candidates, uses)
  // A mesh is only worth batching if it shares a material with another one (or is instanced).
  const chosen = candidates.filter(
    ({ mesh, materials }) => (mesh as InstancedMesh).isInstancedMesh || materials.some((m) => (uses.get(m) ?? 0) > 1),
  )
  if (chosen.length < 2) return null

  const buckets = new Map<Material, BufferGeometry[]>()
  const local = new Matrix4()
  const instance = new Matrix4()
  let before = 0
  for (const { mesh, materials } of chosen) {
    local.multiplyMatrices(toRoot, mesh.matrixWorld)
    const parts = splitByMaterial(mesh.geometry, mesh.material, materials)
    before += parts.length
    const im = mesh as InstancedMesh
    const copies = im.isInstancedMesh ? im.count : 1
    for (const [material, part] of parts) {
      let bucket = buckets.get(material)
      if (!bucket) buckets.set(material, (bucket = []))
      for (let i = 0; i < copies; i++) {
        if (im.isInstancedMesh) im.getMatrixAt(i, instance).premultiply(local)
        else instance.copy(local)
        bucket.push(transformed(part, instance))
      }
      part.dispose()
    }
  }

  const merged: Mesh[] = []
  for (const [material, parts] of buckets) {
    const geometry = mergeGeometries(parts, false)
    for (const part of parts) part.dispose()
    if (!geometry) continue
    const mesh = new Mesh(geometry, material)
    mesh.name = `batch/${material.name}`
    mesh.matrixAutoUpdate = false
    mesh.userData[NO_BATCH] = true
    merged.push(mesh)
  }
  if (merged.length !== buckets.size) {
    for (const mesh of merged) mesh.geometry.dispose()
    return null
  }

  for (const { mesh } of chosen) mesh.visible = false
  for (const mesh of merged) root.add(mesh)

  return {
    stats: { before, after: merged.length, ms: performance.now() - start },
    dispose: () => {
      for (const mesh of merged) {
        root.remove(mesh)
        mesh.geometry.dispose()
      }
      for (const { mesh } of chosen) mesh.visible = true
    },
  }
}

/** Visible, static, kit-material meshes, skipping `NO_BATCH` subtrees. */
function collect(object: Object3D, out: Candidate[], uses: Map<Material, number>) {
  if (!object.visible || object.userData[NO_BATCH]) return
  const mesh = object as Mesh
  if (mesh.isMesh && canBatch(mesh)) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    out.push({ mesh, materials })
    for (const m of new Set(materials)) uses.set(m, (uses.get(m) ?? 0) + 1)
  }
  for (const child of object.children) collect(child, out, uses)
}

function canBatch(mesh: Mesh): boolean {
  if (!mesh.frustumCulled || mesh.morphTargetInfluences) return false
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  if (!materials.every(batchable)) return false
  const g = mesh.geometry
  if (!ATTRIBUTES.every((name) => g.attributes[name])) return false
  if (Array.isArray(mesh.material) && g.groups.length === 0) return false
  const im = mesh as InstancedMesh
  if (im.isInstancedMesh) {
    if (im.instanceColor || im.instanceMatrix.usage === DynamicDrawUsage) return false
    if (Object.values(g.attributes).some((a) => (a as { isInstancedBufferAttribute?: boolean }).isInstancedBufferAttribute)) return false
    if (im.count * g.attributes.position.count > MAX_INSTANCED_VERTICES) return false
  }
  return true
}

/** The geometry as indexed parts, one per material (a multi-material mesh splits by group). */
function splitByMaterial(
  geometry: BufferGeometry,
  material: Material | Material[],
  materials: Material[],
): [Material, BufferGeometry][] {
  if (!Array.isArray(material)) return [[material, slice(geometry, 0, Infinity)]]
  const byMaterial = new Map<Material, BufferGeometry[]>()
  for (const group of geometry.groups) {
    const m = materials[group.materialIndex ?? 0]
    if (!m) continue
    const list = byMaterial.get(m) ?? []
    list.push(slice(geometry, group.start, group.count))
    byMaterial.set(m, list)
  }
  return [...byMaterial].map(([m, list]) => {
    if (list.length === 1) return [m, list[0]]
    const joined = mergeGeometries(list, false)!
    for (const g of list) g.dispose()
    return [m, joined]
  })
}

/**
 * A standalone indexed copy of a range of the geometry (index entries for an indexed one,
 * vertices for a non-indexed one), holding only position, normal and uv.
 */
function slice(geometry: BufferGeometry, start: number, count: number): BufferGeometry {
  const out = new BufferGeometry()
  const index = geometry.index
  if (index) {
    const end = Math.min(start + count, index.count)
    for (const name of ATTRIBUTES) out.setAttribute(name, geometry.attributes[name].clone())
    out.setIndex(Array.from(index.array.subarray(start, end)))
  } else {
    const total = geometry.attributes.position.count
    const end = Math.min(start + count, total)
    for (const name of ATTRIBUTES) {
      const a = geometry.attributes[name]
      const data = (a.array as Float32Array).slice(start * a.itemSize, end * a.itemSize)
      out.setAttribute(name, new BufferAttribute(data, a.itemSize))
    }
    out.setIndex(Array.from({ length: end - start }, (_, i) => i))
  }
  return out
}

/** A copy of `part` moved by `matrix`. A mirroring matrix flips the winding back, so faces still face out. */
function transformed(part: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const g = part.clone()
  g.applyMatrix4(matrix)
  if (matrix.determinant() < 0 && g.index) {
    const idx = g.index.array
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1]
      idx[i + 1] = idx[i + 2]
      idx[i + 2] = t
    }
  }
  return g
}
