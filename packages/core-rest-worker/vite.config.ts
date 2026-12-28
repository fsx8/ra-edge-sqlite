import { defineConfig } from "vite-plus";

// Vite+ toolchain carrier (migrated 2026-12-13): `vp` runs lint/fmt (and
// check) from this config, ported from the repo-root eslint.config.mjs
// (removed with this migration; each package's tsconfig.json
// points tsgolint's nearest-tsconfig lookup at the typecheck program).
export default defineConfig({
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
    plugins: ["typescript", "vitest"],
    categories: {
      correctness: "error",
    },
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      // Parity with the previous ESLint `recommendedTypeChecked` preset.
      "typescript/no-explicit-any": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/no-unsafe-argument": "error",
      "typescript/no-misused-promises": "error",
      "typescript/no-floating-promises": "error",
      "typescript/await-thenable": "error",
      "typescript/no-base-to-string": "error",
      "typescript/no-redundant-type-constituents": "error",
      "typescript/no-unnecessary-type-assertion": "error",
      "typescript/require-await": "error",
      "typescript/restrict-template-expressions": "error",
      "typescript/only-throw-error": "error",
      "typescript/prefer-promise-reject-errors": "error",
      "typescript/no-unsafe-function-type": "error",
      "typescript/no-unsafe-enum-comparison": "error",
      "typescript/restrict-plus-operands": "error",
      "vitest/require-mock-type-parameters": "off",
      "vitest/require-to-throw-message": "off",
      // Conditional expects after narrowing/response checks are the
      // deliberate pattern in these suites (davai/carbitrage disposition).
      "vitest/no-conditional-expect": "off",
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
