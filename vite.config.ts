import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative paths let the same build work at a domain root or under /second-take/ on GitHub Pages.
export default defineConfig({ base: "./", plugins: [react()], worker: { format: "es" } });
