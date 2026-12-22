// Bundles ui/ into dist/card.html, one file with no outside requests.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const { outputFiles } = await build({ entryPoints: ["ui/card.ts"], bundle: true, minify: true, format: "esm", target: "es2022", write: false, legalComments: "none" });
const js = outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = readFileSync("ui/card.css", "utf8");
mkdirSync("dist", { recursive: true });
writeFileSync("dist/card.html", readFileSync("ui/card.html", "utf8").replace("/*CSS*/", () => css).replace("/*JS*/", () => js));
cpSync("assets/icon.png", "dist/icon.png");
console.log(`card.html ${(Buffer.byteLength(js + css) / 1024).toFixed(0)} KB`);
