// astro build のあとに走る。
//  1. _redirects を dist へ置く（Astroは public/ のアンダースコア始まりを運ばない）
//  2. 拡張子なしURL → .html の301を、実在するページから生成して足す
//  3. dist の episodes.json から公開中以外の回を落とす
//
// GitHub Pages時代は /articles/foo と /articles/foo.html の両方が200だった。
// Cloudflareの html_handling:"none" では拡張子なしが404になるため、
// 過去にその形でインデックスされたURLを301で受け直す。
// プレースホルダ記法(:slug)は .html 付きのURLまで拾ってしまうので使わない。
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

const base = fs.readFileSync(path.join(ROOT, "src", "_redirects"), "utf-8").trimEnd();

const rules = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { walk(full); continue; }
    if (!e.name.endsWith(".html") || e.name === "index.html") continue;
    const url = "/" + path.relative(DIST, full).split(path.sep).join("/");
    rules.push(`${url.slice(0, -".html".length)}  ${url}  301`);
  }
};
walk(DIST);
rules.sort();

const out = [
  base,
  "",
  "# ここから下は postbuild.mjs が生成。拡張子なしURLを .html へ301で寄せる。",
  ...rules,
  "",
].join("\n");

fs.writeFileSync(path.join(DIST, "_redirects"), out);
console.log(`_redirects: 拡張子なしURLの301を ${rules.length} 件生成`);

// public/data/episodes.json は手元の作業用に、限定公開・非公開の回も全部持っている。
// そのまま配ると、限定公開のURLと公開前の題が誰でも読める（2026-12-24まで載っていた）。
// 配る側だけ公開中に絞る。手元のファイルは変えない。
// 本番のこのファイルは gas/publishThreads.gs が読む（公開中の本編しか使わない）。
const EP_JSON = path.join(DIST, "data", "episodes.json");
// GitHubからの自動ビルドには手元のファイルが無いので、公開中だけの控えを使う。
const EP_PUBLIC_JSON = path.join(ROOT, "src", "data", "episodes.public.json");
const hasLocal = fs.existsSync(EP_JSON);
const all = JSON.parse(fs.readFileSync(hasLocal ? EP_JSON : EP_PUBLIC_JSON, "utf-8"));
const open = all.filter((r) => r.privacy === "public");
if (!open.length) throw new Error("episodes.json に公開中の回が無い。配らずに止める");
const openJson = JSON.stringify(open, null, 2) + "\n";
fs.mkdirSync(path.dirname(EP_JSON), { recursive: true });
fs.writeFileSync(EP_JSON, openJson);
// 控えは手元のビルドのたびに作り直す。変わったら新しい回と一緒にコミットする。
if (hasLocal) fs.writeFileSync(EP_PUBLIC_JSON, openJson);
console.log(`episodes.json: 公開中 ${open.length} 件だけ残した（${all.length - open.length} 件を除外）`);
