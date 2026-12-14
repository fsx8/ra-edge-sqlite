import fs from "node:fs/promises";
import path from "node:path";
import Handlebars from "handlebars";
import type { ResourceConfig } from "rest-worker-types";

async function readTemplate(rel: string) {
  const url = new URL(`../templates/${rel}`, import.meta.url);
  return fs.readFile(url, "utf8");
}

async function writeFile(filePath: string, contents: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, contents, "utf8");
}

export async function generateProject(input: {
  outDir: string;
  projectName: string;
  tursoUrl: string;
  tursoAuthToken: string;
  tables: string[];
  resources: Record<string, ResourceConfig>;
  apiKey: string;
  /** Config/tooling flavour of the scaffold. Defaults to `cf`. */
  target?: "cf" | "wrangler";
}) {
  await fs.mkdir(input.outDir, { recursive: true });

  const target = input.target ?? "cf";
  const templates = [
    `${target}/package.json.hbs`,
    `${target}/tsconfig.json.hbs`,
    target === "cf"
      ? "cf/cloudflare.config.ts.hbs"
      : "wrangler/wrangler.jsonc.hbs",
    ".env.hbs",
    ".gitignore.hbs",
    `${target}/README.md.hbs`,
    "src/index.ts.hbs",
  ];

  const cf = target === "cf";
  const ctx = {
    cf,
    secretHint: cf
      ? "`cf deploy --secrets-file .env`"
      : "`wrangler secret put API_KEY`",
    tursoSecretHint: cf
      ? "`cf deploy --secrets-file .env`"
      : "`wrangler secret put TURSO_AUTH_TOKEN`",
    configFile: cf ? "cloudflare.config.ts" : "wrangler.jsonc vars",
    projectName: input.projectName,
    tursoUrl: input.tursoUrl,
    tursoAuthToken: input.tursoAuthToken,
    apiKey: input.apiKey,
    resourcesJson: JSON.stringify(input.resources, null, 2),
  };

  for (const name of templates) {
    const tpl = await readTemplate(name);
    const render = Handlebars.compile(tpl);
    const relOut =
      name === "src/index.ts.hbs"
        ? "src/index.ts"
        : name
            .replace(/^(cf|wrangler)\//, "")
            .replace(/\.hbs$/, "")
            .replace(/^_/, "");
    await writeFile(path.join(input.outDir, relOut), render(ctx));
  }
}
