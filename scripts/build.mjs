import { build } from "esbuild";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const templatePath = join(root, "scripts", "index.template.html");
const android = process.argv.includes("--android") || process.env.BUILD_TARGET === "android";
const outputDir = android ? join(root, "www") : root;
const outputPath = join(outputDir, "index.html");
const marker = "__GAME_BUNDLE__";
const template = await readFile(templatePath, "utf8");
const defaultAnalyticsScriptSrc = "/_vercel/insights/script.js";

function getAnalyticsScriptSrc() {
  const rawConfig = process.env.VERCEL_OBSERVABILITY_CLIENT_CONFIG;
  if (!rawConfig) return defaultAnalyticsScriptSrc;

  let config;
  try {
    config = JSON.parse(rawConfig);
  } catch {
    throw new Error("VERCEL_OBSERVABILITY_CLIENT_CONFIG deve conter JSON válido.");
  }

  const configuredSrc = config?.analytics?.scriptSrc;
  if (configuredSrc === undefined || configuredSrc === null || configuredSrc === "") {
    return defaultAnalyticsScriptSrc;
  }
  if (typeof configuredSrc !== "string" || !/^\/?[\w/-]+\/script\.js$/.test(configuredSrc)) {
    throw new Error("analytics.scriptSrc deve ser um caminho relativo terminado em /script.js.");
  }

  return configuredSrc.startsWith("/") ? configuredSrc : `/${configuredSrc}`;
}

const analyticsScriptSrc = getAnalyticsScriptSrc();
const markers = ["__GAME_BUNDLE__", "__PWA_HEAD__", "__ANALYTICS_SCRIPT__", "__SERVICE_WORKER_SCRIPT__"];
for (const required of markers) {
  if (!template.includes(required)) {
    throw new Error(`Marcador ${required} não encontrado em ${templatePath}`);
  }
}

const result = await build({
  absWorkingDir: root,
  entryPoints: ["game/browser.ts"],
  bundle: true,
  write: false,
  format: "iife",
  target: "es2020",
  minify: true,
  legalComments: "none",
});

const bundle = result.outputFiles[0]?.text;
if (!bundle) throw new Error("O compilador não gerou o motor do jogo.");

const pwaHead = [
  '<link rel="manifest" href="./manifest.json">',
  '  <link rel="apple-touch-icon" href="./icon-192.png">',
].join("\n  ");
const analyticsScript = [
  "<script>",
  "    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };",
  "  </script>",
  `  <script defer src="${analyticsScriptSrc}"></script>`,
].join("\n  ");
const serviceWorkerScript = [
  "<script>",
  "    if ('serviceWorker' in navigator) {",
  "      window.addEventListener('load', () => {",
  "        navigator.serviceWorker.register('./sw.js').catch((error) => {",
  "          console.warn('Não foi possível registrar o service worker:', error);",
  "        });",
  "      });",
  "    }",
  "  </script>",
].join("\n  ");

let html = template.replace(marker, bundle);
if (android) {
  html = html
    .replace("__PWA_HEAD__", "")
    .replace("__ANALYTICS_SCRIPT__", "")
    .replace("__SERVICE_WORKER_SCRIPT__", "");
} else {
  html = html
    .replace("__PWA_HEAD__", pwaHead)
    .replace("__ANALYTICS_SCRIPT__", analyticsScript)
    .replace("__SERVICE_WORKER_SCRIPT__", serviceWorkerScript);
}

await mkdir(outputDir, { recursive: true });
await writeFile(outputPath, html, "utf8");
if (android) {
  await copyFile(join(root, "privacy.html"), join(outputDir, "privacy.html"));
}
console.log(`HTML jogável gerado: ${outputPath}`);
if (!android) console.log(`Vercel Analytics script: ${analyticsScriptSrc}`);
