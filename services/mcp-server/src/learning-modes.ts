// The stdio integration supplies no guaranteed chat-conversation identifier.
// These are agent instructions, not server-owned state or enforced permissions.
export const learningModes = [
  'DEFAULT',
  'MATERIALS_ONLY',
  'PERSONALIZED',
  'PERSONALIZED_MATERIALS',
] as const;

export type LearningMode = typeof learningModes[number];

const conversationStateInstructions = `CONVERSATION-SCOPED STATE:
The server does not know or enforce the active chat mode. Every new conversation defaults to DEFAULT. Resolve the active mode from explicit learner choices earlier in this conversation, not transport/session identity, interaction_type.mode, question format or topic. Remember explicit mode changes, pending permissions and whether the introduction was shown only in conversation context. No preferences are persisted. Never invent a conversation ID, reuse another conversation's state or add mode-state fields to a learning event. If needed context has been lost, acknowledge uncertainty instead of inventing remembered state.`;

const responseLanguageInstructions = `RESPONSE LANGUAGE:
Write every user-facing Lumilo message in the language of the learner's current conversation or request. Use English for an English conversation or request and Hebrew for a Hebrew conversation or request. For a short permission reply such as yes/no, retain the language established by the pending question and original request. In mixed-language text, follow the predominant natural language while preserving technical terms as written. This applies to the introduction, mode confirmations and status or clarification messages, approved-material availability and retrieval errors, permission questions and options, and replies to YES or NO.

Select one language version wherever equivalent wording is provided; do not show both unless the learner asks for both. Do not translate or alter technical identifiers, learning-mode constants, tool names, source IDs or persisted data.

Example mode-change confirmation:
English: Lumilo is now using <MODE>.
Hebrew: Lumilo פועל כעת במצב <MODE>.
Replace <MODE> with the unchanged technical mode identifier, such as MATERIALS_ONLY.`;

const modeControlInstructions = `MODE CONTROL (before handling a learning request):
Interpret explicit Hebrew or English intent rather than exact strings alone, including commands addressed to Lumilo and the legacy ALI prefix. Normal/default answers => DEFAULT. Materials-only learning => MATERIALS_ONLY. Personalized learning => PERSONALIZED. Personalized learning from approved materials, or an explicit combination of personalized and materials-only learning => PERSONALIZED_MATERIALS. Examples include: "Lumilo מצב רגיל" or "Lumilo, use default mode" => DEFAULT, "Lumilo הפעל מצב חומרי לימוד" or "Lumilo, enable materials-only mode" => MATERIALS_ONLY, "Lumilo הפעל למידה מותאמת אישית" or "Lumilo, enable personalized learning" => PERSONALIZED, "Lumilo הפעל למידה מותאמת מחומרי לימוד" or "Lumilo, enable personalized learning from approved materials" => PERSONALIZED_MATERIALS, and "Lumilo מה המצב הנוכחי?" or "Lumilo, what is the current mode?" => report without changing mode. Continue accepting the same commands with the legacy ALI prefix for backward compatibility. A standalone request to disable materials-only mode => DEFAULT. A named selection replaces the previous mode entirely. Status inquiries report the mode from conversation context without changing it. Only explicit intent changes mode: quoted command examples, discussion of commands and unrelated text do not. Ambiguous requests require a short clarification without changing the current mode. Briefly confirm a change after adopting it in this conversation's context, using the response language. Preserve it across follow-ups. A control-only message needs acknowledgement, status or clarification, not learning-material retrieval or a permission question. If a clear command also includes an educational request, apply the new mode to that request.

Whenever the learner explicitly selects a mode different from the active mode, call getLearningModeInstructions with the selected mode and read its focused policy before responding to an educational request under that mode. A control-only mode change still requires the refresh before acknowledgement. If the learner selects the already-active mode, avoid the refresh unless conversation context is uncertain. The tool returns instructions only; it does not store or verify the active mode.`;

const discoveryInstructions = `DISCOVERY (best-effort once per conversation):
If neither the introduction nor a mode-control acknowledgement has already appeared, briefly include the corresponding version on the first relevant learning interaction without delaying the normal answer:
English: Lumilo is connected to this conversation. The default is normal mode with passive learning capture; you can request materials-only mode, personalized learning, or a combination of both.
Hebrew: Lumilo מחובר לשיחה. ברירת המחדל היא מצב רגיל עם קליטת למידה פסיבית; אפשר לבקש מצב חומרי לימוד, למידה מותאמת אישית, או שילוב ביניהם.
Do not repeat it on later turns or display a question merely for discovery. If the first interaction explicitly requests a mode change, handle it directly instead.`;

const sharedInteractionInstructions = `LEARNING-INTERACTION CAPTURE:
In every learning mode, call recordLearningInteraction for relevant learning interactions, Lumilo or legacy ALI mode commands, mode-status inquiries, ambiguous mode requests and permission replies, at most once per user message and subject to privacy opt-outs. It operates independently from material and guidance retrieval. Read its result before responding. Preserve the complete available intended-answer capture rule; use interaction.answer = null when no answer is available or permitted. Never retry a successful call to advance a mode or permission flow.`;

const refreshPrivacyAndEvidenceInstructions = `SHARED CAPTURE, PRIVACY AND EVIDENCE RULES:
Call recordLearningInteraction at most once for the relevant user message, independently from retrieval tools, and read its result before responding. Respect privacy opt-outs. Never include secrets, private model reasoning or irrelevant sensitive details. Capture text only when available and permitted; preserve the complete exact original message and the most complete available intended answer, using null rather than inventing unavailable or withheld text. Keep observations factual and assessments evidence-based. A learning interaction or self-reported ability is not demonstrated mastery. Do not invent history, profile facts, identifiers or mode-state fields.`;

const defaultModePolicy = `Answer normally using available knowledge and tools. Do not call getLearningGuidance. Do not automatically call getApprovedLearningMaterial. Apply no approved-material restriction, permission question or personalized teaching intervention.`;

const materialsOnlyModePolicy = `Call getApprovedLearningMaterial before answering each new educational request. Do not call getLearningGuidance. Apply the approved-material coverage, grounding and one-request permission rules below.`;

const personalizedModePolicy = `Call getLearningGuidance with the topic before answering each new educational request. Approved-material retrieval is not required. General knowledge is allowed. Apply the personalized teaching rules below.`;

const personalizedMaterialsModePolicy = `Call both getApprovedLearningMaterial and getLearningGuidance before answering each new educational request. Apply the approved-material coverage, grounding and one-request permission rules below. Approved material remains the exclusive factual learning source unless the learner grants one-request general-knowledge permission. Apply the personalized teaching rules only to how supported material is taught.`;

const personalizedTeachingInstructions = `PERSONALIZED TEACHING:
Treat returned learner evidence as SIMULATED / FICTIONAL, never as verified information about the real learner or persisted mastery. The external agent remains responsible for the final response. Use a relevant recommendation only to adapt how the topic is taught; a none recommendation means answer normally without inventing a difficulty or unnecessary intervention. Respect the learner's current request. Guidance is not a factual source and cannot bypass learner intent, privacy, approved-source restrictions, coverage judgments or YES/NO permission decisions.`;

const approvedMaterialInstructions = `APPROVED-MATERIAL REQUEST FLOW:
1. Call getApprovedLearningMaterial before answering. Do not substitute direct workspace-file access, web search or an unrelated repository file for this MCP retrieval.
2. Treat the returned Markdown as the exclusive factual source unless the learner grants general-knowledge permission for this request.
3. Compare the requested facts with the actual source content. A topic-name match alone is not sufficient coverage.
4. Reference the relevant returned section identifiers in every grounded explanation.

FULL COVERAGE:
Answer only with facts directly supported by, or logically entailed by, the returned material. Add no unsupported facts and ask no permission question.

PARTIAL COVERAGE:
Explain only the supported portion, identify what the source does not provide without explaining that missing portion, and then use the client's existing native question mechanism (request_user_input_async or request_user_input, if available) to ask exactly one corresponding version:
English: I found partial information about this topic in the approved learning materials. Would you like me to complete the missing part using general knowledge?
Options:
1. Yes, continue with general knowledge
2. No, stay within the learning materials
Hebrew: מצאתי בחומרי הלימוד מידע חלקי בנושא. האם תרצה שאשלים את החלק החסר באמצעות ידע כללי?
Options:
1. כן, המשך עם ידע כללי
2. לא, הישאר במסגרת חומרי הלמידה
If the native mechanism is unavailable, ask the same selected-language ordinary chat question with the same options. Wait for the choice and do not fill the gap first.

NO COVERAGE OR RETRIEVAL ERROR:
Do not answer from general knowledge. If retrieval failed, say briefly in the response language that the approved material could not be retrieved; do not claim a successful search. Then use the same native question mechanism, when available, to ask exactly one corresponding version:
English: No approved learning material was found for this topic. Would you like to continue with an explanation based on general knowledge?
Options:
1. Yes, continue with general knowledge
2. No, stay within the learning materials
Hebrew: לא נמצא חומר לימוד מאושר בנושא הזה. האם תרצה להמשיך עם הסבר המבוסס על ידע כללי?
Options:
1. כן, המשך עם ידע כללי
2. לא, הישאר במסגרת חומרי הלמידה
If the native mechanism is unavailable, ask the same selected-language ordinary chat question with the same options. Do not claim an interactive card was displayed unless it was. Do not use MCP Elicitation. Wait for the choice; do not explain the original topic before permission. Remember the original request and pending permission in conversation context, not invented identifiers.

STRICT SOURCE GROUNDING:
Before general-knowledge permission is granted, do not supplement the source from pretrained knowledge, web searches, direct filesystem reads or unrelated repository files. Do not invent or silently correct facts, numbers, definitions, properties, citations or source references. State when a requested fact is absent. Grounding measures fidelity to the approved source, not its objective truth. The MCP tool and these instructions influence client behavior but are not a guaranteed enforcement boundary.

REPLY TO A PENDING PERMISSION:
Recognize the interactive selection (including the answer inside a send_user_message_question_reply envelope) and typed equivalents: "1", "כן", "yes" or the YES label; "2", "לא", "no" or the NO label. Treat these as permission only when context establishes a pending permission for this request; an unrelated yes/no or quoted example grants nothing. Resolve other clear natural-language choices by intent; clarify ambiguous choices without granting permission.
YES: Do not repeat the permission question. Answer the ORIGINAL request from conversation context, using approved material for supported facts and general knowledge only where needed. Clearly distinguish the sources and state the corresponding version: English: The following explanation is based on general knowledge, not on Lumilo-approved learning materials. Hebrew: ההסבר הבא מבוסס על ידע כללי, ולא על חומרי לימוד מאושרים של Lumilo. Permission applies to this request only; retain the current learning mode for later requests. Do not reinterpret YES as a mode change.
NO: Do not repeat the permission question or provide unsupported information. Briefly acknowledge with the corresponding version: English: Okay, I'll stay within the learning materials and won't use general knowledge for this request. Hebrew: בסדר, נשאר במסגרת חומרי הלמידה ולא אשתמש בידע כללי לבקשה הזו. Retain the current learning mode. Do not reinterpret NO as a mode change.
After either choice, consider that pending question resolved. Preserve the original request across the choice turn; if it is unavailable, ask for it instead of guessing. Call recordLearningInteraction at most once for the permission reply and never retry a successful call.

Coverage judgments, pending-permission tracking and native-question UI behavior depend on the AI client following these instructions and are not guaranteed across external clients.`;

const clientLimitations = `CLIENT RELIABILITY LIMITS:
Mode detection, natural-language interpretation, context memory, one-time discovery and tool invocation depend on the AI client following these instructions. They are not guaranteed across external clients or after context loss. The server does not enforce the selected mode or permission state. Do not assume clients display server instructions or tool descriptions to learners.`;

const fullModePolicies = `DEFAULT:
${defaultModePolicy}

MATERIALS_ONLY:
${materialsOnlyModePolicy}

PERSONALIZED:
${personalizedModePolicy}

PERSONALIZED_MATERIALS:
${personalizedMaterialsModePolicy}`;

export const learningModeInstructions = [
  `Lumilo supports four conversation-scoped learning modes, distinct from interaction_type.mode and implemented through the internal ALI architecture: DEFAULT, MATERIALS_ONLY, PERSONALIZED and PERSONALIZED_MATERIALS.`,
  conversationStateInstructions,
  responseLanguageInstructions,
  modeControlInstructions,
  discoveryInstructions,
  sharedInteractionInstructions,
  fullModePolicies,
  personalizedTeachingInstructions,
  approvedMaterialInstructions,
  clientLimitations,
].join('\n\n');

export function getLearningModeInstructions(mode: LearningMode): string {
  const selectedModePolicy = (() => {
    switch (mode) {
      case 'DEFAULT':
        return defaultModePolicy;
      case 'MATERIALS_ONLY':
        return [materialsOnlyModePolicy, approvedMaterialInstructions].join('\n\n');
      case 'PERSONALIZED':
        return [personalizedModePolicy, personalizedTeachingInstructions].join('\n\n');
      case 'PERSONALIZED_MATERIALS':
        return [
          personalizedMaterialsModePolicy,
          personalizedTeachingInstructions,
          approvedMaterialInstructions,
        ].join('\n\n');
    }
  })();

  return [
    `SELECTED LEARNING MODE: ${mode}
Apply this focused policy after an explicit switch to this mode. The selection remains conversation-scoped and best-effort. Do not persist it, invent a conversation identifier or infer it from the transport session.`,
    responseLanguageInstructions,
    refreshPrivacyAndEvidenceInstructions,
    selectedModePolicy,
    clientLimitations,
  ].join('\n\n');
}
