import { defineConfig } from "vite-plus";

// Root `vp fmt` config: formats what no package's own `format` script covers
// (root files, scripts/, the worker examples and the worker template).
export default defineConfig({
  fmt: {
    printWidth: 80,
    trailingComma: "all",
    sortImports: {
      partitionByNewline: true,
      newlinesBetween: false,
      ignoreCase: true,
    },
    sortTailwindcss: true,
    sortPackageJson: false,
    // packages/ and the admin examples run their own `vp fmt`.
    ignorePatterns: [
      "**/dist/**",
      "**/node_modules/**",
      "**/coverage/**",
      "**/.wrangler/**",
      "**/.cloudflare/**",
      "packages/**",
      "examples/*/admin/**",
      ".changeset/**",
      "**/*.md",
      "pnpm-lock.yaml",
    ],
  },
});
