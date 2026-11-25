---
name: architecture-decision-framework
description: >
  Compare viable implementation approaches and recommend one for Botizator when
  a decision materially affects architecture, compatibility, or the cost of
  future changes. Use for significant choices involving data models, shared
  abstractions, state ownership, dependencies, the workflow editor, or the
  Telegram runtime.
---

# Architecture decision framework

Use this framework when several approaches are viable and the choice has consequences
that would be costly to reverse. Handle routine fixes and straightforward changes directly.

1. Inspect the existing implementation, relevant tests, and public APIs. Identify the
   affected FSD boundaries and check whether an existing module can support the change.
   For workflow data changes, check the draft, persistence, published snapshots, and runtime
   consumers. For canvas changes, consider workflows with hundreds of nodes.
2. Frame the decision in one or two sentences. State the problem and the project constraint
   that makes the choice consequential.
3. Compare two or three viable approaches. Give each a concrete name and explain its impact
   on maintainability, scalability, implementation effort, and operational or migration risk.
   Ground the comparison in the parts of the codebase that would change.
4. Recommend one approach and explain why it fits Botizator's current architecture and needs.
   If the user explicitly asks for an options-only comparison, respect that scope.
5. State one concrete condition that would change the recommendation, when it is possible
   to identify one from the available evidence.

Keep the analysis proportional to the decision. If the task includes implementation,
use the analysis to guide the requested changes.
