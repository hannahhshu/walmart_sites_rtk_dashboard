import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const verifySnapshot = process.argv.includes('--verify-snapshot');
const files = [...new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {cwd:root,encoding:'utf8'}).split('\0').filter(Boolean))];
const failures = [];
const signatures = [
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ['Slack webhook', /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]{16,}/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  ['API secret', /\bsk-(?:proj-)?[A-Za-z0-9_-]{30,}\b/],
  ['Private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
];

function checkCodes(value, file) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (/^lock_?code$/i.test(key) && (typeof child === 'string' || typeof child === 'number') &&
        !['', '***', '•••', 'Not recorded'].includes(String(child))) failures.push(`${file}: populated lock-code field`);
    else if (child && typeof child === 'object') checkCodes(child, file);
  }
}

for (const file of files) {
  if (/(^|\/)(?:node_modules|dist|\.wrangler|\.sites-runtime|\.git)(\/|$)/.test(file) ||
      /(?:^|\/)(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?)$/.test(file) && !file.endsWith('.env.example') ||
      /\.(?:pem|key|sqlite3?|db|tsbuildinfo)$/.test(file)) failures.push(`${file}: forbidden generated/secret path`);
  const absolute = path.join(root,file);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) continue;
  const buffer = fs.readFileSync(absolute);
  if (buffer.includes(0)) continue;
  const text = buffer.toString('utf8');
  for (const [label, expression] of signatures) if (expression.test(text)) failures.push(`${file}: ${label} pattern`);
  if (file.endsWith('.json')) { try { checkCodes(JSON.parse(text),file); } catch {} }
}

const snapshot = JSON.parse(fs.readFileSync(path.join(root,'docs/site-source-snapshot.json'),'utf8'));
const corrections = new Set([...(snapshot.documentationCorrections || []), ...(snapshot.handoffTestCorrections || [])]);
for (const entry of verifySnapshot ? snapshot.files : []) {
  if (corrections.has(entry.path)) continue;
  const file = path.join(root,'site',entry.path);
  if (!fs.existsSync(file) || crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== entry.sha256) failures.push(`site/${entry.path}: differs from captured published source`);
}

// Check local links in handoff documents. Do not fetch external URLs.
const documents = ['README.md','AGENTS.md',...fs.readdirSync(path.join(root,'docs')).filter(x=>x.endsWith('.md')).map(x=>'docs/'+x),'site/docs/cloud-tower-monitor.md','site/docs/slack-lock-code-cleanup.md'];
for (const file of documents) {
  const text = fs.readFileSync(path.join(root,file),'utf8');
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].split('#')[0];
    if (!target || /^[a-z]+:|^#/.test(target)) continue;
    if (!fs.existsSync(path.resolve(root,path.dirname(file),decodeURIComponent(target)))) failures.push(`${file}: broken local link ${target}`);
  }
}

if (failures.length) {
  console.error('Handoff checks failed (values intentionally omitted):\n'+[...new Set(failures)].map(x=>' - '+x).join('\n'));
  process.exitCode = 1;
} else console.log(`Checked ${files.length} files; ${verifySnapshot ? 'source snapshot matches except declared documentation corrections; ' : ''}no recognized secret patterns, populated JSON lock-code fields, or broken handoff links.`);
