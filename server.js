import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRtkTowers, getSnowflakeLoginUrl, loadLocalEnvironment } from './snowflake.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const publicDir = join(root, 'public');
const dataFile = join(root, 'data', 'sites.json');
const towerSnapshotFile = join(root, 'data', 'rtk-towers.json');
const towerDockZipFile = join(root, 'data', 'tower-dock-zips.json');
const towerSiteInfoFile = join(root, 'data', 'tower-site-info.json');
await loadLocalEnvironment(join(root, '.env'));
const port = Number(process.env.PORT || 3000);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

async function getSites() {
  const [sites, dockZipSuffixes, siteInfoByTower] = await Promise.all([
    readFile(dataFile, 'utf8').then(JSON.parse),
    readFile(towerDockZipFile, 'utf8').then(JSON.parse),
    readFile(towerSiteInfoFile, 'utf8').then(JSON.parse),
  ]);
  for (const site of sites) {
    if (site.towerPosition === undefined && site.towerRaised !== undefined) {
      site.towerPosition = site.towerRaised === 'Unraised' ? 'Lowered' : site.towerRaised;
    }
    const towerInfo = siteInfoByTower[site.towerId];
    if (towerInfo) {
      site.siteName = towerInfo.siteName;
      const segments = towerInfo.siteName.split('/');
      const store = segments.at(-1).match(/^Walmart-(.+)$/);
      site.siteId = store ? `Walmart - ${store[1]} (${segments.at(-2)})` : segments.at(-1);
      site.tags = towerInfo.tags;
    }
    const towerDockZipSuffixes = dockZipSuffixes[site.towerId];
    if (!towerDockZipSuffixes) continue;
    site.dockZipIds = Object.fromEntries(Object.entries(towerDockZipSuffixes).map(([dockId, suffixes]) => [
      dockId,
      suffixes.map(suffix => `p2-zip-${suffix}`),
    ]));
    site.dockIds = Object.keys(site.dockZipIds);
    site.zips = [...new Set(Object.values(site.dockZipIds).flat())];
  }
  return sites.filter(site => siteInfoByTower[site.towerId]);
}

async function getTowerSnapshot() {
  return JSON.parse(await readFile(towerSnapshotFile, 'utf8'));
}

async function addDockIds(rows) {
  const sites = await getSites();
  const dataByTower = new Map(sites.flatMap(site => {
    const towerIds = site.towerIds?.length ? site.towerIds : site.towerId ? [site.towerId] : [];
    const dockIds = site.dockIds || (site.dock ? [site.dock] : []);
    const dockZips = Object.entries(site.dockZipIds || {}).map(([dockId, zipIds]) => ({ dockId, zipIds }));
    return towerIds.map(towerId => [String(towerId), {
      dockIds,
      dockZips,
      siteRecordId: site.id,
      towerPosition: site.towerPosition || '',
      siteName: site.siteName,
      tags: site.tags,
    }]);
  }));
  return rows.map(row => ({
    ...row,
    DOCK_IDS: dataByTower.get(String(row.TOWER_ID))?.dockIds || [],
    DOCK_ZIPS: dataByTower.get(String(row.TOWER_ID))?.dockZips || [],
    SITE_RECORD_ID: dataByTower.get(String(row.TOWER_ID))?.siteRecordId || '',
    TOWER_POSITION: dataByTower.get(String(row.TOWER_ID))?.towerPosition || '',
    SITE: dataByTower.get(String(row.TOWER_ID))?.siteName || row.SITE,
    TAGS: dataByTower.get(String(row.TOWER_ID))?.tags || row.TAGS,
  }));
}

async function saveSites(sites) {
  await writeFile(dataFile, JSON.stringify(sites, null, 2) + '\n', 'utf8');
}

function send(res, status, value) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(value));
}

async function bodyJson(req) {
  let body = '';
  for await (const chunk of req) body += chunk;
  if (body.length > 1_000_000) throw new Error('Request body is too large.');
  return JSON.parse(body || '{}');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  try {
    if (url.pathname === '/api/snowflake-login' && req.method === 'GET') {
      return send(res, 200, { url: getSnowflakeLoginUrl() });
    }

    if (url.pathname === '/api/rtk-towers/snapshot' && req.method === 'GET') {
      const snapshot = await getTowerSnapshot();
      return send(res, 200, { ...snapshot, rows: await addDockIds(snapshot.rows) });
    }

    if (url.pathname === '/api/rtk-towers' && req.method === 'GET') {
      try {
        return send(res, 200, { rows: await addDockIds(await getRtkTowers()), source: 'snowflake' });
      } catch (error) {
        try {
          const snapshot = await getTowerSnapshot();
          console.error('Live Snowflake tower query failed' + (error.code ? ` (${error.code})` : '.'));
          return send(res, 200, {
            rows: await addDockIds(snapshot.rows),
            source: 'saved-snapshot',
            importedAt: snapshot.importedAt,
            warning: error.code === '390191'
              ? 'Live Snowflake sign-in failed because the identity-provider user does not match SF_USERNAME.'
              : 'Live Snowflake data is unavailable; showing the saved snapshot.',
          });
        } catch (snapshotError) {
          if (error.code === 'SNOWFLAKE_CONFIG_MISSING') {
            return send(res, 503, { error: error.message });
          }
          throw snapshotError;
        }
      }
    }

    if (url.pathname === '/api/sites' && req.method === 'GET') {
      return send(res, 200, await getSites());
    }

    const match = url.pathname.match(/^\/api\/sites\/([^/]+)$/);
    if (match && req.method === 'PATCH') {
      const sites = await getSites();
      const index = sites.findIndex(site => site.id === decodeURIComponent(match[1]));
      if (index < 0) return send(res, 404, { error: 'Site not found.' });

      const input = await bodyJson(req);
      const site = sites[index];
      if (input.units !== undefined) {
        if (!Array.isArray(input.units)) return send(res, 400, { error: 'A unit status list must be an array.' });
        const statuses = new Map(input.units.map(unit => [String(unit.id), unit.status]));
        if (statuses.size !== site.units.length || site.units.some(unit => !statuses.has(String(unit.id)))) {
          return send(res, 400, { error: 'Unit records cannot be added or removed here.' });
        }
        if ([...statuses.values()].some(status => !['Choose', 'Down', 'In progress', 'Active'].includes(status))) {
          return send(res, 400, { error: 'Unit status must be Choose, Active, Down, or In progress.' });
        }
        site.units = site.units.map(unit => ({ ...unit, status: statuses.get(String(unit.id)) }));
      }

      const towerPosition = input.towerPosition ?? input.towerRaised;
      if (towerPosition !== undefined) {
        const normalizedPosition = towerPosition === 'Unraised' ? 'Lowered' : towerPosition;
        if (!['', 'Raised', 'Lowered'].includes(normalizedPosition)) {
          return send(res, 400, { error: 'Tower position must be Raised or Lowered.' });
        }
        site.towerPosition = normalizedPosition;
      }
      if (input.units === undefined && towerPosition === undefined) {
        return send(res, 400, { error: 'There are no supported changes to save.' });
      }

      site.updatedAt = new Date().toISOString();
      await saveSites(sites);
      return send(res, 200, site);
    }

    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'API route not found.' });

    const requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = resolve(publicDir, normalize(requested));
    const fromPublic = relative(resolve(publicDir), file);
    if (fromPublic.startsWith('..' + sep) || fromPublic === '..' || isAbsolute(fromPublic)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    const content = await readFile(file);
    res.writeHead(200, {
      'content-type': mime[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(content);
  } catch (error) {
    if (error instanceof SyntaxError) return send(res, 400, { error: 'Invalid JSON request.' });
    if (error.code === 'ENOENT') {
      res.writeHead(404);
      return res.end('Not found');
    }
    console.error(error);
    return send(res, 400, { error: error.message || 'Request failed.' });
  }
});

server.listen(port, '127.0.0.1', () => console.log('RTK dashboard ready at http://localhost:' + port));
