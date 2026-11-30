import assert from 'node:assert/strict';
import { mkdtemp, readFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ApprovedLearningMaterialUnavailableError,
  approvedLearningMaterialUrl,
  loadApprovedLearningMaterial,
} from '../dist/approved-learning-material.js';

const material = await loadApprovedLearningMaterial();
const expected = await readFile(approvedLearningMaterialUrl, 'utf8');

assert.equal(material.sourceFilename, 'approved-learning-material.md');
assert.equal(material.content, expected);
assert.deepEqual(material.sectionIdentifiers, [
  'ALI-MATERIAL-A-DOCKER',
  'ALI-MATERIAL-B-REDIS',
  'ALI-MATERIAL-C-BEACONNODE',
]);
assert.match(material.content, /exactly four processing stages/);
assert.match(material.content, /exactly 64 learning packets/);
assert.match(material.content, /exact processing time in milliseconds is not specified/);

const directory = await mkdtemp(join(tmpdir(), 'ali-approved-material-'));
try {
  const missingUrl = pathToFileURL(join(directory, 'missing-approved-learning-material.md'));
  await assert.rejects(
    loadApprovedLearningMaterial(missingUrl),
    (error) => error instanceof ApprovedLearningMaterialUnavailableError
      && error.message === 'Approved learning material is unavailable: missing-approved-learning-material.md.',
  );
} finally {
  await rmdir(directory);
}

console.log(
  'PASS: fixed approved material loads exactly with all section identifiers; missing-file failure is explicit.',
);
console.log('Fixture: ' + fileURLToPath(approvedLearningMaterialUrl));
