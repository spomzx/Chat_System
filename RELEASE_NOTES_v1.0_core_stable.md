# RELEASE NOTES

## Version

- Release Name: v1.0-core-stable
- Release Branch: release/v1.0-core-stable
- Stability Label: Core Architecture Stable Version

## Summary

This release locks the core architecture baseline for subsequent feature development. It establishes the stable message-processing foundation around unified flow orchestration, translation middleware, queue-backed async execution, and explicit message lifecycle state transitions.

## Included Core Architecture

### Unified Message Model

- Unified inbound and outbound message contracts are now the single processing boundary for channel traffic.
- Message persistence, translation metadata, channel metadata, and status history are stored through one canonical message flow.
- The message model supports both synchronous fallback execution and asynchronous queue execution without changing external business contracts.

### Conversation Resolver

- Conversation resolution is centralized before message append and downstream processing.
- Inbound traffic resolves to an existing conversation or creates a new one through a single orchestration path.
- Resolution outcome is preserved with strategy metadata for observability and later debugging.

### Translation Middleware

- Translation is formalized as a middleware stage inside the unified message flow.
- Inbound and outbound translation paths are separated by purpose while sharing the same orchestration boundary.
- The architecture preserves synchronous fallback mode when queue execution is disabled or unavailable.

### Redis + BullMQ Queue

- Redis-backed BullMQ infrastructure is integrated as the async execution foundation.
- Queue names, retry settings, concurrency, and job types are centralized under infra mq constants and services.
- Feature flags control whether translation and send pipelines run in synchronous fallback mode or real async queue mode.

### Translation Worker

- Translation jobs are processed by a dedicated worker implementation.
- The worker consumes translation queue jobs and delegates translation logic to the translation orchestrator.
- Retry and backoff behavior are built into the queue layer for operational resilience.

### Message Send Worker

- Outbound delivery is processed by a dedicated message send worker.
- The worker consumes message send jobs and dispatches through channel adapters.
- Failed sends preserve status visibility and remain compatible with queue retry semantics.

### Message Status Lifecycle

- Message processing now follows an explicit lifecycle across storage, translation, send preparation, delivery, and failure states.
- The lifecycle supports observable transitions including queued, translating, translated, sending, sent, and failed stages.
- Status history is retained as part of message metadata for debugging and operational inspection.

## Stable Baseline Intent

- This version is designated as the baseline for all subsequent feature work.
- Future development should branch from release/v1.0-core-stable or from descendants that preserve this core architecture baseline.
- Core Architecture Stable Version is the reference point for later modules, optional features, and third-round enhancements.

## Operational Notes

- Queue execution is controlled by feature flags and remains backward compatible with synchronous fallback mode.
- Redis connectivity is now part of the core infrastructure contract for async processing scenarios.
- Build verification for the current codebase succeeded before this release-note lock was generated.

## Recommended Use Going Forward

- Use this release as the baseline before introducing new domain modules or optional platform capabilities.
- Keep architecture-level changes traceable against this release to avoid regressions in the unified message pipeline.