# n8n-nodes-serpbit

Google in n8n: Search with the AI Overview and the first results' text, News, Images, Videos, Shopping and each
product's stores, Maps, Autocomplete and AI Mode, served by [Serpbit](https://serpbit.com) from Google's own results
pages. The node runs in workflows and as a tool of n8n's AI Agent.

## Install

On a self-hosted n8n, an owner or admin opens **Settings → Community Nodes → Install**, enters `n8n-nodes-serpbit`,
ticks the box about unverified code and installs it. n8n Cloud offers only the community nodes n8n has verified, and
this one is not verified yet.

Without the settings page, in n8n's Docker container:

```sh
docker exec -it n8n sh
mkdir -p ~/.n8n/nodes && cd ~/.n8n/nodes
npm install n8n-nodes-serpbit
```

Then restart n8n.

n8n 2.50 warns at start that a later version will stop installing unverified community packages by default. On such
a version, set `N8N_UNVERIFIED_PACKAGES_ENABLED=true` to install this node before n8n verifies it.

## Credentials

Make a key at https://app.serpbit.com/keys. In n8n, add a **Serpbit API** credential and paste the key. The node
sends it in the `X-API-Key` header to `https://api.serpbit.com`.

The credential's test asks for a search with no query. The API refuses it either way, and refusals are free: 401 for a
key that is not valid, 400 for one that is. So the test costs no credits.

## Operations

| Resource | Operation | API | Credits | Split Into Items gives one item per |
|---|---|---|---|---|
| Google | Search | `GET /v1/search` | 1 a page, 1 more a page read | `organic[]` |
| Google | News | `GET /v1/news` | 1 a page, 1 more an article read | `news[]` |
| Google | Images | `GET /v1/images` | 2 a page | `images[]` |
| Google | Videos | `GET /v1/videos` | 1 a page | `videos[]` |
| Google | Shopping | `GET /v1/shopping` | 2 a page | `shopping[]` |
| Google | Shopping Product | `GET /v1/shopping/product` | 1 | `sellers[]` |
| Google | Maps | `GET /v1/maps` | 1 a page | `places[]` |
| Google | Autocomplete | `GET /v1/autocomplete` | 1 | `suggestions[]` |
| Google | AI Mode | `GET /v1/ai-mode` | 2 | – |
| Google | Custom Search | `GET /customsearch/v1` | 1 a page, 2 for pictures | `items[]` |
| Batch | Create | `POST /v1/batches` | each call's own | – |
| Batch | Get | `GET /v1/batches/{id}` | free | – |
| Batch | Get Results | `GET /v1/batches/{id}/results` | free | always one per call |

Each operation needs one field: the query, the text, the question or the product. Everything else is under **Options**,
named and defaulting as the [API reference](https://serpbit.com/docs/) has it: Country (`gl`), Language (`hl`),
Location, Device, Pages, Time Range (`tbs`), Content (`content`, the first results' pages as text) and the rest. An
option you don't add is not sent, so the API's default applies. Failed calls are free.

## Output

- **JSON** (the default) is the API's answer as one item. **Split Into Items**, under Options, gives each result its
  own item, so the next node runs once per result (a row in Google Sheets, say). The answer's other blocks, such as the
  AI Overview and People also ask, are left out then, and an answer with no results gives no items.
- **Markdown** (`output=md`) is one item, `{ "markdown": "…" }`: the same answer written for a language model to read.
- A search Google has no results for costs nothing and does not stop the workflow. With JSON it is one item with an
  empty `organic` and the API's reason (`"error": "no_results"`, `message`, `request_id`); with Split Into Items, no
  items; with Markdown, `{ "markdown": "No results. …" }`.

A refusal stops the node with the API's message, such as `lr is lang_ and a language code (lang_de, lang_zh-TW), up to
five joined by "|"`, and its request ID. With **Settings → On Error → Continue** it becomes an item instead.

## With the AI Agent

n8n offers the node as a tool, **Serpbit Tool**: in the AI Agent's **Tool** connector, search for Serpbit and pick an
operation. Beside Query, choose **Let the model define this parameter**, and the model writes the query each time it
calls the tool. Set **Output** to Markdown, the format Serpbit's MCP server gives agents too.

## Example workflow

Copy this and paste it into an empty n8n canvas. It searches Google for "espresso grinder" as seen from Germany, gives
each organic result its own item, and keeps the position, title and link.

```json
{
  "nodes": [
    { "name": "Start", "type": "n8n-nodes-base.manualTrigger", "typeVersion": 1, "position": [0, 0], "parameters": {} },
    {
      "name": "Serpbit",
      "type": "n8n-nodes-serpbit.serpbit",
      "typeVersion": 1,
      "position": [220, 0],
      "parameters": {
        "resource": "google",
        "operation": "search",
        "q": "espresso grinder",
        "searchOptions": { "gl": "de", "hl": "de", "split": true }
      }
    },
    {
      "name": "Keep Fields",
      "type": "n8n-nodes-base.set",
      "typeVersion": 3.4,
      "position": [440, 0],
      "parameters": {
        "mode": "manual",
        "includeOtherFields": false,
        "assignments": {
          "assignments": [
            { "id": "1", "name": "position", "type": "number", "value": "={{ $json.position }}" },
            { "id": "2", "name": "title", "type": "string", "value": "={{ $json.title }}" },
            { "id": "3", "name": "url", "type": "string", "value": "={{ $json.url }}" }
          ]
        }
      }
    }
  ],
  "connections": {
    "Start": { "main": [[{ "node": "Serpbit", "type": "main", "index": 0 }]] },
    "Serpbit": { "main": [[{ "node": "Keep Fields", "type": "main", "index": 0 }]] }
  }
}
```

Open the Serpbit node, pick your Serpbit API credential, and run the workflow. It costs 1 credit.

## Many searches at once

A batch takes up to 1,000 calls in one request and runs them in the background, each billed as it would be alone. To
make one batch of a whole list (rows of a sheet, say), give **Requests** an expression over all the input items and
set the node's **Settings → Execute Once**, so that the list makes one batch and not one for each row:

```
{{ $input.all().map((item, i) => ({ path: "/v1/search", params: { q: item.json.keyword }, id: String(i) })) }}
```

With a **Webhook URL** under Additional Fields (an n8n Webhook trigger's production URL, for example), each answer is
posted there as it comes. Without one, read them with **Get Results**, which gives one item per call, or the first
**Limit** of them. Answers are kept for 24 hours after the batch ends.

Checked on n8n 2.50.7. The free plan gives 1,000 credits a month, with no card.
