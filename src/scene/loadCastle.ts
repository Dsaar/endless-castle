/**
 * Loads the castle chunk (`castle.ts`) once and shares the promise. This is the only way the main
 * chunk reaches the 3D code: never import a scene module statically from the title screen, the
 * HUD or the audio, or three is pulled back into the main chunk.
 *
 * The title screen starts it while you read the title, so entering is usually instant; the
 * loading screen waits on it before drawing the textures. A failed load (offline, or a tab left
 * open across a redeploy) clears the promise, so the next call tries again.
 */
type CastleModule = typeof import('./castle')

let pending: Promise<CastleModule> | null = null

export function loadCastle(): Promise<CastleModule> {
  pending ??= import('./castle').catch((error: unknown) => {
    pending = null
    throw error
  })
  return pending
}

/** Starts the download without waiting for it or reporting a failure (the loading screen retries). */
export function prefetchCastle() {
  loadCastle().catch(() => {})
}
