"""Validate durable video admission and short-lived media URLs without an upstream account."""
import asyncio
import os
from pathlib import Path
import sys
import tempfile
import threading
from urllib.parse import parse_qs, urlencode, urlsplit

from test_async_images import Client


async def check(home):
    os.environ.update(MUSE2API_HOME=home, MUSE2API_PROFILE_ROOT=home,
                      MUSE2API_KEY="video-recovery-fixture", MUSE2API_PUBLIC_BASE="")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    import app as service

    client = Client(service.app, {"Authorization": "Bearer video-recovery-fixture"})
    guest = Client(service.app, {})
    release = threading.Event()
    calls = []
    media = Path(service.CFG.media_dir) / "fixture.mp4"
    media.write_bytes(b"video bytes")

    def generate(prompt, kind, timeout, **callbacks):
        calls.append((prompt, callbacks.get("reference_images")))
        assert release.wait(5)
        callbacks["on_submit"]("submitting")
        callbacks["on_submit"]("submitted")
        return {"filename": media.name, "size": media.stat().st_size, "kind": kind}, "fixture-account"

    service._run_generation = generate
    headers = {"Idempotency-Key": "video-1"}
    requests = await asyncio.gather(
        client.post("/v1/videos", json={"prompt": "test video"}, headers=headers),
        client.post("/v1/videos/generations", json={"prompt": "test video"}, headers=headers),
    )
    assert all(response.status_code == 200 for response in requests)
    tid = requests[0].json()["id"]
    assert requests[1].json()["id"] == tid
    assert (await client.post("/v1/videos", json={"prompt": "different"}, headers=headers)).status_code == 409
    release.set()

    async def wait_task(task_id):
        for _ in range(100):
            task = (await client.get("/v1/videos/" + task_id)).json()
            if task["status"] == "completed":
                return task
            assert task["status"] != "failed", task
            await asyncio.sleep(0.02)
        raise AssertionError("task did not complete")

    task = await wait_task(tid)
    assert len(calls) == 1 and task["submission_state"] == "submitted"
    assert (await guest.get("/v1/media/fixture.mp4")).status_code == 403
    response = await guest.get(task["video"]["url"])
    assert response.status_code == 200 and response.body == b"video bytes"
    parsed = urlsplit(task["video"]["url"])
    params = parse_qs(parsed.query)
    params["expires"] = ["1"]
    assert (await guest.get(parsed.path + "?" + urlencode(params, doseq=True))).status_code == 403
    assert (await guest.get(parsed.path + "/thumbnail?" + parsed.query)).status_code == 403

    metadata = {"submission_state": "not_submitted", "has_references": True,
                "generation_timeout": 45, "api_prompt": "restored", "owner_epoch": 0}
    pending = service.store.create_task("video", "restored", metadata=metadata, references=["saved fixture"])
    sent = service.store.create_task("video", "already sent", metadata={**metadata, "submission_state": "submitted"})
    service._restore_queued_tasks()
    assert service.store.get_task(sent["id"])["status"] == "failed"
    assert (await wait_task(pending["id"]))["submission_state"] == "submitted"
    assert calls[-1] == ("restored", ["saved fixture"]) and len(calls) == 2

    async def check_expired_reference(path, progress_path, payload, success):
        reads = 0
        expired = False

        def read_reference(references):
            nonlocal reads
            assert references
            reads += 1
            if expired:
                raise service.HTTPException(400, "reference expired")
            return ["data:image/png;base64,ZmFrZQ=="]

        service._prepare_reference_images = read_reference
        request_headers = {"Idempotency-Key": "expired-" + path}
        original = await client.post(path, json=payload, headers=request_headers)
        assert original.status_code == success, original.body
        task_id = original.json()["id"]
        expired = True
        assert (await client.post(path, json=payload, headers=request_headers)).json()["id"] == task_id
        conflict = await client.post(path, json={**payload, "prompt": "different"}, headers=request_headers)
        assert conflict.status_code == 409 and reads == 1
        for _ in range(100):
            result = (await client.get(progress_path + task_id)).json()
            if result["status"] == "completed":
                break
            assert result["status"] != "failed", result
            await asyncio.sleep(0.02)
        else:
            raise AssertionError("reference task did not complete")

    ref = "https://example.test/temporary.png"
    await check_expired_reference("/v1/videos", "/v1/videos/", {"prompt": "test", "image_url": ref}, 200)
    await check_expired_reference("/v1/images/tasks", "/v1/images/tasks/", {"prompt": "test", "images": [ref]}, 202)
    await check_expired_reference("/v1/images/generations", "/v1/images/tasks/", {"prompt": "test", "images": [ref], "async": True}, 202)
    await check_expired_reference("/v1/images/edits", "/v1/images/tasks/", {"prompt": "test", "images": [ref], "async": True}, 202)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as home:
        asyncio.run(check(home))
    print("Video idempotency, safe recovery and media signatures passed")
