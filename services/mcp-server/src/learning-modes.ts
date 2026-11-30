// The stdio integration supplies no guaranteed chat-conversation identifier.
// These are agent instructions, not server-owned state or enforced permissions.
export const learningModeInstructions = `Lumilo supports four conversation-scoped learning modes, distinct from interaction_type.mode and implemented through the internal ALI architecture. Every new conversation defaults to DEFAULT. Use conversation context to remember explicit mode changes, pending permissions and whether the introduction was shown; this is best-effort, not server-enforced or durable state. Never invent a conversation ID, persist a preference or reuse another conversation's state.
Call recordLearningInteraction for relevant learning interactions, Lumilo or legacy ALI mode commands, mode-status inquiries, ambiguous mode requests and permission replies, at most once per user message and subject to privacy opt-outs. It operates independently in every learning mode; use interaction.answer = null when no answer is available or permitted. DEFAULT uses general knowledge without automatic material retrieval or personalized guidance. MATERIALS_ONLY requires getApprovedLearningMaterial for each new educational request and never calls getLearningGuidance. PERSONALIZED requires getLearningGuidance for each new educational request and does not require approved material. PERSONALIZED_MATERIALS requires both retrieval tools; approved material remains the exclusive factual source unless one-request permission is granted, while guidance may adapt only how the material is taught.
Interpret explicit mode selection and status requests in Hebrew or English by intent, not exact phrase. Examples include: "Lumilo מצב רגיל" => DEFAULT, "Lumilo הפעל מצב חומרי לימוד" => MATERIALS_ONLY, "Lumilo הפעל למידה מותאמת אישית" => PERSONALIZED, "Lumilo הפעל למידה מותאמת מחומרי לימוד" => PERSONALIZED_MATERIALS, and "Lumilo מה המצב הנוכחי?" => report without changing mode. Continue accepting the same commands with the legacy ALI prefix for backward compatibility. A named selection replaces the previous mode. A standalone request to disable materials-only mode returns to DEFAULT for backward compatibility. Quoted or discussed commands do not activate modes; clarify ambiguous intent without changing mode and briefly confirm actual changes.
Introduce Lumilo once on the first relevant learning interaction with a short mention of normal, materials-only, personalized and combined learning. Do not ask a discovery question, delay the answer or repeat the introduction. If the first interaction is a mode command, acknowledge it instead. Do not assume clients display these instructions or tool descriptions to learners.`;

export const learningModeGuidance = `Lumilo conversation learning modes — conditional client guidance
state_tracking: conversation_context_best_effort
default_mode: DEFAULT
The server does not know or enforce the active chat mode. Resolve it from explicit learner choices earlier in this conversation, not transport/session identity, interaction_type.mode, question format or topic. No preferences are persisted. A new conversation starts in DEFAULT and must not inherit another conversation's mode. If needed context has been lost, acknowledge uncertainty instead of inventing remembered state.

MODE CONTROL (before handling a learning request):
Interpret explicit Hebrew or English intent rather than exact strings alone, including commands addressed to Lumilo and the legacy ALI prefix. Normal/default answers => DEFAULT. Materials-only learning => MATERIALS_ONLY. Personalized learning => PERSONALIZED. Personalized learning from approved materials, or an explicit combination of personalized and materials-only learning => PERSONALIZED_MATERIALS. A standalone request to disable materials-only mode => DEFAULT for backward compatibility. A named selection replaces the previous mode entirely. Status inquiries report the mode from conversation context without changing it. Only explicit intent changes mode: quoted command examples, discussion of commands and unrelated text do not. Ambiguous requests require a short clarification without changing the current mode. Briefly confirm a change after adopting it in this conversation's context. Preserve it across follow-ups. A control-only message needs acknowledgement, status or clarification, not retrieval or a permission question. If a clear command also includes an educational request, apply the new mode to that request.

DISCOVERY (best-effort once per conversation):
If neither the introduction nor a mode-control acknowledgement has already appeared, briefly include this on the first relevant learning interaction without delaying the normal answer:
Lumilo מחובר לשיחה. ברירת המחדל היא מצב רגיל עם קליטת למידה פסיבית; אפשר לבקש מצב חומרי לימוד, למידה מותאמת אישית, או שילוב ביניהם.
Do not repeat it on later turns or display a question merely for discovery. If the first interaction explicitly requests a mode change, handle it directly instead.

TOOL POLICY FOR A NEW EDUCATIONAL REQUEST:
In every mode, call recordLearningInteraction at most once for the relevant user message, independently of the retrieval tools. Read its result before responding. Preserve the complete available intended-answer capture rule; use interaction.answer = null when no answer is available or permitted.

DEFAULT:
Answer normally using available knowledge and tools. Do not call getLearningGuidance. Do not automatically call getApprovedLearningMaterial. Apply no material restrictions, permission questions or special teaching intervention.

MATERIALS_ONLY:
Call getApprovedLearningMaterial before answering. Do not call getLearningGuidance. Apply the material coverage and permission policy below.

PERSONALIZED:
Call getLearningGuidance with the topic before answering. Approved-material retrieval is not required. Treat the returned learner evidence as SIMULATED / FICTIONAL, never as verified information about the real learner. Use a relevant recommendation only to adapt teaching; a none recommendation means answer normally without inventing difficulty or intervention. Respect the learner's current request and do not let guidance override it.

PERSONALIZED_MATERIALS:
Call both getApprovedLearningMaterial and getLearningGuidance before answering. Apply the material coverage and permission policy below. Approved material is the exclusive factual learning source unless the learner grants one-request permission for missing information. Guidance may adapt only HOW supported material is explained; it is not a factual source and cannot bypass source restrictions, privacy, coverage judgments or permission decisions. Treat all returned learner evidence as SIMULATED / FICTIONAL, not verified real-learner information. A none recommendation means no special intervention.

MATERIALS-BASED MODES — NEW LEARNING REQUEST:
1. Call getApprovedLearningMaterial before answering. Do not substitute direct workspace-file access, web search or an unrelated repository file for this MCP retrieval.
2. Treat the returned Markdown as the exclusive factual source unless the learner grants general-knowledge permission for this request.
3. Compare the requested facts with the actual source content. A topic-name match alone is not sufficient coverage.
4. Reference the relevant returned section identifiers in every grounded explanation.
5. In MATERIALS_ONLY, never call getLearningGuidance. In PERSONALIZED_MATERIALS, follow the personalized guidance rules above without relaxing source restrictions.

FULL COVERAGE:
Answer only with facts directly supported by, or logically entailed by, the returned material. Add no unsupported facts and ask no permission question.

PARTIAL COVERAGE:
Explain only the supported portion, identify what the source does not provide without explaining that missing portion, and then use the client's existing native question mechanism (request_user_input_async or request_user_input, if available) to ask exactly:
מצאתי בחומרי הלימוד מידע חלקי בנושא. האם תרצה שאשלים את החלק החסר באמצעות ידע כללי?
Options:
1. כן, המשך עם ידע כללי
2. לא, הישאר במסגרת חומרי הלמידה
If the native mechanism is unavailable, ask the same ordinary chat question with the same options. Wait for the choice and do not fill the gap first.

NO COVERAGE OR RETRIEVAL ERROR:
Do not answer from general knowledge. If retrieval failed, say briefly that the approved material could not be retrieved; do not claim a successful search. Then use the same native question mechanism, when available, to ask exactly:
לא נמצא חומר לימוד מאושר בנושא הזה. האם תרצה להמשיך עם הסבר המבוסס על ידע כללי?
Options:
1. כן, המשך עם ידע כללי
2. לא, הישאר במסגרת חומרי הלמידה
If the native mechanism is unavailable, ask the same ordinary chat question with the same options. Do not claim an interactive card was displayed unless it was. Do not use MCP Elicitation. Wait for the choice; do not explain the original topic before permission. Remember the original request and pending permission in conversation context, not invented identifiers.

STRICT SOURCE GROUNDING:
Before general-knowledge permission is granted, do not supplement the source from pretrained knowledge, web searches, direct filesystem reads or unrelated repository files. Do not invent or silently correct facts, numbers, definitions, properties, citations or source references. State when a requested fact is absent. Grounding measures fidelity to the approved source, not its objective truth. The MCP tool and these instructions influence client behavior but are not a guaranteed enforcement boundary.

MATERIALS-BASED MODES — REPLY TO A PENDING PERMISSION:
Recognize the interactive selection (including the answer inside a send_user_message_question_reply envelope) and typed equivalents: "1", "כן", "yes" or the YES label; "2", "לא", "no" or the NO label. Treat these as permission only when context establishes a pending permission for this request; an unrelated yes/no or quoted example grants nothing. Resolve other clear natural-language choices by intent; clarify ambiguous choices without granting permission.
YES: Do not repeat the permission question. Answer the ORIGINAL request from conversation context, using approved material for supported facts and general knowledge only where needed. Clearly distinguish the sources and state: ההסבר הבא מבוסס על ידע כללי, ולא על חומרי לימוד מאושרים של Lumilo. Permission applies to this request only; retain the current MATERIALS_ONLY or PERSONALIZED_MATERIALS mode for later requests. Do not reinterpret YES as a mode change.
NO: Do not repeat the permission question or provide unsupported information. Briefly acknowledge: בסדר, נשאר במסגרת חומרי הלמידה ולא אשתמש בידע כללי לבקשה הזו. Retain the current MATERIALS_ONLY or PERSONALIZED_MATERIALS mode. Do not reinterpret NO as a mode change.
After either choice, consider that pending question resolved. Preserve the original request across the choice turn; if it is unavailable, ask for it instead of guessing. Call recordLearningInteraction at most once per user message, including replies, and never retry a successful call to advance this flow.

All mode decisions, coverage judgments, natural-language interpretation, one-time discovery and UI behavior depend on the AI/client following this guidance. They are not guaranteed across external clients. Preserve privacy and the existing seven-field learning-evidence contract; do not put mode-state fields or invented IDs into the learning event.`;
