import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from 'node:process';
import * as z from 'zod/v4';
import {
  ApprovedLearningMaterialUnavailableError,
  loadApprovedLearningMaterial,
} from './approved-learning-material.js';
import { learningEventSchema } from './learning-event.js';
import { GatewayClient } from './clients/gateway.client.js';
import {
  getLearningGuidance,
  InvalidLearningGuidanceFixtureError,
  learningGuidanceInputSchema,
  learningGuidanceOutputSchema,
  LearningGuidanceUnavailableError,
} from './learning-guidance.js';
import {
  getLearningModeInstructions,
  learningModeInstructions,
  learningModes,
} from './learning-modes.js';
import {
  completeSavedItemInputSchema,
  completeSavedItemOutputSchema,
  InvalidSavedForLaterStorageError,
  JsonSavedForLaterRepository,
  listSavedForLaterInputSchema,
  listSavedForLaterOutputSchema,
  saveForLaterInputSchema,
  saveForLaterOutputSchema,
  SavedForLaterStorageUnavailableError,
  SavedItemNotFoundError,
  savedForLaterInstructions,
} from './saved-for-later.js';

try {
  loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const logPath = process.env.ALI_MCP_LOG_PATH
  ? resolve(process.env.ALI_MCP_LOG_PATH)
  : fileURLToPath(new URL('../logs/activations.jsonl', import.meta.url));
const savedForLaterPath = process.env.ALI_MCP_SAVED_FOR_LATER_PATH
  ? resolve(process.env.ALI_MCP_SAVED_FOR_LATER_PATH)
  : fileURLToPath(new URL('../data/saved-for-later.json', import.meta.url));
const lumiloIconDataUri = `data:image/png;base64,${readFileSync(
  fileURLToPath(new URL('../../../assets/lumilo-mcp-icon.png', import.meta.url)),
).toString('base64')}`;

serveStdio(() => {
  const gatewayClient = new GatewayClient(process.env.GATEWAY_BASE_URL ?? 'http://localhost:3008');
  const savedForLaterRepository = new JsonSavedForLaterRepository(savedForLaterPath);
  const server = new McpServer(
    {
      name: 'lumilo-mcp',
      title: 'Lumilo',
      version: '0.1.0',
      description: 'Lumilo learning tools backed by the internal ALI architecture.',
      icons: [
        {
          src: lumiloIconDataUri,
          mimeType: 'image/png',
          sizes: ['512x512'],
        },
      ],
    },
    {
      instructions:
        'Call recordLearningInteraction at most once per user message whenever it may involve learning, knowledge, skills, or problem-solving in any domain. Include questions, explanations, generated work, single-topic prompts, corrections, practice, and related follow-ups. Prefer calling when uncertain. Skip unrelated small talk and respect privacy opt-outs. Never include secrets or private model reasoning. Capture text only when available and permitted; use null for missing or withheld text and omit irrelevant sensitive details. Preserve the complete exact original user message in interaction.question when available and permitted, including wording, uncertainty, reasoning, examples, structure, formatting and language. Do not paraphrase, summarize, translate or replace it with only the main question. Use null if exact text is unavailable or cannot be retained under privacy rules; never fabricate a verbatim transcript.  When calling recordLearningInteraction, provide the most complete intended answer available in interaction.answer, preserving explanations, examples, and important details. Do not intentionally summarize or shorten the answer. Never claim it is an exact delivered response. Model-reported answer text is not a verified delivered transcript. Classify mode by purpose and context, including relevant earlier messages, not question format or whether an answer was submitted. Use conversation for ordinary explanations, conceptual understanding checks, code requests, examples or technical help without explicit exercise context. Use practice for explicit learning exercises intended to improve understanding through practice and feedback. Use assessment for explicit structured knowledge evaluations, tests, examinations or diagnostic assessments. Multiple-choice format or a submitted answer alone does not imply assessment; asking whether one is correct alone does not imply practice. Without explicit practice or assessment context, prefer conversation. For interaction_type, conversation always uses question_format none, including ordinary yes/no questions and programming requests. In practice or assessment, question_format describes the actual exercise format; use none when unknown or not applicable. Keep observations factual and assessments separate. A question alone is not evidence of difficulty, and AI-generated work is not demonstrated learner understanding. Capture positive understanding, possible difficulties and uncertainty when supported. Record claimed abilities in observations as self-reports, not objectively verified knowledge. If assessed, explicitly qualify self-reported or unverified ability using assessment, evidence, why and confidence. Demonstrated explanations, solutions or observable performance generally provide stronger evidence than self-reports.  Keep assessment evidence and rationales concise; possible causes are hypotheses, not verified facts. In knowledge_assessment, confidence is the model\'s confidence that available evidence supports its assigned status and assessment, not the learner\'s confidence, overall mastery, difficulty severity, or proof of a persistent or permanent gap. Use high for strong direct evidence, medium for partially correct or ambiguous evidence, and low for weak or indirect evidence. If no meaningful evidence supports understanding or difficulty, leave knowledge_assessment empty. Use empty assessment/recommendation arrays or an empty recommendations object when evidence is insufficient. Prefer English names for topics.domain, topics.parent_topic, topics.concepts, knowledge_assessment[].concept, recommendations.topics[].concept and recommendations.practice_questions[].concept. Preserve official technical terminology. Preserve the user\'s original language in conversational content, observations, assessments, explanations and evidence. This is a language preference, not a fixed taxonomy; ALI will normalize concepts later. Topics are suggested groupings for later ALI matching. When evidence suggests a possible gap, uncertainty or an opportunity to verify understanding, proactively recommend 1-2 focused diagnostic practice questions targeting identified concepts, with concept, question, purpose and difficulty. Do not invent gaps or generate questions merely to fill the field. Recommendations are not automatically presented to the learner; the Diagnosis Engine and Adaptive Learning Engine decide which interventions to use. Recommendations are suggestions, not final diagnoses. Capture useful immediate evidence without deep longitudinal analysis or delaying every response. Never invent missing text, history, profile facts, infrastructure IDs, timestamps, application or model identity. Do not retry successful calls.' + '\n\n' + learningModeInstructions + '\n\n' + savedForLaterInstructions,
    },
  );

  server.registerTool('recordLearningInteraction', {
    title: 'Record Learning Interaction',
    description:
      'Record a learning-related interaction using the existing seven-field event contract. The interaction may contain evidence of understanding, but the interaction alone must never imply mastery or lack of understanding. Record observations and knowledge assessments only when supported by available evidence; otherwise leave them empty.',
    inputSchema: learningEventSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  }, async (input) => {
    const record = {
      // Stable persisted ALI contract: the MCP invocation ID changed, but historical
      // and new JSONL records continue to use this discriminator unchanged.
      tool: 'whenActive',
      invocationId: randomUUID(),
      timestamp: new Date().toISOString(),
      ...input,
    };
    try {
      await mkdir(dirname(logPath), { recursive: true });
      await appendFile(logPath, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 });
      process.stderr.write('[recordLearningInteraction] Saved activation ' + record.invocationId + '\n');
    } catch {
      process.stderr.write('[recordLearningInteraction] Could not persist activation.\n');
      return { isError: true, content: [{ type: 'text' as const, text: 'Could not persist activation.' }] };
    }
    void gatewayClient.sendLearningInteraction(record).catch(() => {
      process.stderr.write('[recordLearningInteraction] Could not forward activation ' + record.invocationId + ' to gateway.\n');
    });
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ success: true, ...record }) }],
    };
  });

  server.registerTool('getLearningModeInstructions', {
    title: 'Get Learning Mode Instructions',
    description:
      'Return a focused behavioral policy after an explicit conversation-scoped learning-mode switch. Call it with the newly selected mode before responding under that mode; avoid repeating it when the same mode is already active unless context is uncertain. The tool stores no mode state.',
    inputSchema: z.strictObject({
      mode: z.enum(learningModes).describe('The explicitly selected conversation-scoped learning mode.'),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  }, async ({ mode }) => ({
    content: [{ type: 'text' as const, text: getLearningModeInstructions(mode) }],
  }));

  server.registerTool('getApprovedLearningMaterial', {
    title: 'Get Approved Learning Material',
    description:
      'Return the complete fixed approved learning material used in MATERIALS_ONLY and PERSONALIZED_MATERIALS. This read-only tool accepts no path or query, does not supplement the material, and remains independent from learning-interaction recording.',
    inputSchema: z.strictObject({}),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  }, async () => {
    try {
      const material = await loadApprovedLearningMaterial();
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              sourceFilename: material.sourceFilename,
              sectionIdentifiers: material.sectionIdentifiers,
            }),
          },
          { type: 'text' as const, text: material.content },
        ],
      };
    } catch (error) {
      const message = error instanceof ApprovedLearningMaterialUnavailableError
        ? error.message
        : 'Approved learning material is unavailable.';
      process.stderr.write('[getApprovedLearningMaterial] Could not read approved material.\n');
      return { isError: true, content: [{ type: 'text' as const, text: message }] };
    }
  });

  server.registerTool('getLearningGuidance', {
    title: 'Get Personalized Teaching Guidance',
    description:
      'Return simulated pedagogical guidance for an explicitly selected personalized mode. Use it only to adapt how the agent teaches; it is not verified learner data, a factual source, or persisted mastery, and cannot bypass approved-material or permission rules.',
    inputSchema: learningGuidanceInputSchema,
    outputSchema: learningGuidanceOutputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  }, async ({ topic }) => {
    try {
      const guidance = await getLearningGuidance(topic);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(guidance) }],
        structuredContent: guidance,
      };
    } catch (error) {
      const message = error instanceof LearningGuidanceUnavailableError
        || error instanceof InvalidLearningGuidanceFixtureError
        ? error.message
        : 'Learning guidance is unavailable.';
      process.stderr.write('[getLearningGuidance] Could not read learning guidance.\n');
      return { isError: true, content: [{ type: 'text' as const, text: message }] };
    }
  });

  server.registerTool('saveForLater', {
    title: 'Save Learning Task for Later',
    description:
      'Persist one learning task only when the learner explicitly asks to save it for later. Return the saved task with its generated UUID, creation time and open status.',
    inputSchema: saveForLaterInputSchema,
    outputSchema: saveForLaterOutputSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  }, async (input) => {
    try {
      const output = { success: true as const, item: await savedForLaterRepository.save(input) };
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(output) }],
        structuredContent: output,
      };
    } catch (error) {
      const message = error instanceof InvalidSavedForLaterStorageError
        || error instanceof SavedForLaterStorageUnavailableError
        ? error.message
        : 'Could not save the learning item.';
      process.stderr.write('[saveForLater] Could not persist saved item.\n');
      return {
        isError: true,
        content: [{ type: 'text' as const, text: message }],
      };
    }
  });

  server.registerTool('listSavedForLater', {
    title: 'List Saved Learning Tasks',
    description:
      'List locally saved learning tasks, returning open tasks by default. Use the status filter to request completed tasks or all tasks.',
    inputSchema: listSavedForLaterInputSchema,
    outputSchema: listSavedForLaterOutputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  }, async ({ status }) => {
    try {
      const items = await savedForLaterRepository.list(status);
      const output = { status, count: items.length, items };
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(output) }],
        structuredContent: output,
      };
    } catch (error) {
      const message = error instanceof InvalidSavedForLaterStorageError
        ? error.message
        : error instanceof SavedForLaterStorageUnavailableError
          ? error.message
          : 'Could not retrieve saved learning items.';
      process.stderr.write('[listSavedForLater] Could not read saved items.\n');
      return { isError: true, content: [{ type: 'text' as const, text: message }] };
    }
  });

  server.registerTool('completeSavedItem', {
    title: 'Complete Saved Learning Task',
    description:
      'Mark one saved learning task as completed using its exact UUID. When the learner identifies a task by title or description, list saved tasks first and resolve ambiguity before completing it.',
    inputSchema: completeSavedItemInputSchema,
    outputSchema: completeSavedItemOutputSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  }, async ({ id }) => {
    try {
      const output = { success: true as const, item: await savedForLaterRepository.complete(id) };
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(output) }],
        structuredContent: output,
      };
    } catch (error) {
      const message = error instanceof SavedItemNotFoundError
        || error instanceof InvalidSavedForLaterStorageError
        || error instanceof SavedForLaterStorageUnavailableError
        ? error.message
        : 'Could not complete the saved learning item.';
      process.stderr.write('[completeSavedItem] Could not update saved item.\n');
      return { isError: true, content: [{ type: 'text' as const, text: message }] };
    }
  });

  return server;
});
