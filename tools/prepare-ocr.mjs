import {mkdirSync,copyFileSync} from "node:fs";
// Self-host all worker dependencies. No remote OCR endpoint or CDN.
mkdirSync("public/ocr",{recursive:true});
for(const src of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  ...["eng","chi_sim"].map(lang=>"@tesseract.js-data/"+lang+"/4.0.0_best_int/"+lang+".traineddata.gz")
]) copyFileSync("node_modules/"+src,"public/ocr/"+src.split("/").at(-1));
