import { defineConfig } from "vite";
import path from "path";

export default defineConfig({
    root: ".",
    server: {
        host: "0.0.0.0",
        port: 5173,
        strictPort: true,
        // Allow the sandbox preview host (proxied under *.e2b.app) to reach this dev server.
        allowedHosts: true,
        cors: true,
        hmr: {
            clientPort: 443,
        },
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "src"),
        },
    },
    build: {
        target: "es2020",
        chunkSizeWarningLimit: 4000,
    },
});
