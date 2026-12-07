import { copyFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const workerSource = require.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
const workerTarget = resolve(process.cwd(), "public/pdf.worker.min.mjs");

copyFileSync(workerSource, workerTarget);
