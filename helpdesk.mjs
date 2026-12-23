// The help center's articles, its service status and its four MCP tools. server.mjs serves them to the chat.
// Everything here is plain data and plain functions, so the tests can call them without a server.

import { appendFile, mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';

export const ARTICLES = [
  {
    id: '502-after-plugin-update',
    title: '502 Bad Gateway after updating a plugin or theme',
    tags: ['502', 'bad gateway', 'plugin', 'theme', 'update', 'white screen', 'critical error'],
    summary: 'A plugin or theme update that crashes PHP makes the site answer 502. Turn the plugin off to bring the site back, then update or replace it.',
    steps: [
      'Open the error log in your dashboard (Logs > error.log) and look for "PHP Fatal error". The file path in the line names the plugin or theme, for example wp-content/plugins/fancy-slider.',
      'Turn that plugin off: in SFTP rename its folder, for example fancy-slider to fancy-slider-off, or run: wp plugin deactivate fancy-slider',
      'Reload the site. If it loads, the plugin was the cause. Check for a newer version or ask its developer.',
      'If the error names your theme, switch to a default theme with: wp theme activate twentytwentyfour',
    ],
  },
  {
    id: '504-slow-site',
    title: 'Site is slow or shows 504 Gateway Timeout',
    tags: ['504', 'timeout', 'slow', 'loading', 'hangs', 'php workers', 'speed'],
    summary: 'A 504 means a page took longer than the time limit, usually because one slow plugin or an outside API call holds up PHP.',
    steps: [
      'Note which pages are slow. If only checkout or admin pages are slow, a plugin that calls an outside service is the usual cause.',
      'Open Logs > error.log and look for "upstream timed out". The URL in the line shows which page timed out.',
      'Turn off plugins one at a time on a staging copy to find the slow one: wp plugin deactivate <name>',
      'If every page is slow at busy times, your plan may be running out of PHP workers. Contact support with the times it happens so we can check the worker graph.',
    ],
  },
  {
    id: 'too-many-redirects',
    title: 'ERR_TOO_MANY_REDIRECTS or a redirect loop',
    tags: ['redirect', 'loop', 'too many redirects', 'https', 'ssl', 'cloudflare', 'flexible'],
    summary: 'A redirect loop usually comes from Cloudflare set to Flexible SSL, or from the WordPress Address and Site Address using different http and https settings.',
    steps: [
      'If you use Cloudflare, open SSL/TLS and change the mode from Flexible to Full (strict).',
      'In WordPress, check that both addresses start with https: wp option get home and wp option get siteurl',
      'If they differ, set both to the https address: wp option update home https://example.com and wp option update siteurl https://example.com',
      'Clear your browser cookies for the site and try again in a private window.',
    ],
  },
  {
    id: 'cache-not-working',
    title: 'Changes not showing, or the page cache is not working',
    tags: ['cache', 'caching', 'changes not showing', 'old version', 'cdn', 'clear cache', 'bypass'],
    summary: 'Pages are not cached when the site sets a cookie or a no-cache header on every visit. Old content shows when the cache was not cleared after a change.',
    steps: [
      'To see a change now, clear the cache from your dashboard (Tools > Clear cache) or run: wp cache flush',
      'To check whether a page is cached, run: curl -sI https://example.com and read the x-cache or cf-cache-status header. HIT means cached, MISS or BYPASS means not.',
      'If every visit shows BYPASS, look for a plugin that starts a PHP session or sets a cookie for all visitors, such as some cart or popup plugins.',
    ],
  },
  {
    id: 'database-connection-error',
    title: 'Error establishing a database connection',
    tags: ['database', 'db', 'mysql', 'connection', 'error establishing', 'wp-config'],
    summary: 'WordPress cannot reach the database, usually because the database details in wp-config.php are wrong or too many connections are open.',
    steps: [
      'Check that DB_NAME, DB_USER, DB_PASSWORD and DB_HOST in wp-config.php match the details in your dashboard (Info > Database).',
      'Make sure each of those is defined only once. If DB_HOST appears twice, PHP uses the first one.',
      'Test the connection with: wp db check',
      'If the details are right and the error comes and goes, contact support. Too many open connections need us to look at the server.',
    ],
  },
  {
    id: 'dns-after-migration',
    title: 'Site not loading after moving it to us (DNS)',
    tags: ['dns', 'domain', 'migration', 'moved', 'a record', 'cname', 'www', 'propagation', 'nameservers'],
    summary: 'After a move, the domain must point to our IP address. Old records, a missing www record or a long TTL make the site load from the old host or not at all.',
    steps: [
      'In your DNS provider, set the A record for the domain to the IP address shown in your dashboard (Domains). Remove any other A records for it.',
      'Delete old AAAA records unless we gave you an IPv6 address.',
      'Add www as a CNAME pointing to the domain.',
      'Changes can take up to the old TTL to reach everyone, often a few hours. You can check what the world sees with: dig +short example.com',
    ],
  },
  {
    id: 'brute-force-login',
    title: 'Lots of failed logins or a login attack',
    tags: ['security', 'login', 'brute force', 'attack', 'xmlrpc', 'wp-login', 'hacked', 'bots'],
    summary: 'Bots try passwords on wp-login.php and xmlrpc.php. Strong passwords, two-factor login and blocking xmlrpc stop most of it.',
    steps: [
      'Turn on two-factor login for every administrator.',
      'Block xmlrpc.php if no app or plugin needs it (Tools > Security).',
      'Check the list of administrators for accounts you do not recognise: wp user list --role=administrator',
      'If you think the site was changed by someone else, contact support right away so we can restore a clean backup.',
    ],
  },
  {
    id: 'reset-admin-password',
    title: 'Reset a WordPress admin password',
    tags: ['password', 'reset', 'locked out', 'login', 'admin', 'forgot'],
    summary: 'Use the lost password link on the login page, or reset it from the command line if the email does not arrive.',
    steps: [
      'On the login page, click "Lost your password?" and follow the email.',
      'If the email does not arrive, reset it with WP-CLI: wp user update admin --user_pass="a-new-long-password"',
      'For safety, the support team will never ask you for your password.',
    ],
  },
  {
    id: 'restore-backup',
    title: 'Restore a backup',
    tags: ['backup', 'restore', 'undo', 'rollback', 'deleted', 'broke'],
    summary: 'Daily backups are kept for 14 days. You can restore the whole site or only the files or only the database.',
    steps: [
      'Open Backups in your dashboard and pick the date before the problem started.',
      'Choose Restore to staging first if you want to check it before replacing the live site.',
      'A restore replaces changes made after that date, such as new orders or comments. Export those first if you need them.',
    ],
  },
  {
    id: 'disk-full',
    title: 'Out of disk space',
    tags: ['disk', 'space', 'storage', 'full', 'quota', 'no space left'],
    summary: 'A full disk stops uploads, updates and backups. Old backups inside wp-content and large log files are the usual cause.',
    steps: [
      'See what is using the space with: du -sh wp-content/* | sort -h',
      'Delete backup files that a plugin saved inside wp-content, after downloading any you need.',
      'If the disk is still full, contact support. We will check the server and can add space to your plan.',
    ],
  },
];

// What the status page shows. In a real help center this comes from the monitoring system.
export const STATUS = {
  updated: '2026-12-24T09:00:00Z',
  components: [
    { name: 'Websites', status: 'operational' },
    { name: 'Dashboard', status: 'operational' },
    { name: 'Email delivery', status: 'degraded', note: 'Some password reset emails are delayed by up to 30 minutes. Fix in progress.' },
    { name: 'Backups', status: 'operational' },
  ],
};

// A few words visitors use that the articles say differently.
const SYNONYMS = {
  down: ['502', 'error', 'loading'],
  crashed: ['502', 'critical'],
  slow: ['504', 'slow'],
  loop: ['redirect'],
  redirecting: ['redirect'],
  ssl: ['https', 'ssl'],
  hacked: ['security', 'attack'],
  locked: ['password', 'login'],
  storage: ['disk', 'space'],
  domain: ['dns', 'domain'],
};
const STOP = new Set('a an the my is it to of and or on in at for with i me we our can cant not after why how what does do site website wordpress page help please'.split(' '));

function words(text) {
  return String(text).toLowerCase().match(/[a-z0-9-]+/g)?.filter((w) => w.length > 1 && !STOP.has(w)) ?? [];
}

function stem(word) {
  return word.replace(/(ing|ed|es|s)$/, '') || word;
}

// Scores each article by where the query's words appear: title counts most, then tags, then the summary.
export function searchHelp(query, limit = 3) {
  const terms = words(query).flatMap((w) => [w, ...(SYNONYMS[w] ?? [])]);
  if (terms.length === 0) {
    return [];
  }
  const stems = new Set(terms.map(stem));
  const scored = ARTICLES.map((a) => {
    const title = new Set(words(a.title).map(stem));
    const tags = new Set(a.tags.flatMap(words).map(stem));
    const summary = new Set(words(a.summary).map(stem));
    let score = 0;
    for (const s of stems) {
      if (title.has(s)) score += 3;
      if (tags.has(s)) score += 2;
      if (summary.has(s)) score += 1;
    }
    return { id: a.id, title: a.title, summary: a.summary, score };
  });
  return scored.filter((a) => a.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

export function getArticle(id) {
  return ARTICLES.find((a) => a.id === id) ?? null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URGENT = /(down|hacked|offline|not loading|lost|deleted|502|500|database)/i;

// Checks a ticket before it is saved. Every problem is returned at once, so the model can fix them in one go.
export function validateTicket(args) {
  const problems = [];
  if (!EMAIL.test(String(args.email ?? ''))) problems.push('email must be a valid address, such as name@example.com');
  if (!String(args.site ?? '').trim()) problems.push('site must name the website, such as example.com');
  const summary = String(args.summary ?? '').trim();
  if (summary.length < 15) problems.push('summary must describe the problem in at least 15 characters');
  return problems;
}

// Opens a ticket and returns its number. The ticket keeps the articles the visitor already tried, so the
// engineer who picks it up does not ask them to repeat those steps.
export async function openTicket(args, file = new URL('./data/tickets.jsonl', import.meta.url)) {
  const problems = validateTicket(args);
  if (problems.length) {
    return { error: problems.join('; ') };
  }
  const ticket = {
    id: 'HD-' + randomBytes(3).toString('hex').toUpperCase(),
    created: new Date().toISOString(),
    email: String(args.email).trim(),
    site: String(args.site).trim(),
    summary: String(args.summary).trim(),
    tried: Array.isArray(args.articles_tried) ? args.articles_tried.filter((id) => getArticle(id)) : [],
    priority: URGENT.test(String(args.summary)) ? 'high' : 'normal',
  };
  await mkdir(new URL('.', file), { recursive: true });
  await appendFile(file, JSON.stringify(ticket) + '\n');
  return { ticket };
}

export const TOOLS = [
  {
    name: 'search_help',
    description: 'Search the help center for articles about a problem. Returns up to 3 matches with a short summary. Search before answering any support question.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'The problem in the visitor\'s words, such as "site shows 502 after update".' } },
      required: ['query'],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_article',
    description: 'Get the full steps of one help article by its id, as returned by search_help.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', enum: ARTICLES.map((a) => a.id) } },
      required: ['id'],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'service_status',
    description: 'Current status of the hosting services. Check it when a visitor reports something that might be a wider outage, such as emails not arriving.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'open_ticket',
    description: 'Open a support ticket for a human engineer. Only use it when the articles did not solve the problem and the visitor agrees. Ask for their email and site first.',
    inputSchema: {
      type: 'object',
      properties: {
        email: { type: 'string', description: 'The visitor\'s email for replies.' },
        site: { type: 'string', description: 'The website with the problem, such as example.com.' },
        summary: { type: 'string', description: 'What is wrong, what the visitor sees and when it started.' },
        articles_tried: { type: 'array', items: { type: 'string' }, description: 'Ids of the articles the visitor already followed.' },
      },
      required: ['email', 'site', 'summary'],
    },
  },
];

// Runs one tool call and returns the MCP result. Errors come back as text the model can read and correct.
export async function callTool(name, args = {}, ticketFile) {
  const text = (value) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }] });
  const fail = (message) => ({ isError: true, content: [{ type: 'text', text: message }] });
  switch (name) {
    case 'search_help': {
      const found = searchHelp(args.query ?? '');
      return found.length ? text(found) : text('No article matches. Ask the visitor for the exact error message, or offer to open a ticket.');
    }
    case 'get_article': {
      const article = getArticle(args.id);
      return article ? text(article) : fail(`No article with id ${JSON.stringify(args.id)}. Use an id from search_help.`);
    }
    case 'service_status':
      return text(STATUS);
    case 'open_ticket': {
      const result = await openTicket(args, ticketFile);
      return 'error' in result ? fail(result.error) : text(result.ticket);
    }
    default:
      return fail(`Unknown tool ${name}`);
  }
}
