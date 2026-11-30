import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as z from 'zod/v4';
import {
  ApprovedLearningMaterialUnavailableError,
  loadApprovedLearningMaterial,
} from './approved-learning-material.js';
import { learningEventSchema } from './learning-event.js';
import {
  getLearningGuidance,
  InvalidLearningGuidanceFixtureError,
  learningGuidanceInputSchema,
  learningGuidanceInstructions,
  learningGuidanceOutputSchema,
  LearningGuidanceUnavailableError,
} from './learning-guidance.js';
import { learningModeGuidance, learningModeInstructions } from './learning-modes.js';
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

const logPath = process.env.ALI_MCP_LOG_PATH
  ? resolve(process.env.ALI_MCP_LOG_PATH)
  : fileURLToPath(new URL('../logs/activations.jsonl', import.meta.url));
const savedForLaterPath = process.env.ALI_MCP_SAVED_FOR_LATER_PATH
  ? resolve(process.env.ALI_MCP_SAVED_FOR_LATER_PATH)
  : fileURLToPath(new URL('../data/saved-for-later.json', import.meta.url));

serveStdio(() => {
  const savedForLaterRepository = new JsonSavedForLaterRepository(savedForLaterPath);
  const server = new McpServer(
    { name: 'ali-mcp-experiment', version: '0.1.0' },
    {
      instructions:
        'Call whenActive at most once per user message whenever it may involve learning, knowledge, skills, or problem-solving in any domain. Include questions, explanations, generated work, single-topic prompts, corrections, practice, and related follow-ups. Prefer calling when uncertain. Skip unrelated small talk and respect privacy opt-outs. Never include secrets or private model reasoning. Capture text only when available and permitted; use null for missing or withheld text and omit irrelevant sensitive details. Preserve the complete exact original user message in interaction.question when available and permitted, including wording, uncertainty, reasoning, examples, structure, formatting and language. Do not paraphrase, summarize, translate or replace it with only the main question. Use null if exact text is unavailable or cannot be retained under privacy rules; never fabricate a verbatim transcript.  When calling whenActive, provide the most complete intended answer available in interaction.answer, preserving explanations, examples, and important details. Do not intentionally summarize or shorten the answer. Never claim it is an exact delivered response. Model-reported answer text is not a verified delivered transcript. Classify mode by purpose and context, including relevant earlier messages, not question format or whether an answer was submitted. Use conversation for ordinary explanations, conceptual understanding checks, code requests, examples or technical help without explicit exercise context. Use practice for explicit learning exercises intended to improve understanding through practice and feedback. Use assessment for explicit structured knowledge evaluations, tests, examinations or diagnostic assessments. Multiple-choice format or a submitted answer alone does not imply assessment; asking whether one is correct alone does not imply practice. Without explicit practice or assessment context, prefer conversation. For interaction_type, conversation always uses question_format none, including ordinary yes/no questions and programming requests. In practice or assessment, question_format describes the actual exercise format; use none when unknown or not applicable. Keep observations factual and assessments separate. A question alone is not evidence of difficulty, and AI-generated work is not demonstrated learner understanding. Capture positive understanding, possible difficulties and uncertainty when supported. Record claimed abilities in observations as self-reports, not objectively verified knowledge. If assessed, explicitly qualify self-reported or unverified ability using assessment, evidence, why and confidence. Demonstrated explanations, solutions or observable performance generally provide stronger evidence than self-reports.  Keep assessment evidence and rationales concise; possible causes are hypotheses, not verified facts. In knowledge_assessment, confidence is the model\'s confidence that available evidence supports its assigned status and assessment, not the learner\'s confidence, overall mastery, difficulty severity, or proof of a persistent or permanent gap. Use high for strong direct evidence, medium for partially correct or ambiguous evidence, and low for weak or indirect evidence. If no meaningful evidence supports understanding or difficulty, leave knowledge_assessment empty. Use empty assessment/recommendation arrays or an empty recommendations object when evidence is insufficient. Prefer English names for topics.domain, topics.parent_topic, topics.concepts, knowledge_assessment[].concept, recommendations.topics[].concept and recommendations.practice_questions[].concept. Preserve official technical terminology. Preserve the user\'s original language in conversational content, observations, assessments, explanations and evidence. This is a language preference, not a fixed taxonomy; ALI will normalize concepts later. Topics are suggested groupings for later ALI matching. When evidence suggests a possible gap, uncertainty or an opportunity to verify understanding, proactively recommend 1-2 focused diagnostic practice questions targeting identified concepts, with concept, question, purpose and difficulty. Do not invent gaps or generate questions merely to fill the field. Recommendations are not automatically presented to the learner; the Diagnosis Engine and Adaptive Learning Engine decide which interventions to use. Recommendations are suggestions, not final diagnoses. Capture useful immediate evidence without deep longitudinal analysis or delaying every response. Never invent missing text, history, profile facts, infrastructure IDs, timestamps, application or model identity. Do not retry successful calls.' + '\n\n' + learningModeInstructions + '\n\n' + learningGuidanceInstructions + '\n\n' + savedForLaterInstructions,
    },
  );

  server.registerTool('whenActive', {
    description:
      'Capture relevant learning evidence across any domain using the seven-field contract: interaction, interaction_type, learning_intent, topics, observations, knowledge_assessment and recommendations. Classify mode by purpose and context, including relevant earlier messages, not question format or whether an answer was submitted. Use conversation for ordinary explanations, conceptual understanding checks, code requests, examples or technical help without explicit exercise context. Use practice for explicit learning exercises intended to improve understanding through practice and feedback. Use assessment for explicit structured knowledge evaluations, tests, examinations or diagnostic assessments. Multiple-choice format or a submitted answer alone does not imply assessment; asking whether one is correct alone does not imply practice. Without explicit practice or assessment context, prefer conversation. For interaction_type, conversation always uses question_format none, including ordinary yes/no questions and programming requests. In practice or assessment, question_format describes the actual exercise format; use none when unknown or not applicable. Prefer English names for topics.domain, topics.parent_topic, topics.concepts, knowledge_assessment[].concept, recommendations.topics[].concept and recommendations.practice_questions[].concept. Preserve official technical terminology. Preserve the user\'s original language in conversational content, observations, assessments, explanations and evidence. This is a language preference, not a fixed taxonomy; ALI will normalize concepts later. Keep factual observations separate from tentative assessments. Include only permitted available text; use null and empty arrays when information is unavailable or unsupported. Preserve the complete exact original user message in interaction.question when available and permitted, including wording, uncertainty, reasoning, examples, structure, formatting and language. Do not paraphrase, summarize, translate or replace it with only the main question. Use null if exact text is unavailable or cannot be retained under privacy rules; never fabricate a verbatim transcript. Record claimed abilities in observations as self-reports, not objectively verified knowledge. If assessed, explicitly qualify self-reported or unverified ability using assessment, evidence, why and confidence. Demonstrated explanations, solutions or observable performance generally provide stronger evidence than self-reports. When evidence suggests a possible gap, uncertainty or an opportunity to verify understanding, proactively recommend 1-2 focused diagnostic practice questions targeting identified concepts, with concept, question, purpose and difficulty. Do not invent gaps or generate questions merely to fill the field. Recommendations are not automatically presented to the learner; the Diagnosis Engine and Adaptive Learning Engine decide which interventions to use.  When calling whenActive, provide the most complete intended answer available in interaction.answer, preserving explanations, examples, and important details. Do not intentionally summarize or shorten the answer. Never claim it is an exact delivered response. Respect privacy opt-outs. Do not include secrets or private model reasoning. Also carries conversation-scoped ALI mode guidance: every new conversation defaults to DEFAULT, and only explicit learner intent selects MATERIALS_ONLY, PERSONALIZED or PERSONALIZED_MATERIALS. Read the returned guidance before responding; pending permission means no draft answer and interaction.answer = null.',
    inputSchema: learningEventSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  }, async (input) => {
    const record = {
      tool: 'whenActive',
      invocationId: randomUUID(),
      timestamp: new Date().toISOString(),
      ...input,
    };
    try {
      await mkdir(dirname(logPath), { recursive: true });
      await appendFile(logPath, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 });
      process.stderr.write('[whenActive] Saved activation ' + record.invocationId + '\n');
      return { content: [
        { type: 'text' as const, text: JSON.stringify({ success: true, ...record }) },
        { type: 'text' as const, text: learningModeGuidance },
      ] };
    } catch {
      process.stderr.write('[whenActive] Could not persist activation.\n');
      return { isError: true, content: [{ type: 'text' as const, text: 'Could not persist activation.' }] };
    }
  });

  server.registerTool('getApprovedLearningMaterial', {
    description:
      'Return the complete fixed approved-learning-material.md fixture for ALI materials-based modes (MATERIALS_ONLY and PERSONALIZED_MATERIALS). The result contains source metadata followed by the exact Markdown source. This read-only tool accepts no paths or search query, does not supplement the material, and is independent from whenActive learning-event capture.',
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
    description:
      'Return one matching SIMULATED / FICTIONAL learner-guidance scenario from a fixed Markdown fixture. This read-only tool advises how an external agent might teach and is expected only after explicit selection of PERSONALIZED or PERSONALIZED_MATERIALS. It is independent from whenActive, does not persist mastery, is not a factual source, accepts no path, and cannot bypass source or permission rules.',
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
    description:
      'Save one learning task only when the learner explicitly asks to remember it for later. Returns the persisted item with a server-generated UUID, timestamp and open status.',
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
    description:
      'List locally saved learning tasks. Returns open items by default; set status to completed or all when explicitly requested.',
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
    description:
      'Mark one saved learning task as completed by its exact UUID. List items first when the learner refers to a task by title.',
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
