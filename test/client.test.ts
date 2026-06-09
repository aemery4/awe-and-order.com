import { test } from "node:test";
import assert from "node:assert/strict";
import { InstagramGraphClient } from "../src/client.js";
import { GraphApiError } from "../src/errors.js";

/** Build a fake fetch that returns queued JSON responses and records calls. */
function fakeFetch(responses: Array<{ status?: number; body: unknown }>) {
  const calls: string[] = [];
  const queue = [...responses];
  const impl = (async (url: string | URL) => {
    calls.push(url.toString());
    const next = queue.shift() ?? { status: 200, body: { data: [] } };
    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

function makeClient(fetchImpl: typeof fetch) {
  return new InstagramGraphClient({
    accessToken: "TOKEN",
    igUserId: "12345",
    apiVersion: "v23.0",
    fetchImpl,
  });
}

test("getHashtagId resolves the first match id", async () => {
  const { impl, calls } = fakeFetch([{ body: { data: [{ id: "999" }] } }]);
  const client = makeClient(impl);

  const id = await client.getHashtagId("#sunset");
  assert.equal(id, "999");

  const url = new URL(calls[0]!);
  assert.equal(url.pathname, "/v23.0/ig_hashtag_search");
  assert.equal(url.searchParams.get("q"), "sunset", "strips leading #");
  assert.equal(url.searchParams.get("user_id"), "12345");
  assert.equal(url.searchParams.get("access_token"), "TOKEN");
});

test("getHashtagId throws when no hashtag matches", async () => {
  const { impl } = fakeFetch([{ body: { data: [] } }]);
  const client = makeClient(impl);
  await assert.rejects(() => client.getHashtagId("nope"), /no hashtag found/);
});

test("searchHashtag resolves id then reads the chosen edge", async () => {
  const { impl, calls } = fakeFetch([
    { body: { data: [{ id: "777" }] } },
    { body: { data: [{ id: "m1", caption: "hi" }], paging: {} } },
  ]);
  const client = makeClient(impl);

  const { hashtagId, page } = await client.searchHashtag("coffee", { edge: "top", limit: 5 });
  assert.equal(hashtagId, "777");
  assert.equal(page.data[0]!.id, "m1");

  const mediaUrl = new URL(calls[1]!);
  assert.equal(mediaUrl.pathname, "/v23.0/777/top_media");
  assert.equal(mediaUrl.searchParams.get("limit"), "5");
  assert.ok(mediaUrl.searchParams.get("fields")!.includes("permalink"));
});

test("iterateHashtagMedia walks pages and respects maxItems", async () => {
  const { impl } = fakeFetch([
    { body: { data: [{ id: "h" }] } }, // hashtag id
    { body: { data: [{ id: "a" }, { id: "b" }], paging: { cursors: { after: "CURSOR" } } } },
    { body: { data: [{ id: "c" }, { id: "d" }], paging: {} } },
  ]);
  const client = makeClient(impl);

  const ids: string[] = [];
  for await (const item of client.iterateHashtagMedia("x", { maxItems: 3 })) {
    ids.push(item.id);
  }
  assert.deepEqual(ids, ["a", "b", "c"], "stops at maxItems across pages");
});

test("surfaces Graph API errors with code + auth detection", async () => {
  const { impl } = fakeFetch([
    { status: 400, body: { error: { message: "Invalid OAuth token", code: 190, fbtrace_id: "abc" } } },
  ]);
  const client = makeClient(impl);

  await assert.rejects(
    () => client.getHashtagId("x"),
    (err: unknown) => {
      assert.ok(err instanceof GraphApiError);
      assert.equal(err.code, 190);
      assert.equal(err.isAuthError, true);
      assert.equal(err.fbtraceId, "abc");
      return true;
    },
  );
});
