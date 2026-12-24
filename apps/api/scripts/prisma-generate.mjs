/**
 * Generates Prisma Client for install/build/typecheck/dev scripts.
 *
 * On Windows, replacing the query engine DLL fails with EPERM while a running
 * dev server (tsx watch) has the engine loaded. If the already generated
 * client matches the current schema before generation starts, that lock is
 * harmless: the existing client is already usable, so regeneration is skipped
 * with a warning instead of failing the whole workspace command. If the client
 * is missing or stale, the Prisma error is reported and the process exits
 * non-zero.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const schemaPath = join(apiRoot, 'prisma', 'schema.prisma');
const require = createRequire(import.meta.url);

const normalizeNewlines = (value) => value.replace(/\r\n/g, '\n').trim();

function resolvePrismaCli() {
  try {
    const packagePath = require.resolve('prisma/package.json');
    const packageJson = JSON.parse(readFileSync(packagePath, 'utf8'));
    const binField =
      typeof packageJson.bin === 'string' ? packageJson.bin : packageJson.bin?.prisma;

    return binField ? resolve(dirname(packagePath), binField) : null;
  } catch {
    return null;
  }
}

function isGeneratedClientCurrent() {
  try {
    const clientPackagePath = require.resolve('@prisma/client/package.json');
    const generatedDir = resolve(dirname(clientPackagePath), '..', '..', '.prisma', 'client');
    const generatedSchemaPath = join(generatedDir, 'schema.prisma');

    if (!existsSync(join(generatedDir, 'default.js')) || !existsSync(generatedSchemaPath)) {
      return false;
    }

    return (
      normalizeNewlines(readFileSync(generatedSchemaPath, 'utf8')) ===
      normalizeNewlines(readFileSync(schemaPath, 'utf8'))
    );
  } catch {
    return false;
  }
}

function isWindowsEngineLockError(output) {
  return (
    process.platform === 'win32' &&
    /\b(EPERM|EBUSY|EACCES)\b/.test(output) &&
    /query_engine[^\s'"]*\.dll\.node/.test(output) &&
    /rename/i.test(output)
  );
}

const clientWasCurrent = isGeneratedClientCurrent();
const prismaCli = resolvePrismaCli();

if (!prismaCli) {
  if (clientWasCurrent) {
    console.warn(
      'Prisma CLI is not installed; keeping the existing up-to-date generated Prisma Client.',
    );
    process.exit(0);
  }

  console.error('Prisma CLI is not installed, so the missing Prisma Client cannot be generated.');
  process.exit(1);
}

const result = spawnSync(process.execPath, [prismaCli, 'generate'], {
  cwd: apiRoot,
  encoding: 'utf8',
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;

if (result.status === 0) {
  if (result.stdout) {
    process.stdout.write(result.stdout);
  }
  if (result.stderr) {
    process.stderr.write(result.stderr);
  }
  process.exit(0);
}

if (clientWasCurrent && isWindowsEngineLockError(output)) {
  console.warn(
    'Prisma Client is already up to date; skipped regeneration because the Windows query ' +
      'engine is locked by a running process (for example, the dev API). Stop the dev ' +
      'server and run `pnpm db:generate` to force regeneration.',
  );
  process.exit(0);
}

if (result.stdout) {
  process.stdout.write(result.stdout);
}
if (result.stderr) {
  process.stderr.write(result.stderr);
}
process.exit(result.status ?? 1);
