# awe-and-order — Instagram hashtag search

A small, typed Node.js/TypeScript client for searching **public Instagram
posts by hashtag** via the official **Meta Graph API**.

> ⚠️ **What this can and cannot do.** Meta does not expose a general
> "search all of Instagram" API. The only public search surface is **hashtag
> search**, which returns public media for a given hashtag. It does **not**
> return post owners' usernames, and you may query at most **~30 unique
> hashtags per rolling 7-day window** per Instagram account. Resolving and
> reusing hashtag IDs (this client returns them) helps conserve that quota.

## Quick start

```bash
npm install
cp .env.example .env      # then fill in IG_ACCESS_TOKEN and IG_USER_ID

# search the 10 most recent public posts for #sunset
npm run search -- sunset

# the 5 top (most popular) posts, as raw JSON
npm run search -- "#coffee" --top --limit 5 --json
```

Run the test suite (no credentials needed — uses a mocked fetch):

```bash
npm test
npm run typecheck
```

## Programmatic use

```ts
import { createClientFromEnv } from "awe-and-order";

const client = createClientFromEnv();

// One-shot: resolve hashtag + fetch a page
const { hashtagId, page } = await client.searchHashtag("sunset", {
  edge: "recent", // or "top"
  limit: 25,
});

// Or iterate across pages up to a cap
for await (const media of client.iterateHashtagMedia("coffee", { maxItems: 100 })) {
  console.log(media.permalink, media.like_count);
}
```

## Getting your Meta credentials

You need a **Meta Developer App** and an **Instagram Business or Creator
account** linked to a **Facebook Page**. Personal IG accounts cannot use this
API.

1. **Convert your IG account** to Business/Creator (Instagram app → Settings →
   Account type) and **link it to a Facebook Page**.
2. **Create a Meta app** at <https://developers.facebook.com/apps> → *Create
   App* → add the **Instagram Graph API** product.
3. In the **Graph API Explorer** (<https://developers.facebook.com/tools/explorer>),
   select your app and generate a **User Access Token** with these permissions:
   - `instagram_basic`
   - `pages_show_list`
   - `pages_read_engagement`
   - `instagram_manage_insights`
4. **Find your `IG_USER_ID`** (the numeric Business account ID, not your @handle):
   ```bash
   # 1) list the Pages you manage
   curl "https://graph.facebook.com/v23.0/me/accounts?access_token=SHORT_TOKEN"
   # 2) get the linked IG Business account id for a Page
   curl "https://graph.facebook.com/v23.0/<PAGE_ID>?fields=instagram_business_account&access_token=SHORT_TOKEN"
   ```
   The `instagram_business_account.id` value is your `IG_USER_ID`.
5. **Exchange for a long-lived token** (~60 days) for `IG_ACCESS_TOKEN`:
   ```bash
   curl "https://graph.facebook.com/v23.0/oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=SHORT_TOKEN"
   ```
6. Paste both values into `.env`. **Never commit `.env`** — it is gitignored.

> Going to production (querying hashtags for accounts you don't own) requires
> submitting your app for **App Review** with the permissions above.

## Configuration

| Env var             | Required | Default                      | Description                                              |
| ------------------- | -------- | ---------------------------- | -------------------------------------------------------- |
| `IG_ACCESS_TOKEN`   | yes      | —                            | Long-lived Graph API access token.                       |
| `IG_USER_ID`        | yes      | —                            | Numeric IG Business/Creator account ID (not the handle). |
| `GRAPH_API_VERSION` | no       | `v23.0`                      | Graph API version; bump if Meta deprecates the default.  |
| `GRAPH_API_BASE`    | no       | `https://graph.facebook.com` | API host.                                                |

## Project layout

```
src/
  client.ts   InstagramGraphClient — hashtag id resolution + media edges + pagination
  config.ts   env loading + client factory
  errors.ts   GraphApiError (auth / rate-limit detection)
  types.ts    HashtagMedia and response types
  cli.ts      `npm run search` command-line entry
  index.ts    public exports
test/
  client.test.ts   client behavior against a mocked fetch
```

## License

MIT
