# Botizator

Botizator is a visual Telegram bot builder being developed as a commercial SaaS. Use Botizator
as the product name in documentation, user-facing copy, and project discussions. The application is
a modular monolith built with Next.js 15 App Router, React 19, and TypeScript. Prioritize
maintainability, strict type safety, scalability, and consistency with the repository architecture.

## Language and workflow

- Respond in Russian. Write source code, code comments, filenames, and technical identifiers in
  English. Use standard technical terms and preserve the meaning and constraints of the original task.
- Before implementing a change, find the existing code, tests, and public APIs. Extend the existing
  module if the change fits its responsibility. Preserve public behavior and compatibility with
  previously saved data unless the task requires a change.
- Keep changes focused. Preserve user edits and follow established conventions. Add runtime
  dependencies only when explicitly requested. Verify that the implementation works through its
  normal entry points.
- When a non-trivial decision has several viable options, briefly explain the problem, constraints,
  and trade-offs in maintainability, scale, and risk. Recommend an option based on this project's
  constraints. State what would change the recommendation when relevant.

## Architecture and code

- The layers from lowest to highest are `shared → entities → features → widgets → views → app`.
  Import only from lower layers. Keep slices on the same layer isolated. Use the `@/` alias and
  public APIs for cross-slice imports. Give each slice and segment an explicit `index.ts` that
  exports only what callers need. Keep server modules behind a separate server entry point.
- `src/shared` owns reusable UI primitives and infrastructure. `src/entities` owns models and
  domain logic. `src/features` owns user interactions. `src/widgets` composes UI blocks, and
  `src/views` composes pages. `src/app` owns routing, layouts, providers, and HTTP handlers.
  Localized routes live under `src/app/[locale]`.
- Use strict TypeScript. Never use `any`. Use `unknown` for unverified data and narrow it with type
  guards or validate it with a Zod schema. Explicitly type public API parameters and returns.
  Handle `null` and `undefined`. Prefer type narrowing to assertions.
- Keep functions short and focused on one responsibility. Split components that exceed 150 lines
  into cohesive parts. Use descriptive names and named constants for domain values, thresholds,
  timeouts, and meaningful keys. Use standard idioms for ordinary indices and counters.

## UI, localization, and data access

- Use Server Components by default. Put `'use client';` on the first line of modules that need
  client-side hooks, state, or browser APIs. Keep the client boundary close to the interactive UI.
- Reuse shadcn/ui, Radix UI, and CVA. Put shared controls in `src/shared/ui`. Style with Tailwind CSS
  and follow the project's Prettier configuration.
- Use `next-intl` for user-facing text, including errors, labels, and notifications. Use
  `getTranslations()` on the server and `useTranslations()` in Client Components. Reuse suitable
  translation keys and add new keys to both `src/shared/langs/en.json` and `src/shared/langs/ru.json`.
- Use `src/shared/lib/prisma.ts` only on the server. Use `src/shared/lib/supabase/server.ts` for
  server-side authentication and `src/shared/lib/supabase/client.ts` for browser sessions in Client
  Components. Validate inputs and check the caller's access to the requested resource at server
  boundaries. Keep services and repositories independent of the HTTP transport.

## Workflow editor and Telegram runtime

- Each editor instance owns a Zustand vanilla store created with `createStore()` and provided
  through React Context. `src/entities/workflow` owns workflow state and domain graph mutations.
  The editor calls those mutations through its workflow store. `src/features/save-workflow` owns
  manual saving and autosave.
- Use `@xyflow/react` v12 APIs. Keep nodes and edges focused on rendering and interaction. Route
  graph changes through existing mutations or actions. Use granular subscriptions and targeted updates
  for graphs with hundreds of elements. Account for render costs when users type in the properties panel.
- `Flow` stores the draft. The Telegram runtime executes the published `FlowSnapshot`. Preserve
  this boundary when changing the schema, validation, serialization, or publishing. Check that
  previously saved drafts and snapshots still load and that the runtime can execute those snapshots.
- `src/app/api/webhook/route.ts` receives and validates requests, resolves the bot context, and
  delegates to `src/features/telegram-webhook`. Keep the Telegram engine and sessions independent
  of the editor. For a new executable node, implement and register a handler and test its behavior.
  When changing execution behavior, account for duplicate Telegram updates and session state.

## Verification and references

- Follow the ESLint, Prettier, and TypeScript configurations. Add or update tests for meaningful
  behavior changes. Use Vitest for domain logic, React Testing Library for UI behavior, and
  Playwright for critical user flows. Test observable behavior.
- After code changes, run `npm run lint:fix` and `npm run test`. Review the diff after auto-fixes.
  Run `npm run test:playwright` for affected E2E flows. Report the checks you ran and any limitations.
- When a system contract changes, check the relevant sections of `README.md`, `docs/`, and active
  specifications in `openspec/` that describe it.
- For details, consult the rules for [FSD](.claude/rules/fsd-architecture.md),
  [frontend](.claude/rules/frontend.md), [code quality and testing](.claude/rules/code-quality-and-testing.md),
  [the workflow editor](.claude/rules/workflow-editor.md), [React Flow](.claude/rules/react-flow.md),
  and [the Telegram runtime](.claude/rules/telegram-runtime.md).
  Use the [architecture decision framework](.agents/skills/architecture-decision-framework/SKILL.md)
  for complex decisions.
- For a requested independent review, use the [tech-lead-reviewer](.codex/agents/tech-lead-reviewer.toml)
  subagent. Tie findings to specific lines and consequences.
