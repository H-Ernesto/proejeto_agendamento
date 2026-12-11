import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  envDir: resolve(import.meta.dirname, '../..'),
  resolve: {
    alias: {
      'react/jsx-runtime': resolve(import.meta.dirname, 'node_modules/react/jsx-runtime.js'),
      'react/jsx-dev-runtime': resolve(import.meta.dirname, 'node_modules/react/jsx-dev-runtime.js'),
      'react-dom/client': resolve(import.meta.dirname, 'node_modules/react-dom/client.js'),
      react: resolve(import.meta.dirname, 'node_modules/react/index.js'),
      'react-dom': resolve(import.meta.dirname, 'node_modules/react-dom/index.js'),
    },
  },
})
