/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";

// "/ChatApp/" for GitHub Pages and Docker; Render serves the site from the domain root (BASE_PATH=/).
const BASE = process.env.BASE_PATH || "/ChatApp/";

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icon.png"],
      manifest: {
        name: "ChatApp",
        short_name: "ChatApp",
        description: "Messaging, voice and video calls.",
        start_url: BASE,
        scope: BASE,
        display: "standalone",
        background_color: "#0f1117",
        theme_color: "#0f1117",
        screenshots: [
          { src: "screenshot-mobile.png", sizes: "960x540", type: "image/png", form_factor: "narrow", label: "Mobile overview" },
          { src: "screenshot-desktop.png", sizes: "1280x720", type: "image/png", form_factor: "wide", label: "Desktop layout" },
        ],
        icons: [
          { src: "icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  server: { port: 3000 },
  build: { chunkSizeWarningLimit: 600 },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
