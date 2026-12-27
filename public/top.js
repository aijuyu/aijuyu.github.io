// 末尾の「ちきゅうのおしゃべり」枠で、地球儀をゆっくり回し、番組名の吹き出しを出す。
// 見えるところまでスクロールしてから読み込む（ファーストビューを重くしない）。
// 吹き出し（紹介記事の題）は data/oshaberi_bubbles.json（scripts/build_oshaberi_bubbles.py が毎週月曜に作り直す）。
// 中身は [緯度, 経度, 日本語タイトル, 原題, 色]。
let SHOWS = [];
const box = document.querySelector(".osh-globe");
const el = document.getElementById("globe");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

let globe = null;
async function start() {
  const [{ default: Globe }, geo] = await Promise.all([
    import("https://esm.sh/globe.gl@2.41.4"),
    fetch("geo/countries.geojson").then((r) => r.json()),
    fetch("data/oshaberi_bubbles.json").then((r) => r.json()).then((d) => { SHOWS = d.shows || []; }).catch(() => {}),
  ]);
  globe = Globe({ animateIn: !reduceMotion })(el)
    .backgroundColor("rgba(0,0,0,0)")
    .showAtmosphere(true)
    .atmosphereColor("#9fb6e8")
    .atmosphereAltitude(0.14)
    .polygonsData(geo.features.filter((f) => f.properties.ISO_A2 !== "AQ"))
    .polygonAltitude(0.006)
    .polygonCapColor(() => "#3d5a94")
    .polygonSideColor(() => "rgba(17,29,58,0.7)")
    .polygonStrokeColor(() => "#192B53")
    .polygonLabel(() => "")
    .htmlElementsData([])
    .htmlLat((d) => d.lat)
    .htmlLng((d) => d.lng)
    .htmlAltitude(0.02)
    .htmlElement((d) => d.el)
    .htmlElementVisibilityModifier((elm, visible) => { elm.style.opacity = visible ? "" : "0"; });
  globe.globeMaterial().color.set("#1e3363");
  globe.globeMaterial().shininess = 2;
  globe.pointOfView({ lat: 18, lng: 100, altitude: 2.3 });
  const ctrl = globe.controls();
  ctrl.autoRotate = !reduceMotion;
  ctrl.autoRotateSpeed = 0.8;
  ctrl.enableZoom = false;   // ホイールでページが進むように
  ctrl.enableRotate = false; // 枠ごとリンクなので、ドラッグでは回さない
  setInterval(speak, reduceMotion ? 2600 : 1500); // 題が2行あるので、間を空けて重なりを減らす
  const fit = () => globe.width(box.clientWidth).height(box.clientHeight);
  addEventListener("resize", fit);
  fit();
}

new IntersectionObserver(([e]) => {
  running = e.isIntersecting;
  if (!e.isIntersecting) { globe?.pauseAnimation(); return; }
  if (!globe) start();
  else globe.resumeAnimation();
}, { rootMargin: "200px" }).observe(box);

// ── 吹き出し：こちらを向いている国の番組名が、かわるがわる出ては消える ──
let bubbles = [];
let running = true;
function arc(a, b) {
  const r = Math.PI / 180;
  const c = Math.sin(a.lat * r) * Math.sin(b.lat * r) +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lng - b.lng) * r);
  return Math.acos(Math.min(1, Math.max(-1, c))) / r;
}
function speak() {
  if (!running || document.hidden || !SHOWS.length) return;
  const pov = globe.pointOfView();
  const front = SHOWS.filter(([lat, lng]) => arc(pov, { lat, lng }) < 65);
  // いま出ている吹き出しから離れた国だけ（近い国どうしだと2行の吹き出しが重なる）
  const live = bubbles.filter((b) => performance.now() - b.born < 4600);
  const apart = front.filter(([la, ln]) => live.every((b) => arc(b, { lat: la, lng: ln }) > 55));
  if (front.length && !apart.length) return;
  const pool = apart.length ? apart : SHOWS;
  const [lat, lng, ja, orig, color] = pool[Math.floor(Math.random() * pool.length)];
  const div = document.createElement("div");
  div.className = "talkb";
  div.style.setProperty("--c", color);
  div.innerHTML = `<span class="b-ja"></span><span class="b-orig" dir="auto"></span>`;
  div.firstChild.textContent = ja;
  div.lastChild.textContent = orig;
  const now = performance.now();
  bubbles = bubbles.filter((b) => now - b.born < 4600)
    .concat({ el: div, lat: lat + (Math.random() - 0.5) * 3, lng: lng + (Math.random() - 0.5) * 3, born: now })
    .slice(-2);
  globe.htmlElementsData(bubbles);
}
