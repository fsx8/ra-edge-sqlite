import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

// Vite+ unified toolchain (migrated 2026-12-13): lint/fmt/check run from
// this config (greenfield for the examples — previously unlinted, like the
// published packages' root config excluded examples/**). React Compiler
// via oxc (`react({ compiler: true })` + root `oxc-transform-react`).
export default defineConfig({
  plugins: [react({ compiler: true })],
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
    plugins: ["react", "jsx-a11y", "typescript", "vitest"],
    categories: {
      correctness: "error",
    },
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "react-hooks/exhaustive-deps": "warn",
      "react-hooks/set-state-in-effect": "off",
      "react/only-export-components": ["warn", { allowConstantExport: true }],
      "react/no-array-index-key": "off",
      "jsx-a11y/click-events-have-key-events": "warn",
      "jsx-a11y/no-static-element-interactions": "warn",
      "jsx-a11y/no-noninteractive-element-interactions": "warn",
      "jsx-a11y/label-has-associated-control": "warn",
      "jsx-a11y/no-noninteractive-tabindex": "warn",
      "jsx-a11y/no-autofocus": "warn",
      "jsx-a11y/prefer-tag-over-role": "off",
      "jsx-a11y/control-has-associated-label": "off",
      "jsx-a11y/no-noninteractive-element-to-interactive-role": "warn",
      "jsx-a11y/anchor-is-valid": "warn",
      // Type-aware rules that collide with deliberate patterns
      // (Tier-1 dispositions): fire-and-forget refresh hooks and
      // react-admin record-id stringification are intentional; MUI `sx`
      // props spread theme objects by design.
      "typescript/no-floating-promises": "off",
      "typescript/no-base-to-string": "off",
      "typescript/restrict-template-expressions": "off",
      "typescript/no-misused-spread": "off",
      "typescript/no-redundant-type-constituents": "off",
      "typescript/no-explicit-any": "off",
      "vitest/require-mock-type-parameters": "off",
      "vitest/require-to-throw-message": "off",
    },
    overrides: [
      {
        files: ["**/*.test.{ts,tsx}"],
        rules: {
          "typescript/unbound-method": "off",
        },
      },
    ],
    ignorePatterns: ["dist/**", "node_modules/**", "coverage/**"],
  },
  fmt: {
    printWidth: 80,
    trailingComma: "all",
    sortImports: {
      partitionByNewline: true,
      newlinesBetween: false,
      ignoreCase: true,
    },
    sortTailwindcss: true,
    ignorePatterns: ["dist/**", "node_modules/**", "coverage/**"],
  },
});
