Recommended Build Order
PostgreSQL + SQLAlchemy models → verify tables in pgAdmin 4.

n8n Workflow → test with a sample API deviation paragraph until the JSON output is rock-solid.

FastAPI Backend → connect /intake/analyze, PUT /investigations/{id}, and /approve.

React Frontend → build the split-pane intake + editable 5 Whys / Fishbone / CAPA workbench.