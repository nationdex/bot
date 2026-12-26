import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { acquireDatabase } from './databaseAccess';

const linux = test.skipIf(process.platform !== 'linux');

linux('a second opener is refused and unknown lock files are preserved', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'nationdex-lock-'));
  try {
    const release = await acquireDatabase(folder);
    try {
      await expect(acquireDatabase(folder)).rejects.toThrow('already locked');
    } finally {
      release();
    }
    writeFileSync(join(folder, 'PG_VERSION'), '19');
    const pid = join(folder, 'postmaster.pid');
    writeFileSync(pid, 'unknown');
    await expect(acquireDatabase(folder)).rejects.toThrow('Unrecognized');
    expect(readFileSync(pid, 'utf8')).toBe('unknown');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}, 15000);

linux('PostgreSQL recovers a committed row after an interrupted Bun process', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'nationdex-replay-'));
  try {
    const child = Bun.spawnSync([process.execPath, '-e', `
      import { PGlite } from '@electric-sql/pglite';
      const pg = new PGlite(process.argv[1]);
      await pg.exec('CREATE TABLE sample(id int); INSERT INTO sample VALUES (42)');
      process.exit(0);
    `, folder]);
    expect(child.exitCode).toBe(0);
    const pid = join(folder, 'postmaster.pid');
    expect(existsSync(pid)).toBe(true);
    const release = await acquireDatabase(folder);
    try {
      expect(existsSync(pid)).toBe(false);
      const pg = new PGlite(folder);
      try {
        expect((await pg.query('SELECT id FROM sample')).rows).toEqual([{ id: 42 }]);
      } finally {
        await pg.close();
      }
    } finally {
      release();
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}, 45000);
