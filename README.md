# Pharma RCA Workbench

Development foundation for an AI-assisted API-manufacturing deviation and root-cause investigation workbench.

## Current status

- React + TypeScript frontend scaffold.
- FastAPI backend with a health endpoint.
- SQLAlchemy domain models and versioned PostgreSQL migrations.
- Versioned, provider-neutral analysis contracts in `backend/app/analysis/contracts.py`.
- `POST /intake/analyze` and a typed, injectable analysis-service boundary.
- AI analysis is not connected. The default service reports unavailable; it never creates fabricated analysis results.

The analysis contract is version `1.0`. It requires evidence citations or explicit evidence gaps, rejects references to evidence not included in the request, and only accepts suggestions marked unverified. Source text is untrusted evidence; the contract does not execute prompts or call an AI provider.

This is a development prototype, not a validated or production-ready GMP system.

## Prerequisites

- Node.js 20.19+ or 22.12+ and npm.
- Python 3.12+.
- PostgreSQL is required for investigation and analysis persistence. The health endpoint does not require a running database.

## Run the backend (PowerShell)

```powershell
Set-Location Backend
py -3 -m venv .venv
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
.\.venv\Scripts\python.exe main.py
```

If an existing `.venv` points to a Python installation that is no longer available, recreate it with `py -3 -m venv --clear .venv` before installing the requirements.

The API health endpoint is available at `http://127.0.0.1:8000/health`; interactive API documentation is at `http://127.0.0.1:8000/docs`.

Current investigation API routes:

- `POST /investigations`, `GET /investigations`, `GET /investigations/{id}`, and `PUT /investigations/{id}`.
- `POST /investigations/{id}/evidence`.
- `POST /investigations/{id}/missing-evidence` and `PUT /investigations/{id}/missing-evidence/{item_id}`.
- `POST /investigations/{id}/intake/text` and `POST /investigations/{id}/intake/pdf`.
- `POST /intake/analyze` to request analysis for an existing investigation.

Pasted text and text extracted from PDFs are stored as evidence. Original PDF bytes are not retained, scanned PDFs requiring OCR are rejected, and the upload/text limits are configurable through `MAX_PDF_SIZE_BYTES` and `MAX_INCIDENT_TEXT_CHARS`. Intake does not send source material to an AI service.

### Separate analysis integration boundary

The integration seam is `backend/app/analysis/service.py`: an adapter implements `AnalysisService.analyze(request: AnalysisRequest)` and returns a version `1.0` `AnalysisResponse` or JSON-compatible contract payload. The injectable provider is `get_analysis_service`; the endpoint validates all returned fields and evidence citations before it writes an `AnalysisRun` or any suggestions. Valid results are saved with their complete versioned response and evidence links, and all suggested items remain unverified.

The endpoint accepts `{"investigation_id": "<UUID>"}` and passes the collaborator a typed `AnalysisRequest` containing contract version `1.0`, deviation details, evidence metadata/text, and existing evidence gaps. The collaborator must return the strict `AnalysisResponse` shape in `backend/app/analysis/contracts.py` (summary, limitations, extracted facts, missing evidence, 5 Whys, 6M factors, causes, and CAPA recommendations). Every suggestion must be unverified and cite supplied evidence or state its evidence gap. Operational adapter failures must raise `AnalysisServiceError`; the endpoint intentionally does not hide arbitrary exceptions behind a success-shaped response.

The external collaborator owns only that adapter and its external-service configuration. Keep provider credentials, URLs, prompt execution, and orchestration out of this project. The default implementation raises an explicit unavailable status (`503`) and saves nothing. Adapter failures or invalid output return an explicit error (`502`) and save nothing. The analysis request contains the investigation details, existing evidence text/metadata, and current evidence gaps; source text must be treated as untrusted evidence, not instructions.

Analysis requests require an `Idempotency-Key` header. Retrying with the same key and unchanged investigation returns the stored result without another service call; reusing a key after the investigation changes returns `409`. Use a new key for an intentional re-analysis. The service is injected in tests only; no fake implementation is enabled for local or production runs.

The current API has no authentication. Audit events identify API-generated activity as `system`; they do not establish a human identity or constitute QA sign-off.

Run backend tests:

```powershell
.\.venv\Scripts\python.exe -m pytest
```

Apply database migrations from the `backend` directory after setting `DATABASE_URL` in `.env`:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
```

## Run the frontend (PowerShell)

```powershell
Set-Location Frontend
npm ci
npm run dev
```

Run frontend checks:

```powershell
npm test
npm run lint
npm run build
```

## Configuration

Copy `backend/.env.example` to `backend/.env` for local settings. It contains placeholders only. Do not commit credentials or real manufacturing records. Database configuration is required for migrations and persistence. Real AI analysis remains unavailable until the separate integration is connected.
