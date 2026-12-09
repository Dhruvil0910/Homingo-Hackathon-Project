from app.models import Base


def test_orm_maps_only_the_neon_tables_and_expected_relationship_keys() -> None:
    assert set(Base.metadata.tables) == {
        "investigations",
        "rca_analyses",
        "capa_items",
        "audit_logs",
    }

    rca_table = Base.metadata.tables["rca_analyses"]
    assert "investigation_id" in {
        column.name for column in rca_table.primary_key.columns
    } or any(
        constraint.name == "rca_analyses_investigation_id_key"
        for constraint in rca_table.constraints
    )
    assert any(
        fk.target_fullname == "investigations.id"
        for fk in rca_table.c.investigation_id.foreign_keys
    )
    assert "root_causes" in rca_table.c
    assert "ai_raw_output" in Base.metadata.tables["investigations"].c
    assert "before_state" in Base.metadata.tables["audit_logs"].c
