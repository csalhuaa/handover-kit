import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WALK_SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', 'target', 'vendor', '.venv', '__pycache__']);
const MAX_FILE_BYTES = 1_000_000;

export interface RepoFiles {
  /** Repository-relative paths with '/' separators. */
  files: string[];
  /** True when the list comes from git (respects .gitignore). */
  viaGit: boolean;
}

/** Normalizes a path relative to the repository: '/' separators, no leading './'. */
export function toRel(repoDir: string, abs: string): string {
  return path.relative(repoDir, abs).replace(/\\/g, '/');
}

/**
 * Lists the files of the repository: tracked plus untracked-not-ignored (git), or a plain walk
 * when it is not a git repository. The documentation package folder and `exclude` prefixes are left out.
 */
export function listRepoFiles(repoDir: string, packageDir: string, exclude: string[] = []): RepoFiles {
  const pkgRel = toRel(repoDir, packageDir);
  const skipPrefixes = [...exclude.map((e) => e.replace(/\\/g, '/').replace(/\/+$/, '')), ...(pkgRel && !pkgRel.startsWith('..') ? [pkgRel] : [])];
  const skipped = (rel: string): boolean => skipPrefixes.some((p) => rel === p || rel.startsWith(`${p}/`));
  const present = (rel: string): boolean => {
    try {
      return fs.statSync(path.join(repoDir, rel)).isFile();
    } catch {
      return false;
    }
  };
  let files: string[] = [];
  let viaGit = false;
  try {
    const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
      cwd: repoDir,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    files = out.split('\0').filter(Boolean);
    viaGit = true;
  } catch {
    const walk = (rel: string): void => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(path.join(repoDir, rel), { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        const child = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) {
          if (!WALK_SKIP.has(e.name)) walk(child);
        } else if (e.isFile()) files.push(child);
      }
    };
    walk('');
  }
  const result = [...new Set(files.map((f) => f.replace(/\\/g, '/')))]
    .filter((f) => !skipped(f) && !f.split('/').includes('node_modules') && present(f))
    .sort();
  return { files: result, viaGit };
}

/** Reads a text file (UTF-8, BOM and CRLF normalized); null when unreadable, binary or too large. */
export function readText(repoDir: string, rel: string): string | null {
  try {
    const abs = path.join(repoDir, rel);
    const st = fs.statSync(abs);
    if (!st.isFile() || st.size > MAX_FILE_BYTES) return null;
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) return null;
    return buf.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  } catch {
    return null;
  }
}

/** 1-based line of a character offset. */
export function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

const SECRET_NAME_RE = /(PASS|SECRET|TOKEN|KEY|PRIVATE|CREDENTIAL|PWD|SALT)/i;

export function isSecretName(name: string): boolean {
  return SECRET_NAME_RE.test(name);
}

const SECRET_VALUE_RES: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(sk|pk|rk)[-_](live|test|proj)?[-_]?[A-Za-z0-9]{16,}/,
  /\b(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\./,
  // URL with credentials: scheme://user:password@host
  /:\/\/[^/\s:@]+:[^/\s@]+@/,
];

/** True when a value looks like a key, token or credential (independent of the variable name). */
export function valueLooksSecret(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  if (SECRET_VALUE_RES.some((re) => re.test(v))) return true;
  // Long opaque strings mixing letters and digits (hex/base64 style) with no spaces, dashes or path separators.
  if (v.length >= 24 && /^[A-Za-z0-9+=]+$/.test(v) && /[A-Za-z]/.test(v) && /\d/.test(v)) return true;
  return false;
}

/** Redacts secret-looking assignments and tokens in a command line (scripts, CI steps). */
export function redactCommand(command: string): string {
  let out = command.replace(/\b([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S+)/g, (m, name: string, val: string) =>
    isSecretName(name) || valueLooksSecret(val.replace(/^["']|["']$/g, '')) ? `${name}=***` : m,
  );
  out = out.replace(/(--?[A-Za-z-]*(?:pass(?:word)?|secret|token|key|credential)[A-Za-z-]*)(\s+|=)("[^"]*"|'[^']*'|\S+)/gi, '$1$2***');
  // curl/ssh style credentials: -u user:password, --user user:password
  out = out.replace(/(\s(?:-u|--user|--proxy-user)(?:\s+|=))("[^"]*"|'[^']*'|\S+)/g, (m, flag: string, val: string) => (val.includes(':') ? `${flag}${val.split(':')[0].replace(/^["']/, '')}:***` : m));
  out = out.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/g, '$1 ***');
  out = out.replace(/:\/\/([^/\s:@]+):[^/\s@]+@/g, '://$1:***@');
  const tokens = out.split(/(\s+)/);
  return tokens.map((t) => (valueLooksSecret(t.replace(/^["']|["']$/g, '')) ? '***' : t)).join('');
}

/** Truncates to a single line of at most `max` characters. */
export function oneLine(text: string, max = 200): string {
  const first = text.trim().split('\n')[0].trim();
  return first.length > max ? `${first.slice(0, max - 1)}…` : first;
}

export interface Uncertainty {
  uncertain: boolean;
  reasons: string[];
  uncertainFields: string[];
}

export const certain = (): Uncertainty => ({ uncertain: false, reasons: [], uncertainFields: [] });

export function markUncertain(u: Uncertainty, reason: string, fields: string[]): void {
  u.uncertain = true;
  if (!u.reasons.includes(reason)) u.reasons.push(reason);
  for (const f of fields) if (!u.uncertainFields.includes(f)) u.uncertainFields.push(f);
}

/** True when a value is built at runtime or by interpolation and cannot be known statically. */
export function isInterpolated(value: string): boolean {
  return /\$\{[^}]*\}|\$[A-Za-z_]|\$\(|`[^`]*`/.test(value);
}

/** Converts a repository-relative glob (`*`, `**`, `?`, `{a,b}`) to a RegExp. A path without wildcards matches itself or the files below it. */
export function globToRegExp(glob: string): RegExp {
  const g = glob.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  let out = '';
  let depth = 0;
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        i++;
        if (g[i + 1] === '/') {
          i++;
          out += '(?:.*/)?';
        } else out += '.*';
      } else out += '[^/]*';
    } else if (c === '?') out += '[^/]';
    else if (c === '{') {
      depth++;
      out += '(?:';
    } else if (c === '}' && depth > 0) {
      depth--;
      out += ')';
    } else if (c === ',' && depth > 0) out += '|';
    else out += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}(?:/.*)?$`, 'i');
}

/** True when `rel` matches any of the globs / paths (comma separated lists are expanded by the caller). */
export function matchesAnyGlob(rel: string, globs: readonly string[]): boolean {
  return globs.some((g) => globToRegExp(g).test(rel));
}
