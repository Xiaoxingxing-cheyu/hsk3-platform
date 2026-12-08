import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite configuration.
// - `base` stays "/" so Vercel serves the SPA at the domain root.
// - The dev server binds on all interfaces so the platform can also be opened
//   from a phone on the same Wi-Fi network (teachers often demo on mobile).
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // Windows: the native fs.watch backend throws EBUSY when a watched file is
    // deleted (editors and tools do this constantly), which crashes the dev
    // server. Polling is slower per tick but stable, so it is used on Windows
    // only. Transient `*.tmpdir` folders are ignored as well.
    watch: {
      usePolling: process.platform === 'win32',
      interval: 300,
      ignored: [
        '**/node_modules/**',
        '**/dist/**',
        '**/.npm-cache/**',
        '**/.tmp/**',
        '**/*.tmpdir/**',
        '**/.*.tmpdir/**',
      ],
    },
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // Keep the initial bundle small for mobile users in Russia.
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{js,jsx,ts,tsx}'],
    // Tests must not depend on the developer's local .env.local: the render
    // smoke test asserts the "Supabase not configured" fallback screen.
    // These values override Vite env loading for the test run only.
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
      VITE_AUTH_EMAIL_DOMAIN: 'hsk3.local',
    },
  },
})
