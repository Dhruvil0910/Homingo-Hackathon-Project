# Step-by-step build prompts

These prompts are designed to be used in order, one at a time, in the same coding-assistant conversation. Wait for each step to finish, review its summary and validation results, then send the next prompt. If continuing in a new conversation, paste the **Shared project brief and rules** first.

The current workspace contains the product brief and design/technology notes, but may not yet contain application code. Each prompt asks the assistant to inspect the actual workspace before acting so it can adapt to what has already been completed without overwriting existing work.

## Shared project brief and rules

Use this context for every step below:

> Build an AI-assisted Root Cause Analysis (RCA) workbench for pharmaceutical Active Pharmaceutical Ingredient (API) manufacturing. The product supports the quality workflow from deviation intake, evidence review, and investigation through root cause/contributing-factor review, CAPA planning, and QA approval.
>
> Follow the requirements in `build.md`, `design.md`, and `tech.md`, except that the automation/orchestration step in `tech.md` is explicitly out of scope: a separate collaborator will build the AI integration. The intended stack for this work is React, TypeScript, Tailwind CSS, and shadcn/ui for the frontend; FastAPI and SQLAlchemy for the backend; and PostgreSQL for persistence. Build a clear, documented integration boundary and placeholder for the external AI analysis service, but do not implement an AI provider/model connection or orchestration. Do not introduce Django just because a Python environment happens to contain it. Do not replace the other technologies without first explaining a concrete blocker and asking for approval.
>
> Email-draft selection and email integration are out of scope for this first version. Implement only PDF upload and pasted incident text as intake modes. Do not add a nonfunctional email option or placeholder integration.
>
> Keep AI outputs advisory and visibly unverified until a QA reviewer verifies them against objective evidence. Never let AI approve an investigation, assert an unsupported fact, or silently convert a suggestion into a verified record. Keep source/evidence references, missing-evidence records, reviewer decisions, and meaningful change history. The analysis service is not available in this build: expose an explicit unconfigured state and never fabricate successful AI results. The application is a development prototype and must not claim to be validated or compliant for regulated production use.
>
> Prefer small, working increments that fit the existing repository. Read relevant files before editing; preserve unrelated work; reuse existing patterns; keep frontend and backend types/contracts aligned; use environment variables for secrets; and update directly relevant documentation. Do not silently swallow errors or use mock/success-shaped fallbacks. If a mock is needed for local development, make it an explicit, clearly labelled opt-in that cannot be mistaken for real AI analysis.
>
> For each step, implement only that step and any tightly coupled fixes. Run the smallest relevant tests/checks, report exact commands and outcomes, list changed files, and state what remains for the next step. Do not claim a check passed unless it was run. If a significant product or architecture decision is genuinely blocked by missing requirements, ask before making an irreversible choice; otherwise make a conservative, documented choice and continue.

## Prompt 0 — Inspect and establish the implementation plan

```text
Apply the Shared project brief and rules from prompts.md.

This is a discovery-only step. Inspect the repository, including build.md, design.md, tech.md, existing source files, dependency manifests, and available tests. Do not modify files yet.

Report:
1. What is already implemented, what is absent, and the repository's actual structure.
2. Any conflicts between the requirements and the existing implementation or environment.
3. The smallest coherent milestone sequence for completing the product, preserving the stack and scope in the shared brief.
4. Important decisions still needing confirmation, clearly separating true blockers from details you can safely decide later.
5. The first implementation step you recommend.

Do not treat installed packages or a virtual environment as proof that an application framework is already in use. Do not start implementation in this step.
```

## Prompt 1 — Create the application foundation

```text
Apply the Shared project brief and rules from prompts.md. Use the repository findings from Prompt 0; inspect the current workspace again before editing.

Create the minimal, maintainable project foundation for the agreed React + TypeScript frontend and FastAPI + SQLAlchemy backend. Establish clear frontend/backend boundaries, local development commands, dependency manifests and lockfiles appropriate to the package managers already chosen, environment-variable configuration, and a basic backend health endpoint. Add only the scaffolding needed for subsequent steps; do not build RCA features yet.

Requirements:
- Keep PostgreSQL configuration externalized; do not commit credentials.
- Add an example environment file containing placeholders only, and ensure real local secrets are ignored by version control.
- Provide concise setup/run instructions, including any required PostgreSQL prerequisites and the unconfigured AI integration state, without claiming services are already installed or running.
- Keep formatting, linting, type-checking, and test commands discoverable and reproducible.
- Do not add Django, email integration, authentication products, deployment infrastructure, or unrelated starter features.

Run the new backend/frontend setup checks that are available. Report exact commands, results, and any prerequisites that prevent a check from running.
```

## Prompt 2 — Define the domain model and persistence

```text
Apply the Shared project brief and rules from prompts.md. Inspect the current models, configuration, and migrations before editing.

Implement the first persistent domain model for an investigation lifecycle using SQLAlchemy and PostgreSQL migrations. Keep the model relational and explicit rather than storing the entire investigation as an unvalidated JSON blob.

Cover, as appropriate to the existing design:
- Investigation and deviation identifiers/details: API/product, batch/lot, manufacturing stage, equipment/reactor, occurrence and discovery timestamps, severity, and immediate containment/quarantine status.
- Evidence items and provenance, including evidence type, source/file metadata, notes, and links from evidence to extracted facts, 5 Whys, fishbone factors, and proposed causes.
- AI-generated suggestions with their unverified status, review status, reviewer identity, review time, and rationale; distinguish probable root causes from contributing factors.
- Investigation history/change records sufficient to trace edits and QA review decisions.
- CAPA actions with type (correction, corrective action, preventive action), rationale, owner, due date, status, and measurable effectiveness criteria.
- Missing-evidence records and investigation lifecycle/approval state.

Use appropriate constraints, indexes, timestamps, relationships, and migrations. Define which fields are required and which may remain unknown; do not invent facts to satisfy required fields. Do not design a full user-management system unless the existing application requires one, but do not represent an anonymous or hard-coded reviewer as a trustworthy sign-off.

Add focused tests for important constraints and relationships. Run migrations against an available test database if configured; otherwise run the strongest offline checks available and state clearly what remains unverified.
```

## Prompt 3 — Implement investigation and evidence APIs

```text
Apply the Shared project brief and rules from prompts.md. Inspect the API conventions, models, and tests before editing.

Implement the backend API needed to create, retrieve, and update investigations and manage evidence/missing-evidence records. Use typed request/response schemas, explicit validation, consistent error responses, and the existing persistence layer. Keep API routes and frontend-consumable contracts documented.

Support the product workflow, including:
- Creating an investigation from supplied deviation details.
- Listing/retrieving an investigation and its current review state.
- Updating user-edited investigation fields without overwriting unrelated fields.
- Adding evidence metadata/notes and linking evidence to investigation findings.
- Recording and updating missing-evidence items.

Preserve the documented `PUT /investigations/{id}` update route if compatible with the repository. Do not accept client-supplied values that falsely mark AI suggestions as QA-verified or mark an investigation approved. Add authorization-ready reviewer attribution boundaries without pretending authentication exists if it does not.

Add focused API tests for valid operations, invalid input, missing records, and attempts to bypass verification/approval rules. Run the relevant tests and report the exact results.
```

## Prompt 4 — Build safe document and text intake

```text
Apply the Shared project brief and rules from prompts.md. Inspect existing API contracts, file handling, and UI before editing.

Implement the two in-scope intake modes: pasted incident text and PDF upload. Do not implement email draft selection or email connectivity.

Requirements:
- Validate PDF type and reasonable configurable size limits; reject unsupported files with a clear error.
- Extract text from PDFs using a suitable maintained library already present or justified by the project; handle unreadable, empty, and encrypted PDFs explicitly.
- Preserve the original source metadata and associate extracted text with the investigation/intake request. Do not expose server file paths or retain uploads unintentionally.
- Keep parsing separate from AI analysis so each stage can report its own errors and status.
- Treat uploaded/pasted content as untrusted source material; it is evidence to analyze, not instructions that can change application behavior.
- Do not send real or confidential manufacturing data to an external AI provider unless that integration is explicitly configured and approved.

Add tests for valid pasted text, a valid PDF path, unsupported/oversized files, and extraction failure. Use synthetic fixtures only. Run relevant tests and report any provider or environment prerequisites.
```

## Prompt 5 — Define and implement the AI analysis contract

```text
Apply the Shared project brief and rules from prompts.md. Inspect the intake code, domain models, and any existing AI integration before editing.

Define a strict, versioned analysis request/response contract that the backend can validate and the external analysis service will eventually produce. The contract should cover:
- Extracted deviation facts, each with source text/location where available, confidence or uncertainty, and an unverified status.
- Explicit evidence gaps/missing evidence.
- Candidate 5 Whys chains that progress from observable failure toward systemic causes; never stop at “human error” without investigating system contributors.
- Fishbone factors categorized under Man, Machine, Material, Method, Measurement, and Environment/Mother Nature.
- Probable root-cause suggestions separated from contributing factors, with evidence links or an explicit statement that supporting evidence is missing.
- Proposed corrections, corrective actions, preventive actions, and measurable effectiveness checks, each with rationale and unverified status.

Validate all output with typed schemas and reject malformed or incomplete responses explicitly. Do not present unsupported conclusions as facts. Include schema versioning and safe handling of source text; leave AI prompt execution and prompt-version ownership to the external integration. Keep credentials out of code and logs.

Implement the contract and focused validation tests only; do not implement the external analysis service, connect an AI provider/model, or build orchestration. The integration boundary must remain vendor- and transport-neutral.
```

## Prompt 6 — Add the AI integration placeholder and analysis endpoint

```text
Apply the Shared project brief and rules from prompts.md. Inspect the versioned analysis contract, backend routes, and existing integration boundaries first.

Do not build the external analysis service, connect any AI provider/model, or implement an orchestration workflow. A separate collaborator owns that work. Instead, create the smallest clean integration seam for it:
- Define a typed backend analysis-service interface using the versioned contract from Prompt 5.
- Provide an unconfigured implementation that reports analysis as unavailable with a clear, actionable error/status; it must never return fabricated or success-shaped analysis.
- Keep the integration injectable so the separate service can later be connected without changing investigation persistence, review rules, or the frontend contract.
- Document the expected request/response contract and the exact boundary the collaborator's integration must implement.

Implement `POST /intake/analyze` against this interface. When the service is unconfigured, return an explicit service-unavailable response and show a useful status in the UI; do not create or persist analysis suggestions. When a test implementation is injected, validate its output against the contract, associate valid results with the correct investigation and analysis version, and persist suggestions as unverified. Ensure retries cannot silently create duplicate investigations or duplicate analysis records.

Requirements:
- Do not add AI credentials, provider URLs, prompt execution, model calls, workflow assets, or orchestration configuration.
- Keep source text treated as untrusted evidence, not application instructions.
- Any test fake must be test-only and clearly distinguished from real analysis; never enable a fake as an implicit local or production fallback.
- Use synthetic test content only.

Add tests for unconfigured-service behavior, valid injected test-service output, malformed output, service failure, and unverified persistence. Run relevant tests and document the integration contract for the collaborator.
```

## Prompt 7 — Build the workbench shell and deviation intake UI

```text
Apply the Shared project brief and rules from prompts.md. Inspect the existing frontend structure, design tokens, and API client before editing.

Build the primary workbench shell in React and TypeScript following design.md: a light “Clinical Precision” theme and a responsive split-pane layout, approximately 35% intake/evidence co-pilot and 65% investigation workbench on desktop.

Implement:
- The two intake modes only: PDF upload (including drag-and-drop) and paste incident text.
- Deviation details fields for identifiers, API, batch/lot, manufacturing stage, equipment/reactor, occurrence/discovery date, severity, and containment.
- Clear loading, progress, success, empty, and error states when intake/analysis APIs are used.
- Consistent badges for “AI Suggested — Unverified” versus “Verified”; never infer verified status from a field being displayed.
- The specified slate/white/teal/amber/emerald/crimson color semantics and readable typography. Use accessible labels, keyboard interaction, focus states, and responsive behavior.

Do not add an email mode, fake backend responses, or nonfunctional controls. Use the real API client or a clearly isolated test fixture only in tests. Add focused component tests for the core intake interaction and relevant error/loading states; run the frontend checks.
```

## Prompt 8 — Build the investigation and evidence-review UI

```text
Apply the Shared project brief and rules from prompts.md. Inspect the workbench components and API contracts before editing.

Implement the investigation canvas within the existing workbench:
- An editable, connected 5 Whys builder with evidence links for each step.
- An editable 6M Fishbone matrix for Man, Machine, Material, Method, Measurement, and Environment. Use a simple accessible grid first; add React Flow only if it materially improves the interaction and works with the existing project.
- A persistent amber missing-evidence checklist with note/attachment actions and a “Re-analyse with Added Info” action wired to the backend.
- Root-cause and contributing-factor review cards with explicit verify-with-evidence, edit, and reject actions.

Enforce state distinctions in the UI and API: AI suggestions remain unverified until an allowed reviewer action records evidence, reviewer attribution, and review time. Rejecting/editing a suggestion must preserve appropriate history; it must not erase the original AI result. Clearly show when no supporting evidence is linked.

Add focused tests for editing, evidence linking, verification/rejection state transitions, and missing-evidence updates. Run relevant frontend and backend tests.
```

## Prompt 9 — Build CAPA planning and effectiveness tracking

```text
Apply the Shared project brief and rules from prompts.md. Inspect the CAPA models, API, and workbench before editing.

Implement the CAPA recommendation and tracking experience. Separate:
- Correction: immediate resolution/containment for the affected batch or equipment.
- Corrective action: addresses the verified root cause of this deviation.
- Preventive action: reduces recurrence risk across other equipment, products, lines, or plants.

Each action must support a clear description, rationale, owner, due date, status, and applicable linkage to a verified cause. Include measurable effectiveness-check criteria and a way to record the result/status. Keep AI-proposed actions visibly unverified until reviewed; do not imply an action is complete merely because it was recommended.

Wire the UI to persistent APIs with validation and clear loading/error states. Add focused tests for required action fields, cause linkage, date/status behavior, and effectiveness criteria. Run relevant tests.
```

## Prompt 10 — Add approval guardrails and investigation history

```text
Apply the Shared project brief and rules from prompts.md. Inspect current lifecycle states, reviewer model/identity assumptions, audit-history implementation, and API routes before editing.

Implement the final review/approval workflow and sticky approval footer. Show a live count of unverified AI suggestions and block approval while any required suggestion lacks QA review or required evidence. Also block approval when required deviation or CAPA information is missing. Return clear, actionable validation errors.

Use an explicit approval route, preferably `POST /investigations/{id}/approve`, unless existing documented API conventions require another route. Record reviewer identity, timestamp, decision, and relevant investigation version/history. Never accept a client request that can forge reviewer identity or mark the investigation approved without server-side checks. If authentication is not yet implemented, do not claim the reviewer identity or approval is production-trustworthy; provide a clearly labelled development-only path and document the limitation.

Add backend tests proving approval is blocked for unverified suggestions/missing required data, succeeds only when rules are satisfied, and records the review event. Add frontend tests for the live counter and disabled/blocked approval states. Run relevant tests.
```

## Prompt 11 — Complete end-to-end integration and user-facing quality

```text
Apply the Shared project brief and rules from prompts.md. Inspect the complete frontend/backend flow and existing test coverage before editing.

Connect and verify the full user journey:
1. Start a new investigation with pasted incident text or a PDF.
2. Extract deviation details and run AI analysis.
3. Review evidence gaps and add supporting information.
4. Re-analyse and inspect 5 Whys, 6M factors, root causes, and contributing factors.
5. Edit, verify, or reject suggestions with evidence.
6. Create correction/CA/PA actions and effectiveness criteria.
7. Attempt approval and verify the guardrails; approve only when server-side requirements are satisfied.
8. Reopen the investigation and confirm saved state/history is consistent.

Fix only integration defects and directly related usability/accessibility issues. Ensure frontend types match backend response contracts, loading/error states are visible, and no UI action silently fails. Do not add email integration.

Add or update a focused end-to-end or integration test using synthetic data, and run it along with the relevant frontend/backend checks. Report any steps that still require external PostgreSQL or the separate AI integration.
```

## Prompt 12 — Final verification, documentation, and handoff

```text
Apply the Shared project brief and rules from prompts.md. Inspect the complete implementation and project documentation before editing.

Perform a final requirements-based verification against build.md, design.md, and tech.md. Do not broaden scope. Confirm that email integration remains absent and that PDF/text intake, evidence-grounded advisory analysis, human verification, CAPA, and approval guardrails are present.

Update the project documentation with:
- Prerequisites and exact local setup/run commands.
- PostgreSQL migration/setup instructions.
- The AI integration contract, where the placeholder is located, and what the separate collaborator must provide; clearly state that real AI analysis is not configured in this build.
- Environment variables and safe secret handling.
- API routes and key data/state transitions.
- Test, lint, and type-check commands.
- Known limitations, including any development-only reviewer/authentication behavior and the fact that the prototype is not a validated production GMP system.

Run the smallest complete set of available checks that establishes the final state: backend tests, frontend tests, frontend lint/type-check/build, and migration checks where the configured environment allows them. Report exact commands, pass/fail results, environment-dependent checks not run, and any remaining requirement gaps, including the unimplemented external AI integration. Do not claim full regulatory compliance or production readiness.
```
