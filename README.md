# AI-Powered Pharmaceutical Root Cause Analysis (RCA) Module

Pharmaceutical manufacturing deviations require thorough, GMP-compliant Root Cause Analysis (RCA) and CAPA planning, yet manually extracting details and performing 5 Whys or Fishbone analyses from unstructured PDFs, emails, and incident reports is slow and prone to inconsistency. This application provides a **source-first, human-in-the-loop RCA workbench** built with **React + TypeScript/Vite**, **FastAPI + SQLAlchemy**, **Neon PostgreSQL**, and an **n8n + LLM workflow**.

## How the Source-First Workflow Works

1. **Source Intake & Method Selection**: In the **GMPilot** assistant pane, users paste raw incident text, paste an email (`Incident Notes` / `Email`), or upload a selectable-text PDF (`PDF Report`), and choose an RCA method (`5 Whys`, `Fishbone`, or `Both`).
2. **Pre-Analysis Input & PDF Validation**: Empty, whitespace-only, or non-meaningful inputs (e.g., numbers/symbols only or single short tokens) are rejected immediately with a `422` validation message before calling n8n. PDF intake validates file type, size (`10 MB` default), and selectable text extraction via `pypdf` (scanned-image OCR is not included).
3. **Stateless AI Preview (`POST /investigations/analysis-preview`)**: FastAPI forwards the sanitized source text and selected method to the configured n8n webhook without writing to PostgreSQL. Extracted metadata (`deviation_code`, `title`, `api_name`, `batch_number`, `equipment_id`, `severity`) preserves `null` for absent fields—never inventing a deviation code—and scopes populated RCA structures strictly to the selected method (`FIVE_WHYS`, `FISHBONE`, or `BOTH`).
4. **Editable Draft Review & Report Download**: The left workbench displays an editable preview of metadata, 5 Whys and/or 6M Fishbone factors, candidate root causes, contributing factors, missing evidence, and proposed CAPAs. Users can edit any field, supply a missing `deviation_code`, or download a structured `.txt` report (**Download Report**).
5. **Confirm & Save (`POST /investigations/reviewed`)**: AI-suggested root causes remain `UNVERIFIED` and proposed CAPAs remain unapproved (`is_approved = false`) on initial save—pre-verified AI root causes are rejected with `422`. Confirming saves the investigation, RCA analysis, CAPAs, `ai_raw_output`, and `AI_GENERATED` / `USER_EDITED` audit records atomically across the four canonical PostgreSQL tables (`investigations`, `rca_analyses`, `capa_items`, `audit_logs`).
6. **Post-Save Review & Record Management**: Saved investigations can be browsed, reloaded with **Refresh**, edited (`PUT /investigations/{id}/analysis` with cause verification tracking, `POST`/`PUT` CAPAs), or submitted for review (`POST /investigations/{id}/submit-review`), with audit trail tracking.

## Key Features

- **Split-Pane GMPilot Workbench**: Source intake, running-query cancellation (send button switches to a stop control), and inline error/refusal feedback on the right; structured deviation and RCA/CAPA editor on the left.
- **Method-Scoped RCA Generation**: Populates, displays, exports, and saves only `5 Whys`, only `6M Fishbone`, or `Both` depending on the chosen RCA method.
- **7 Built-In UI Themes**: Theme switcher in the header with `localStorage` persistence (`Soft Iris & Mulberry`, `Mineral Clay & Jade`, `Nordic Steel Mist`, `Alabaster Lab Ledger`, `Botanical Sage & Clay`, `Crisp Light`, and `Midnight Dark`).
- **Strict n8n Contract & Error Classification**: Distinguishes unreachable webhooks, timeouts, malformed JSON contracts, invalid user inputs (`422`), and AI refusal responses without saving partial or invalid output.

## Repository Structure

```text
.
├── Backend/                 # FastAPI API, SQLAlchemy models, Alembic migrations, pytest suite
│   ├── app/
│   │   ├── analysis/        # n8n HTTP client, payload unwrapping, Pydantic response contracts
│   │   ├── api/             # Investigation CRUD, preview, reviewed save, and analysis routes
│   │   └── intake/          # Selectable-text PDF validation and extraction
│   ├── migrations/          # Alembic baseline schema for the 4 Neon PostgreSQL tables
│   ├── main.py              # Direct Uvicorn runner (`python main.py`)
│   └── N8N_SETUP.md         # n8n webhook & response JSON setup guide
└── Frontend/                # React + TypeScript/Vite workbench UI and Vitest suite
    ├── src/
    │   ├── lib/             # API client (`api.ts`) and 7-theme definitions (`themes.ts`)
    │   ├── App.tsx          # Split-pane RCA workbench and GMPilot assistant
    │   └── App.test.tsx     # Vitest + Testing Library unit/integration tests
    └── package.json
```

## Setup & Run Instructions

### Prerequisites

- **Python 3.12+**
- **Node.js 20+** and **npm**
- **Neon PostgreSQL** database (or local PostgreSQL instance)
- **n8n webhook** configured per [Backend/N8N_SETUP.md](Backend/N8N_SETUP.md)

### 1. Backend Setup

```powershell
cd Backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
```

Create `Backend/.env` from [Backend/.env.example](Backend/.env.example) and set `DATABASE_URL`, `N8N_WEBHOOK_URL`, and optional `N8N_WEBHOOK_TOKEN`.

Apply the Alembic baseline migration (creates `investigations`, `rca_analyses`, `capa_items`, and `audit_logs`):

```powershell
python -m alembic upgrade head
```

Start the FastAPI backend (`http://127.0.0.1:8000`):

```powershell
python main.py
```

### 2. Frontend Setup

```powershell
cd Frontend
npm install
```

Optionally copy [Frontend/.env.example](Frontend/.env.example) to `Frontend/.env` (defaults to `http://localhost:8000`).

Start the Vite dev server (`http://localhost:5173`):

```powershell
npm run dev
```

## Testing & Verification

### Backend (`Backend/`)

```powershell
python -m pytest -v
```

### Frontend (`Frontend/`)

```powershell
npm run typecheck
npm test
npm run lint
npm run build
```

## Current Project Status & Limitations

- **Scanned PDFs**: Only selectable-text PDFs are supported; image-only/scanned PDFs return a validation error (no OCR pipeline is configured).
- **Authentication & QA Approval**: Actor attribution currently uses a client-supplied `X-Actor-Name` header (`QA Reviewer`) rather than authenticated user accounts/SSO or enforced QA approval signatures. Production GMP deployment requires full authentication, role-based access control, and database-enforced append-only audit controls.
