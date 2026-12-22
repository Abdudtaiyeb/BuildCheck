def test_pages(api):
    for i in range(103):
        api.post(
            "/api/projects",
            json={"name": f"Part [{i:03}]", "domain": "generic" if i else "rover"},
        )

    def page(query):
        return api.get("/api/dashboard?" + query).json()

    a = page("limit=50&order=name")
    b = page("limit=50&order=name&offset=50")
    c = page("limit=50&order=name&offset=100")
    assert a["more"] and b["more"] and not c["more"]
    assert len({p["_id"] for x in (a, b, c) for p in x["items"]}) == 103
    assert page("q=part%20%5B000&domain=rover")["items"] == a["items"][:1]
    assert page("q=.*")["items"] == []
    assert api.get("/api/dashboard?limit=51").status_code == 422


def test_dashboard_history(api):
    p = api.post("/api/projects", json={"name": "Bench"}).json()

    def card():
        return api.get("/api/dashboard").json()["items"][0]

    assert card()["state"] == "Draft"

    def save(head):
        return api.post(
            "/api/projects/" + p["_id"] + "/revisions",
            json={"expected_head": head, "nodes": [], "connections": []},
        ).json()["_id"]

    a = save(None)
    assert card()["state"] == "Unchecked"

    def check(key):
        return api.post("/api/revisions/" + key + "/validate").json()

    check(a)
    b = save(a)
    assert card()["state"] == "Outdated" and card()["check"] is None
    current = check(b)
    check(a)
    row = card()
    assert row["last_number"] == 1 and row["number"] == 2
    assert row["check"]["_id"] == current["_id"] and row["state"] == "Checked"
    assert "findings" not in row["check"]


def test_old_version():
    from buildcheck.dashboard import card

    row = card({"summary": [{"latest": [{"number": 1, "check": {"engine": "1.0"}}]}]})
    assert row["state"] == "Older engine"
