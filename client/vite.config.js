import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/mark-attendance': 'http://localhost:3000',
      '/mark-event-attendance': 'http://localhost:3000',
      '/mark-camp-attendance': 'http://localhost:3000',
      '/export-excel': 'http://localhost:3000',
      '/export-absent-excel': 'http://localhost:3000',
      '/export-event-attendance-excel': 'http://localhost:3000',
      '/export-camp-attendance-excel': 'http://localhost:3000'
    }
  }
});
