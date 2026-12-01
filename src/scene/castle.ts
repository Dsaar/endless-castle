/**
 * The castle chunk's entry point. Everything 3D (three, React Three Fiber, drei,
 * postprocessing and every scene and world module) is reached from here, so the bundler puts it
 * in chunks of its own that load only when you enter (see `loadCastle.ts`). The title screen and
 * the HTML overlay stay in the small main chunk.
 */
export { default as CastleCanvas } from './CastleCanvas'
export { prepareCastle } from './preload'
