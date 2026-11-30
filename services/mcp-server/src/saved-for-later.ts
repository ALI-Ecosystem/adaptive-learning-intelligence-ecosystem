import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import * as z from 'zod/v4';

export const savedItemStatusSchema = z.enum(['open', 'completed']);
export type SavedItemStatus = z.infer<typeof savedItemStatusSchema>;

export const savedItemSchema = z.strictObject({
  id: z.uuid(),
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().min(1).max(2_000).optional(),
  createdAt: z.iso.datetime(),
  status: savedItemStatusSchema,
  completedAt: z.iso.datetime().nullable(),
}).superRefine((item, context) => {
  if (item.status === 'open' && item.completedAt !== null) {
    context.addIssue({
      code: 'custom',
      path: ['completedAt'],
      message: 'Open items cannot have a completion timestamp.',
    });
  }
  if (item.status === 'completed' && item.completedAt === null) {
    context.addIssue({
      code: 'custom',
      path: ['completedAt'],
      message: 'Completed items require a completion timestamp.',
    });
  }
});

export type SavedItem = z.infer<typeof savedItemSchema>;

export const saveForLaterInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(200)
    .describe('Short description of the learning task to save.'),
  notes: z.string().trim().min(1).max(2_000).optional()
    .describe('Optional additional context for the saved learning task.'),
});

export const listSavedForLaterInputSchema = z.strictObject({
  status: z.enum(['open', 'completed', 'all']).default('open')
    .describe('Which saved items to return. Defaults to open items only.'),
});

export const completeSavedItemInputSchema = z.strictObject({
  id: z.uuid().describe('UUID of the saved item to mark as completed.'),
});

export const saveForLaterOutputSchema = z.strictObject({
  success: z.literal(true),
  item: savedItemSchema,
});

export const listSavedForLaterOutputSchema = z.strictObject({
  status: z.enum(['open', 'completed', 'all']),
  count: z.number().int().nonnegative(),
  items: z.array(savedItemSchema),
});

export const completeSavedItemOutputSchema = saveForLaterOutputSchema;

const savedForLaterDocumentSchema = z.strictObject({
  version: z.literal(1),
  items: z.array(savedItemSchema),
});

type SavedForLaterDocument = z.infer<typeof savedForLaterDocumentSchema>;
export type SavedItemFilter = z.infer<typeof listSavedForLaterInputSchema>['status'];

export interface SavedForLaterRepository {
  save(input: z.infer<typeof saveForLaterInputSchema>): Promise<SavedItem>;
  list(status?: SavedItemFilter): Promise<SavedItem[]>;
  complete(id: string): Promise<SavedItem>;
}

export class InvalidSavedForLaterStorageError extends Error {
  constructor(options?: ErrorOptions) {
    super('Saved-for-later storage is corrupted or contains invalid data.', options);
    this.name = 'InvalidSavedForLaterStorageError';
  }
}

export class SavedForLaterStorageUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super('Saved-for-later storage is unreadable or unavailable.', options);
    this.name = 'SavedForLaterStorageUnavailableError';
  }
}

export class SavedItemNotFoundError extends Error {
  constructor(id: string) {
    super(`No saved learning item exists with ID ${id}.`);
    this.name = 'SavedItemNotFoundError';
  }
}

type JsonSavedForLaterRepositoryOptions = {
  now?: () => Date;
  createId?: () => string;
};

export class JsonSavedForLaterRepository implements SavedForLaterRepository {
  private operationQueue: Promise<void> = Promise.resolve();
  private readonly now: () => Date;
  private readonly createId: () => string;

  constructor(
    private readonly storagePath: string,
    options: JsonSavedForLaterRepositoryOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.createId = options.createId ?? randomUUID;
  }

  save(input: z.infer<typeof saveForLaterInputSchema>): Promise<SavedItem> {
    return this.runExclusive(async () => {
      const document = await this.readDocument();
      const item = savedItemSchema.parse({
        id: this.createId(),
        title: input.title,
        ...(input.notes === undefined ? {} : { notes: input.notes }),
        createdAt: this.now().toISOString(),
        status: 'open',
        completedAt: null,
      });
      await this.writeDocument({ ...document, items: [...document.items, item] });
      return item;
    });
  }

  list(status: SavedItemFilter = 'open'): Promise<SavedItem[]> {
    return this.runExclusive(async () => {
      const document = await this.readDocument();
      return status === 'all'
        ? [...document.items]
        : document.items.filter((item) => item.status === status);
    });
  }

  complete(id: string): Promise<SavedItem> {
    return this.runExclusive(async () => {
      const document = await this.readDocument();
      const index = document.items.findIndex((item) => item.id === id);
      if (index < 0) {
        throw new SavedItemNotFoundError(id);
      }

      const existing = document.items[index];
      if (existing.status === 'completed') {
        return existing;
      }

      const completed = savedItemSchema.parse({
        ...existing,
        status: 'completed',
        completedAt: this.now().toISOString(),
      });
      const items = [...document.items];
      items[index] = completed;
      await this.writeDocument({ ...document, items });
      return completed;
    });
  }

  private runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.operationQueue.then(operation, operation);
    this.operationQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async readDocument(): Promise<SavedForLaterDocument> {
    let contents: string;
    try {
      contents = await readFile(this.storagePath, 'utf8');
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        return { version: 1, items: [] };
      }
      throw new SavedForLaterStorageUnavailableError({ cause: error });
    }

    try {
      return savedForLaterDocumentSchema.parse(JSON.parse(contents));
    } catch (error) {
      throw new InvalidSavedForLaterStorageError({ cause: error });
    }
  }

  private async writeDocument(document: SavedForLaterDocument): Promise<void> {
    const validated = savedForLaterDocumentSchema.parse(document);
    const temporaryPath = `${this.storagePath}.${randomUUID()}.tmp`;
    try {
      await mkdir(dirname(this.storagePath), { recursive: true });
      await writeFile(temporaryPath, `${JSON.stringify(validated, null, 2)}\n`, {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600,
      });
      await rename(temporaryPath, this.storagePath);
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw new SavedForLaterStorageUnavailableError({ cause: error });
    }
  }
}

const isNodeError = (error: unknown): error is NodeJS.ErrnoException =>
  error instanceof Error && 'code' in error;

export const savedForLaterInstructions = `Save for Later is independent of ALI learning modes and learning-event capture. Call saveForLater only when the learner explicitly asks to save a learning task. Use listSavedForLater to retrieve items and completeSavedItem with an exact ID to finish one; list first when natural-language matching is needed, and ask the learner to clarify when multiple items match. Never claim an action succeeded unless its tool call succeeded.`;
