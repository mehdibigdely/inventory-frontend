import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// --- NEW: Import the SSL plugin ---
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vitejs.dev/config/
export default defineConfig({
  // --- NEW: Add basicSsl() to the plugins array ---
  plugins: [react(), basicSsl()],
  
  server: {
    // --- NEW: Tell the server to use HTTPS ---
    https: true,
    
    // We keep the host and proxy settings from before
    host: '0.0.0.0', // This is the same as --host
    proxy: {
      '/api': {
        target: 'http://100.86.193.106:8001',
        changeOrigin: true,
        secure: false,      
      }
    }
  }
})