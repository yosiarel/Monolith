/**
 * Benchmark satu iterasi INCREMENTAL BUILD untuk aplikasi monolith.
 *
 * Berbeda dari `benchmark-build.js` (skenario full build), skrip ini TIDAK
 * menghapus `.next`. Cache Next dibiarkan hidup supaya yang diukur adalah
 * build hangat, bukan build dingin.
 *
 * Alur satu iterasi:
 *   1. tulis marker warna baru pada CSS halaman detail produk;
 *   2. ukur wall clock `npm run build` tanpa menghapus cache;
 *   3. hitung ukuran .next dan .next/static;
 *   4. tambahkan satu baris ke monolith-benchmark-incremental-results.csv.
 *
 * Pemakaian:
 *   node scripts/benchmark-incremental.js 0     (warm-up, tidak dicatat)
 *   node scripts/benchmark-incremental.js 1     (iterasi 1..30 dicatat)
 */

const { execSync } = require("child_process");
const { performance } = require("perf_hooks");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const NEXT_DIR = path.join(ROOT_DIR, ".next");
const STATIC_DIR = path.join(NEXT_DIR, "static");
const CSV_FILE = path.join(ROOT_DIR, "monolith-benchmark-incremental-results.csv");
const TARGET_FILE = path.join(ROOT_DIR, "src", "app", "[locale]", "(public)", "shop", "[slug]", "ProductDetailPage.module.css");

const ITERATION = parseInt(process.argv[2], 10);
if (Number.isNaN(ITERATION) || ITERATION < 0) {
  console.error("Nomor iterasi wajib diisi, contoh: node scripts/benchmark-incremental.js 1");
  process.exit(1);
}

const BASELINE_MARKER = "#f0c84d";
const markerFor = (iteration) => "#C8A0" + String(iteration).padStart(2, "0");

/** Menelusuri semua berkas di dalam sebuah direktori, rekursif. */
function walkFiles(dirPath, acc = []) {
  if (!fs.existsSync(dirPath)) return acc;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) walkFiles(fullPath, acc);
    else if (entry.isFile()) acc.push(fullPath);
  }
  return acc;
}

/** Memastikan marker benar-benar ikut terkompilasi ke CSS hasil build. */
function markerArtifacts(marker) {
  const needle = marker.toLowerCase();
  const found = [];
  for (const file of walkFiles(STATIC_DIR)) {
    if (!/\.(css|js)$/.test(file)) continue;
    if (fs.readFileSync(file, "utf8").toLowerCase().includes(needle)) found.push(file);
  }
  return found;
}

const CSV_HEADER = "Iteration,Build_Time_Seconds,Bundle_Size_KB,Static_Size_KB,Marker,Marker_Found";

// Recursively calculates total size (bytes) of all files in a directory
function getDirSizeBytes(dirPath) {
  let totalBytes = 0;
  if (!fs.existsSync(dirPath)) return totalBytes;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      totalBytes += getDirSizeBytes(fullPath);
    } else if (entry.isFile()) {
      totalBytes += fs.statSync(fullPath).size;
    }
  }
  return totalBytes;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/** Menulis marker baru; nilai lama wajib muncul tepat sekali. */
function applyMarker(iteration) {
  const previous = iteration === 0 ? BASELINE_MARKER : markerFor(iteration - 1);
  const next = markerFor(iteration);
  const content = fs.readFileSync(TARGET_FILE, "utf8");
  const occurrences = content.split(previous).length - 1;
  if (occurrences !== 1) {
    throw new Error(`Marker ${previous} ditemukan ${occurrences} kali; harus tepat 1.`);
  }
  fs.writeFileSync(TARGET_FILE, content.replace(previous, next), "utf8");
  return next;
}

(function main() {
  console.log("");
  console.log("=".repeat(60));
  console.log(`  INCREMENTAL ITERATION ${ITERATION}${ITERATION === 0 ? " (warm-up, tidak dicatat)" : ""}`);
  console.log("=".repeat(60));
  console.log("");

  console.log("[1/4] Menulis marker warna pada berkas target...");
  const marker = applyMarker(ITERATION);
  console.log(`      ${path.relative(ROOT_DIR, TARGET_FILE)} -> ${marker}`);
  console.log("");

  console.log("[2/4] Menjalankan npm run build (tanpa menghapus cache)...");
  const startTime = performance.now();
  try {
    execSync("npm run build", {
      cwd: ROOT_DIR,
      stdio: "inherit",
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    });
  } catch (error) {
    console.error(`\nBuild GAGAL pada iterasi ${ITERATION}.`);
    console.error(error.message);
    process.exit(1);
  }
  const buildTimeSec = (performance.now() - startTime) / 1000;
  console.log(`\n      Build selesai dalam ${buildTimeSec.toFixed(3)} detik.`);
  console.log("");

  console.log("[3/4] Menghitung ukuran .next dan .next/static...");
  const bundleSizeBytes = getDirSizeBytes(NEXT_DIR);
  const staticSizeBytes = getDirSizeBytes(STATIC_DIR);
  const bundleSizeKB = bundleSizeBytes / 1024;
  const staticSizeKB = staticSizeBytes / 1024;
  console.log(`      Total .next  : ${formatBytes(bundleSizeBytes)} (${bundleSizeKB.toFixed(2)} KB)`);
  console.log(`      Client assets: ${formatBytes(staticSizeBytes)} (${staticSizeKB.toFixed(2)} KB)`);
  console.log("");

  const markerFiles = markerArtifacts(marker);
  const markerFound = markerFiles.length > 0;
  console.log(`      Marker di hasil build: ${markerFound ? markerFiles.length + " berkas, mis. " + path.relative(ROOT_DIR, markerFiles[0]) : "TIDAK DITEMUKAN"}`);
  console.log("");
  console.log("[4/4] Menulis hasil ke CSV...");
  if (ITERATION === 0) {
    console.log("      Warm-up selesai; cache dibiarkan hidup dan baris tidak ditulis.");
    console.log("");
    return;
  }

  if (ITERATION === 1 || !fs.existsSync(CSV_FILE)) {
    fs.writeFileSync(CSV_FILE, `${CSV_HEADER}\n`, "utf-8");
    console.log("      Header CSV ditulis.");
  }

  const row = `${ITERATION},${buildTimeSec.toFixed(3)},${bundleSizeKB.toFixed(2)},${staticSizeKB.toFixed(2)},${marker},${markerFound ? "TRUE" : "FALSE"}\n`;
  fs.appendFileSync(CSV_FILE, row, "utf-8");
  console.log(`      Baris ditambahkan: ${row.trim()}`);
  console.log("");
  console.log("=".repeat(60));
  console.log(`  ITERATION ${ITERATION} SELESAI`);
  console.log(`  Build Time : ${buildTimeSec.toFixed(3)} s`);
  console.log(`  Bundle Size: ${bundleSizeKB.toFixed(2)} KB`);
  console.log(`  Client Size: ${staticSizeKB.toFixed(2)} KB`);
  console.log("=".repeat(60));
  console.log("");
})();
