import type { Object3D } from 'three'

/**
 * A door moves: shoji sliding open in a Tatami Room or the Shoji Corridor, a Forking Hall's
 * doors sliding shut, or the Gate's heavy leaves swinging in. Emitted by the door components
 * as their tween starts (not when they snap on mount), for audio.
 */
export interface DoorEvent {
  kind: 'slide-open' | 'slide-close' | 'gate'
  /** The middle of the doorway, in world space. */
  x: number
  y: number
  z: number
  /** Seconds the move takes. */
  duration: number
}

type DoorListener = (event: DoorEvent) => void

const listeners = new Set<DoorListener>()

/** Listen for doors. Returns an unsubscribe function. */
export function onDoor(listener: DoorListener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitDoor(event: DoorEvent) {
  for (const listener of listeners) listener(event)
}

/**
 * Emits a door event at `object`'s world position (the doorway's group). Reads the translation
 * straight from its world matrix (what `getWorldPosition` does) so this module doesn't import
 * three and can stay in the main chunk with the audio.
 */
export function emitDoorAt(object: Object3D, kind: DoorEvent['kind'], duration: number) {
  if (listeners.size === 0) return
  object.updateWorldMatrix(true, false)
  const e = object.matrixWorld.elements
  emitDoor({ kind, x: e[12], y: e[13], z: e[14], duration })
}
