# Spec Delta

## ADDED Requirements

### Requirement: Webhook processing failures are observable

The Telegram webhook SHALL emit one structured server log per processing failure and report one correlated error event when error monitoring is configured. Diagnostics SHALL identify the request, the affected bot when verified, and the failure stage. Reporting SHALL preserve the existing webhook response and session behavior.

#### Scenario: Caught runtime exception returns HTTP 200

- **WHEN** workflow execution throws, including when it hits the execution limit
- **THEN** the webhook returns HTTP `200` with `{ success: true }` and skips session persistence for that update
- **AND** one structured log and one event in the configured monitor share a request identifier and identify the bot and failure stage

#### Scenario: Bot configuration is incomplete

- **WHEN** an authenticated webhook request reaches a missing or unreadable bot token or a missing published snapshot
- **THEN** the webhook returns its existing HTTP `500` response and records a diagnostic event that distinguishes the configuration failure

#### Scenario: Expected skips do not create error events

- **WHEN** an update is already processed, unsupported, or skipped by the bot rate limit
- **THEN** the webhook acknowledges it as before and emits no processing error event

#### Scenario: Server secret verification fails

- **WHEN** secret verification throws before authenticating the webhook request
- **THEN** the response remains HTTP `500` and the failure is reported with a request identifier and verification stage
- **AND** the report excludes the unverified bot identifier and request credentials

#### Scenario: External monitoring is unavailable

- **WHEN** a webhook processing failure occurs and the monitor is unconfigured or cannot accept the event
- **THEN** the structured log remains available and the webhook response and session behavior follow the same rules as when monitoring is available
- **AND** the response does not wait for external delivery

#### Scenario: Distinct Telegram API failures can alert independently

- **WHEN** the monitor receives Telegram API failures with different causes or HTTP statuses
- **THEN** it groups them into separate issues so a new failure can trigger its own alert

### Requirement: Webhook diagnostics protect sensitive data

Webhook logs and monitoring events SHALL exclude credentials and Telegram user data, including bot tokens, webhook secrets, raw URLs and headers, update payloads, message and answer text, callback data, chat identifiers, and usernames.

#### Scenario: Telegram API failure contains sensitive context

- **WHEN** a Telegram API request fails and its URL or error details contain a bot token or user content
- **THEN** neither the structured log nor the monitoring event contains the sensitive values, including in exception details, request metadata, or breadcrumbs
