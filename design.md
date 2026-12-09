UI Themes, Structure & Interaction Design
Because your specification emphasises "AI panel first, human review second" rather than manual form entry, design the interface like a modern clinical QA workbench.

Visual Theme ("Clinical Precision")
Colour System:

Canvas & Surfaces: Light mode default for long document reading—Soft Slate Canvas (#F8FAFC), Pure White Cards (#FFFFFF), Crisp Borders (#E2E8F0).

Primary Action Colour: Deep Clinical Teal (#0D9488, hover #0F766E) for primary buttons, active tabs, and confirmed states.

AI Suggestion & Gap Accents: Warm Amber/Orange (#EA580C text on #FFF7ED background) for "AI Suggested — Unverified" badges and Missing Evidence alerts.

Status Semantics: Emerald (#059669) for QA Verified, Crimson (#DC2626) for Critical Severity.

Typography: Inter or Plus Jakarta Sans for UI copy; JetBrains Mono for batch numbers (B-2026-089), deviation codes (DEV-API-014), and timestamps.

Component Stack: React + TypeScript + Tailwind CSS + shadcn/ui (Tabs, Sheet, Badges, Accordions, Command dialogs) + React Flow (optional, for rendering an interactive Fishbone diagram).

Layout Structure (Split-Screen AI Co-Pilot)
Avoid a generic single-column form. Use a 35% / 65% Split-Pane Layout:

Left Pane — AI Evidence & Intake Co-Pilot (35%)

3-Mode Intake Switcher: Upload PDF (drag-and-drop), Paste Incident Text, or Select from Synced Email Drafts.

"Run AI Analysis" Trigger: Displays step-by-step progress (Parsing PDF → Extracting Deviation Facts → Building 5 Whys & Fishbone → Drafting CAPA).

Missing Evidence Panel: Persistent amber checklist showing gaps the AI spotted (e.g., "HPLC chromatogram missing"). QA users can check items off or attach clarifying notes and click Re-analyse with Added Info.

Right Pane — Structured RCA & CAPA Workbench (65%)

Step 1: Deviation Details — Auto-populated fields carrying a subtle AI Extracted pill. As soon as a user edits or clicks the checkmark, the pill turns to Verified.

Step 2: Investigation Canvas — Toggle between:

5 Whys Builder: Vertical connected cards (Why 1 → Why 2 → ... → Root Cause) where each step is inline-editable and shows linked evidence.

Fishbone (6M) View: 6-column/grid matrix (Man, Machine, Material, Method, Measurement, Environment) with editable factor chips.

Step 3: Root Causes & Contributing Factors — Each AI-generated cause appears in a review card with explicit Verify with Evidence, Edit, or Reject actions.

Step 4: CAPA Recommendations — Structured action table with rationale tooltips, owner assignment, and due dates.

Sticky Footer Guardrail: The "Approve & Save Investigation" button displays a live counter (e.g., 2 AI-suggested causes still need QA verification) so unreviewed AI guesses are never silently saved as confirmed facts.