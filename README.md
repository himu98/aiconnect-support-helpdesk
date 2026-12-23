# AI Connect Support Help Desk

A hosting company's help center with an [AI Connect](https://github.com/tensorpass/aiconnect) chat. Visitors describe their problem. The chat searches the help articles, walks them through the fix, checks the service status page, and opens a ticket for an engineer when the articles don't solve it.

The chat answers on each visitor's own AI account through AI Wallet, so the help center pays nothing per answer and holds no provider key. The help center's knowledge stays on its own server, behind four MCP tools.

I built it to see how AI Connect works for the job I know best: first-line technical support. "Northlight Hosting" is made up. The ten articles are real fixes for the problems a managed WordPress host sees most (502s, timeouts, redirect loops, caching, DNS after a move, database errors, login attacks, backups and disk space), with the exact WP-CLI and shell commands.

## Run it on your computer

The help center runs on your own computer. Nothing is hosted, so `localhost:7108` only works while the server below is running.

**1. Install Node.js.** Open a terminal (PowerShell on Windows, Terminal on Mac) and check:

```bash
node -v
```

If you see a version such as `v22.x`, go on. If the command is not recognised, install the LTS version from [nodejs.org](https://nodejs.org), then close and reopen the terminal.

**2. Download the project and start it.**

```bash
git clone https://github.com/himu98/aiconnect-support-helpdesk
cd aiconnect-support-helpdesk
npm install
npm start
```

No Git? On this GitHub page click **Code > Download ZIP**, unzip it, open a terminal in the unzipped folder and run `npm install` then `npm start`.

When it's ready, the terminal prints:

```
Help center on http://localhost:7108
```

**3. Open the page.** Go to http://localhost:7108 in your browser. Keep the terminal open: closing it stops the server, and the page then shows "This site can't be reached".

**4. Connect an AI account.** Add [AI Wallet](https://chromewebstore.google.com/detail/ai-wallet/gkmgamdkmlidbjfmheeghkcjdofdafge) to Chrome (or [Firefox](https://addons.mozilla.org/en-US/firefox/addon/ai-wallet/)), connect your ChatGPT, Claude, Gemini or other account in it, reload the page and click one of the suggested questions.

**Optional: a site key.** For free answers without a wallet and the other site-key features, create a key with `npx @tensorpass/aiconnect site-key yourdomain.com` and put it in `data-site-key` on the script tag in `index.html`. The key works on localhost too.

### If something goes wrong

| What you see | What to do |
|---|---|
| "This site can't be reached" / `ERR_CONNECTION_REFUSED` | The server isn't running. Run `npm start` in the project folder and keep the terminal open. |
| `node` or `npm` "is not recognized" | Install Node.js from nodejs.org, then open a new terminal. |
| `git` "is not recognized" | Install Git from git-scm.com, or use Code > Download ZIP. |
| `EADDRINUSE` when starting | Port 7108 is taken. Start on another port: `PORT=7200 npm start` (Mac/Linux) or `$env:PORT=7200; npm start` (PowerShell), then open that port. |
| The chat asks you to connect | Install AI Wallet and connect an account, or add a site key. |

## The four tools

| Tool | What it does | Read only |
|---|---|---|
| `search_help` | Finds up to 3 articles for the visitor's words. Scores title, tags and summary, and maps everyday words to the articles' terms ("down" to 502, "loop" to redirect). | yes |
| `get_article` | Returns one article's full steps. Its `id` parameter is an enum of the real ids, so the model can't ask for an article that doesn't exist. | yes |
| `service_status` | The status page, so a report like "my reset email never arrived" is checked against a known email delay before anyone debugs the site. | yes |
| `open_ticket` | Saves a ticket with the visitor's email, site, problem and the articles they already tried, and flags words like "down" or "hacked" as high priority. | no |

The three read-only tools carry `readOnlyHint`, so a client may run them without asking. `open_ticket` writes, so it doesn't.

## How a conversation goes

1. Visitor: "My site shows 502 after I updated a plugin."
2. The chat calls `search_help`, then `get_article` for `502-after-plugin-update`, and gives the steps: find the plugin in error.log, rename its folder or run `wp plugin deactivate`, reload.
3. Visitor: "Still broken."
4. The chat offers a ticket, asks for an email and the site, and calls `open_ticket` with `articles_tried: ["502-after-plugin-update"]`. The engineer who opens it can see what was already done.

## Decisions I made, from a support point of view

- **Answers come from the articles, not from the model's memory.** The system prompt tells the chat to search before every answer and quote commands exactly. A wrong command in a support reply costs more than a slow one.
- **Tool errors are text the model can fix.** A bad article id or a ticket with a missing email comes back as one message listing every problem, so the model asks the visitor once instead of failing three times.
- **Tickets keep what was tried.** The most common annoyance in support is being asked to repeat steps.
- **The chat never asks for passwords.** It says so in the system prompt and in the password article.
- **Check the status page first.** Several reports about one thing are often one outage, and it saves debugging a site that isn't broken.

## Tests

```bash
npm test
```

Ten tests: the search finds the right article for eight common questions, the schemas match the data, read-only hints are set, ticket validation returns every problem at once, and tool errors come back as text. Two tests start the real server and use the MCP SDK's own client over Streamable HTTP, the way the chat does: listing the tools, calling each one, opening a ticket, and checking that another origin gets a 403. CI runs them on Ubuntu and Windows.

## Files

```
index.html     the help center page and the <aiconnect-chat> element
server.mjs     serves the page and the MCP server at /api/mcp
helpdesk.mjs   articles, status, search, tickets and the four tools
cors.mjs       origin checks, copied from AI Connect's web-components example (Apache-2.0, see NOTICE)
test/          unit tests and end-to-end MCP tests
```

Tickets are written to `data/tickets.jsonl`, which git ignores because it holds visitors' emails.

## Limits

- The search is keyword based. For a real help center with hundreds of articles I'd swap in the site's existing search or an embedding index behind the same `search_help` tool.
- Tickets go to a local file. In production `open_ticket` would call the helpdesk's API (Zendesk, Help Scout, Freshdesk).
- I tested the MCP server with the SDK's client. The full chat needs a browser with AI Wallet and a connected account.

MIT licence, apart from `cors.mjs` (Apache-2.0, see NOTICE).
