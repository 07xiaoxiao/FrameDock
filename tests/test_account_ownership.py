"""Exercise account and API key isolation without contacting Muse."""
import asyncio
import os
from pathlib import Path
import sqlite3
import sys
import tempfile

from test_async_images import Client


async def check(home):
    people_db = Path(home) / "people.sqlite"
    os.environ.update(MUSE2API_HOME=home, MUSE2API_PROFILE_ROOT=home,
                      MUSE2API_KEY="scope-test-master", MUSE2API_PUBLIC_BASE="",
                      FRAMEDOCK_PEOPLE_DB=str(people_db))
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from app import app, engine, store
    from engine import _viewer_from_bootstrap

    assert _viewer_from_bootstrap('<script>self.__next_f.push([1,"a:{\\"viewerId\\":\\"123456\\"}"])</script>') == "123456"
    assert _viewer_from_bootstrap('<script>{"viewerId":"123456"}</script>') is None
    engine.verified_viewer_id = lambda cookies, proxy=None: "123456" if cookies.get("hatch_sess") in (
        "test-browser-session", "new-test-browser-session") else None

    admin = Client(app, {"Authorization": "Bearer scope-test-master"})
    owner_header = "X-FrameDock-Resource-Owner"
    alice_owner, bob_owner = "member-" + "a" * 32, "member-" + "b" * 32
    with sqlite3.connect(people_db) as db:
        db.executescript("""
            CREATE TABLE people (id INTEGER PRIMARY KEY, status TEXT NOT NULL);
            CREATE TABLE people_resource_owners (person_id INTEGER, owner TEXT, key_epoch INTEGER DEFAULT 0);
            CREATE TABLE people_resource_aliases (owner TEXT PRIMARY KEY, person_id INTEGER, key_epoch INTEGER);
            INSERT INTO people VALUES (1,'active'),(2,'active');
        """)
        db.executemany("INSERT INTO people_resource_owners (person_id,owner) VALUES (?,?)",
                       [(1, alice_owner), (2, bob_owner)])
    alice = Client(app, {**admin.headers, owner_header: alice_owner})
    bob = Client(app, {**admin.headers, owner_header: bob_owner})
    legacy = store.add_account({"hatch_sess": "legacy-test-session"}, "原有账号")

    async def accounts(client):
        response = await client.get("/admin/accounts")
        assert response.status_code == 200, response.body
        return response.json()["accounts"]

    assert [account["id"] for account in await accounts(admin)] == [legacy["id"]]
    assert not await accounts(alice) and not await accounts(bob)

    for client, label in ((alice, "Alice"), (bob, "Bob")):
        result = await client.post("/admin/accounts", json={"browser_import": True,
                                   "cookies": {"hatch_sess": "test-browser-session"}, "label": label})
        assert result.status_code in (200, 201), result.body
        assert len(await accounts(client)) == 1
    alice_id, bob_id = (await accounts(alice))[0]["id"], (await accounts(bob))[0]["id"]
    assert alice_id != bob_id
    assert [account["id"] for account in await accounts(admin)] == [legacy["id"]]
    rotated = await alice.post("/admin/accounts", json={"browser_import": True,
                               "cookies": {"hatch_sess": "new-test-browser-session"}})
    assert rotated.json()["updated"] is True and rotated.json()["added"][0]["id"] == alice_id
    assert "muse_identity" not in (await accounts(alice))[0]

    for method, suffix, payload in (("PATCH", "", {"remark": "unauthorized"}), ("DELETE", "", None),
                                    ("POST", "/cookies", {"cookies": {"hatch_sess": "unauthorized"}}),
                                    ("POST", "/quota", {}), ("POST", "/test", {})):
        response = await bob.request(method, "/admin/accounts/" + alice_id + suffix, json_data=payload)
        assert response.status_code == 404, (method, suffix, response.body)
    response = await alice.request("PATCH", "/admin/accounts/" + alice_id, json_data={"remark": "mine"})
    assert response.status_code == 200, response.body

    key = (await alice.post("/admin/client-keys", json={"label": "Alice"})).json()
    assert (await bob.get("/admin/client-keys")).json() == {"keys": []}
    assert (await bob.request("PATCH", "/admin/client-keys/" + key["record"]["id"],
                              json_data={"enabled": False})).status_code == 404
    key_client = Client(app, {"Authorization": "Bearer " + key["key"], owner_header: bob_owner})
    assert (await key_client.get("/admin/accounts")).status_code == 401
    assert (await alice.request("PATCH", "/admin/accounts/" + alice_id,
                                json_data={"enabled": False})).status_code == 200
    result = await key_client.post("/v1/chat/completions", json={"prompt": "scope test", "stream": False})
    assert result.status_code == 400 and "没有可用账号" in result.body.decode(), result.body
    assert (await bob.get("/admin/usage-stats")).json()["accounts"]["total"] == 1
    assert (await bob.get("/admin/apikey")).status_code == 403
    assert (await accounts(bob))[0]["id"] == bob_id
    assert (await key_client.get("/v1/models")).status_code == 200
    with sqlite3.connect(people_db) as db:
        db.execute("UPDATE people SET status='inactive' WHERE id=1")
        db.execute("UPDATE people_resource_owners SET key_epoch=1 WHERE person_id=1")
    assert (await key_client.get("/v1/models")).status_code == 401
    with sqlite3.connect(people_db) as db:
        db.execute("UPDATE people SET status='active' WHERE id=1")
    assert (await key_client.get("/v1/models")).status_code == 401
    assert (await alice.request("PATCH", "/admin/client-keys/" + key["record"]["id"],
                                json_data={"enabled": True})).status_code == 403
    assert (await alice.get("/admin/client-keys")).json()["keys"][0]["enabled"] is False

    bob_key = (await bob.post("/admin/client-keys", json={"label": "Bob before link"})).json()
    from config import CFG
    from resource_scope import resource_owner
    token = resource_owner.set(bob_owner)
    try:
        original = store.create_task("video", "old generation")
        store.update_task(original["id"], status="completed",
                          result={"filename": "old.mp4", "kind": "video"})
        folder = Path(CFG.media_dir) / bob_owner
        folder.mkdir()
        (folder / "old.mp4").write_bytes(b"merged media fixture")
    finally:
        resource_owner.reset(token)
    with sqlite3.connect(people_db) as db:
        db.execute("INSERT INTO people_resource_aliases VALUES (?,1,0)", (bob_owner,))
        db.execute("DELETE FROM people_resource_owners WHERE person_id=2")
        db.execute("DELETE FROM people WHERE id=2")
    assert {item["id"] for item in await accounts(alice)} == {alice_id, bob_id}
    assert len(await accounts(admin)) == 1
    assert {item["id"] for item in (await alice.get("/admin/client-keys")).json()["keys"]} == {
        key["record"]["id"], bob_key["record"]["id"],
    }
    old_key = Client(app, {"Authorization": "Bearer " + bob_key["key"]})
    assert (await old_key.get("/v1/models")).status_code == 200
    media = (await alice.get("/admin/media")).json()["media"]
    assert len(media) == 1 and bob_owner in media[0]["url"]
    task = (await alice.get("/admin/tasks")).json()["tasks"][0]
    assert task["id"] == original["id"] and bob_owner in task["video"]["url"]
    assert (await alice.get(task["video"]["url"])).body == b"merged media fixture"
    assert (await admin.get("/admin/media")).json()["count"] == 0
    assert (await alice.post("/admin/media/delete", json={"names": ["old.mp4"]})).json()["removed"] == 1
    assert (await alice.request("PATCH", "/admin/client-keys/" + bob_key["record"]["id"],
                                json_data={"enabled": False})).status_code == 200
    assert (await old_key.get("/v1/models")).status_code == 401


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as home:
        asyncio.run(check(home))
    print("Account visibility, changes, import ownership and API pool isolation passed")
