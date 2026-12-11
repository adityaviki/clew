import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Browser-only build of the UI (no Electron): answers come from the demo provider.
export default defineConfig({
  root: 'src/renderer',
  plugins: [react()],
  server: { port: 5317, strictPort: true },
  build: { outDir: '../../dist-web', emptyOutDir: true },
});
