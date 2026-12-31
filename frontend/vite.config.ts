import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port contract (keep in sync with backend/app/config.py, start scripts and README):
//   Frontend (Vite dev / preview): http://127.0.0.1:5176
//   Backend  (FastAPI / Uvicorn):  http://127.0.0.1:8003
// Dev / preview proxy forwards /api and /media to the backend, so the app also works
// with a relative API base (VITE_API_BASE empty). In dev, VITE_API_BASE points directly
// at http://127.0.0.1:8003 to exercise CORS end-to-end.
const BACKEND_TARGET = "http://127.0.0.1:8003";
const FRONTEND_PORT = 5176;

const proxy = {
  "/api": { target: BACKEND_TARGET, changeOrigin: true },
  "/media": { target: BACKEND_TARGET, changeOrigin: true },
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: FRONTEND_PORT,
    strictPort: true,
    proxy,
  },
  preview: {
    host: "127.0.0.1",
    port: FRONTEND_PORT,
    strictPort: true,
    proxy,
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
