import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

// `vite --mode mock` swaps Supabase for demo data (used for screenshots / UI checks only)
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: mode === 'mock' ? { alias: { '@supabase/supabase-js': fileURLToPath(new URL('./tests/mock/supabase-mock.ts', import.meta.url)) } } : {},
  define: mode === 'mock' ? { 'import.meta.env.VITE_SUPABASE_URL': '"https://mock.local"', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '"mock"' } : {},
}))
