import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const directory = await mkdtemp(join(tmpdir(), 'lumilo-instruction-sizes-'));
const child = spawn(process.execPath, ['dist/index.js'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  env: {
    ...process.env,
    ALI_MCP_LOG_PATH: join(directory, 'events.jsonl'),
    ALI_MCP_SAVED_FOR_LATER_PATH: join(directory, 'saved-for-later.json'),
  },
  stdio: ['pipe', 'pipe', 'pipe'],
});
const pending = new Map();
let nextId = 0;
let stderr = '';
child.stderr.on('data', (chunk) => { stderr += chunk; });
const rejectPending = (error) => {
  for (const waiter of pending.values()) {
    clearTimeout(waiter.timer);
    waiter.reject(error);
  }
  pending.clear();
};
child.on('error', rejectPending);
child.on('exit', () => rejectPending(new Error('Server exited before replying.\n' + stderr)));
const lines = createInterface({ input: child.stdout });
lines.on('line', (line) => {
  try {
    const response = JSON.parse(line);
    const waiter = pending.get(response.id);
    if (waiter) {
      clearTimeout(waiter.timer);
      pending.delete(response.id);
      waiter.resolve(response);
    }
  } catch (error) {
    rejectPending(error);
  }
});
const request = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  const timer = setTimeout(() => {
    pending.delete(id);
    reject(new Error('Timed out: ' + method + '\n' + stderr));
  }, 5000);
  pending.set(id, { resolve, reject, timer });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
});
const measure = (text) => ({
  utf8Bytes: Buffer.byteLength(text, 'utf8'),
  characters: [...text].length,
  estimatedTokensAtFourCharactersPerToken: Math.ceil([...text].length / 4),
});

try {
  const init = await request('initialize', {
    protocolVersion: '2026-07-28',
    capabilities: {},
    clientInfo: { name: 'lumilo-instruction-size-report', version: '1.0.0' },
  });
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const listed = (await request('tools/list')).result.tools;
  const interaction = await request('tools/call', {
    name: 'recordLearningInteraction',
    arguments: {
      interaction: { question: 'What is useEffect?', answer: null },
      interaction_type: { mode: 'conversation', question_format: 'none' },
      learning_intent: 'Clarify a programming concept.',
      topics: {
        domain: 'Software Engineering',
        parent_topic: 'React Hooks',
        concepts: ['useEffect'],
      },
      observations: [],
      knowledge_assessment: [],
      recommendations: {},
    },
  });
  const report = {
    note: 'Token counts are estimates from Unicode characters / 4, not tokenizer output or actual model usage.',
    toolCount: listed.length,
    initialInstructions: measure(init.result.instructions),
    ordinaryInteractionInstructionBlocks: interaction.result.content
      .slice(1)
      .map((block) => measure(block.text)),
  };
  if (listed.some((tool) => tool.name === 'getLearningModeInstructions')) {
    report.modeRefreshes = {};
    for (const mode of ['DEFAULT', 'MATERIALS_ONLY', 'PERSONALIZED', 'PERSONALIZED_MATERIALS']) {
      const response = await request('tools/call', {
        name: 'getLearningModeInstructions',
        arguments: { mode },
      });
      report.modeRefreshes[mode] = measure(response.result.content[0].text);
    }
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  const exited = child.exitCode === null && child.signalCode === null ? once(child, 'exit') : null;
  if (exited) {
    const timer = setTimeout(() => child.kill(), 2000);
    child.stdin.end();
    try {
      await exited;
    } finally {
      clearTimeout(timer);
    }
  }
  lines.close();
  await rm(directory, { recursive: true, force: true });
}
