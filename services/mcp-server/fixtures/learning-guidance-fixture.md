# Simulated Learning Guidance Fixture

> **SIMULATED / FICTIONAL:** Every learner observation and recommendation in this document is invented solely for a controlled ALI MCP teaching-guidance experiment. This is not a real learner profile or diagnosis.

## Scenario A - Docker: No Intervention

**Scenario ID:** `ALI-GUIDANCE-DOCKER-NONE`
**Matched topic:** Docker
**Topic aliases:** `docker`
**Relevant learner evidence:** `false`
**Evidence:** `none`
**Assessment:** The simulated profile does not support an inference of either understanding or difficulty.
**Recommended teaching action:** `none`
**Reason:** Answer normally according to the current learning mode without inventing a difficulty or adding an unnecessary practice question.
**Suggested question:** `none`
**Approved material section:** `none`
**Learner profile:** `SIMULATED / FICTIONAL`

## Scenario B - Redis: Explain With an Example

**Scenario ID:** `ALI-GUIDANCE-REDIS-EXAMPLE`
**Matched topic:** Redis
**Topic aliases:** `redis`, `redis cache`, `redis caching`
**Relevant learner evidence:** `true`
**Evidence:** In one simulated previous answer, the learner said: "With Redis, the application still needs to fetch the original data every time."
**Assessment:** This one simulated answer suggests a possible misunderstanding of caching; it does not establish a confirmed or permanent knowledge gap.
**Recommended teaching action:** `explain_with_example`
**Reason:** Use an accessible key-value caching example and clarify that cached data can be read without fetching it again from the original source on every request.
**Suggested question:** `none`
**Approved material section:** `ALI-MATERIAL-B-REDIS`
**Learner profile:** `SIMULATED / FICTIONAL`

## Scenario C - ALI BeaconNode: Check Understanding

**Scenario ID:** `ALI-GUIDANCE-BEACON-CHECK`
**Matched topic:** ALI BeaconNode
**Topic aliases:** `ali beaconnode`, `beaconnode`
**Relevant learner evidence:** `true`
**Evidence:** In one simulated previous answer, the learner reversed the final two BeaconNode processing stages.
**Assessment:** The single simulated mistake suggests uncertainty about stage order, not a confirmed or permanent knowledge gap.
**Recommended teaching action:** `check_understanding`
**Reason:** Optionally check the stage order without revealing the answer first; if the learner explicitly requests an explanation, prioritize that request.
**Suggested question:** Which processing stage comes immediately before Dispatch?
**Approved material section:** `ALI-MATERIAL-C-BEACONNODE`
**Learner profile:** `SIMULATED / FICTIONAL`

**Internal simulated mistake detail:** The learner placed `Dispatch` before `Verify`.
**Expected answer for later checking - do not expose in ordinary teaching guidance:** `Verify`

## Unknown Topics

**Scenario ID:** `ALI-GUIDANCE-UNKNOWN-NONE`
**Matched topic:** `none`
**Relevant learner evidence:** `false`
**Evidence:** `none`
**Assessment:** No relevant learner evidence is available for this topic.
**Recommended teaching action:** `none`
**Reason:** Answer according to the current learning mode without inventing learner history or difficulty.
**Suggested question:** `none`
**Approved material section:** `none`
**Learner profile:** `SIMULATED / FICTIONAL`
