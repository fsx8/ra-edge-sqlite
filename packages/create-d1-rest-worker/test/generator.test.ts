import fs from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import os from "node:os";
import path from "node:path";
import type { ResourceConfig } from "rest-worker-types";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { generateProject } from "../src/generator.js";

const sampleResources: Record<string, ResourceConfig> = {
  posts: {
    tableName: "posts",
    idField: "id",
    selectableFields: ["id", "title", "body"],
    filterableFields: ["id", "title"],
    sortableFields: ["id", "title"],
    searchableFields: ["title", "body"],
  },
};

describe("generateProject", () => {
  let outDir: string;

  beforeEach(async () => {
    outDir = await fs.mkdtemp(path.join(os.tmpdir(), "d1-gen-"));
  });

  afterEach(async () => {
    await fs.rm(outDir, { recursive: true, force: true });
  });

  it("writes files without .hbs extension", async () => {
    await generateProject({
      outDir,
      projectName: "test-worker",
      accountId: "acc",
      databaseId: "db",
      tables: ["posts"],
      resources: sampleResources,
      apiKey: "sk_test",
    });

    const entries = await fs.readdir(outDir, { recursive: true });
    const hbsFiles = entries.filter((e) => e.endsWith(".hbs"));
    expect(hbsFiles).toEqual([]);
  });

  it("generates a valid package.json", async () => {
    await generateProject({
      outDir,
      projectName: "test-worker",
      accountId: "acc",
      databaseId: "db",
      tables: ["posts"],
      resources: sampleResources,
      apiKey: "sk_test",
    });

    const pkgPath = path.join(outDir, "package.json");
    const pkg = JSON.parse(await fs.readFile(pkgPath, "utf8")) as {
      name: string;
      dependencies: Record<string, string>;
    };
    expect(pkg.name).toBe("test-worker");
    expect(pkg.dependencies["d1-rest-worker"]).toBeDefined();
  });

  it("generates src/index.ts with unescaped (valid JS) resources object", async () => {
    await generateProject({
      outDir,
      projectName: "test-worker",
      accountId: "acc",
      databaseId: "db",
      tables: ["posts"],
      resources: sampleResources,
      apiKey: "sk_test",
    });

    const src = await fs.readFile(path.join(outDir, "src", "index.ts"), "utf8");

    // Should NOT contain HTML-escaped quotes
    expect(src).not.toContain("&quot;");

    // Should contain the resources object with proper JS syntax
    expect(src).toContain('"posts"');
    expect(src).toContain('"tableName": "posts"');
  });

  it("generates wrangler.jsonc and .env without .hbs suffix", async () => {
    await generateProject({
      outDir,
      projectName: "test-worker",
      accountId: "acc",
      databaseId: "db",
      tables: ["posts"],
      resources: sampleResources,
      apiKey: "sk_test",
      target: "wrangler",
    });

    await fs.access(path.join(outDir, "wrangler.jsonc"));
    await fs.access(path.join(outDir, ".env"));
    await fs.access(path.join(outDir, ".gitignore"));
    await fs.access(path.join(outDir, "tsconfig.json"));
    await fs.access(path.join(outDir, "README.md"));
  });

  describe("generated output is valid", () => {
    const input = () => ({
      outDir,
      projectName: "test-worker",
      accountId: "acc",
      databaseId: "db",
      tables: ["posts"],
      resources: sampleResources,
      apiKey: "sk_a+b==&c",
      target: "wrangler" as const,
    });

    it("src/index.ts parses as TypeScript", async () => {
      await generateProject(input());
      const src = await fs.readFile(
        path.join(outDir, "src", "index.ts"),
        "utf8",
      );
      expect(() => stripTypeScriptTypes(src)).not.toThrow();
    });

    it("wrangler.jsonc parses and does not enable rate limiting", async () => {
      await generateProject(input());
      const raw = await fs.readFile(
        path.join(outDir, "wrangler.jsonc"),
        "utf8",
      );
      const json = raw
        .split("\n")
        .filter((l) => !l.trim().startsWith("//"))
        .join("\n");
      const parsed = JSON.parse(json) as Record<string, unknown>;
      expect(parsed.ratelimits).toBeUndefined();
    });

    it(".gitignore lists one pattern per line, including .env", async () => {
      await generateProject(input());
      const lines = (await fs.readFile(path.join(outDir, ".gitignore"), "utf8"))
        .split("\n")
        .filter(Boolean);
      expect(lines).toEqual(
        expect.arrayContaining([
          "node_modules/",
          "dist/",
          ".wrangler/",
          ".env",
        ]),
      );
    });

    it("pins a worker dependency range that exists in this repo", async () => {
      await generateProject(input());
      const pkg = JSON.parse(
        await fs.readFile(path.join(outDir, "package.json"), "utf8"),
      ) as { dependencies: Record<string, string> };
      expect(pkg.dependencies["d1-rest-worker"]).toBe("^1.2.0");
    });

    it(".env keeps special characters unescaped", async () => {
      await generateProject(input());
      const env = await fs.readFile(path.join(outDir, ".env"), "utf8");
      expect(env).toContain("API_KEY=sk_a+b==&c");
    });
  });

  describe("cf target (default)", () => {
    const input = () => ({
      outDir,
      projectName: "test-worker",
      accountId: "acc",
      databaseId: "db",
      tables: ["posts"],
      resources: sampleResources,
      apiKey: "sk_a+b==&c",
    });

    it("emits cloudflare.config.ts, cf scripts and no wrangler.jsonc", async () => {
      await generateProject(input());
      await fs.access(path.join(outDir, "cloudflare.config.ts"));
      await expect(
        fs.access(path.join(outDir, "wrangler.jsonc")),
      ).rejects.toThrow();
      const pkg = JSON.parse(
        await fs.readFile(path.join(outDir, "package.json"), "utf8"),
      ) as {
        scripts: Record<string, string>;
        devDependencies: Record<string, string>;
      };
      expect(pkg.scripts.dev).toBe("cf dev");
      expect(pkg.scripts.deploy).toContain("cf deploy");
      expect(pkg.devDependencies.cf).toBeDefined();
    });

    it("cloudflare.config.ts and src/index.ts parse as TypeScript", async () => {
      await generateProject(input());
      const cfg = await fs.readFile(
        path.join(outDir, "cloudflare.config.ts"),
        "utf8",
      );
      expect(() => stripTypeScriptTypes(cfg)).not.toThrow();
      expect(cfg).toContain('bindings.d1({ id: "db" })');
      expect(cfg).toContain("API_KEY: bindings.secret()");
      const src = await fs.readFile(
        path.join(outDir, "src", "index.ts"),
        "utf8",
      );
      expect(() => stripTypeScriptTypes(src)).not.toThrow();
      expect(src).toContain("cf deploy --secrets-file .env");
      expect(src).not.toContain("wrangler secret put");
    });

    it(".gitignore ignores .env and .cloudflare/ one per line", async () => {
      await generateProject(input());
      const lines = (await fs.readFile(path.join(outDir, ".gitignore"), "utf8"))
        .split("\n")
        .filter(Boolean);
      expect(lines).toEqual(
        expect.arrayContaining([".env", ".cloudflare/", "node_modules/"]),
      );
    });

    it("README documents cf, not wrangler secrets", async () => {
      await generateProject(input());
      const readme = await fs.readFile(path.join(outDir, "README.md"), "utf8");
      expect(readme).toContain("cf deploy");
      expect(readme).not.toContain("wrangler secret put");
    });
  });
});
