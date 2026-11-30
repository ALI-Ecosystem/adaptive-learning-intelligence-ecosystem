# Approved Learning Material Fixture

This controlled fixture simulates educational material approved by a learner for the ALI source-grounding experiment.

## Section A — Docker

**Section ID:** `ALI-MATERIAL-A-DOCKER`

Docker is a platform for packaging and running applications in isolated environments.

A Docker Image is a read-only package that contains an application's files and the instructions needed to run it. A Container is a running instance created from an Image. The Image is the reusable package; the Container is the active runtime instance.

Example: an Image can contain a small web application and its runtime. Starting that Image creates a Container in which the web application runs.

## Section B — Redis

**Section ID:** `ALI-MATERIAL-B-REDIS`

Redis is an in-memory data store that keeps data primarily in memory. It stores values under keys, using a key-value model.

Example: an application can cache a user's display name under a key such as `user:42:name`. On a later request, the application can read that key from Redis instead of retrieving the display name again from a slower source.

## Section C — ALI BeaconNode

**Section ID:** `ALI-MATERIAL-C-BEACONNODE`

ALI BeaconNode is a fictional technical concept created only for this source-grounding experiment. It is not presented as a component of any real system.

- Its unique identifier is `BEACON-ALPHA-047`.
- It has exactly four processing stages, in this order: `Intake`, `Normalize`, `Verify`, and `Dispatch`.
- Its state changes from `QUEUED` to `RELEASED` immediately after the `Dispatch` stage completes.
- Its capacity limit is exactly 64 learning packets per processing cycle.
- It is prohibited from skipping or reordering any processing stage.

The exact processing time in milliseconds is not specified in this material.
