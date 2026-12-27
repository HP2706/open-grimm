import { defineConfig } from "vite";
import { resolve } from "node:path";

const ui = process.env.GRIMM_UI_LIB;
// The external source is opt-in. The public distribution needs no private dependencies.
export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@grimm/tool-output": ui
        ? resolve(ui, "src/components/cursor/CursorToolOutput.tsx")
        : resolve("src/ToolOutput.tsx"),
    },
  },
});
