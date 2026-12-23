import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ARTICLES, TOOLS, searchHelp, getArticle, validateTicket, openTicket, callTool } from '../helpdesk.mjs';

const top = (q) => searchHelp(q)[0]?.id;
const tmpFile = async () => pathToFileURL(join(await mkdtemp(join(tmpdir(), 'hd-')), 'tickets.jsonl'));

test('common questions find the right article first', () => {
  assert.equal(top('My site shows 502 after I updated a plugin'), '502-after-plugin-update');
  assert.equal(top('stuck in a redirect loop with cloudflare'), 'too-many-redirects');
  assert.equal(top('pages are really slow and time out'), '504-slow-site');
  assert.equal(top('error establishing a database connection'), 'database-connection-error');
  assert.equal(top('I moved my domain and nothing loads'), 'dns-after-migration');
  assert.equal(top('changes are not showing, old version'), 'cache-not-working');
  assert.equal(top('locked out, forgot my password'), 'reset-admin-password');
  assert.equal(top('no space left on disk'), 'disk-full');
});

test('search returns at most 3 results and nothing for unrelated words', () => {
  assert.ok(searchHelp('site error loading slow redirect').length <= 3);
  assert.deepEqual(searchHelp('banana smoothie'), []);
  assert.deepEqual(searchHelp(''), []);
});

test('every article has steps and a unique id, and get_article finds it', () => {
  const ids = ARTICLES.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const a of ARTICLES) {
    assert.ok(a.steps.length >= 2, a.id);
    assert.equal(getArticle(a.id).title, a.title);
  }
  assert.equal(getArticle('nope'), null);
});

test('the get_article schema lists exactly the article ids', () => {
  const tool = TOOLS.find((t) => t.name === 'get_article');
  assert.deepEqual(tool.inputSchema.properties.id.enum, ARTICLES.map((a) => a.id));
});

test('read-only tools are marked so the client can run them without asking', () => {
  const readOnly = TOOLS.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name);
  assert.deepEqual(readOnly.sort(), ['get_article', 'search_help', 'service_status']);
});

test('a ticket with bad fields lists every problem at once', () => {
  const problems = validateTicket({ email: 'nope', site: '', summary: 'broken' });
  assert.equal(problems.length, 3);
});

test('a valid ticket is saved with priority and only real article ids', async () => {
  const file = await tmpFile();
  const { ticket } = await openTicket({
    email: 'sam@example.com', site: 'example.com',
    summary: 'Site is down with a 502 since 9am today',
    articles_tried: ['502-after-plugin-update', 'made-up-id'],
  }, file);
  assert.match(ticket.id, /^HD-[0-9A-F]{6}$/);
  assert.equal(ticket.priority, 'high');
  assert.deepEqual(ticket.tried, ['502-after-plugin-update']);
  const saved = JSON.parse((await readFile(file, 'utf8')).trim());
  assert.equal(saved.id, ticket.id);
});

test('tool errors come back as readable text, not exceptions', async () => {
  const unknown = await callTool('delete_everything', {});
  assert.equal(unknown.isError, true);
  const badId = await callTool('get_article', { id: 'x' });
  assert.match(badId.content[0].text, /Use an id from search_help/);
  const empty = await callTool('search_help', { query: 'banana' });
  assert.match(empty.content[0].text, /offer to open a ticket/);
});
