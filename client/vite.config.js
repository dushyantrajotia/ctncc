import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // proxy API calls to your Node backend
      '/api': 'http://localhost:3000',
      '/mark-attendance': 'http://localhost:3000',
      '/mark-event-attendance': 'http://localhost:3000'
    }
  }
});
