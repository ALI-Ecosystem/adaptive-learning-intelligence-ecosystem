import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  completeSavedItemInputSchema,
  InvalidSavedForLaterStorageError,
  JsonSavedForLaterRepository,
  listSavedForLaterInputSchema,
  saveForLaterInputSchema,
  SavedItemNotFoundError,
} from '../dist/saved-for-later.js';

const execFileAsync = promisify(execFile);
const directory = await mkdtemp(join(tmpdir(), 'ali-saved-for-later-'));
const storagePath = join(directory, 'nested', 'saved-for-later.json');
let idSequence = 0;
let timeSequence = 0;
const createRepository = () => new JsonSavedForLaterRepository(storagePath, {
  createId: () => `00000000-0000-4000-8000-${String(++idSequence).padStart(12, '0')}`,
  now: () => new Date(Date.UTC(2026, 10, 30, 12, 0, timeSequence++)),
});

try {
  const repository = createRepository();
  assert.deepEqual(await repository.list(), [], 'A missing data file must behave as an empty list.');

  const saved = await repository.save({
    title: 'לתרגל Redis Clustering',
    notes: 'Review failover behavior.',
  });
  assert.equal(saved.status, 'open');
  assert.equal(saved.completedAt, null);
  assert.equal((await repository.list())[0].id, saved.id);
  assert.deepEqual(await repository.list('completed'), []);

  const restartedRepository = createRepository();
  assert.deepEqual(await restartedRepository.list(), [saved], 'Items must survive repository restarts.');
  const subprocessCode = `
    import { JsonSavedForLaterRepository } from './dist/saved-for-later.js';
    const repository = new JsonSavedForLaterRepository(process.env.ALI_TEST_SAVED_PATH);
    process.stdout.write(JSON.stringify(await repository.list('all')));
  `;
  const { stdout: subprocessOutput } = await execFileAsync(
    process.execPath,
    ['--input-type=module', '--eval', subprocessCode],
    {
      cwd: new URL('../', import.meta.url),
      env: { ...process.env, ALI_TEST_SAVED_PATH: storagePath },
    },
  );
  assert.deepEqual(JSON.parse(subprocessOutput), [saved], 'Items must survive process restarts.');

  const completed = await restartedRepository.complete(saved.id);
  assert.equal(completed.status, 'completed');
  assert.ok(completed.completedAt);
  assert.deepEqual(await restartedRepository.list(), []);
  assert.deepEqual(await restartedRepository.list('completed'), [completed]);
  assert.deepEqual(await restartedRepository.list('all'), [completed]);
  assert.deepEqual(
    await restartedRepository.complete(saved.id),
    completed,
    'Completing an already completed item must be idempotent.',
  );

  await assert.rejects(
    restartedRepository.complete('00000000-0000-4000-8000-999999999999'),
    SavedItemNotFoundError,
  );

  assert.equal(saveForLaterInputSchema.safeParse({ title: '   ' }).success, false);
  assert.equal(saveForLaterInputSchema.safeParse({ title: 'Redis', unexpected: true }).success, false);
  assert.equal(listSavedForLaterInputSchema.safeParse({ status: 'unknown' }).success, false);
  assert.equal(completeSavedItemInputSchema.safeParse({ id: 'not-a-uuid' }).success, false);

  const concurrent = Array.from({ length: 12 }, (_, index) =>
    restartedRepository.save({ title: `Concurrent item ${index + 1}` }));
  await Promise.all(concurrent);
  assert.equal((await restartedRepository.list()).length, 12, 'Concurrent writes must not lose items.');

  const beforeCorruption = await readFile(storagePath, 'utf8');
  assert.match(beforeCorruption, /לתרגל Redis Clustering/u, 'Storage must preserve UTF-8 text.');
  const corrupted = '{ this is not valid JSON';
  await writeFile(storagePath, corrupted, 'utf8');
  const corruptedRepository = createRepository();
  await assert.rejects(corruptedRepository.list('all'), InvalidSavedForLaterStorageError);
  await assert.rejects(
    corruptedRepository.save({ title: 'Must not overwrite corruption' }),
    InvalidSavedForLaterStorageError,
  );
  assert.equal(await readFile(storagePath, 'utf8'), corrupted);
} finally {
  await rm(directory, { recursive: true, force: true });
}

console.log('PASS: save, open/completed listing, completion, restart persistence, empty list, unknown ID, invalid input, UTF-8, serialized concurrent writes and corruption preservation.');
