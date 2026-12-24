import {mkdirSync,copyFileSync,readFileSync} from "node:fs";
const matcher=readFileSync("proxy.ts","utf8").match(/matcher:\s*"([^"]+)"/)?.[1];
if(!matcher || new RegExp("^"+matcher+"$").test("/ocr/worker.min.js"))
  throw Error("OCR assets must bypass the HTML route allowlist");
// Self-host all worker dependencies. No remote OCR endpoint or CDN.
mkdirSync("public/ocr",{recursive:true});
for(const src of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  ...["eng","chi_sim"].map(lang=>"@tesseract.js-data/"+lang+"/4.0.0_best_int/"+lang+".traineddata.gz")
]) copyFileSync("node_modules/"+src,"public/ocr/"+src.split("/").at(-1));
