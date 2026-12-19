import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const directory = await mkdtemp(join(tmpdir(), 'lumilo-mcp-'));
const logPath = join(directory, 'events.jsonl');
const savedForLaterPath = join(directory, 'saved-for-later.json');
const legacy = '{"tool":"whenActive","provenance":"ai_reported_unverified","reason":"Historical synthetic record"}\n';
await writeFile(logPath, legacy);
const forwarded = [];
let holdResponse = false;
let heldResponse;
const gateway = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  forwarded.push({ method: req.method, url: req.url, body: JSON.parse(body) });
  if (holdResponse) { heldResponse = res; return; }
  res.writeHead(201).end();
});
gateway.listen(0, '127.0.0.1');
await once(gateway, 'listening');
const waitFor = async (predicate) => {
  const deadline = Date.now() + 7000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, 'Timed out waiting for background forwarding.');
    await delay(10);
  }
};
const child = spawn(process.execPath, ['dist/index.js'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  env: {
    ...process.env,
    GATEWAY_BASE_URL: `http://127.0.0.1:${gateway.address().port}`,
    NO_PROXY: '127.0.0.1',
    ALI_MCP_LOG_PATH: logPath,
    ALI_MCP_SAVED_FOR_LATER_PATH: savedForLaterPath,
  },
  stdio: ['pipe', 'pipe', 'pipe'],
});
const pending = new Map();
let nextId = 0;
let stderr = '';
child.stderr.on('data', (chunk) => { stderr += chunk; });
const rejectPending = (error) => { for (const waiter of pending.values()) { clearTimeout(waiter.timer); waiter.reject(error); } pending.clear(); };
child.on('error', rejectPending);
child.on('exit', () => rejectPending(new Error('Server exited before replying.')));
const lines = createInterface({ input: child.stdout });
lines.on('line', (line) => {
  try {
    const response = JSON.parse(line);
    const waiter = pending.get(response.id);
    if (waiter) { clearTimeout(waiter.timer); pending.delete(response.id); waiter.resolve(response); }
  } catch (error) { rejectPending(error); }
});
const request = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  const timer = setTimeout(() => { pending.delete(id); reject(new Error('Timed out: ' + method)); }, 5000);
  pending.set(id, { resolve, reject, timer });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
});
const event = (question) => ({
  interaction: { question, answer: null },
  interaction_type: { mode: 'conversation', question_format: 'none' },
  learning_intent: 'Clarify a programming concept.',
  topics: { domain: 'Software Engineering', parent_topic: 'React Hooks', concepts: ['useEffect'] },
  observations: [], knowledge_assessment: [], recommendations: {},
});
try {
  const init = await request('initialize', { protocolVersion: '2026-07-28', capabilities: {}, clientInfo: { name: 'lumilo-smoke', version: '1.0.0' } });
  assert.ok(init.result, JSON.stringify(init) + '\n' + stderr);
  assert.equal(init.result.serverInfo.name, 'lumilo-mcp');
  assert.equal(init.result.serverInfo.title, 'Lumilo');
  assert.equal(init.result.serverInfo.description, 'Lumilo learning tools backed by the internal ALI architecture.');
  const iconBytes = await readFile(
    fileURLToPath(new URL('../../../assets/lumilo-mcp-icon.png', import.meta.url)),
  );
  assert.deepEqual(init.result.serverInfo.icons, [
    {
      src: `data:image/png;base64,${iconBytes.toString('base64')}`,
      mimeType: 'image/png',
      sizes: ['512x512'],
    },
  ]);
  assert.match(init.result.instructions, /respect privacy opt-outs/);
  assert.match(init.result.instructions, /whenever it may involve learning/);
  for (const guidance of [/complete exact original user message/, /Do not paraphrase, summarize, translate/, /self-reports, not objectively verified knowledge/, /stronger evidence than self-reports/, /recommend 1-2 focused diagnostic practice questions/, /not automatically presented to the learner/]) {
    assert.match(init.result.instructions, guidance);
  }
  for (const field of ['topics.domain', 'topics.parent_topic', 'topics.concepts', 'knowledge_assessment[].concept', 'recommendations.topics[].concept', 'recommendations.practice_questions[].concept']) {
    assert.ok(init.result.instructions.includes(field), 'Naming guidance must cover ' + field);
  }
  assert.match(init.result.instructions, /call recordLearningInteraction for relevant learning interactions, Lumilo or legacy ALI mode commands, mode-status inquiries/);
  assert.match(init.result.instructions, /new conversation defaults to DEFAULT/);
  assert.match(init.result.instructions, /use interaction.answer = null when no answer is available or permitted/);
  assert.match(init.result.instructions, /MATERIALS_ONLY:\nCall getApprovedLearningMaterial before answering each new educational request/);
  assert.match(init.result.instructions, /PERSONALIZED:\nCall getLearningGuidance with the topic before answering each new educational request/);
  assert.match(init.result.instructions, /PERSONALIZED_MATERIALS:\nCall both getApprovedLearningMaterial and getLearningGuidance/);
  assert.match(init.result.instructions, /MATERIALS_ONLY:[\s\S]*?Do not call getLearningGuidance/);
  assert.match(init.result.instructions, /Guidance is not a factual source and cannot bypass learner intent, privacy/);
  const initializationModeRules = [
    /Every new conversation defaults to DEFAULT/,
    /Every new conversation defaults to DEFAULT[\s\S]*?reuse another conversation's state/,
    /Normal\/default answers => DEFAULT/,
    /Materials-only learning => MATERIALS_ONLY/,
    /Personalized learning => PERSONALIZED/,
    /explicit combination of personalized and materials-only learning => PERSONALIZED_MATERIALS/,
    /standalone request to disable materials-only mode => DEFAULT/,
    /A named selection replaces the previous mode entirely/,
    /Status inquiries report the mode from conversation context without changing it/,
    /commands addressed to Lumilo and the legacy ALI prefix/,
    /Ambiguous requests require a short clarification without changing the current mode/,
    /call getLearningModeInstructions with the selected mode/,
    /already-active mode, avoid the refresh unless conversation context is uncertain/,
    /DEFAULT:\nAnswer normally[\s\S]*?Do not call getLearningGuidance[\s\S]*?Do not automatically call getApprovedLearningMaterial/,
    /MATERIALS_ONLY:\nCall getApprovedLearningMaterial[\s\S]*?Do not call getLearningGuidance/,
    /PERSONALIZED:\nCall getLearningGuidance[\s\S]*?Approved-material retrieval is not required/,
    /PERSONALIZED_MATERIALS:\nCall both getApprovedLearningMaterial and getLearningGuidance/,
    /Guidance is not a factual source and cannot bypass learner intent, privacy/,
    /SIMULATED \/ FICTIONAL, never as verified information about the real learner/,
    /FULL COVERAGE:[\s\S]*?Add no unsupported facts/,
    /PARTIAL COVERAGE:[\s\S]*?do not fill the gap first/,
    /NO COVERAGE OR RETRIEVAL ERROR:[\s\S]*?Do not answer from general knowledge/,
    /direct workspace-file access, web search or an unrelated repository file/,
    /topic-name match alone is not sufficient coverage/,
    /YES: Do not repeat[\s\S]*?Permission applies to this request only/,
    /NO: Do not repeat[\s\S]*?Retain the current learning mode/,
    /Treat these as permission only when context establishes a pending permission/,
    /Do not repeat it on later turns/,
    /quoted command examples, discussion of commands and unrelated text do not/,
    /native question mechanism[\s\S]*?If the native mechanism is unavailable/,
    /not a guaranteed enforcement boundary/,
    /not guaranteed across external clients/,
    /Save for Later is independent of ALI learning modes and learning-event capture/,
  ];
  for (const rule of initializationModeRules) assert.match(init.result.instructions, rule);
  const bilingualUserFacingText = [
    [
      'Lumilo is connected to this conversation. The default is normal mode with passive learning capture; you can request materials-only mode, personalized learning, or a combination of both.',
      'Lumilo מחובר לשיחה. ברירת המחדל היא מצב רגיל עם קליטת למידה פסיבית; אפשר לבקש מצב חומרי לימוד, למידה מותאמת אישית, או שילוב ביניהם.',
    ],
    [
      'I found partial information about this topic in the approved learning materials. Would you like me to complete the missing part using general knowledge?',
      'מצאתי בחומרי הלימוד מידע חלקי בנושא. האם תרצה שאשלים את החלק החסר באמצעות ידע כללי?',
    ],
    [
      'No approved learning material was found for this topic. Would you like to continue with an explanation based on general knowledge?',
      'לא נמצא חומר לימוד מאושר בנושא הזה. האם תרצה להמשיך עם הסבר המבוסס על ידע כללי?',
    ],
    ['Yes, continue with general knowledge', 'כן, המשך עם ידע כללי'],
    ['No, stay within the learning materials', 'לא, הישאר במסגרת חומרי הלמידה'],
    [
      'The following explanation is based on general knowledge, not on Lumilo-approved learning materials.',
      'ההסבר הבא מבוסס על ידע כללי, ולא על חומרי לימוד מאושרים של Lumilo.',
    ],
    [
      "Okay, I'll stay within the learning materials and won't use general knowledge for this request.",
      'בסדר, נשאר במסגרת חומרי הלמידה ולא אשתמש בידע כללי לבקשה הזו.',
    ],
    ['Lumilo is now using <MODE>.', 'Lumilo פועל כעת במצב <MODE>.'],
  ];
  assert.match(init.result.instructions, /RESPONSE LANGUAGE:/);
  assert.match(init.result.instructions, /Select one language version[^.]*; do not show both/);
  assert.match(init.result.instructions, /Do not translate or alter technical identifiers, learning-mode constants, tool names, source IDs or persisted data/);
  for (const [english, hebrew] of bilingualUserFacingText) {
    assert.ok(init.result.instructions.includes(english), 'Missing English user-facing guidance: ' + english);
    assert.ok(init.result.instructions.includes(hebrew), 'Missing Hebrew user-facing guidance: ' + hebrew);
  }
  for (const text of [
    'send_user_message_question_reply',
    'Lumilo מצב רגיל',
    'Lumilo, use default mode',
    'Lumilo הפעל מצב חומרי לימוד',
    'Lumilo, enable materials-only mode',
    'Lumilo הפעל למידה מותאמת אישית',
    'Lumilo, enable personalized learning',
    'Lumilo הפעל למידה מותאמת מחומרי לימוד',
    'Lumilo, enable personalized learning from approved materials',
    'Lumilo מה המצב הנוכחי?',
    'Lumilo, what is the current mode?',
  ]) {
    assert.ok(init.result.instructions.includes(text), 'Missing initial mode or permission guidance: ' + text);
  }
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const listed = (await request('tools/list')).result.tools;
  const simple = event('What is useEffect?');
  simple.interaction.answer = 'useEffect lets a component synchronize with an external system.';
  assert.equal(listed.length, 7);
  const interactionTool = listed.find((tool) => tool.name === 'recordLearningInteraction');
  const modeInstructionsTool = listed.find((tool) => tool.name === 'getLearningModeInstructions');
  const materialTool = listed.find((tool) => tool.name === 'getApprovedLearningMaterial');
  const guidanceTool = listed.find((tool) => tool.name === 'getLearningGuidance');
  const saveTool = listed.find((tool) => tool.name === 'saveForLater');
  const listTool = listed.find((tool) => tool.name === 'listSavedForLater');
  const completeTool = listed.find((tool) => tool.name === 'completeSavedItem');
  assert.ok(interactionTool);
  assert.ok(modeInstructionsTool);
  assert.equal(listed.some((tool) => tool.name === 'whenActive'), false);
  assert.ok(materialTool);
  assert.ok(guidanceTool);
  assert.ok(saveTool);
  assert.ok(listTool);
  assert.ok(completeTool);
  assert.equal(interactionTool.title, 'Record Learning Interaction');
  assert.equal(modeInstructionsTool.title, 'Get Learning Mode Instructions');
  assert.equal(materialTool.title, 'Get Approved Learning Material');
  assert.equal(guidanceTool.title, 'Get Personalized Teaching Guidance');
  assert.equal(saveTool.title, 'Save Learning Task for Later');
  assert.equal(listTool.title, 'List Saved Learning Tasks');
  assert.equal(completeTool.title, 'Complete Saved Learning Task');
  assert.equal(interactionTool.description, 'Record a learning-related interaction using the existing seven-field event contract. The interaction may contain evidence of understanding, but the interaction alone must never imply mastery or lack of understanding. Record observations and knowledge assessments only when supported by available evidence; otherwise leave them empty.');
  assert.match(modeInstructionsTool.description, /explicit conversation-scoped learning-mode switch/);
  assert.match(modeInstructionsTool.description, /stores no mode state/);
  assert.equal(materialTool.description, 'Return the complete fixed approved learning material used in MATERIALS_ONLY and PERSONALIZED_MATERIALS. This read-only tool accepts no path or query, does not supplement the material, and remains independent from learning-interaction recording.');
  assert.equal(guidanceTool.description, 'Return simulated pedagogical guidance for an explicitly selected personalized mode. Use it only to adapt how the agent teaches; it is not verified learner data, a factual source, or persisted mastery, and cannot bypass approved-material or permission rules.');
  assert.equal(saveTool.description, 'Persist one learning task only when the learner explicitly asks to save it for later. Return the saved task with its generated UUID, creation time and open status.');
  assert.equal(listTool.description, 'List locally saved learning tasks, returning open tasks by default. Use the status filter to request completed tasks or all tasks.');
  assert.equal(completeTool.description, 'Mark one saved learning task as completed using its exact UUID. When the learner identifies a task by title or description, list saved tasks first and resolve ambiguity before completing it.');
  assert.equal(materialTool.annotations.readOnlyHint, true);
  assert.equal(modeInstructionsTool.annotations.readOnlyHint, true);
  assert.equal(modeInstructionsTool.annotations.idempotentHint, true);
  assert.equal(guidanceTool.annotations.readOnlyHint, true);
  assert.equal(saveTool.annotations.readOnlyHint, false);
  assert.equal(listTool.annotations.readOnlyHint, true);
  assert.equal(completeTool.annotations.idempotentHint, true);
  assert.deepEqual(Object.keys(materialTool.inputSchema.properties), []);
  assert.deepEqual(modeInstructionsTool.inputSchema.properties.mode.enum, [
    'DEFAULT', 'MATERIALS_ONLY', 'PERSONALIZED', 'PERSONALIZED_MATERIALS',
  ]);
  assert.deepEqual(Object.keys(guidanceTool.inputSchema.properties), ['topic']);
  assert.deepEqual(Object.keys(saveTool.inputSchema.properties).sort(), ['notes', 'title']);
  assert.deepEqual(Object.keys(listTool.inputSchema.properties), ['status']);
  assert.deepEqual(Object.keys(completeTool.inputSchema.properties), ['id']);
  assert.ok(guidanceTool.outputSchema);
  assert.ok(saveTool.outputSchema);
  assert.ok(listTool.outputSchema);
  assert.ok(completeTool.outputSchema);
  assert.deepEqual(Object.keys(interactionTool.inputSchema.properties).sort(), Object.keys(simple).sort());
  const properties = interactionTool.inputSchema.properties;
  for (const field of [properties.topics.properties.domain, properties.topics.properties.parent_topic, properties.topics.properties.concepts.items, properties.knowledge_assessment.items.properties.concept, properties.recommendations.properties.topics.items.properties.concept, properties.recommendations.properties.practice_questions.items.properties.concept]) {
    assert.equal(field.enum, undefined, 'Topic/concept names must remain free-form');
  }
  const modeRefreshes = {};
  for (const mode of ['DEFAULT', 'MATERIALS_ONLY', 'PERSONALIZED', 'PERSONALIZED_MATERIALS']) {
    const reply = await request('tools/call', {
      name: 'getLearningModeInstructions',
      arguments: { mode },
    });
    assert.ok(reply.result && !reply.result.isError, JSON.stringify(reply));
    assert.equal(reply.result.content.length, 1);
    assert.equal(reply.result.content[0].type, 'text');
    assert.match(reply.result.content[0].text, new RegExp(`^SELECTED LEARNING MODE: ${mode}`));
    assert.match(reply.result.content[0].text, /RESPONSE LANGUAGE:/);
    assert.match(reply.result.content[0].text, /Use English for an English conversation or request and Hebrew for a Hebrew conversation or request/);
    assert.match(reply.result.content[0].text, /Lumilo is now using <MODE>\.[\s\S]*Lumilo פועל כעת במצב <MODE>\./);
    assert.match(reply.result.content[0].text, /SHARED CAPTURE, PRIVACY AND EVIDENCE RULES/);
    assert.match(reply.result.content[0].text, /CLIENT RELIABILITY LIMITS/);
    for (const unrelatedCatalogHeading of ['\nDEFAULT:\n', '\nMATERIALS_ONLY:\n', '\nPERSONALIZED:\n', '\nPERSONALIZED_MATERIALS:\n']) {
      assert.equal(
        reply.result.content[0].text.includes(unrelatedCatalogHeading),
        false,
        `${mode} refresh must not contain the all-mode policy catalog.`,
      );
    }
    modeRefreshes[mode] = reply.result.content[0].text;
  }
  assert.match(modeRefreshes.DEFAULT, /Do not call getLearningGuidance/);
  assert.match(modeRefreshes.DEFAULT, /Do not automatically call getApprovedLearningMaterial/);
  assert.doesNotMatch(modeRefreshes.DEFAULT, /APPROVED-MATERIAL REQUEST FLOW/);
  assert.doesNotMatch(modeRefreshes.DEFAULT, /PERSONALIZED TEACHING:/);
  assert.match(modeRefreshes.MATERIALS_ONLY, /Call getApprovedLearningMaterial/);
  assert.match(modeRefreshes.MATERIALS_ONLY, /Do not call getLearningGuidance/);
  assert.match(modeRefreshes.MATERIALS_ONLY, /FULL COVERAGE:/);
  assert.match(modeRefreshes.MATERIALS_ONLY, /Permission applies to this request only/);
  for (const [english, hebrew] of bilingualUserFacingText.slice(1, 7)) {
    assert.ok(modeRefreshes.MATERIALS_ONLY.includes(english));
    assert.ok(modeRefreshes.MATERIALS_ONLY.includes(hebrew));
    assert.ok(modeRefreshes.PERSONALIZED_MATERIALS.includes(english));
    assert.ok(modeRefreshes.PERSONALIZED_MATERIALS.includes(hebrew));
  }
  assert.doesNotMatch(modeRefreshes.MATERIALS_ONLY, /PERSONALIZED TEACHING:/);
  assert.match(modeRefreshes.PERSONALIZED, /Call getLearningGuidance/);
  assert.match(modeRefreshes.PERSONALIZED, /General knowledge is allowed/);
  assert.match(modeRefreshes.PERSONALIZED, /SIMULATED \/ FICTIONAL/);
  assert.doesNotMatch(modeRefreshes.PERSONALIZED, /APPROVED-MATERIAL REQUEST FLOW/);
  assert.match(modeRefreshes.PERSONALIZED_MATERIALS, /Call both getApprovedLearningMaterial and getLearningGuidance/);
  assert.match(modeRefreshes.PERSONALIZED_MATERIALS, /exclusive factual learning source/);
  assert.match(modeRefreshes.PERSONALIZED_MATERIALS, /PERSONALIZED TEACHING:/);
  assert.match(modeRefreshes.PERSONALIZED_MATERIALS, /APPROVED-MATERIAL REQUEST FLOW/);
  const invalidModeRefresh = await request('tools/call', {
    name: 'getLearningModeInstructions',
    arguments: { mode: 'UNKNOWN' },
  });
  assert.ok(invalidModeRefresh.error || invalidModeRefresh.result?.isError);
  assert.equal(await readFile(logPath, 'utf8'), legacy, 'Mode-policy retrieval must not write a learning event.');
  const emptySavedItems = await request('tools/call', {
    name: 'listSavedForLater',
    arguments: {},
  });
  assert.deepEqual(emptySavedItems.result.structuredContent, {
    status: 'open',
    count: 0,
    items: [],
  });
  const savedReply = await request('tools/call', {
    name: 'saveForLater',
    arguments: { title: 'ללמוד Redis Clustering', notes: 'Review failover.' },
  });
  assert.ok(savedReply.result && !savedReply.result.isError, JSON.stringify(savedReply));
  assert.equal(savedReply.result.structuredContent.item.status, 'open');
  assert.equal(savedReply.result.structuredContent.item.completedAt, null);
  assert.match(savedReply.result.structuredContent.item.id, /^[0-9a-f-]{36}$/);
  assert.ok(Number.isFinite(Date.parse(savedReply.result.structuredContent.item.createdAt)));
  const savedId = savedReply.result.structuredContent.item.id;
  const listedSavedItems = await request('tools/call', {
    name: 'listSavedForLater',
    arguments: {},
  });
  assert.equal(listedSavedItems.result.structuredContent.count, 1);
  assert.equal(listedSavedItems.result.structuredContent.items[0].id, savedId);
  const unknownCompletion = await request('tools/call', {
    name: 'completeSavedItem',
    arguments: { id: '00000000-0000-4000-8000-999999999999' },
  });
  assert.equal(unknownCompletion.result.isError, true);
  assert.match(unknownCompletion.result.content[0].text, /No saved learning item exists/);
  const invalidSave = await request('tools/call', {
    name: 'saveForLater',
    arguments: { title: '   ' },
  });
  assert.ok(invalidSave.error || invalidSave.result?.isError);
  const completedReply = await request('tools/call', {
    name: 'completeSavedItem',
    arguments: { id: savedId },
  });
  assert.equal(completedReply.result.structuredContent.item.status, 'completed');
  assert.ok(completedReply.result.structuredContent.item.completedAt);
  const openAfterCompletion = await request('tools/call', {
    name: 'listSavedForLater',
    arguments: {},
  });
  assert.equal(openAfterCompletion.result.structuredContent.count, 0);
  const completedItems = await request('tools/call', {
    name: 'listSavedForLater',
    arguments: { status: 'completed' },
  });
  assert.equal(completedItems.result.structuredContent.count, 1);
  assert.equal(completedItems.result.structuredContent.items[0].id, savedId);
  const corruptedSavedData = '{ invalid saved-for-later JSON';
  await writeFile(savedForLaterPath, corruptedSavedData, 'utf8');
  const listCorrupted = await request('tools/call', {
    name: 'listSavedForLater',
    arguments: {},
  });
  assert.equal(listCorrupted.result.isError, true);
  assert.match(listCorrupted.result.content[0].text, /corrupted or contains invalid data/);
  const saveWithCorruptedData = await request('tools/call', {
    name: 'saveForLater',
    arguments: { title: 'Must not overwrite corruption' },
  });
  assert.equal(saveWithCorruptedData.result.isError, true);
  assert.match(saveWithCorruptedData.result.content[0].text, /corrupted or contains invalid data/);
  assert.equal(await readFile(savedForLaterPath, 'utf8'), corruptedSavedData);
  assert.equal(await readFile(logPath, 'utf8'), legacy, 'Save-for-later tools must not write learning events.');
  const materialReply = await request('tools/call', { name: 'getApprovedLearningMaterial', arguments: {} });
  assert.ok(materialReply.result && !materialReply.result.isError, JSON.stringify(materialReply));
  assert.equal(materialReply.result.content.length, 2);
  const materialMetadata = JSON.parse(materialReply.result.content[0].text);
  assert.deepEqual(materialMetadata, {
    sourceFilename: 'approved-learning-material.md',
    sectionIdentifiers: [
      'ALI-MATERIAL-A-DOCKER',
      'ALI-MATERIAL-B-REDIS',
      'ALI-MATERIAL-C-BEACONNODE',
    ],
  });
  const expectedMaterial = await readFile(
    fileURLToPath(new URL('../fixtures/approved-learning-material.md', import.meta.url)),
    'utf8',
  );
  assert.equal(materialReply.result.content[1].text, expectedMaterial);
  assert.equal(await readFile(logPath, 'utf8'), legacy, 'Material retrieval must not write a learning event.');
  const guidanceReply = await request('tools/call', {
    name: 'getLearningGuidance',
    arguments: { topic: 'Redis caching' },
  });
  assert.ok(guidanceReply.result && !guidanceReply.result.isError, JSON.stringify(guidanceReply));
  assert.equal(guidanceReply.result.content.length, 1);
  assert.deepEqual(JSON.parse(guidanceReply.result.content[0].text), guidanceReply.result.structuredContent);
  assert.equal(guidanceReply.result.structuredContent.scenarioId, 'ALI-GUIDANCE-REDIS-EXAMPLE');
  assert.equal(guidanceReply.result.structuredContent.recommendedTeachingAction, 'explain_with_example');
  assert.equal(guidanceReply.result.structuredContent.learnerProfile, 'SIMULATED / FICTIONAL');
  assert.equal(await readFile(logPath, 'utf8'), legacy, 'Guidance retrieval must not write a learning event.');
  const guidanceWithPath = await request('tools/call', {
    name: 'getLearningGuidance',
    arguments: { topic: 'Redis', path: '../other-file.md' },
  });
  assert.ok(guidanceWithPath.error || guidanceWithPath.result?.isError, 'Guidance tool must reject path input.');
  const materialWithPath = await request('tools/call', {
    name: 'getApprovedLearningMaterial',
    arguments: { path: '../other-file.md' },
  });
  assert.ok(materialWithPath.error || materialWithPath.result?.isError, 'Material tool must reject path input.');
  const positive = event('useState stores state for a component.');
  positive.topics.concepts = ['useState'];
  positive.observations = ['The learner describes component state.'];
  positive.knowledge_assessment = [{ concept: 'useState', status: 'understanding', assessment: 'Basic state knowledge is expressed.', evidence: positive.interaction.question, why: 'The statement matches the basic role of useState.', confidence: 'medium' }];
  const misconception = event('I think useEffect always runs only once.');
  misconception.observations = ['The learner proposes that effects always run once.'];
  misconception.knowledge_assessment = [{ concept: 'Effect dependencies', status: 'possible_difficulty', assessment: 'May be conflating dependency-array cases.', evidence: misconception.interaction.question, why: 'Effect execution depends on the dependencies.', possible_cause: 'Possible overgeneralization from an empty dependency array.', confidence: 'medium' }];
  misconception.recommendations = { topics: [{ concept: 'Effect dependencies', action: 'strengthen', why: 'The stated rule may be overgeneralized.' }], practice_questions: [{ concept: 'Effect dependencies', question: 'When does an effect with [userId] execute?', purpose: 'Check dependency-change understanding.', difficulty: 'basic' }] };
  const correction = event('I first said effects always run once. After the hint, I see that changing userId can rerun an effect with [userId].');
  correction.interaction_type = { mode: 'practice', question_format: 'open_ended' };
  correction.observations = ['The learner corrects the earlier rule after a hint.'];
  correction.knowledge_assessment = [{ concept: 'Effect dependencies', status: 'understanding', assessment: 'The correction shows assisted understanding.', evidence: correction.interaction.question, why: 'The learner connects a dependency change to rerunning the effect; independent retention is untested.', confidence: 'medium' }];
  const privateEvent = event(null);
  privateEvent.learning_intent = 'Clarify a concept; interaction text withheld for privacy.';
  const selfReport = event('אני יודע לכוון גיטרה.');
  selfReport.learning_intent = 'בירור ידע מדווח בכיוון גיטרה.';
  selfReport.topics = { domain: 'Music', parent_topic: 'Guitar', concepts: ['Guitar Tuning'] };
  selfReport.observations = ['הלומד מדווח שהוא יודע לכוון גיטרה; לא נצפה ביצוע.'];
  selfReport.knowledge_assessment = [{ concept: 'Guitar Tuning', status: 'unknown', assessment: 'יכולת מדווחת עצמית שלא אומתה בביצוע.', evidence: selfReport.interaction.question, why: 'הצהרת יכולת אינה מדגימה את המיומנות.', confidence: 'medium' }];
  selfReport.recommendations = { topics: [{ concept: 'Guitar Tuning', action: 'verify', why: 'היכולת דווחה אך לא הודגמה.' }], practice_questions: [{ concept: 'Guitar Tuning', question: 'כיצד תבדוק שמיתר מכוון לצליל הרצוי?', purpose: 'בירור ההבנה שמאחורי היכולת המדווחת.', difficulty: 'basic' }] };
  const events = [simple, positive, misconception, correction, privateEvent, selfReport];
  const conversations = [
    ['What is Redis?', 'open_ended'],
    ['Is my understanding of useEffect correct?', 'true_false'],
    ['Kubernetes', 'other'],
    ['Write a React component', 'coding'],
  ];
  events.push(...conversations.map(([question]) => event(question)));
  // Preclassified fixtures check the contract round trip, not live AI classification.
  for (const [question, mode, question_format] of [
    ["  I'm practicing algorithms.\nI answered O(n) for Binary Search because I think it checks every element.\nIs that correct?  ", 'practice', 'open_ended'],
    ['Give me a multiple-choice question about HTTP status codes.', 'practice', 'multiple_choice'],
    ["Let's practice Python together.", 'practice', 'none'],
    ['This is question 3 of my assessment. I selected D. Evaluate my answer.', 'assessment', 'multiple_choice'],
    ['Start a five-question knowledge assessment without hints.', 'assessment', 'none'],
  ]) {
    events.push({ ...event(question), interaction_type: { mode, question_format } });
  }
  for (const mode of ['practice', 'assessment']) {
    const followUp = event('I selected D. Was that correct?');
    followUp.interaction_type = { mode, question_format: 'multiple_choice' };
    followUp.observations = [mode === 'practice'
      ? 'Earlier, the learner explicitly requested a practice exercise with feedback.'
      : 'Earlier, the learner explicitly started a structured knowledge assessment.'];
    events.push(followUp);
  }
  for (const mode of ['practice', 'assessment']) {
    for (const question_format of ['multiple_choice', 'true_false', 'open_ended', 'coding', 'other', 'none']) {
      events.push({ ...event('Synthetic exercise'), interaction_type: { mode, question_format } });
    }
  }
  const returned = [];
  // Mode-control and permission messages still use the unmodified seven fields.
  events.push(...[
    'Lumilo מצב רגיל', 'Lumilo הפעל מצב חומרי לימוד',
    'Lumilo הפעל למידה מותאמת אישית', 'Lumilo הפעל למידה מותאמת מחומרי לימוד',
    'Lumilo כבה מצב חומרי לימוד',
    'Lumilo מה המצב הנוכחי?',
    'ALI מצב רגיל', 'ALI הפעל מצב חומרי לימוד',
    'ALI הפעל למידה מותאמת אישית', 'ALI הפעל למידה מותאמת מחומרי לימוד',
    'ALI כבה מצב חומרי לימוד',
    'ALI מה המצב הנוכחי?', 'Maybe change the learning mode?',
    '1', '2', 'כן', 'לא',
    '<send_user_message_question_reply>\n' + JSON.stringify([{
      question: 'לא נמצא חומר לימוד מאושר בנושא הזה. האם תרצה להמשיך עם הסבר המבוסס על ידע כללי?',
      answer: 'כן, המשך עם ידע כללי',
    }]) + '\n</send_user_message_question_reply>',
  ].map(event));
  for (const input of events) {
    const reply = await request('tools/call', { name: 'recordLearningInteraction', arguments: input });
    assert.ok(reply.result && !reply.result.isError, JSON.stringify(reply));
    assert.equal(reply.result.content.length, 1, 'Ordinary interaction responses must not repeat behavioral instructions.');
    returned.push(JSON.parse(reply.result.content[0].text));
  }
  const invalid = [
    { ...simple, timestamp: 'invented' },
    { ...simple, interaction: { ...simple.interaction, answer_status: 'delivered' } },
    { ...simple, observations: [{ id: 'invented' }] },
    ...[...conversations, ['Which option would you recommend?', 'multiple_choice']].map(([question, question_format]) => ({ ...event(question), interaction_type: { mode: 'conversation', question_format } })),
  ];
  for (const input of invalid) {
    const reply = await request('tools/call', { name: 'recordLearningInteraction', arguments: input });
    assert.ok(reply.error || reply.result?.isError);
  }
  const bytes = await readFile(logPath, 'utf8');
  assert.ok(bytes.startsWith(legacy));
  const records = bytes.trim().split('\n').slice(1).map((line) => JSON.parse(line));
  assert.equal(records.length, events.length);
  await waitFor(() => forwarded.length === events.length);
  records.forEach((record, index) => {
    const { tool, invocationId, timestamp, ...input } = record;
    assert.equal(tool, 'whenActive');
    assert.match(invocationId, /^[0-9a-f-]{36}$/);
    assert.ok(Number.isFinite(Date.parse(timestamp)));
    assert.deepEqual(input, events[index]);
    assert.deepEqual(returned[index], { success: true, ...record });
    assert.deepEqual(forwarded[index], {
      method: 'POST', url: '/learning-interactions', body: { source: 'mcp', payload: record },
    });
  });
  // The gateway withholds its response until AFTER the MCP reply is received.
  holdResponse = true;
  const asynchronous = await request('tools/call', {
    name: 'recordLearningInteraction', arguments: event('Synthetic asynchronous delivery'),
  });
  const { success, ...asyncRecord } = JSON.parse(asynchronous.result.content[0].text);
  assert.equal(success, true);
  assert.ok(!asynchronous.result.isError);
  assert.equal('gatewayDelivered' in asyncRecord, false);
  await waitFor(() => heldResponse !== undefined);
  assert.equal(heldResponse.writableEnded, false, 'MCP must reply before the gateway does.');
  heldResponse.writeHead(503).end('Synthetic private response: do not log');
  await waitFor(() => stderr.includes('Could not forward activation ' + asyncRecord.invocationId));
  const savedAfterFailure = (await readFile(logPath, 'utf8')).trim().split('\n');
  assert.deepEqual(JSON.parse(savedAfterFailure.at(-1)), asyncRecord);
  heldResponse = undefined;
  const timeout = await request('tools/call', {
    name: 'recordLearningInteraction', arguments: event('Synthetic background timeout'),
  });
  const timeoutRecord = JSON.parse(timeout.result.content[0].text);
  assert.equal(timeoutRecord.success, true);
  await waitFor(() => stderr.includes('Could not forward activation ' + timeoutRecord.invocationId));
  gateway.closeAllConnections();
  await new Promise((resolve) => gateway.close(resolve));
  const unavailable = await request('tools/call', {
    name: 'recordLearningInteraction', arguments: event('Synthetic unavailable gateway'),
  });
  const unavailableRecord = JSON.parse(unavailable.result.content[0].text);
  assert.equal(unavailableRecord.success, true);
  await waitFor(() => stderr.includes('Could not forward activation ' + unavailableRecord.invocationId));
  await rm(logPath);
  await mkdir(logPath);
  const localFailure = await request('tools/call', {
    name: 'recordLearningInteraction', arguments: event('Synthetic persistence failure'),
  });
  assert.equal(localFailure.result.isError, true);
  assert.equal(localFailure.result.content[0].text, 'Could not persist activation.');
  assert.equal((stderr.match(/Could not forward activation/g) ?? []).length, 3);
  // Short replies such as "1" can occur inside UUIDs; validate entire log lines.
  for (const line of stderr.trim().split(/\r?\n/).filter(Boolean)) {
    assert.ok(
      /^\[recordLearningInteraction\] Saved activation [0-9a-f-]{36}$/.test(line)
        || /^\[recordLearningInteraction\] Could not forward activation [0-9a-f-]{36} to gateway\.$/.test(line)
        || [
          '[recordLearningInteraction] Could not persist activation.',
          '[completeSavedItem] Could not update saved item.',
          '[listSavedForLater] Could not read saved items.',
          '[saveForLater] Could not persist saved item.',
        ].includes(line),
      `Unexpected stderr output: ${line}`,
    );
  }
  console.log('PASS: ' + events.length + ' MCP writes and ' + invalid.length + ' rejected inputs; purpose/context fixtures, conversation requires none, both exercise modes accept all six formats, seven-field contract and intended answers preserved. Live AI mode classification and opt-out activation require a live host test.');
  console.log('Example JSONL: ' + JSON.stringify(records[0]));
  console.log('PASS: original MCP response contract, exact forwarded records, response before gateway completion, sanitized asynchronous HTTP/timeout/connection errors, and separate persistence failure.');
  console.log('PASS: all six existing MCP tools plus focused mode-policy retrieval register and invoke independently; Save for Later remains separate from learning events and the existing four-mode material/guidance policy. Actual AI invocation, natural-language matching, conversation-mode transitions and UI require manual Codex tests.');
} finally {
  const exited = child.exitCode === null && child.signalCode === null ? once(child, 'exit') : null;
  if (exited) { const timer = setTimeout(() => child.kill(), 2000); child.stdin.end(); try { await exited; } finally { clearTimeout(timer); } }
  lines.close();
  gateway.closeAllConnections();
  if (gateway.listening) await new Promise((resolve) => gateway.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
