import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/**
 * The 3D libraries. The castle chunk (`src/scene/castle.ts`, loaded on entering) is the only
 * thing that imports them; grouping them into a `three-vendor` chunk of their own keeps them
 * cached across deploys that only change the game's code. Keep this list to packages the main
 * chunk never imports (not react, react-dom, scheduler, gsap or zustand), or the main chunk would
 * have to load the vendor chunk up front.
 */
const THREE_VENDOR =
  /[\\/]node_modules[\\/](three|three-stdlib|postprocessing|@react-three[\\/][^\\/]+|maath|its-fine|suspend-react|react-use-measure|@monogrid|troika-[^\\/]+|camera-controls|meshline|stats-gl|detect-gpu)[\\/]/

/** React, and the small packages both the main chunk and the 3D libraries use. Loaded up front. */
const REACT_VENDOR = /[\\/]node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/

/**
 * Production link previews need absolute URLs. On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` is the
 * project's production domain (set at build time, even for preview deployments), so `og:image`
 * and `twitter:image` become absolute and `og:url` is added. Elsewhere they stay relative.
 */
function absoluteSocialUrls() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
  return {
    name: 'absolute-social-urls',
    transformIndexHtml(html: string) {
      if (!host) return html
      const origin = `https://${host}`
      return html
        .replaceAll('content="/og-image.png"', `content="${origin}/og-image.png"`)
        .replace('<meta property="og:type"', `<meta property="og:url" content="${origin}/" />\n    <meta property="og:type"`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), absoluteSocialUrls()],
  build: {
    // The largest chunk is three-vendor (about 1 MB minified, 280 kB gzipped). It only loads once
    // you enter, so allow it, but flag anything that grows past it.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      // @react-three/postprocessing re-exports an N8AO effect that the castle never uses. Its
      // `n8ao` dependency doesn't declare itself side-effect free, so without this rule all of it
      // (about 290 kB of source) is kept.
      treeshake: {
        moduleSideEffects: [{ test: /[\\/]node_modules[\\/]n8ao[\\/]/, sideEffects: false }],
      },
      output: {
        codeSplitting: {
          groups: [
            // React and the packages both chunks share. Captured first (higher priority): a group
            // also takes in its dependencies, so three-vendor would otherwise swallow React and
            // the main chunk would have to load three-vendor up front to get it.
            { name: 'react-vendor', test: REACT_VENDOR, priority: 2 },
            { name: 'three-vendor', test: THREE_VENDOR, priority: 1 },
          ],
        },
      },
    },
  },
})
