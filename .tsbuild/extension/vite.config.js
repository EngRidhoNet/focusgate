import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteStaticCopy } from "vite-plugin-static-copy";
import path from "path";
const r = (p) => path.resolve(__dirname, p);
// Config ini dibaca dari folder `extension/`
export default defineConfig({
    root: r("src"),
    plugins: [
        react(),
        // Copy manifest & icon ke dist/
        viteStaticCopy({
            targets: [
                { src: r("manifest.json"), dest: "" }, // -> dist/manifest.json
                { src: r("icon"), dest: "" } // -> dist/icon/*
            ]
        })
    ],
    build: {
        outDir: r("dist"), // -> extension/dist
        emptyOutDir: true,
        rollupOptions: {
            input: {
                options: r("src/options/index.html"),
                popup: r("src/popup/index.html"),
                blocked: r("src/blocked/index.html"),
                // entry TS background -> dist/background/index.js (sesuai manifest)
                background: r("src/background/index.ts")
            },
            output: {
                entryFileNames: (chunk) => chunk.name === "background"
                    ? "background/index.js" // penting: cocok dengan manifest
                    : "assets/[name]-[hash].js",
                chunkFileNames: "assets/[name]-[hash].js",
                assetFileNames: "assets/[name]-[hash][extname]"
            }
        }
    },
    resolve: { alias: { "@": r("src") } }
});
