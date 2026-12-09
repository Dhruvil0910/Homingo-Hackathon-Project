from fastapi.testclient import TestClient

from conftest import create_investigation


def test_create_list_read_and_audit_investigation(
    client: TestClient,
    actor_headers: dict[str, str],
) -> None:
    created = create_investigation(client, actor_headers)

    assert created["status"] == "DRAFT"
    assert created["deviation_code"] == "DEV-API-001"
    assert created["rca_analysis"] is None
    assert created["audit_logs"][0]["actor_name"] == "QA Reviewer"
    assert created["audit_logs"][0]["action_type"] == "USER_EDITED"
    assert client.get("/investigations").json()[0]["id"] == created["id"]
    assert client.get(f"/investigations/{created['id']}").json()["id"] == created["id"]


def test_write_requires_actor_label_and_duplicate_code_is_rejected(
    client: TestClient,
    actor_headers: dict[str, str],
) -> None:
    payload = {
        "deviation_code": "DEV-API-001",
        "title": "Pressure excursion",
    }
    assert client.post("/investigations", json=payload).status_code == 422
    create_investigation(client, actor_headers)

    duplicate = client.post("/investigations", headers=actor_headers, json=payload)

    assert duplicate.status_code == 409


def test_partial_update_records_before_and_after_state(
    client: TestClient,
    actor_headers: dict[str, str],
) -> None:
    created = create_investigation(client, actor_headers)

    response = client.patch(
        f"/investigations/{created['id']}",
        headers=actor_headers,
        json={"title": "Updated deviation title"},
    )

    assert response.status_code == 200
    assert response.json()["title"] == "Updated deviation title"
    log = response.json()["audit_logs"][-1]
    assert log["before_state"] == {"title": "Dryer pressure excursion"}
    assert log["after_state"] == {"title": "Updated deviation title"}


def test_rca_and_workflow_transitions_persist(
    client: TestClient,
    actor_headers: dict[str, str],
) -> None:
    created = create_investigation(client, actor_headers)
    rca = client.put(
        f"/investigations/{created['id']}/analysis",
        headers=actor_headers,
        json={
            "selected_method": "BOTH",
            "five_whys": [{"question": "Why?", "answer": "Pressure control failed."}],
            "fishbone": {"Machine": ["Pressure-control valve"]},
            "root_causes": [
                {
                    "id": "cause-1",
                    "text": "No alarm detected the pressure drop.",
                    "evidence_ref": "Log page 4",
                    "is_ai_suggested": True,
                    "verification_status": "UNVERIFIED",
                }
            ],
            "contributing_factors": ["Shift handover omitted status."],
            "missing_evidence": ["Maintenance history"],
        },
    )
    assert rca.status_code == 200
    assert rca.json()["status"] == "UNDER_REVIEW"
    assert rca.json()["rca_analysis"]["root_causes"][0]["verification_status"] == "UNVERIFIED"

    verified = client.put(
        f"/investigations/{created['id']}/analysis",
        headers=actor_headers,
        json={
            "selected_method": "BOTH",
            "five_whys": [{"question": "Why?", "answer": "Pressure control failed."}],
            "fishbone": {"Machine": ["Pressure-control valve"]},
            "root_causes": [
                {
                    "id": "cause-1",
                    "text": "No alarm detected the pressure drop.",
                    "evidence_ref": "Log page 4",
                    "is_ai_suggested": True,
                    "verification_status": "VERIFIED",
                }
            ],
            "contributing_factors": ["Shift handover omitted status."],
            "missing_evidence": ["Maintenance history"],
        },
    )
    assert verified.json()["audit_logs"][-1]["action_type"] == "CAUSE_VERIFIED"
    submitted = client.post(
        f"/investigations/{created['id']}/submit-review",
        headers=actor_headers,
    )
    assert submitted.json()["status"] == "UNDER_REVIEW"
    approval_is_not_exposed_without_auth = client.post(
        f"/investigations/{created['id']}/approve",
        headers=actor_headers,
    )
    assert approval_is_not_exposed_without_auth.status_code == 404
