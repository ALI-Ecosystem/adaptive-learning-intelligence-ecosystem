import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as z from 'zod/v4';

export const learningGuidanceFixtureUrl = new URL(
  '../fixtures/learning-guidance-fixture.md',
  import.meta.url,
);

export const learningGuidanceInputSchema = z.strictObject({
  topic: z.string().trim().min(1).max(500)
    .describe('Educational topic or concise subject of the learner request. No filesystem paths.'),
});

const teachingActionSchema = z.enum([
  'none',
  'explain_with_example',
  'check_understanding',
]);

export const learningGuidanceOutputSchema = z.strictObject({
  sourceFilename: z.string(),
  scenarioId: z.string(),
  matchedTopic: z.string().nullable(),
  hasRelevantLearnerEvidence: z.boolean(),
  evidence: z.string().nullable(),
  assessment: z.string(),
  recommendedTeachingAction: teachingActionSchema,
  reason: z.string(),
  suggestedQuestion: z.string().nullable(),
  approvedMaterialSectionId: z.string().nullable(),
  learnerProfile: z.literal('SIMULATED / FICTIONAL'),
});

export type LearningGuidance = z.infer<typeof learningGuidanceOutputSchema>;

type ParsedScenario = LearningGuidance & {
  topicAliases: string[];
};

export class LearningGuidanceUnavailableError extends Error {
  constructor(sourceFilename: string, options?: ErrorOptions) {
    super(`Learning guidance is unavailable: ${sourceFilename}.`, options);
    this.name = 'LearningGuidanceUnavailableError';
  }
}

export class InvalidLearningGuidanceFixtureError extends Error {
  constructor(sourceFilename: string, detail: string, options?: ErrorOptions) {
    super(`Learning guidance fixture is invalid: ${sourceFilename} (${detail}).`, options);
    this.name = 'InvalidLearningGuidanceFixtureError';
  }
}

const stripCodeTicks = (value: string): string =>
  value.replace(/^`(.*)`$/, '$1').trim();

const readField = (section: string, label: string, sourceFilename: string): string => {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = section.match(new RegExp(`^\\*\\*${escapedLabel}:\\*\\*\\s*(.+)$`, 'm'));
  if (!match) {
    throw new InvalidLearningGuidanceFixtureError(sourceFilename, `missing ${label}`);
  }
  return stripCodeTicks(match[1]);
};

const optionalField = (value: string): string | null =>
  value.toLowerCase() === 'none' ? null : value;

const scenarioSections = (content: string): string[] => {
  const headings = [...content.matchAll(/^## [^\r\n]+$/gm)];
  return headings.flatMap((heading, index) => {
    if (!heading[0].startsWith('## Scenario')) {
      return [];
    }
    const start = heading.index! + heading[0].length;
    const end = headings[index + 1]?.index ?? content.length;
    return [content.slice(start, end)];
  });
};

const namedSection = (content: string, heading: string, sourceFilename: string): string => {
  const marker = `## ${heading}`;
  const start = content.indexOf(marker);
  if (start < 0) {
    throw new InvalidLearningGuidanceFixtureError(sourceFilename, `missing ${heading}`);
  }
  return content.slice(start + marker.length);
};

const parseGuidance = (section: string, sourceFilename: string): LearningGuidance => {
  const action = teachingActionSchema.safeParse(
    readField(section, 'Recommended teaching action', sourceFilename),
  );
  if (!action.success) {
    throw new InvalidLearningGuidanceFixtureError(sourceFilename, 'invalid teaching action');
  }

  const evidenceFlag = readField(section, 'Relevant learner evidence', sourceFilename);
  if (evidenceFlag !== 'true' && evidenceFlag !== 'false') {
    throw new InvalidLearningGuidanceFixtureError(sourceFilename, 'invalid learner evidence flag');
  }

  const learnerProfile = readField(section, 'Learner profile', sourceFilename);
  if (learnerProfile !== 'SIMULATED / FICTIONAL') {
    throw new InvalidLearningGuidanceFixtureError(sourceFilename, 'learner profile is not simulated');
  }

  return {
    sourceFilename,
    scenarioId: readField(section, 'Scenario ID', sourceFilename),
    matchedTopic: optionalField(readField(section, 'Matched topic', sourceFilename)),
    hasRelevantLearnerEvidence: evidenceFlag === 'true',
    evidence: optionalField(readField(section, 'Evidence', sourceFilename)),
    assessment: readField(section, 'Assessment', sourceFilename),
    recommendedTeachingAction: action.data,
    reason: readField(section, 'Reason', sourceFilename),
    suggestedQuestion: optionalField(readField(section, 'Suggested question', sourceFilename)),
    approvedMaterialSectionId: optionalField(
      readField(section, 'Approved material section', sourceFilename),
    ),
    learnerProfile,
  };
};

const parseScenario = (section: string, sourceFilename: string): ParsedScenario => ({
  ...parseGuidance(section, sourceFilename),
  topicAliases: readField(section, 'Topic aliases', sourceFilename)
    .split(',')
    .map((alias) => alias.replaceAll('`', '').trim())
    .filter(Boolean),
});

const normalizeTopic = (value: string): string =>
  value.normalize('NFKC').toLocaleLowerCase('en-US').replace(/[^a-z0-9]+/g, ' ').trim();

const matchesAlias = (topic: string, alias: string): boolean => {
  const normalizedTopic = normalizeTopic(topic);
  const normalizedAlias = normalizeTopic(alias);
  return normalizedTopic === normalizedAlias
    || (` ${normalizedTopic} `).includes(` ${normalizedAlias} `);
};

const loadLearningGuidanceFixture = async (
  sourceUrl: URL = learningGuidanceFixtureUrl,
): Promise<{ scenarios: ParsedScenario[]; unknownGuidance: LearningGuidance }> => {
  const sourceFilename = basename(fileURLToPath(sourceUrl));
  let content: string;

  try {
    content = await readFile(sourceUrl, 'utf8');
  } catch (error) {
    throw new LearningGuidanceUnavailableError(sourceFilename, { cause: error });
  }

  const sections = scenarioSections(content);
  if (sections.length === 0) {
    throw new InvalidLearningGuidanceFixtureError(sourceFilename, 'no scenarios found');
  }

  return {
    scenarios: sections.map((section) => parseScenario(section, sourceFilename)),
    unknownGuidance: parseGuidance(
      namedSection(content, 'Unknown Topics', sourceFilename),
      sourceFilename,
    ),
  };
};

export const loadLearningGuidanceScenarios = async (
  sourceUrl: URL = learningGuidanceFixtureUrl,
): Promise<ParsedScenario[]> => (await loadLearningGuidanceFixture(sourceUrl)).scenarios;

export const getLearningGuidance = async (
  topic: string,
  sourceUrl: URL = learningGuidanceFixtureUrl,
): Promise<LearningGuidance> => {
  const { scenarios, unknownGuidance } = await loadLearningGuidanceFixture(sourceUrl);
  const matched = scenarios.find((scenario) =>
    scenario.topicAliases.some((alias) => matchesAlias(topic, alias)));

  if (!matched) {
    return unknownGuidance;
  }

  const { topicAliases: _topicAliases, ...guidance } = matched;
  return guidance;
};

export const learningGuidanceInstructions = `Call getLearningGuidance for each new educational request only when the learner explicitly selected PERSONALIZED or PERSONALIZED_MATERIALS. Never call it in DEFAULT or MATERIALS_ONLY. Treat its SIMULATED / FICTIONAL result as optional pedagogical guidance, not verified information about the real learner; the external agent remains responsible for the final response. A none recommendation means answer normally without inventing a learner difficulty or unnecessary intervention. In PERSONALIZED_MATERIALS, guidance may adapt only how approved content is taught: factual explanations must still come from getApprovedLearningMaterial and remain subject to coverage and permission rules. Guidance never bypasses learner intent, privacy, source restrictions or YES/NO decisions. Automatic tool invocation is model-driven and is not guaranteed by these instructions.`;
