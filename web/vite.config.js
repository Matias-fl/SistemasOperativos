import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // en desarrollo /api va al backend local, así no hay problemas de CORS
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        ws: true,
        rewrite: (ruta) => ruta.replace(/^\/api/, ''),
      },
    },
  },
  // globals: Testing Library limpia el DOM entre tests solo si encuentra afterEach global
  test: { environment: 'jsdom', globals: true },
})
