import { build } from "esbuild";
import * as fs from "node:fs";
import { createHash } from "node:crypto";

const dir = "dist";
const result = await build({
  entryPoints: ["app/client.tsx"], bundle: true, minify: true, metafile: true,
  target: "es2022", format: "esm", outdir: dir + "/notebook-assets", entryNames: "[name]-[hash]",
  assetNames: "[name]-[hash]", loader: {".woff2":"file",".webp":"file"},
  plugins: [{
    name: "katex-woff2",
    setup(builder) {
      builder.onLoad({ filter: /katex\.css$/ }, ({ path }) => ({
        contents: fs.readFileSync(path, "utf8").replace(/(format\("woff2"\)),[^;]*;/g, "$1;"),
        loader: "css",
      }));
    },
  }],
  legalComments:"linked", define:{ "process.env.NODE_ENV": '"production"' },
});
const assets = Object.keys(result.metafile.outputs);
const js = assets.find(s => s.endsWith(".js")).slice(dir.length);
const css = assets.find(s => s.endsWith(".css")).slice(dir.length);
const hash = createHash("sha256").update(fs.readFileSync(dir+js)).digest("base64");
const html = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src https://api.github.com https://raw.githubusercontent.com; img-src 'self' https://raw.githubusercontent.com blob: data:; form-action 'none'; base-uri 'none'; object-src 'none'">
  <meta name="description" content="논문과 에이전트, 개발 환경과 프로젝트를 정리하는 연구·개발 노트">
  <title>연구·개발 노트</title>
  <link rel="icon" href="/notebook-assets/notebook.png">
  <link rel="stylesheet" href="${css}">
  <script type="module" src="${js}" integrity="sha256-${hash}"></script>
</head>
<body><div id="root"><div class="initError" role="status">연구·개발 노트를 여는 중…</div></div>
<noscript>페이지를 보려면 브라우저에서 자바스크립트를 켜세요.</noscript>
</body></html>\n`;
fs.mkdirSync(dir+"/edit", {recursive:true});
fs.writeFileSync(dir+"/index.html",html);
fs.writeFileSync(dir+"/edit/index.html",html.replace("<head>",'<head><meta name="robots" content="noindex">'));
fs.copyFileSync("public/notebook.png",dir+"/notebook-assets/notebook.png");
fs.copyFileSync("public/Pretendard-LICENSE.txt",dir+"/notebook-assets/Pretendard-LICENSE.txt");
fs.copyFileSync("node_modules/@fontsource-variable/manrope/LICENSE",dir+"/notebook-assets/Manrope-LICENSE.txt");
fs.copyFileSync("node_modules/katex/LICENSE",dir+"/notebook-assets/KaTeX-LICENSE.txt");
console.log(assets);
