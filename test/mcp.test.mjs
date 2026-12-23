// Starts the real server and talks to it with the MCP SDK's client over Streamable HTTP, the way the
// AI Connect chat does from the page.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startServer } from '../server.mjs';

test('the MCP server lists the four tools and answers calls end to end', async () => {
  const file = pathToFileURL(join(await mkdtemp(join(tmpdir(), 'hd-')), 'tickets.jsonl'));
  const http = await startServer(0, file);
  const { port } = http.address();
  const client = new Client({ name: 'test', version: '0.0.0' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://localhost:${port}/api/mcp`)));
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name), ['search_help', 'get_article', 'service_status', 'open_ticket']);

    const search = await client.callTool({ name: 'search_help', arguments: { query: 'too many redirects' } });
    assert.equal(JSON.parse(search.content[0].text)[0].id, 'too-many-redirects');

    const status = await client.callTool({ name: 'service_status', arguments: {} });
    assert.match(status.content[0].text, /Email delivery/);

    const ticket = await client.callTool({ name: 'open_ticket', arguments: { email: 'a@b.co', site: 'b.co', summary: 'Checkout page shows a blank screen' } });
    assert.match(JSON.parse(ticket.content[0].text).id, /^HD-/);
  } finally {
    await client.close();
    await new Promise((r) => http.close(r));
  }
});

test('the page is served with the chat element and the MCP address', async () => {
  const http = await startServer(0);
  const { port } = http.address();
  try {
    const page = await (await fetch(`http://localhost:${port}/`)).text();
    assert.match(page, /<aiconnect-chat[^>]*mcp="\/api\/mcp"/);
    const other = await fetch(`http://localhost:${port}/api/mcp`, { method: 'POST', headers: { origin: 'https://evil.example' } });
    assert.equal(other.status, 403);
  } finally {
    await new Promise((r) => http.close(r));
  }
});
