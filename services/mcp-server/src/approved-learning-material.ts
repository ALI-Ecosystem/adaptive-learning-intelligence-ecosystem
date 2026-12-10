import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const approvedLearningMaterialUrl = new URL(
  '../fixtures/approved-learning-material.md',
  import.meta.url,
);

export class ApprovedLearningMaterialUnavailableError extends Error {
  constructor(sourceFilename: string, options?: ErrorOptions) {
    super(`Approved learning material is unavailable: ${sourceFilename}.`, options);
    this.name = 'ApprovedLearningMaterialUnavailableError';
  }
}

export type ApprovedLearningMaterial = {
  sourceFilename: string;
  sectionIdentifiers: string[];
  content: string;
};

const extractSectionIdentifiers = (content: string): string[] =>
  [...content.matchAll(/\*\*Section ID:\*\* `([^`]+)`/g)].map((match) => match[1]);

export const loadApprovedLearningMaterial = async (
  sourceUrl: URL = approvedLearningMaterialUrl,
): Promise<ApprovedLearningMaterial> => {
  const sourceFilename = basename(fileURLToPath(sourceUrl));

  try {
    const content = await readFile(sourceUrl, 'utf8');
    return {
      sourceFilename,
      sectionIdentifiers: extractSectionIdentifiers(content),
      content,
    };
  } catch (error) {
    throw new ApprovedLearningMaterialUnavailableError(sourceFilename, { cause: error });
  }
};
