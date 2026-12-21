import JSZip from 'jszip';
import { ValidationIssue, ValidationResult } from '../types/pureexpo';
import { validatePRPManifest } from './validators';

export interface PRPFileEntry {
  path: string;
  sizeBytes: number;
  sha256: string;
  checksumMatch: 'match' | 'mismatch' | 'unlisted';
}

export interface PRPInspectReport {
  fileName: string;
  archiveSizeBytes: number;
  totalUncompressedBytes: number;
  compressionRatio: number;
  files: PRPFileEntry[];
  missingChecksums: string[];
  hasManifest: boolean;
  hasChecksums: boolean;
  hasScene: boolean;
  manifestRaw: string | null;
  sceneRaw: string | null;
  validation: ValidationResult;
}

const FORBIDDEN_EXT_RE = /\.(js|mjs|cjs|exe|dll|so|dylib|sh|bat|cmd|ps1|wasm|cs|php|py)$/i;
const MAX_FILES = 250;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024; // 200 MB
const MAX_COMPRESSION_RATIO = 80;

export async function sha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildPRPZip(options: {
  manifestJson: string;
  sceneJson: string;
  interactionsJson?: string;
  readmeText?: string;
  extraGlb?: { name: string; buffer: ArrayBuffer };
}): Promise<{
  blob: Blob;
  fileName: string;
  entries: Array<{ path: string; sizeBytes: number; sha256: string }>;
}> {
  const zip = new JSZip();
  const encoder = new TextEncoder();

  let pkgId = 'com.pureexpo.package';
  let version = '1.0.0';
  try {
    const parsed = JSON.parse(options.manifestJson);
    if (typeof parsed.packageId === 'string') pkgId = parsed.packageId;
    if (typeof parsed.version === 'string') version = parsed.version;
  } catch {
    // keep default naming if manifest is invalid JSON
  }

  const rawFiles: Array<{ path: string; bytes: Uint8Array }> = [
    { path: 'manifest.json', bytes: encoder.encode(options.manifestJson) },
    { path: 'scene/scene.json', bytes: encoder.encode(options.sceneJson) },
  ];

  if (options.interactionsJson) {
    rawFiles.push({
      path: 'interactions/interactions.json',
      bytes: encoder.encode(options.interactionsJson),
    });
  }

  if (options.readmeText) {
    rawFiles.push({
      path: 'documentation/README.md',
      bytes: encoder.encode(options.readmeText),
    });
  }

  if (options.extraGlb) {
    rawFiles.push({
      path: `models/${options.extraGlb.name.replace(/[^A-Za-z0-9._-]/g, '_')}`,
      bytes: new Uint8Array(options.extraGlb.buffer),
    });
  }

  // Deterministic alphabetical path ordering (Core Spec §6.4)
  rawFiles.sort((a, b) => a.path.localeCompare(b.path));

  const entries: Array<{ path: string; sizeBytes: number; sha256: string }> = [];
  const checksumLines: string[] = [];

  for (const rf of rawFiles) {
    const hash = await sha256Hex(rf.bytes);
    entries.push({ path: rf.path, sizeBytes: rf.bytes.byteLength, sha256: hash });
    checksumLines.push(`${hash}  ${rf.path}`);
    zip.file(rf.path, rf.bytes, { date: new Date('2026-01-01T00:00:00Z') });
  }

  // checksums.sha256 excludes itself (Core Spec §2.2)
  zip.file('checksums.sha256', checksumLines.join('\n') + '\n', {
    date: new Date('2026-01-01T00:00:00Z'),
  });

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    blob,
    fileName: `${pkgId}-${version}.prp`,
    entries,
  };
}

export async function inspectPRPZip(file: File): Promise<PRPInspectReport> {
  const issues: ValidationIssue[] = [];
  const arrayBuf = await file.arrayBuffer();
  const archiveSizeBytes = arrayBuf.byteLength;

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(arrayBuf);
  } catch (err) {
    return {
      fileName: file.name,
      archiveSizeBytes,
      totalUncompressedBytes: 0,
      compressionRatio: 0,
      files: [],
      missingChecksums: [],
      hasManifest: false,
      hasChecksums: false,
      hasScene: false,
      manifestRaw: null,
      sceneRaw: null,
      validation: {
        status: 'FAIL',
        validatorVersion: '1.0.3',
        policyVersion: '2026.1',
        checkedAt: new Date().toISOString(),
        issues: [
          {
            code: 'INVALID_ZIP_CONTAINER',
            severity: 'error',
            path: file.name,
            message: `无法解析 .prp / ZIP 容器: ${(err as Error).message}`,
          },
        ],
      },
    };
  }

  const allEntries = Object.values(zip.files).filter((f) => !f.dir);
  if (allEntries.length > MAX_FILES) {
    issues.push({
      code: 'ZIP_FILE_COUNT_EXCEEDED',
      severity: 'error',
      path: file.name,
      message: `包内文件数 (${allEntries.length}) 超过上限 (${MAX_FILES})。`,
    });
  }

  let totalUncompressedBytes = 0;
  const normalizedPaths = new Set<string>();
  const computedMap = new Map<string, { sizeBytes: number; sha256: string }>();

  let manifestRaw: string | null = null;
  let sceneRaw: string | null = null;
  let checksumsRaw: string | null = null;

  for (const entry of allEntries) {
    const p = entry.name;

    // Container path security checks (Core Spec §2.1)
    if (p.startsWith('/') || p.includes('\\') || p.includes('..') || /^[A-Za-z]:/.test(p)) {
      issues.push({
        code: 'ZIP_SLIP_PATH_DETECTED',
        severity: 'error',
        path: p,
        message: `检测到危险路径 "${p}"（禁止绝对路径、反斜杠或 .. 穿越）。`,
      });
    }

    const lower = p.toLowerCase();
    if (normalizedPaths.has(lower)) {
      issues.push({
        code: 'DUPLICATE_CASE_PATH',
        severity: 'error',
        path: p,
        message: `检测到大小写冲突或重复路径 "${p}"。`,
      });
    }
    normalizedPaths.add(lower);

    if (FORBIDDEN_EXT_RE.test(p)) {
      issues.push({
        code: 'FORBIDDEN_EXECUTABLE_FILE',
        severity: 'error',
        path: p,
        message: `严禁携带脚本或可执行文件 "${p}"（违反内容与代码分离原则）。`,
      });
    }

    const bytes = await entry.async('uint8array');
    totalUncompressedBytes += bytes.byteLength;
    if (totalUncompressedBytes > MAX_TOTAL_BYTES) {
      issues.push({
        code: 'ZIP_UNCOMPRESSED_LIMIT',
        severity: 'error',
        path: p,
        message: `解压后体积超出安全上限 (200 MB)。`,
      });
      break;
    }

    const hash = await sha256Hex(bytes);
    computedMap.set(p, { sizeBytes: bytes.byteLength, sha256: hash });

    if (p === 'manifest.json') manifestRaw = new TextDecoder().decode(bytes);
    if (p === 'scene/scene.json') sceneRaw = new TextDecoder().decode(bytes);
    if (p === 'checksums.sha256') checksumsRaw = new TextDecoder().decode(bytes);
  }

  const compressionRatio =
    archiveSizeBytes > 0 ? Number((totalUncompressedBytes / archiveSizeBytes).toFixed(2)) : 0;
  if (compressionRatio > MAX_COMPRESSION_RATIO) {
    issues.push({
      code: 'ZIP_BOMB_RATIO_WARNING',
      severity: 'error',
      path: file.name,
      message: `压缩比异常 (${compressionRatio}x)，疑似 ZIP 解压炸弹。`,
    });
  }

  // Required files check
  const hasManifest = manifestRaw !== null;
  const hasChecksums = checksumsRaw !== null;
  const hasScene = sceneRaw !== null;

  if (!hasManifest) {
    issues.push({
      code: 'MANIFEST_MISSING',
      severity: 'error',
      path: 'manifest.json',
      message: '缺少必需文件 manifest.json。',
    });
  }
  if (!hasChecksums) {
    issues.push({
      code: 'CHECKSUMS_MISSING',
      severity: 'error',
      path: 'checksums.sha256',
      message: '缺少必需文件 checksums.sha256 完整性清单。',
    });
  }

  // Parse checksums.sha256
  const listedChecksums = new Map<string, string>();
  if (checksumsRaw) {
    for (const rawLine of checksumsRaw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
      if (m) {
        listedChecksums.set(m[2].trim(), m[1].toLowerCase());
      } else {
        issues.push({
          code: 'CHECKSUM_FORMAT_INVALID',
          severity: 'warning',
          path: 'checksums.sha256',
          message: `无法解析校验行: "${line}"`,
        });
      }
    }
  }

  const files: PRPFileEntry[] = [];
  for (const [path, meta] of Array.from(computedMap.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    if (path === 'checksums.sha256') {
      files.push({ path, sizeBytes: meta.sizeBytes, sha256: meta.sha256, checksumMatch: 'match' });
      continue;
    }
    const expected = listedChecksums.get(path);
    if (!expected) {
      files.push({ path, sizeBytes: meta.sizeBytes, sha256: meta.sha256, checksumMatch: 'unlisted' });
      if (hasChecksums) {
        issues.push({
          code: 'UNDECLARED_FILE_IN_ARCHIVE',
          severity: 'warning',
          path,
          message: `文件 "${path}" 未在 checksums.sha256 中声明。`,
        });
      }
    } else if (expected !== meta.sha256) {
      files.push({ path, sizeBytes: meta.sizeBytes, sha256: meta.sha256, checksumMatch: 'mismatch' });
      issues.push({
        code: 'SHA256_HASH_MISMATCH',
        severity: 'error',
        path,
        message: `SHA-256 哈希不匹配（期望 ${expected.slice(0, 10)}...，实测 ${meta.sha256.slice(0, 10)}...）。`,
      });
    } else {
      files.push({ path, sizeBytes: meta.sizeBytes, sha256: meta.sha256, checksumMatch: 'match' });
    }
  }

  const missingChecksums: string[] = [];
  for (const listedPath of listedChecksums.keys()) {
    if (!computedMap.has(listedPath)) {
      missingChecksums.push(listedPath);
      issues.push({
        code: 'LISTED_FILE_MISSING',
        severity: 'error',
        path: listedPath,
        message: `checksums.sha256 中声明的文件 "${listedPath}" 在归档内不存在。`,
      });
    }
  }

  // Validate manifest JSON schema rules
  if (manifestRaw) {
    const manifestResult = validatePRPManifest(manifestRaw);
    for (const mi of manifestResult.issues) {
      if (mi.code !== 'ALL_CHECKS_PASSED') {
        issues.push(mi);
      }
    }
  }

  // Basic scene JSON syntax check
  if (sceneRaw) {
    try {
      const s = JSON.parse(sceneRaw);
      if (s.coordinateSystem?.unit !== 'meter') {
        issues.push({
          code: 'SCENE_UNIT_INVALID',
          severity: 'warning',
          path: 'scene/scene.json',
          message: '建议明确设置 coordinateSystem.unit = "meter"。',
        });
      }
    } catch (err) {
      issues.push({
        code: 'SCENE_JSON_SYNTAX_ERROR',
        severity: 'error',
        path: 'scene/scene.json',
        message: `场景文件 JSON 解析失败: ${(err as Error).message}`,
      });
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  const hasWarning = issues.some((i) => i.severity === 'warning');

  return {
    fileName: file.name,
    archiveSizeBytes,
    totalUncompressedBytes,
    compressionRatio,
    files,
    missingChecksums,
    hasManifest,
    hasChecksums,
    hasScene,
    manifestRaw,
    sceneRaw,
    validation: {
      status: hasError ? 'FAIL' : hasWarning ? 'WARNING' : 'PASS',
      validatorVersion: '1.0.3',
      policyVersion: '2026.1',
      checkedAt: new Date().toISOString(),
      issues:
        issues.length > 0
          ? issues
          : [
              {
                code: 'PRP_ARCHIVE_VERIFIED',
                severity: 'info',
                path: file.name,
                message: `容器安全检查、Manifest Schema 与全部 ${files.length} 个文件的 SHA-256 哈希校验均通过。`,
              },
            ],
    },
  };
}
