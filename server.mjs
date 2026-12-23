// Serves the help center page and its MCP server at /api/mcp, following the pattern of AI Connect's
// web-components example: a stateless Streamable HTTP server, one server and transport per request.
// cors.mjs is copied from that example (Apache-2.0) and decides which other origins may call /api/mcp.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { TOOLS, callTool } from './helpdesk.mjs';
import { prepareMcp } from './cors.mjs';

const PORT = Number(process.env.PORT ?? 7108);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? '';

export function helpdeskServer(ticketFile) {
  const server = new Server({ name: 'hosting-helpdesk', version: '0.1.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => callTool(params.name, params.arguments ?? {}, ticketFile));
  return server;
}

async function handleMcp(request, response, ticketFile) {
  if (prepareMcp(request, response, ALLOWED_ORIGIN)) {
    return;
  }
  const server = helpdeskServer(ticketFile);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  response.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(request, response);
}

async function handlePage(response) {
  const page = await readFile(new URL('./index.html', import.meta.url));
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
}

export function startServer(port = PORT, ticketFile) {
  const http = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const handled = pathname === '/api/mcp' ? handleMcp(request, response, ticketFile) : handlePage(response);
    handled.catch((error) => {
      console.error(error);
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  return new Promise((resolve) => http.listen(port, () => resolve(http)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().then(() => console.log(`Help center on http://localhost:${PORT}`));
}
