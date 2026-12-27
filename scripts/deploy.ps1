# dist/ を Cloudflare へ配る。`npm run deploy` から呼ばれる。
#
# ── なぜ直接 wrangler deploy しないか ──────────────────
# Node 24 は、日本語を含むパスでファイルを触ると libuv のアサーションに落ちて
# プロセスごと死ぬ（詳しくは scripts/clean.mjs）。wrangler も例外ではなく、
# このプロジェクト（C:\...\DXウェブサイト\landing）で走らせると
# 何も出さずに終了コード -1073740791 で落ちる。
#
# **エラーが1行も出ないので「配ったつもり」になる。** 実際そうなっていた。
# 2026-09-23、ライブは9:02のまま止まっていて、しばらく気づかなかった。
#
# Nodeで書くとこのスクリプト自身が同じ穴に落ちるので、
# ファイルの移動はPowerShell（Windowsネイティブ）にやらせる。
#
# ── 何をしているか ──────────────────────────────
# ASCIIだけのパスへ dist と wrangler.jsonc を寄せて、そこから wrangler を呼ぶ。
# node_modules はジャンクションで渡す（実体はコピーしない）。
#
# Node 22 に戻したら不要になる（.nvmrc に 22 と書いてある）。それまでは消さない。

$ErrorActionPreference = "Stop"

$root  = (Get-Location).Path
$dist  = Join-Path $root "dist"
$stage = Join-Path $env:LOCALAPPDATA "ikyokunosoto-deploy"

if (-not (Test-Path $dist)) {
    Write-Error "dist/ が無い。先に npm run build"
    exit 1
}

# 前回の作業フォルダを消す。PS5.1 の Remove-Item は node_modules のジャンクションが
# あると黙って消し残すことがあり、残った dist の中へ新しい dist が dist\dist として
# 入り込んで、古い中身が配られ続けた（2026-12-11〜15、吹き出しのデータが404）。
# ジャンクションは cmd の rmdir で外し（実体は消えない）、フォルダも cmd で消して、
# 消えたことを確かめてから先へ進む。
if (Test-Path $stage) {
    $oldLink = Join-Path $stage "node_modules"
    if (Test-Path $oldLink) { cmd /c rmdir "$oldLink" | Out-Null }
    cmd /c rmdir /s /q "$stage" | Out-Null
}
if (Test-Path $stage) {
    Write-Error "作業フォルダ $stage を消せなかった。手で消してからやり直す"
    exit 1
}
New-Item -ItemType Directory -Force $stage | Out-Null

Copy-Item $dist (Join-Path $stage "dist") -Recurse -Force
if (Test-Path (Join-Path $stage "dist\dist")) {
    Write-Error "dist\dist ができている（古い作業フォルダが残っていた）。配らずに止める"
    exit 1
}
Copy-Item (Join-Path $root "wrangler.jsonc") (Join-Path $stage "wrangler.jsonc") -Force

$link = Join-Path $stage "node_modules"
cmd /c mklink /J "$link" "$(Join-Path $root 'node_modules')" | Out-Null

$n  = (Get-ChildItem (Join-Path $stage "dist") -Recurse -File | Measure-Object).Count
$mb = [math]::Round((Get-ChildItem (Join-Path $stage "dist") -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)
Write-Output "[deploy] $n ファイル / $mb MB を $stage から配ります"

Push-Location $stage
try {
    & node (Join-Path $link "wrangler\bin\wrangler.js") deploy
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}

if ($code -ne 0) {
    Write-Error "wrangler が失敗しました (exit=$code)"
    exit $code
}
Write-Output "[deploy] 完了"
