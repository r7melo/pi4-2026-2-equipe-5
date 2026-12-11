import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import basicSsl from "@vitejs/plugin-basic-ssl";
import compression from "@polka/compression";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: "preparo-modulos-iniciais-dev",
      apply: "serve",
      // No dev cada import custa uma ida à rede; estes módulos são comuns ao bootstrap real/mock.
      // modulepreload antecipa a transferência, sem executar código nem alterar a ordem do main.
      transformIndexHtml() {
        return ["/src/App.tsx", "/src/features/auth/pages/Login.tsx", "/src/shared/api/api.ts"].map(href => ({
          tag: "link",
          attrs: { rel: "modulepreload", href },
          injectTo: "head" as const,
        }));
      },
    },
    {
      name: "compressao-http-dev",
      configureServer(server) {
        // O dev serve fontes e mapas grandes; comprimir evita cobrar esses bytes da rede.
        const comprimir = compression({ level: 1, brotli: true, mimes: /javascript|^text\/(?:css|html)|\/json/i });
        server.middlewares.use((req, res, next) => {
          if (req.method !== "GET" || req.headers.range || /^\/(?:api|hubs)(?:[/?]|$)/.test(req.url ?? "")) return next();
          res.appendHeader("Vary", "Accept-Encoding");
          comprimir(req, res, next);
        });
      },
    },
    // Suporte a HTTPS local para testes no celular se USE_SSL=true
    ...(process.env.USE_SSL === "true" ? [basicSsl()] : []),
    VitePWA({
      registerType: "prompt",
      injectRegister: "auto",
      devOptions: {
        enabled: true, // Força ativação no 'npm run dev' do Docker
        type: "module",
      },
      includeAssets: [
        "favicon.ico",
        "favicon.svg",
        "icons/*.png",
      ],
      manifest: {
        id: "/",
        name: "ZL Gestão de Obras",
        short_name: "ZL Obras",
        description: "Sistema de Gestão de Obras de Energia Solar — ZL Engenharia",
        start_url: "/",
        display: "standalone",
        background_color: "#f8f9fa",
        theme_color: "#0f172a",
        orientation: "portrait",
        icons: [
          {
            src: "icons/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any maskable",
          },
          {
            src: "icons/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
          {
            src: "icons/maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5000000, // 5MB para evitar falhas silenciosas de cache
        navigateFallbackDenylist: [/^\/api(?:\/|$)/, /^\/hubs(?:\/|$)/],
        cleanupOutdatedCaches: true,
        navigateFallback: "/index.html", // Previne erro 404 offline no React Router
        globIgnores: ["**/node_modules/**/*", "sw.js", "workbox-*.js"],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  optimizeDeps: {
    // O registro PWA usa import dinâmico; descobri-lo tarde reiniciava a primeira visita.
    include: ["workbox-window"],
  },
  server: {
    host: true,
    port: 3000,
    proxy: {
      "/api": { target: process.env.VITE_API_PROXY_TARGET || "http://localhost:8000", changeOrigin: true },
      "/hubs": { target: process.env.VITE_API_PROXY_TARGET || "http://localhost:8000", changeOrigin: true, ws: true },
    },
    watch: {
      usePolling: true,
    },
  },
});
