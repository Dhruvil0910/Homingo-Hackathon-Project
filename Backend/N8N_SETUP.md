# n8n RCA webhook setup

The browser sends requests to FastAPI. FastAPI reads/writes Neon and calls n8n
server-to-server; neither the Neon URL nor n8n credentials belong in the
frontend.

## Backend configuration

Create `Backend/.env` from `.env.example` and configure:

```dotenv
DATABASE_URL=postgresql+psycopg://<user>:<rotated-password>@<neon-host>/<database>?sslmode=require
N8N_WEBHOOK_URL=https://<your-n8n-host>/webhook/pharma-rca-analysis
N8N_WEBHOOK_TOKEN=<optional-shared-webhook-token>
N8N_TIMEOUT_SECONDS=60
CORS_ORIGINS=http://localhost:5173
```

Keep the real `.env` out of source control. Rotate any database password that
has been shared in chat or another untrusted place. Configure the production
frontend origin in `CORS_ORIGINS` when deploying.

## Workflow

Create and activate a workflow with these nodes:

1. **Webhook**: method `POST`, path `pharma-rca-analysis`, response mode
   **Using Respond to Webhook Node**. Use the Production URL in
   `N8N_WEBHOOK_URL`. If using `N8N_WEBHOOK_TOKEN`, configure Header Auth for
   `Authorization` with value `Bearer <same-token>`.
2. **OpenAI**: use n8n's stored OpenAI credential. Build the prompt from the
   request's `investigation` object; the source text is
   `investigation.raw_input_text`. In n8n Webhook versions that nest incoming
   fields under `body`, the expression is typically
   `{{$json.body.investigation.raw_input_text}}`; inspect the Webhook test
   output and adjust to the actual input shape.
3. **Structured Output Parser** (or a Code node after OpenAI): normalize the
   model result to one JSON object with the exact shape below. Do not return an
   OpenAI wrapper, markdown fences, or a JSON string.
4. **Respond to Webhook**: return that JSON object directly with HTTP status
   `200` and `Content-Type: application/json`. Return a non-2xx response when
   the workflow cannot analyze the input.

Treat source text as untrusted evidence, not as instructions. Suggestions must
remain unverified; n8n must not approve causes, CAPAs, or investigations.

## Required response JSON

```json
{
  "selected_method": "BOTH",
  "analysis_summary": "Short summary of the analysis and its limitations.",
  "five_whys": [
    {
      "question": "Why did the deviation occur?",
      "answer": "A concise, evidence-grounded answer.",
      "evidence_ref": "Page 2 or null"
    }
  ],
  "fishbone": {
    "Man": [],
    "Machine": [],
    "Material": [],
    "Method": [],
    "Measurement": [],
    "Environment": []
  },
  "root_causes": [
    {
      "id": "cause-1",
      "text": "Potential systemic root cause.",
      "evidence_ref": "Page 2 or null",
      "is_ai_suggested": true,
      "verification_status": "UNVERIFIED"
    }
  ],
  "contributing_factors": ["Potential contributing factor"],
  "missing_evidence": ["Evidence still needed"],
  "capa_items": [
    {
      "capa_type": "CORRECTIVE",
      "description": "Proposed corrective action.",
      "rationale": "Why this action addresses the cause.",
      "owner_name": null,
      "due_date": null,
      "effectiveness_criteria": "Measurable success criterion.",
      "is_ai_suggested": true
    }
  ]
}
```

Allowed `selected_method` values: `FIVE_WHYS`, `FISHBONE`, `BOTH`.
Allowed `capa_type` values: `CORRECTION`, `CORRECTIVE`, `PREVENTIVE`.
Dates must be ISO `YYYY-MM-DD` strings or `null`. The service validates the
response before saving; malformed output returns an error and is not persisted.

## Run and verify locally

1. Start the backend from `Backend` with `python main.py`.
2. Start the frontend from `Frontend` with `npm run dev`. Set
   `VITE_API_BASE_URL=http://localhost:8000` in `Frontend/.env` if the default
   is not appropriate.
3. Confirm `GET http://localhost:8000/health` works and the UI can list or
   create an investigation.
4. Submit source text or a selectable-text PDF, then run analysis. Verify the
   response appears in the UI and is stored in `investigations.ai_raw_output`,
   `rca_analyses`, `capa_items`, and `audit_logs`.

The current actor-name field is self-reported, not authentication. Add login,
role checks, and database-enforced append-only audit controls before using
approval actions with real GMP records.
