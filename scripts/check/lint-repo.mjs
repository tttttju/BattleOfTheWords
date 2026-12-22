import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..');
const AGENTS_MAX_BYTES = 4096;

const ALLOWED_DEV_DEPS = new Set([
  'typescript',
  'vite',
  'vite-plugin-singlefile',
  'vitest',
  'three',
  '@types/three',
  '@gltf-transform/core',
  '@gltf-transform/extensions',
  '@gltf-transform/functions',
  'meshoptimizer',
]);

function walk(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, ext));
    } else if (!ext || full.endsWith(ext)) {
      out.push(full);
    }
  }
  return out;
}

function stripTsComments(src) {
  // Remove block comments and line comments (preserving newlines) while respecting basic strings.
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        if (c === '\\' && i + 1 < n) {
          i++;
          out += src[i];
        } else if (c === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function stripCssComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function rel(file, root) {
  return path.relative(root, file);
}

export function lintRepo(root = REPO_ROOT) {
  const errors = [];

  // 1. package.json: zero runtime dependencies, whitelisted devDependencies
  const pkgPath = path.join(root, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const runtimeDeps = Object.keys(pkg.dependencies || {});
  if (runtimeDeps.length > 0) {
    errors.push(`package.json: runtime dependencies are forbidden (${runtimeDeps.join(', ')})`);
  }
  for (const dep of Object.keys(pkg.devDependencies || {})) {
    if (!ALLOWED_DEV_DEPS.has(dep)) {
      errors.push(`package.json: unapproved devDependency "${dep}"`);
    }
  }

  // 2. tsconfig.json & vite.config.ts invariants
  const tsconfig = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf8'));
  if (tsconfig.compilerOptions?.strict !== true) {
    errors.push('tsconfig.json: compilerOptions.strict must be true');
  }
  if (String(tsconfig.compilerOptions?.target || '').toUpperCase() !== 'ES2017') {
    errors.push('tsconfig.json: compilerOptions.target must be ES2017');
  }
  const viteCfg = fs.readFileSync(path.join(root, 'vite.config.ts'), 'utf8');
  if (!/target\s*:\s*['"]es2017['"]/.test(viteCfg)) {
    errors.push("vite.config.ts: build.target must be 'es2017'");
  }
  if (!/cssTarget\s*:\s*['"]chrome61['"]/.test(viteCfg)) {
    errors.push("vite.config.ts: build.cssTarget must be 'chrome61'");
  }
  if (!/viteSingleFile\s*\(/.test(viteCfg)) {
    errors.push('vite.config.ts: must enable viteSingleFile() for offline single-file build');
  }

  // 3. UTF-8 without BOM across src/, tests/, scripts/
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (const dir of ['src', 'tests', 'scripts']) {
    for (const file of walk(path.join(root, dir))) {
      if (!/\.(ts|js|mjs|css|html|json|svg)$/.test(file)) continue;
      const buf = fs.readFileSync(file);
      if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
        errors.push(`${rel(file, root)}: UTF-8 BOM is forbidden`);
      }
      try {
        decoder.decode(buf);
      } catch {
        errors.push(`${rel(file, root)}: invalid UTF-8 encoding`);
      }
    }
  }

  // 4. Chrome 61+ / ES2017 JS compatibility & originality in src/**/*.ts
  const forbiddenJs = [
    ['structuredClone()', /\bstructuredClone\s*\(/],
    ['Array.prototype.at()', /\.\bat\s*\(/],
    ['String.prototype.replaceAll()', /\.replaceAll\s*\(/],
    ['Object.hasOwn()', /\bObject\.hasOwn\s*\(/],
  ];
  const forbiddenOriginality = [
    /\bWORD\s+CLASH\b/i,
    /\bTEMPEST\s+DRAW\b/i,
    /\bASTRA\b/i,
    /璃\s*ASTRA/i,
    /岚\s*GALE/i,
  ];
  for (const file of walk(path.join(root, 'src'), '.ts')) {
    const raw = fs.readFileSync(file, 'utf8');
    const code = stripTsComments(raw);
    for (const [label, re] of forbiddenJs) {
      if (re.test(code)) {
        errors.push(`${rel(file, root)}: forbidden post-ES2017 API ${label}`);
      }
    }
    for (const re of forbiddenOriginality) {
      if (re.test(raw)) {
        errors.push(`${rel(file, root)}: forbidden non-original identifier matching ${re}`);
      }
    }
  }

  // 5. Touch-first UI in src/ui/**/*.ts (use onTap instead of click handlers)
  for (const file of walk(path.join(root, 'src', 'ui'), '.ts')) {
    const code = stripTsComments(fs.readFileSync(file, 'utf8'));
    if (/\.onclick\s*=/.test(code) || /\bonClick\s*:/.test(code)) {
      errors.push(`${rel(file, root)}: use onTap() instead of onclick/onClick`);
    }
    const clickRe = /addEventListener\s*\(\s*['"]click['"][^\n]*/g;
    let m;
    while ((m = clickRe.exec(code)) !== null) {
      // Allow keyboard-only fallback (event.detail === 0)
      if (!/detail\s*===\s*0/.test(m[0])) {
        errors.push(`${rel(file, root)}: use onTap() instead of addEventListener('click', ...)`);
      }
    }
  }

  // 6. Chrome 61+ CSS compatibility in src/styles/*.css
  const forbiddenCss = [
    [':has()', /:has\s*\(/],
    ['@container', /@container\b/],
    ['@layer', /@layer\b/],
  ];
  for (const file of walk(path.join(root, 'src', 'styles'), '.css')) {
    const css = stripCssComments(fs.readFileSync(file, 'utf8'));
    for (const [label, re] of forbiddenCss) {
      if (re.test(css)) {
        errors.push(`${rel(file, root)}: forbidden modern CSS feature ${label}`);
      }
    }
    // Check rule blocks for flex+gap and CSS nesting (&)
    const blocks = css.split('}');
    for (const block of blocks) {
      const idx = block.indexOf('{');
      if (idx === -1) continue;
      const selector = block.slice(0, idx).trim();
      const body = block.slice(idx + 1);
      if (selector.startsWith('@media') || selector.startsWith('@keyframes') || selector.startsWith('@supports')) {
        continue;
      }
      if (/display\s*:\s*(inline-)?flex\b/.test(body) && /(^|[;\s])(row-|column-)?gap\s*:/.test(body)) {
        errors.push(`${rel(file, root)}: flex container "${selector}" uses gap (use margin for Chrome 61 compat)`);
      }
      if (/(^|[\s;])&/.test(body)) {
        errors.push(`${rel(file, root)}: CSS nesting "&" in "${selector}" is forbidden`);
      }
    }
  }

  // 7. 1920x1080 fixed stage invariant & AGENTS.md prose budget
  const appPath = path.join(root, 'src', 'app.ts');
  if (fs.existsSync(appPath)) {
    const appSrc = fs.readFileSync(appPath, 'utf8');
    if (!/\b1920\b/.test(appSrc) || !/\b1080\b/.test(appSrc)) {
      errors.push('src/app.ts: must preserve 1920x1080 fixed stage scaling');
    }
  }
  const agentsPath = path.join(root, 'AGENTS.md');
  if (fs.existsSync(agentsPath)) {
    const size = fs.statSync(agentsPath).size;
    if (size > AGENTS_MAX_BYTES) {
      errors.push(`AGENTS.md: ${size} bytes exceeds ${AGENTS_MAX_BYTES}-byte prose budget (move enforceable rules into lint/tests)`);
    }
  }

  // Check source bytes too: different Vite URLs may point to identical drawings.
  // The pilot and knight outfits belong to the same cat preset.
  const seen = new Map();
  const poses = walk(path.join(root, 'src/assets/chars'), '-idle.webp');
  for (const pose of poses) {
    const hero = path.basename(pose, '-idle.webp');
    if (hero === 'tang-pilot' || hero === 'tang-knight') continue;
    for (const level of [3, 5, 10, 15, 20]) {
      const name = `src/assets/coloring/${hero}-${level}.webp`;
      const file = path.join(root, name);
      if (!fs.existsSync(file)) {
        errors.push(name + ': missing coloring card');
        continue;
      }
      const bytes = fs.readFileSync(file);
      if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
        errors.push(name + ': invalid WebP header');
      }
      const hash = createHash('sha256').update(bytes).digest('hex');
      if (seen.has(hash)) errors.push(name + ': duplicate coloring card of ' + seen.get(hash));
      seen.set(hash, name);
    }
  }

  return errors;
}

export function lintSyntheticFixture(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'word-arena-lint-'));
  const files = {
    'package.json': JSON.stringify({ devDependencies: { typescript: '^5.6.3' } }),
    'tsconfig.json': JSON.stringify({ compilerOptions: { strict: true, target: 'ES2017' } }),
    'vite.config.ts': "export default { plugins: [viteSingleFile()], build: { target: 'es2017', cssTarget: 'chrome61' } };",
    'src/app.ts': 'export const W = 1920, H = 1080;',
    'src/ui/demo.ts': 'export function bind() {}',
    'src/styles/demo.css': '.box { display: flex; margin-right: 8px; }',
    'AGENTS.md': '# short\n',
    ...overrides,
  };
  try {
    for (const [relPath, content] of Object.entries(files)) {
      const full = path.join(dir, relPath);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, 'utf8');
    }
    return lintRepo(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const errs = lintRepo();
  if (errs.length > 0) {
    console.error('Repo lint failed:\n' + errs.map((e) => '  - ' + e).join('\n'));
    process.exit(1);
  }
  console.log('Repo lint passed (0 violations).');
}
