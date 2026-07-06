import { defineConfig } from 'vite';

export default defineConfig({
  optimizeDeps: {
    // The Havok physics engine ships as a WASM module that Vite's dependency
    // pre-bundler cannot process; it must be loaded at runtime instead.
    exclude: ['@babylonjs/havok'],
  },
});
