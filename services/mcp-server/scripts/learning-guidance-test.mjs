import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  getLearningGuidance,
  learningGuidanceFixtureUrl,
  LearningGuidanceUnavailableError,
  loadLearningGuidanceScenarios,
} from '../dist/learning-guidance.js';

const scenarios = await loadLearningGuidanceScenarios();
assert.deepEqual(scenarios.map(({ scenarioId }) => scenarioId), [
  'ALI-GUIDANCE-DOCKER-NONE',
  'ALI-GUIDANCE-REDIS-EXAMPLE',
  'ALI-GUIDANCE-BEACON-CHECK',
]);
assert.ok(scenarios.every(({ learnerProfile }) => learnerProfile === 'SIMULATED / FICTIONAL'));

const docker = await getLearningGuidance('Explain Docker images');
assert.equal(docker.scenarioId, 'ALI-GUIDANCE-DOCKER-NONE');
assert.equal(docker.recommendedTeachingAction, 'none');
assert.equal(docker.hasRelevantLearnerEvidence, false);
assert.equal(docker.suggestedQuestion, null);

const redis = await getLearningGuidance('Redis caching');
assert.equal(redis.scenarioId, 'ALI-GUIDANCE-REDIS-EXAMPLE');
assert.equal(redis.recommendedTeachingAction, 'explain_with_example');
assert.equal(redis.approvedMaterialSectionId, 'ALI-MATERIAL-B-REDIS');
assert.match(redis.assessment, /possible misunderstanding/);

const beacon = await getLearningGuidance('ALI BeaconNode stages');
assert.equal(beacon.scenarioId, 'ALI-GUIDANCE-BEACON-CHECK');
assert.equal(beacon.recommendedTeachingAction, 'check_understanding');
assert.equal(beacon.suggestedQuestion, 'Which processing stage comes immediately before Dispatch?');
assert.equal(beacon.approvedMaterialSectionId, 'ALI-MATERIAL-C-BEACONNODE');
assert.equal(Object.hasOwn(beacon, 'expectedAnswer'), false);
assert.doesNotMatch(JSON.stringify(beacon), /`Verify`|"Verify"/);

const unknown = await getLearningGuidance('Kubernetes networking');
assert.equal(unknown.scenarioId, 'ALI-GUIDANCE-UNKNOWN-NONE');
assert.equal(unknown.matchedTopic, null);
assert.equal(unknown.hasRelevantLearnerEvidence, false);
assert.equal(unknown.recommendedTeachingAction, 'none');
assert.match(unknown.reason, /without inventing learner history or difficulty/);

const directory = await mkdtemp(join(tmpdir(), 'ali-learning-guidance-'));
try {
  const original = await readFile(learningGuidanceFixtureUrl, 'utf8');
  const marker = 'Fixture-loaded Redis reason marker.';
  const modified = original.replace(
    /^\*\*Reason:\*\* Use an accessible key-value caching example.*$/m,
    `**Reason:** ${marker}`,
  );
  const modifiedUrl = pathToFileURL(join(directory, 'modified-learning-guidance.md'));
  await writeFile(modifiedUrl, modified, 'utf8');
  assert.equal((await getLearningGuidance('Redis', modifiedUrl)).reason, marker);

  const missingUrl = pathToFileURL(join(directory, 'missing-learning-guidance.md'));
  await assert.rejects(
    getLearningGuidance('Redis', missingUrl),
    (error) => error instanceof LearningGuidanceUnavailableError
      && error.message === 'Learning guidance is unavailable: missing-learning-guidance.md.',
  );
} finally {
  await rm(directory, { recursive: true });
}

console.log('PASS: Docker, Redis, BeaconNode and unknown guidance match the Markdown fixture; expected answer is withheld, fixture changes are loaded, and missing-file failure is explicit.');
