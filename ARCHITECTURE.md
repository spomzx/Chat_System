# Chat System Architecture

## Target Blueprint

The project is evolving from MVP to a sustainable AI customer-service SaaS architecture.

Target source layering:

- `src/core/`: foundational abstractions, base errors, and port contracts
- `src/modules/`: business domain modules
- `src/channels/`: channel contracts and channel adapters
- `src/ai/`: AI contracts, use-cases, providers, and pipeline
- `src/infra/`: infrastructure adapters and runtime integrations
- `src/config/`: environment configuration and feature flags
- `src/shared/`: cross-module constants and lightweight helpers
- `public/`: console MVP pages (current multi-page console UI)

## Layering

### Core (always on)
- auth
- user
- channel
- webhook
- chat-domain (conversation + message + realtime + translation)
- health

Core-support runtime services (kept on for stability):
- events
- analytics service runtime provider
- logs service runtime provider
- product-knowledge
- ai core responder abstraction

### Optional (feature-flagged)
- agent (`FEATURE_AGENT`)
- order (`FEATURE_ORDER`)
- dashboard (`FEATURE_DASHBOARD`)
- analytics admin/API exposure (`FEATURE_ANALYTICS`)
- logs admin/API exposure (`FEATURE_LOGS`)
- data-export (`FEATURE_DATA_EXPORT`)
- RabbitMQ feature integration (`FEATURE_MQ`)

### Parked / Legacy
- `_parked/ai-chat`
- legacy scripts and removed debug/test pages (not in default runtime entry)

## Module Registration

- Registry file: `src/app.features.ts`
- `CORE_MODULES`: fixed imports for MVP and runtime support
- `OPTIONAL_MODULES`: loaded by feature flags
- `ChatDomainModule`: aggregation entrypoint for chat mainline modules
- `app.module.ts` composes imports from registry instead of hardcoding long feature lists

## Feature Flags

Defined in `src/config/features.config.ts` and exposed by configuration as `features`:
- `features.agent`
- `features.order`
- `features.dashboard`
- `features.analytics`
- `features.logs`
- `features.dataExport`
- `features.mq`

Default strategy for MVP is all optional flags set to `false`.

## Frontend Entry Strategy

Navigation is config-driven via `public/nav-config.js` (console nav config) and rendered by `public/global_nav_fix.js`.

Current frontend is a Console MVP (multi-page HTML console). Future direction is converging this console into one frontend app (SPA) while keeping existing routes compatible during migration.

Default visible pages:
- `/auth.html`
- `/chat.html`
- `/channel-settings.html`
- `/auto-reply.html`

Optional pages remain directly accessible by URL but are hidden from default navigation.

## Chat-Domain Organization

- Aggregation module: `src/modules/chat-domain/chat-domain.module.ts`
- Aggregation exports: `src/modules/chat-domain/index.ts`
- Sub-areas:
	- `src/modules/chat-domain/conversation/`
	- `src/modules/chat-domain/message/`
	- `src/modules/chat-domain/realtime/`
	- `src/modules/chat-domain/translation/`

This round uses facade/barrel aggregation while preserving existing module locations to avoid breaking imports.

## Unified Message Flow

The project now uses a single message-session orchestration path centered on `UnifiedMessageFlowService`.

Primary runtime path:

1. Webhook controller receives channel payload.
2. Channel webhook adapter converts payload to `UnifiedInboundMessage`.
3. `ConversationResolverService` resolves or creates conversation.
4. Message is stored and status is advanced via `markMessageStatus`.
5. Translation and websocket display push are triggered from the unified flow service.
6. Agent reply path builds `UnifiedOutboundMessage` and sends through channel adapters.

### UnifiedInboundMessage

Fields:

- `channelType`
- `channelAccountId`
- `externalConversationId`
- `externalMessageId`
- `externalCustomerId`
- `senderId`
- `senderName`
- `senderType`
- `contentType`
- `content`
- `timestamp`
- `rawPayload`
- `detectedLanguage` (optional)
- `attachments` (optional)
- `metadata` (optional)

### UnifiedOutboundMessage

Fields:

- `channelType`
- `channelAccountId`
- `conversationId`
- `customerId`
- `targetLanguage`
- `contentType`
- `originalContent`
- `translatedContent`
- `translationProvider`
- `replyToMessageId` (optional)
- `metadata` (optional)

### Conversation Resolution Rules

`ConversationResolverService` applies these rules in order:

1. Resolve by `channelAccountId + externalConversationId`.
2. Fallback resolve by `channelAccountId + externalCustomerId + channelType` with latest active conversation.
3. If still not found, create a new conversation.

Resolver returns `ConversationResolutionResult` with:

- `conversation`
- `isNewConversation`
- `resolutionStrategy` (`by_external_conversation_id`, `by_customer_fallback`, `created_new`)

### Message Status Lifecycle

Inbound typical lifecycle:

- `RECEIVED`
- `STORED`
- `QUEUED_FOR_TRANSLATION`
- `TRANSLATING`
- `TRANSLATED`
- `DISPLAY_READY`

Outbound typical lifecycle:

- `REPLIED`
- `QUEUED_FOR_TRANSLATION`
- `TRANSLATING`
- `TRANSLATED`
- `QUEUED_TO_SEND`
- `SENDING`
- `SENT` (or `FAILED`)

Queue-ready boundaries are explicitly reserved in unified flow service:

- `queueTranslationJob()`
- `queueSendJob()`

## TikTok Channel Integration (v1.3)

TikTok is integrated as the first real channel on top of the existing mainline, without introducing a new architecture branch.

### Channel Layer

- `src/channels/adapters/tiktok/tiktok-webhook.adapter.ts`
- `src/channels/adapters/tiktok/tiktok-message-sender.ts`
- `src/channels/adapters/tiktok/tiktok.service.ts`
- `src/channels/adapters/tiktok/tiktok.types.ts`

Responsibilities:

- inbound payload normalization
- outbound API request mapping
- channel-level config resolution

### Runtime Integration Points

- Inbound webhook entry: `WebhookController`
	- `/api/v1/webhook/tiktok/message`
	- compatibility route remains for historical path
- Inbound adapter: `modules/webhook/adapters/tiktok-webhook.adapter.ts`
- Outbound adapter: `modules/message/tiktok.adapter.ts`
- Queue worker: `modules/webhook/workers/message-send.worker.ts`

### Channel Account Model

`channel_account` table stores channel identity and token metadata for TikTok routing:

- `id`
- `channelType`
- `accountName`
- `externalAccountId`
- `shopId`
- `status`
- `accessToken`
- `tokenMetadataJson`
- `metadataJson`
- timestamps

Conversation/message use `channelAccountId` (mapped to existing `storeId`) for consistent routing.

### Inbound Idempotency

For repeated webhook deliveries, inbound flow deduplicates by:

- `externalMessageId`
- `channelType`
- `channelAccountId`

Duplicate deliveries return idempotent success and skip reprocessing.

### Translation + Queue + WebSocket Coupling

TikTok follows the same invariant as all channels:

- inbound must pass through translation middleware before display-ready
- outbound must pass through translation and send queue before channel send
- status changes are emitted via websocket (`message_status_changed`, display-ready events)

## Translation Middleware

Translation has been promoted to a first-class middleware inside unified message flow.

- Translation entry points are only in `UnifiedMessageFlowService` queue boundaries.
- Webhook adapters and controllers only normalize payloads; no translation business logic is kept there.
- Current `queueTranslationJob()` uses synchronous fallback and is ready to switch to BullMQ producer mode.

## Conversation Language Strategy

Conversation language state is persisted on `conversation`:

- `primaryLanguage`: default target language for outbound replies
- `lastDetectedLanguage`: latest detected inbound language
- `translationProvider`: preferred provider for this conversation
- `translationMode`: `auto | review | disabled`

Compatibility: legacy `conversation.language` is still maintained for existing reads.

## Inbound Translation Flow

When inbound message enters unified flow:

1. `RECEIVED`
2. `STORED`
3. `QUEUED_FOR_TRANSLATION`
4. `TRANSLATING`
5. Translation middleware detects source language and translates to `zh-CN`
6. `TRANSLATED`
7. `DISPLAY_READY`

Message stores both `originalContent` and `displayContentZh`, and a `translation_record` row is written with purpose `inbound_to_zh`.

## Outbound Translation Flow

When agent sends Chinese reply:

1. `REPLIED`
2. `QUEUED_FOR_TRANSLATION`
3. `TRANSLATING`
4. Translation middleware resolves target language (`primaryLanguage` then `lastDetectedLanguage`)
5. `TRANSLATED`
6. `QUEUED_TO_SEND`
7. `SENDING`
8. `SENT` (or `FAILED`)

Message stores both `originalContent` (agent Chinese) and `displayContentUserLang` (translated outbound text).

## Translation Provider Abstraction

Translation module now defines `ITranslationProvider`:

- `detectLanguage(text)`
- `translate({ sourceText, sourceLanguage, targetLanguage, purpose })`

`TranslationProviderFactory` selects provider by `DEFAULT_TRANSLATION_PROVIDER` or conversation-level override. Current runtime provider is `default`, with extension placeholders for `google`, `deepl`, `openai`, `baidu`, and `tencent`.

## Translation Record

`translation_record` persists translation operations for audit and review:

- `messageId`, `conversationId`
- source/target language and source/translated text
- provider metadata and confidence/latency
- purpose (`inbound_to_zh`, `outbound_to_user`, `review`, `retry`)
- status (`success`, `failed`, `reviewed`)
- review status (`pending`, `approved`, `corrected`)

This table is used for future translation QA workflows and retry pipelines.

## Core Data Model Blueprint

This section defines target SaaS data relationships for future iterations.

Core entities:

- `ChannelAccount`
- `Conversation`
- `Message`
- `Agent`
- `AutoReplyRule`
- `AiSession`
- `CustomerProfile` (reserved)
- `OrderLink` (reserved)

Key relationships:

- One `ChannelAccount` has many `Conversation` records.
- One `Conversation` has many `Message` records.
- `Conversation` optionally binds to one `Agent`.
- `Conversation` optionally binds to one `AiSession`.
- `AutoReplyRule` can target channel, intent, and conversation stage.
- `Message` keeps unified message fields and original `rawPayload` for channel traceability.

## Product Knowledge v1.1 Pro

Product knowledge is upgraded from single-table FAQ storage to a 3-table structure with multilingual retrieval and chunk pre-processing.

Tables:

- `product_catalog`: product-level metadata (`name`, `sku`, `channel`, `category`)
- `product_knowledge`: language-bound Q/A entries (`languageCode`, `question`, `answer`, `tags`)
- `product_knowledge_chunk`: pre-split chunks for future embedding/RAG (`chunkIndex`, `content`, `tokenCount`, `embedding` reserved)

Supported languages:

- `zh-CN`
- `en`
- `th`
- `ms`
- `vi`

APIs (`/api/v1/product-knowledge`):

- Catalog CRUD: `/catalogs` and `/catalogs/:id`
- Knowledge CRUD: `/` and `/:id`
- Search: `POST /search`
- Retrieve (RAG reserved): `POST /retrieve`

AI retrieval abstraction:

- Contract: `src/ai/contracts/knowledge-retriever.contract.ts`
- Token: `KNOWLEDGE_RETRIEVER`
- Current implementation: `ProductKnowledgeService` (keyword scoring + chunk return)

Message pipeline hook (reserved for next RAG phase):

- `AiFallbackService.getKnowledgeContextForMessage(query, languageCode, channel)`