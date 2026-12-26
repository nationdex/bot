import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite, type PGliteOptions } from '@electric-sql/pglite';

type Assets = Pick<PGliteOptions, 'pgliteWasmModule' | 'initdbWasmModule' | 'fsBundle'>;

// PGlite writes a virtual PID, so checking it against host process IDs isn't reliable.
// flock uses the inherited open file description and survives the helper's exit.
export async function acquireDatabase(folder: string, assets?: Assets): Promise<() => void> {
  if (process.platform !== 'linux') return () => {};
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const root = realpathSync(folder);
  const fd = openSync(root, 'r');
  try {
    const lock = spawnSync('flock', ['-n', '0'], { stdio: [fd, 'ignore', 'pipe'] });
    if (lock.error) throw lock.error;
    if (lock.status !== 0) throw new Error('Database directory is already locked.');

    // Also check for older processes that predate the directory lock.
    const probe = Bun.spawnSync(['lsof', '-Q', '-t', '+D', root]);
    const holders = new Set(probe.stdout.toString().trim().split(/\s+/));
    if (probe.exitCode !== 0 || !holders.delete(String(process.pid)) || holders.size > 0) {
      throw new Error('Cannot confirm exclusive database access. Check lsof and stop other database users.');
    }

    const marker = join(root, 'postmaster.pid');
    if (existsSync(marker)) {
      const version = readFileSync(join(root, 'PG_VERSION'), 'utf8').trim();
      const [pid, directory] = readFileSync(marker, 'utf8').split('\n');
      if (version !== '19' || pid !== '-42' || directory !== '/pglite/data') {
        throw new Error('Unrecognized database lock. Inspect the directory before starting.');
      }
      // The DB extension rejects any PID file. Let PostgreSQL replay its own WAL
      // and shut down cleanly before handing the directory to the extension.
      const pg = new PGlite(root, assets);
      await pg.waitReady;
      await pg.close();
      console.info('[db] Recovered the interrupted PostgreSQL 19 session.');
    }
    return () => closeSync(fd);
  } catch (error) {
    closeSync(fd);
    throw error;
  }
}
