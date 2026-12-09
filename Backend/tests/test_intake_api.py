from fastapi.testclient import TestClient

from conftest import create_investigation


def pdf_with_text() -> bytes:
    content = b"BT /F1 12 Tf 72 72 Td (Residual solvent exceeded specification.) Tj ET"
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length "
        + str(len(content)).encode()
        + b" >>\nstream\n"
        + content
        + b"\nendstream",
    ]
    parts = [b"%PDF-1.4\n"]
    offsets = [0]
    for index, obj in enumerate(objects, start=1):
        offsets.append(sum(map(len, parts)))
        parts.extend([f"{index} 0 obj\n".encode(), obj, b"\nendobj\n"])
    xref_offset = sum(map(len, parts))
    xref = [b"xref\n0 6\n", b"0000000000 65535 f \n"]
    xref.extend(f"{offset:010d} 00000 n \n".encode() for offset in offsets[1:])
    parts.extend(
        [
            b"".join(xref),
            b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n",
            str(xref_offset).encode(),
            b"\n%%EOF\n",
        ]
    )
    return b"".join(parts)


def test_pdf_intake_extracts_text_into_investigation(
    client: TestClient,
    actor_headers: dict[str, str],
) -> None:
    created = create_investigation(client, actor_headers, raw_input_text="")
    response = client.post(
        f"/investigations/{created['id']}/intake/pdf",
        headers=actor_headers,
        files={"file": ("deviation.pdf", pdf_with_text(), "application/pdf")},
    )

    assert response.status_code == 200
    assert response.json()["source_type"] == "PDF"
    assert "Residual solvent exceeded specification" in response.json()["raw_input_text"]
    assert response.json()["audit_logs"][-1]["action_type"] == "USER_EDITED"


def test_pdf_validation_and_actor_attribution_are_required(
    client: TestClient,
    actor_headers: dict[str, str],
) -> None:
    created = create_investigation(client, actor_headers)
    unsupported = client.post(
        f"/investigations/{created['id']}/intake/pdf",
        headers=actor_headers,
        files={"file": ("incident.txt", b"not a pdf", "text/plain")},
    )
    assert unsupported.status_code == 415

    no_actor = client.patch(
        f"/investigations/{created['id']}",
        json={"title": "Changed without audit attribution"},
    )
    assert no_actor.status_code == 422
