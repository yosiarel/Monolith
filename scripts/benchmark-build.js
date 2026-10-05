const { execSync } = require("child_process");
const { performance } = require("perf_hooks");
const fs = require("fs");
const path = require("path");

// Configuration
const ROOT_DIR = path.resolve(__dirname, "..");
const NEXT_DIR = path.join(ROOT_DIR, ".next");
const STATIC_DIR = path.join(NEXT_DIR, "static");
const CSV_FILE = path.join(ROOT_DIR, "monolith-benchmark-results.csv");
const ITERATION = parseInt(process.argv[2], 10) || 1;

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

// Formats bytes to human-readable string
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

(async function main() {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`  BENCHMARK ITERATION ${ITERATION}`);
  console.log(`${"=".repeat(60)}\n`);

  // Step 1: Clean .next cache for cold build
  console.log("[1/4] Cleaning .next cache...");
  if (fs.existsSync(NEXT_DIR)) {
    fs.rmSync(NEXT_DIR, { recursive: true, force: true });
    console.log("      .next directory removed.");
  } else {
    console.log("      .next directory does not exist (already clean).");
  }

  // Step 2: Execute build with high-resolution timing
  console.log("[2/4] Running `npm run build`...\n");

  const startTime = performance.now();

  try {
    execSync("npm run build", {
      cwd: ROOT_DIR,
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    });
  } catch (error) {
    console.error(`\nBuild FAILED on iteration ${ITERATION}.`);
    console.error(error.message);
    process.exit(1);
  }

  const endTime = performance.now();
  const buildTimeMs = endTime - startTime;
  const buildTimeSec = buildTimeMs / 1000;

  console.log(`\n      Build completed in ${buildTimeSec.toFixed(3)} seconds.`);

  // Step 3: Calculate bundle size and client asset size
  console.log("[3/4] Calculating bundle size and client assets...");

  const bundleSizeBytes = getDirSizeBytes(NEXT_DIR);
  const bundleSizeKB = bundleSizeBytes / 1024;
  const staticSizeBytes = getDirSizeBytes(STATIC_DIR);
  const staticSizeKB = staticSizeBytes / 1024;

  console.log(`      Total .next size : ${formatBytes(bundleSizeBytes)} (${bundleSizeKB.toFixed(2)} KB)`);
  console.log(`      Client assets    : ${formatBytes(staticSizeBytes)} (${staticSizeKB.toFixed(2)} KB)`);

  // Step 4: Append results to CSV
  console.log("[4/4] Writing results to CSV...");

  const EXPECTED_HEADER = "Iteration,Build_Time_Seconds,Bundle_Size_KB,Static_Size_KB";

  if (fs.existsSync(CSV_FILE)) {
    const existingHeader = fs.readFileSync(CSV_FILE, "utf-8").split("\n")[0].trim();
    if (existingHeader !== EXPECTED_HEADER) {
      const backup = `${CSV_FILE}.bak-${Date.now()}`;
      fs.renameSync(CSV_FILE, backup);
      console.log(`      Header lama terdeteksi; berkas lama dipindahkan ke ${path.basename(backup)}`);
    }
  }

  if (!fs.existsSync(CSV_FILE)) {
    fs.writeFileSync(CSV_FILE, `${EXPECTED_HEADER}\n`, "utf-8");
    console.log("      CSV header written.");
  }

  const row = `${ITERATION},${buildTimeSec.toFixed(3)},${bundleSizeKB.toFixed(2)},${staticSizeKB.toFixed(2)}\n`;
  fs.appendFileSync(CSV_FILE, row, "utf-8");

  console.log(`      Row appended: ${row.trim()}`);
  console.log(`\n${"=".repeat(60)}`);
  console.log(`  ITERATION ${ITERATION} COMPLETE`);
  console.log(`  Build Time : ${buildTimeSec.toFixed(3)} s`);
  console.log(`  Bundle Size: ${bundleSizeKB.toFixed(2)} KB (${formatBytes(bundleSizeBytes)})`);
  console.log(`  Client Size: ${staticSizeKB.toFixed(2)} KB (${formatBytes(staticSizeBytes)})`);
  console.log(`${"=".repeat(60)}\n`);
})();
