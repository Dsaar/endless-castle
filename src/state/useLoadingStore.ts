import { create } from 'zustand'

/**
 * `textures`: drawing the canvas textures, before the scene mounts.
 * `scene`: the scene has mounted and is compiling shaders and uploading on its first frames.
 * `done`: the first frames have drawn; the loading screen fades out and the intro begins.
 */
export type LoadingStage = 'textures' | 'scene' | 'done'

interface LoadingState {
  stage: LoadingStage
  /** 0 … 1, for the progress line. */
  progress: number
  setProgress: (progress: number) => void
  texturesReady: () => void
  sceneReady: () => void
  /** Back to the start (every visit to the castle loads again; cached textures make it quick). */
  reset: () => void
}

/** Share of the line the texture stage fills; the first frames fill the rest. */
export const TEXTURE_SHARE = 0.85

export const useLoadingStore = create<LoadingState>()((set) => ({
  stage: 'textures',
  progress: 0,
  setProgress: (progress) => set({ progress }),
  texturesReady: () => set({ stage: 'scene', progress: TEXTURE_SHARE }),
  sceneReady: () => set({ stage: 'done', progress: 1 }),
  reset: () => set({ stage: 'textures', progress: 0 }),
}))
