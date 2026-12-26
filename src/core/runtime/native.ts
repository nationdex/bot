import path from 'path';
import fs from 'fs';

// Auto-wire N-API native library paths for Canvas (Skia) and GIFSX across platforms
if (!process.env.NAPI_RS_NATIVE_LIBRARY_PATH) {
  const isGnu = process.platform === 'linux' ? '-gnu' : '';
  const isMsvc = process.platform === 'win32' ? '-msvc' : '';
  const abi = isGnu || isMsvc;
  const candidateNames = [
    `skia.${process.platform}-${process.arch}${abi}.node`,
    `skia.${process.platform}-${process.arch}.node`,
    `skia.node`,
  ];
  const candidateDirs = [
    process.cwd(),
    path.join(process.cwd(), 'binaries'),
    path.dirname(process.execPath),
    path.join(process.cwd(), 'node_modules', `@napi-rs/canvas-${process.platform}-${process.arch}${abi}`),
    path.join(process.cwd(), 'node_modules', `@napi-rs/canvas-${process.platform}-${process.arch}`),
  ];

  for (const dir of candidateDirs) {
    for (const name of candidateNames) {
      const fullPath = path.join(dir, name);
      if (fs.existsSync(fullPath)) {
        process.env.NAPI_RS_NATIVE_LIBRARY_PATH = fullPath;
        break;
      }
    }
    if (process.env.NAPI_RS_NATIVE_LIBRARY_PATH) break;
  }
}

// Auto-link native bindings into local node_modules if running from standalone bundle
try {
  const arch = process.arch;
  const platform = process.platform;
  const abi = platform === 'linux' ? '-gnu' : (platform === 'win32' ? '-msvc' : '');

  const findCandidate = (baseName: string) => {
    const locations = [
      path.join(process.cwd(), 'binaries', baseName),
      path.join(path.dirname(process.execPath), baseName),
      path.join(process.cwd(), baseName),
    ];
    return locations.find(loc => fs.existsSync(loc));
  };

  // 1. Canvas / Skia
  const skiaCandidate = findCandidate(`skia.${platform}-${arch}${abi}.node`);
  const skiaModuleDir = path.join(process.cwd(), 'node_modules', '@napi-rs', `canvas-${platform}-${arch}${abi}`);
  if (skiaCandidate && !fs.existsSync(skiaModuleDir)) {
    fs.mkdirSync(skiaModuleDir, { recursive: true });
    fs.copyFileSync(skiaCandidate, path.join(skiaModuleDir, `skia.${platform}-${arch}${abi}.node`));
    fs.writeFileSync(
      path.join(skiaModuleDir, 'index.js'),
      `module.exports = require('./skia.${platform}-${arch}${abi}.node');\n`
    );
  }

  // 2. Gifsx
  const gifsxCandidate = findCandidate(`gifsx.${platform}-${arch}${abi}.node`);
  const gifsxModuleDir = path.join(process.cwd(), 'node_modules', '@gifsx', `gifsx-${platform}-${arch}${abi}`);
  if (gifsxCandidate && !fs.existsSync(gifsxModuleDir)) {
    fs.mkdirSync(gifsxModuleDir, { recursive: true });
    fs.copyFileSync(gifsxCandidate, path.join(gifsxModuleDir, `gifsx.${platform}-${arch}${abi}.node`));
    fs.writeFileSync(
      path.join(gifsxModuleDir, 'index.js'),
      `module.exports = require('./gifsx.${platform}-${arch}${abi}.node');\n`
    );
  }
} catch {
  // Best-effort auto-linking; fail silently if read-only filesystem
}

// 3. PGlite WASM & Data Bundle Embedding for Standalone Binaries
let pgliteWasmPath: string | undefined;
let initdbWasmPath: string | undefined;
let pgliteDataPath: string | undefined;

try {
  // Relative require ensures Bun compiler bundles these assets into /$bunfs/root/
  pgliteWasmPath = require('../../../node_modules/@electric-sql/pglite/dist/pglite.wasm');
  initdbWasmPath = require('../../../node_modules/@electric-sql/pglite/dist/initdb.wasm');
  pgliteDataPath = require('../../../node_modules/@electric-sql/pglite/dist/pglite.data');
} catch {
  try {
    const pglitePkg = path.dirname(require.resolve('@electric-sql/pglite/package.json'));
    pgliteWasmPath = path.join(pglitePkg, 'dist', 'pglite.wasm');
    initdbWasmPath = path.join(pglitePkg, 'dist', 'initdb.wasm');
    pgliteDataPath = path.join(pglitePkg, 'dist', 'pglite.data');
  } catch {
    // Ignore fallback failure
  }
}

let pgliteWasmModule: WebAssembly.Module | undefined;
let initdbWasmModule: WebAssembly.Module | undefined;
let fsBundle: Blob | undefined;

export function getPgliteAssets() {
  if (!pgliteWasmModule && pgliteWasmPath && initdbWasmPath && pgliteDataPath) {
    try {
      if (fs.existsSync(pgliteWasmPath)) {
        const pgliteWasmBytes = fs.readFileSync(pgliteWasmPath);
        pgliteWasmModule = new WebAssembly.Module(pgliteWasmBytes);
      }
      if (fs.existsSync(initdbWasmPath)) {
        const initdbWasmBytes = fs.readFileSync(initdbWasmPath);
        initdbWasmModule = new WebAssembly.Module(initdbWasmBytes);
      }
      if (fs.existsSync(pgliteDataPath)) {
        const pgliteDataBytes = fs.readFileSync(pgliteDataPath);
        fsBundle = new Blob([pgliteDataBytes]);
      }
    } catch (e) {
      console.warn('[db] Warning: Could not precompile embedded PGlite assets:', e);
    }
  }
  return { pgliteWasmModule, initdbWasmModule, fsBundle };
}

// 4. ForgeCanvas / @napi-rs/canvas roundRect radius normalization
// When ForgeScript parses optional rest args without values, radius is passed as [].
// @napi-rs/canvas 1.0.13+ strictly validates 1 to 4 radii and throws RangeError if [] is passed.
try {
  const canvasMod = require('@napi-rs/canvas');
  const dummyCtx = canvasMod.createCanvas?.(1, 1)?.getContext('2d');
  const ctxProto = dummyCtx ? Object.getPrototypeOf(dummyCtx) : null;
  if (ctxProto && typeof ctxProto.roundRect === 'function') {
    const origRoundRect = ctxProto.roundRect;
    ctxProto.roundRect = function (x: number, y: number, w: number, h: number, radii?: unknown) {
      if (!radii || (Array.isArray(radii) && radii.length === 0)) {
        return origRoundRect.call(this, x, y, w, h, 0);
      }
      return origRoundRect.call(this, x, y, w, h, radii);
    };
  }
} catch (e) {
  console.warn('[canvas] Warning: Failed to patch CanvasRenderingContext2D.prototype.roundRect:', e);
}

try {
  const { CanvasBuilder } = require('@tryforge/forge.canvas');
  if (CanvasBuilder?.prototype) {
    const origDrawImage = CanvasBuilder.prototype.drawImage;
    CanvasBuilder.prototype.drawImage = function (
      manager: unknown,
      image: unknown,
      x: number,
      y: number,
      width?: number,
      height?: number,
      radius?: unknown,
      ...rest: unknown[]
    ) {
      if (Array.isArray(radius) && radius.length === 0) {
        radius = 0;
      }
      return origDrawImage.call(this, manager, image, x, y, width, height, radius, ...rest);
    };

    const origRect = CanvasBuilder.prototype.rect;
    CanvasBuilder.prototype.rect = function (
      type: unknown,
      x: number,
      y: number,
      width?: number,
      height?: number,
      radius?: unknown
    ) {
      if (Array.isArray(radius) && radius.length === 0) {
        radius = 0;
      }
      return origRect.call(this, type, x, y, width, height, radius);
    };
  }
} catch (e) {
  console.warn('[canvas] Warning: Failed to patch CanvasBuilder prototype:', e);
}

