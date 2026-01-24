
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    'process.env.API_KEY': JSON.stringify(process.env.API_KEY)
  },
  build: {
    // Increase chunk size warning limit from 500kb to 2000kb to accommodate heavy libraries like jsPDF and html2canvas
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        // Manual chunking strategy to separate large vendor libraries from application code
        // This improves cache hits and reduces individual file sizes
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-utils': ['jspdf', 'html2canvas', 'lucide-react'],
          'vendor-ai': ['@google/genai']
        }
      }
    }
  }
});
