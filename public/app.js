const $ = (selector, root = document) => root.querySelector(selector);
const sitesBody = $('#sites-body');
const filterPanel = $('.filter-panel');
const sitesPanel = $('.sites-panel');
const STATUS_CHOICES = ['Active', 'In progress', 'Down'];
const COLUMNS = [{ id: 'site', label: 'Site ID' }, { id: 'tower', label: 'Tower ID' }, { id: 'dock', label: 'Dock ID' }, { id: 'zip', label: 'ZIP ID' }, { id: 'rtk-ip', label: 'RTK Local IP' }, { id: 'switch', label: 'Network Switch' }, { id: 'status', label: 'RTK Status' }, { id: 'raised', label: 'Tower Position' }, { id: 'lock', label: 'Lock Code' }];
let sites = [];
let emptyStateMessage = null;
let currentFilter = 'all';
let currentPositionFilter = 'all';
let columnState = (() => {
  try { return { hidden: [], pinned: {}, ...JSON.parse(localStorage.getItem('rtk-column-state') || '{}') }; }
  catch { return { hidden: [], pinned: {} }; }
})();
columnState.hidden = columnState.hidden.filter(id => id !== 'raised');
let lastColumnMenuTrigger = null;
const shownLocks = new Set();
const pendingUnits = new Set();
let snowflakeLoginWatchActive = false;
let snowflakeLoginPollTimer = null;
let stickyHeaderSyncPending = false;
let filterPanelPinned = false;
let pinnedFilterMarginBottom = 0;
const filterPanelSpacer = document.createElement('div');
filterPanelSpacer.className = 'filter-panel-spacer';
filterPanelSpacer.hidden = true;
filterPanel?.before(filterPanelSpacer);

function updateStickyFilterOffset() {
  if (!filterPanel) return;
  pinFilterPanelIfNeeded();
  syncStickyTableHeader();
}

if (filterPanel && 'ResizeObserver' in window) {
  new ResizeObserver(updateStickyFilterOffset).observe(filterPanel);
}
window.addEventListener('resize', updateStickyFilterOffset);

function pinFilterPanelIfNeeded() {
  if (!filterPanel || !sitesPanel) return;
  const naturalTop = filterPanelPinned
    ? filterPanelSpacer.getBoundingClientRect().top
    : filterPanel.getBoundingClientRect().top;
  const filterRect = filterPanel.getBoundingClientRect();
  const marginBottom = filterPanelPinned
    ? pinnedFilterMarginBottom
    : Number.parseFloat(getComputedStyle(filterPanel).marginBottom) || 0;
  const shouldPin = naturalTop <= 0 && sitesPanel.getBoundingClientRect().bottom > filterRect.height;
  if (shouldPin) {
    if (!filterPanelPinned) pinnedFilterMarginBottom = marginBottom;
    filterPanelSpacer.style.height = `${filterRect.height + marginBottom}px`;
    filterPanelSpacer.hidden = false;
    filterPanel.classList.add('is-pinned');
    const spacerRect = filterPanelSpacer.getBoundingClientRect();
    filterPanel.style.left = `${spacerRect.left}px`;
    filterPanel.style.width = `${spacerRect.width}px`;
    filterPanelPinned = true;
  } else if (filterPanelPinned) {
    filterPanel.classList.remove('is-pinned');
    filterPanel.style.removeProperty('left');
    filterPanel.style.removeProperty('width');
    filterPanelSpacer.hidden = true;
    filterPanelSpacer.style.removeProperty('height');
    filterPanelPinned = false;
    pinnedFilterMarginBottom = 0;
  }
}

function syncStickyTableHeader() {
  pinFilterPanelIfNeeded();
  const tableWrap = $('.table-wrap');
  const table = tableWrap?.querySelector('table');
  const head = table?.querySelector('thead');
  if (!tableWrap || !table || !head) return;

  let stickyHeader = $('#sticky-table-heading');
  if (!stickyHeader) {
    stickyHeader = document.createElement('div');
    stickyHeader.id = 'sticky-table-heading';
    stickyHeader.className = 'sticky-table-heading';
    stickyHeader.setAttribute('aria-hidden', 'true');
    stickyHeader.innerHTML = '<table class="sticky-table-heading-table"><thead><tr></tr></thead></table>';
    document.body.append(stickyHeader);
  }

  const stickyRow = stickyHeader.querySelector('tr');
  stickyRow.replaceChildren();
  const sourceHeaders = [...head.querySelectorAll('th')].filter(header => !header.hidden);
  let totalWidth = 0;
  sourceHeaders.forEach(header => {
    const width = header.getBoundingClientRect().width;
    totalWidth += width;
    const cell = document.createElement('th');
    cell.dataset.column = header.dataset.column;
    cell.style.width = `${width}px`;
    cell.style.minWidth = `${width}px`;
    cell.style.maxWidth = `${width}px`;
    cell.textContent = header.querySelector('.column-heading-label')?.textContent || header.textContent.trim();
    stickyRow.append(cell);
  });

  const stickyTable = stickyHeader.querySelector('table');
  stickyTable.style.width = `${totalWidth}px`;
  stickyTable.style.transform = `translateX(-${tableWrap.scrollLeft}px)`;

  if (window.innerWidth <= 760 || !filterPanelPinned || table.hidden || !sourceHeaders.length) {
    stickyHeader.hidden = true;
    return;
  }

  const wrapRect = tableWrap.getBoundingClientRect();
  const tableRect = table.getBoundingClientRect();
  const top = filterPanel.getBoundingClientRect().bottom;
  const headingHeight = head.getBoundingClientRect().height;
  const isInTableRows = tableRect.top < top && tableRect.bottom > top + headingHeight;
  stickyHeader.hidden = !isInTableRows;
  if (isInTableRows) {
    stickyHeader.style.left = `${wrapRect.left}px`;
    stickyHeader.style.top = `${top}px`;
    stickyHeader.style.width = `${wrapRect.width}px`;
  }
}

function scheduleStickyTableHeaderSync() {
  if (stickyHeaderSyncPending) return;
  stickyHeaderSyncPending = true;
  requestAnimationFrame(() => {
    stickyHeaderSyncPending = false;
    syncStickyTableHeader();
  });
}

window.addEventListener('scroll', scheduleStickyTableHeaderSync, { passive: true });
$('.table-wrap')?.addEventListener('scroll', scheduleStickyTableHeaderSync, { passive: true });

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function displayStatus(status) {
  if (status === 'In progress') return 'Surveying in progress';
  if (status === 'Down') return 'Not active';
  return status;
}

function displaySiteId(siteId) {
  const location = String(siteId || '').match(/\(([^()]*)\)\s*$/);
  return location?.[1] || siteId || '';
}

function towerPositionFromLowered(value) {
  if (value === true || value === 1 || (typeof value === 'string' && ['true', '1'].includes(value.trim().toLowerCase()))) return 'Lowered';
  if (value === false || value === 0 || (typeof value === 'string' && ['false', '0'].includes(value.trim().toLowerCase()))) return 'Raised';
  return '';
}

function statusTone(status) {
  return status === 'Down' ? 'down' : status === 'In progress' ? 'progress' : status === 'Active' ? 'active' : 'choose';
}

function applyColumnState() {
  COLUMNS.forEach(column => {
    document.querySelectorAll('[data-column="' + column.id + '"]').forEach(element => {
      element.hidden = columnState.hidden.includes(column.id);
      element.classList.remove('is-pinned-left', 'is-pinned-right');
      element.style.left = '';
      element.style.right = '';
    });
    const header = document.querySelector('th[data-column="' + column.id + '"]');
    const pin = columnState.pinned[column.id] || '';
    if (header) {
      header.querySelector('.pin-indicator').textContent = pin === 'left' ? 'LEFT' : pin === 'right' ? 'RIGHT' : '';
      header.querySelector('.pin-indicator').hidden = !pin;
      header.querySelectorAll('[data-column-action="pin-left"],[data-column-action="pin-right"]').forEach(item => {
        const side = item.dataset.columnAction === 'pin-left' ? 'left' : 'right';
        item.setAttribute('aria-checked', String(pin === side));
      });
      header.querySelector('.column-menu-trigger').setAttribute('aria-label', column.label + ' column options' + (pin ? ', pinned ' + pin : ''));
    }
  });
  const visible = COLUMNS.filter(column => !columnState.hidden.includes(column.id));
  const setSide = (side, columns) => {
    let offset = 0;
    columns.forEach(column => {
      if (columnState.pinned[column.id] !== side) return;
      const elements = document.querySelectorAll('[data-column="' + column.id + '"]');
      elements.forEach(element => {
        element.classList.add('is-pinned-' + side);
        element.style[side] = offset + 'px';
      });
      const header = document.querySelector('th[data-column="' + column.id + '"]');
      offset += header?.getBoundingClientRect().width || 0;
    });
  };
  setSide('left', visible);
  setSide('right', [...visible].reverse());
  localStorage.setItem('rtk-column-state', JSON.stringify(columnState));
  syncStickyTableHeader();
}

function renderManageColumns() {
  $('#manage-column-list').innerHTML = COLUMNS.map(column => '<label class="manage-column-option"><input type="checkbox" data-manage-column="' + column.id + '" ' + (columnState.hidden.includes(column.id) ? '' : 'checked') + '><span>' + column.label + '</span></label>').join('');
  $('#manage-column-list').querySelectorAll('input').forEach(input => input.addEventListener('change', () => {
    const id = input.dataset.manageColumn;
    if (input.checked) columnState.hidden = columnState.hidden.filter(value => value !== id);
    else if (COLUMNS.filter(column => !columnState.hidden.includes(column.id)).length > 1) columnState.hidden.push(id);
    else input.checked = true;
    applyColumnState();
  }));
}

function render() {
  sites.forEach(site => {
    site.units = (site.units || []).map(unit => ({
      ...unit,
      status: STATUS_CHOICES.includes(unit.status) ? unit.status : 'Active',
    }));
  });
  const active = sites.reduce((count, site) => count + site.units.filter(unit => unit.status === 'Active').length, 0);
  const inProgressUnits = sites.reduce((count, site) => count + site.units.filter(unit => unit.status === 'In progress').length, 0);
  const notActiveSites = sites.filter(site => site.units.some(unit => unit.type === 'ZIPRTK' && ['Down', 'In progress'].includes(unit.status)));
  const siteCount = new Set(sites.map(site => site.siteName || site.siteId || site.id)).size;
  $('#total-sites').textContent = siteCount;
  $('#active-units').textContent = active;
  $('#in-progress-count').textContent = inProgressUnits;
  $('#zip-alerts').textContent = notActiveSites.length;
  $('#site-pill').textContent = `${siteCount} ${siteCount === 1 ? 'site' : 'sites'}`;
  const filters = {
    site: $('#filter-site').value.trim().toLowerCase(),
    tower: $('#filter-tower').value.trim().toLowerCase(),
    dock: $('#filter-dock').value.trim().toLowerCase(),
    zip: $('#filter-zip').value.trim().toLowerCase(),
    position: currentPositionFilter === 'all' ? '' : currentPositionFilter,
  };
  const visibleSites = sites.filter(site => {
    if (filters.site && ![site.siteId, site.siteName, site.id].some(value => String(value || '').toLowerCase().includes(filters.site))) return false;
    if (filters.tower && ![site.towerName, site.towerId, ...(site.towerIds || [])].some(value => String(value || '').toLowerCase().includes(filters.tower))) return false;
    if (filters.dock && ![site.dock, ...(site.dockIds || [])].some(value => String(value || '').toLowerCase().includes(filters.dock))) return false;
    if (filters.zip && !site.zips.some(value => String(value).toLowerCase().includes(filters.zip))) return false;
    const position = ['Raised', 'Lowered'].includes(site.towerPosition) ? site.towerPosition : 'Not recorded';
    if (filters.position && filters.position !== position) return false;
    return true;
  });

  const rows = visibleSites.filter(site => {
    const matchingStatus = currentFilter === 'all' || site.units.some(unit => unit.status === currentFilter);
    return matchingStatus;
  });

  const siteGroupKey = site => {
    const name = String(site.siteId || site.siteName || '').trim().toLowerCase();
    return name || `row:${site.id}`;
  };
  // Expand each tower into one display row per dock/ZIP pair so their
  // association stays clear in both the desktop table and mobile cards.
  const displayRows = rows.flatMap(site => {
    const dockIds = site.dockIds?.length ? site.dockIds : site.dock ? [site.dock] : [];
    const dockZipIds = site.dockZipIds || {};
    if (!dockIds.length) {
      return (site.zips || []).length
        ? site.zips.map(zipId => ({ site, dockId: '', zipId }))
        : [{ site, dockId: '', zipId: '' }];
    }
    return dockIds.flatMap(dockId => {
      const zipIds = Array.isArray(dockZipIds[dockId]) ? dockZipIds[dockId] : [];
      // Older saved records may only have a ZIP list. Keep it paired when
      // there is exactly one dock; otherwise leave the association unknown.
      const associatedZipIds = zipIds.length ? zipIds : dockIds.length === 1 ? (site.zips || []) : [];
      return associatedZipIds.length
        ? associatedZipIds.map(zipId => ({ site, dockId, zipId }))
        : [{ site, dockId, zipId: '' }];
    });
  });
  const siteGroupSizes = new Map();
  displayRows.forEach((row, index) => {
    const site = row.site;
    if (index > 0 && siteGroupKey(displayRows[index - 1].site) === siteGroupKey(site)) return;
    let end = index + 1;
    while (end < displayRows.length && siteGroupKey(displayRows[end].site) === siteGroupKey(site)) end += 1;
    for (let member = index; member < end; member += 1) siteGroupSizes.set(member, end - index);
  });
  const towerGroupSizes = new Map();
  displayRows.forEach((row, index) => {
    if (index > 0 && displayRows[index - 1].site.id === row.site.id) return;
    let end = index + 1;
    while (end < displayRows.length && displayRows[end].site.id === row.site.id) end += 1;
    for (let member = index; member < end; member += 1) towerGroupSizes.set(member, end - index);
  });

  renderActiveFilters(filters);

  const statusControlForTower = (site, rowIndex) => {
      const unit = site.units[0];
      const status = STATUS_CHOICES.includes(site.units[0].status) ? site.units[0].status : 'Active';
      const menuId = `status-menu-${site.id}-tower-${rowIndex}`;
      const selectedOptionId = `${menuId}-option-${STATUS_CHOICES.indexOf(status)}`;
      const options = STATUS_CHOICES.map((choice, index) => `
        <div id="${menuId}-option-${index}" class="status-option" role="option" aria-selected="${choice === status}" data-status="${choice}">
          <span class="status-dot dot-${statusTone(choice)}" aria-hidden="true"></span>
          <span>${displayStatus(choice)}</span>
        </div>`).join('');
      return `<div class="status-dropdown">
          <button type="button" class="status-trigger" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${menuId}" aria-activedescendant="${selectedOptionId}" aria-label="RTK status for tower ${escapeHtml(site.towerId || site.siteId)}" aria-valuetext="${displayStatus(status)}" data-site-id="${escapeHtml(site.id)}" data-unit-id="${escapeHtml(unit.id)}" ${site.units.some(item => pendingUnits.has(item.id)) ? 'disabled' : ''}>
            <span class="status-dot dot-${statusTone(status)}" aria-hidden="true"></span>
            <span class="status-trigger-label">${displayStatus(status)}</span>
            <svg class="status-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg>
          </button>
          <div id="${menuId}" class="status-menu" role="listbox" aria-label="RTK status choices for ${escapeHtml(unit.label)}" hidden>${options}</div>
      </div>`;
  };

  const positionControlForTower = site => {
    const position = ['Raised', 'Lowered'].includes(site.towerPosition) ? site.towerPosition : 'Not recorded';
    const positionDot = position === 'Raised'
      ? '<span class="status-dot dot-active" aria-hidden="true"></span>'
      : position === 'Lowered' ? '<span class="status-dot dot-down" aria-hidden="true"></span>' : '';
    return `<span class="position-readonly">${positionDot}${position}</span>`;
  };

  sitesBody.innerHTML = displayRows.map(({ site, dockId, zipId }, index) => {
    const lockIsShown = shownLocks.has(site.id);
    const statusControls = site.units.length ? statusControlForTower(site, index) : '<span class="muted-text">No unit listed</span>';
    const lockControl = `<span class="lock-code-controls"><button type="button" class="lock-code-toggle" data-lock-id="${escapeHtml(site.id)}" aria-label="${lockIsShown ? 'Hide' : 'Show'} lock code for ${escapeHtml(site.siteId)}">${lockIsShown ? escapeHtml(site.lockCode || 'Not recorded') : '***'}</button><button type="button" class="lock-code-edit" data-lock-edit-id="${escapeHtml(site.id)}" aria-label="Edit lock code for ${escapeHtml(site.siteId)}">Edit</button></span>`;
    const towerIds = site.towerIds?.length ? site.towerIds : site.towerId ? [site.towerId] : [];
    const lastFlightUtc = dockId ? site.dockLastFlights?.[dockId] : '';
    const zipDisplay = zipId
      ? `<span class="zip-chip">${escapeHtml(zipId)}</span>${lastFlightUtc ? `<small class="dock-last-flight">ZIP last seen UTC: ${escapeHtml(lastFlightUtc)}</small>` : ''}`
      : '<span class="muted-text">Not recorded</span>';
    const rtkLocalIps = site.units.map(unit => unit.rtkLocalIp || unit.rtkLocalIpAddress || unit.localIpAddress || unit.ipAddress).filter(Boolean);
    if (!rtkLocalIps.length) {
      const siteIp = site.rtkLocalIp || site.rtkLocalIpAddress || site.localIpAddress || site.ipAddress;
      if (siteIp) rtkLocalIps.push(siteIp);
    }
    const rtkLocalIpDisplay = rtkLocalIps.length
      ? rtkLocalIps.map(ip => `<div class="rtk-local-ip">${escapeHtml(ip)}</div>`).join('')
      : '<span class="muted-text">Not recorded</span>';
    const networkSwitches = site.units.map(unit => unit.networkSwitch ? `<div>${escapeHtml(unit.networkSwitch)}</div>` : '').join('') || '<span class="muted-text">Not recorded</span>';
    const alert = site.units.some(unit => unit.type === 'ZIPRTK' && ['Down', 'In progress'].includes(unit.status));
    const siteGroupStart = index === 0 || siteGroupKey(displayRows[index - 1].site) !== siteGroupKey(site);
    const siteGroupSize = siteGroupSizes.get(index) || 1;
    const siteCellContent = `<strong class="table-primary">${escapeHtml(displaySiteId(site.siteId))}</strong>${site.unmatched && site.querySiteId ? `<small class="unmatched-site-source">Snowflake location: ${escapeHtml(site.querySiteId)}</small>` : ''}`;
    const siteCell = siteGroupStart
      ? `<td class="site-id-cell${siteGroupSize > 1 ? ' site-id-cell-merged' : ''}" data-column="site" data-label="Site ID"${siteGroupSize > 1 ? ` rowspan="${siteGroupSize}"` : ''}>${siteCellContent}</td>`
      : '';
    const mobileSiteCell = siteGroupSize > 1
      ? `<td class="site-id-cell-mobile" data-column="site" data-label="Site ID">${siteCellContent}</td>`
      : '';
    const towerGroupStart = index === 0 || displayRows[index - 1].site.id !== site.id;
    const towerGroupSize = towerGroupSizes.get(index) || 1;
    const towerCellContent = `${site.towerName ? `<span class="tower-cell">${escapeHtml(site.towerName)}</span>` : ''}${towerIds.map(id => `<span class="tower-id">${escapeHtml(id)}</span>`).join('')}${site.tags?.length ? `<span class="tower-rtk-tags">RTK: ${site.tags.map(escapeHtml).join(', ')}</span>` : ''}`;
    const towerCell = towerGroupStart
      ? `<td class="tower-id-cell${towerGroupSize > 1 ? ' tower-id-cell-merged' : ''}" data-column="tower" data-label="Tower ID"${towerGroupSize > 1 ? ` rowspan="${towerGroupSize}"` : ''}>${towerCellContent}</td>`
      : '';
    const mobileTowerCell = towerGroupSize > 1
      ? `<td class="tower-id-cell-mobile" data-column="tower" data-label="Tower ID">${towerCellContent}</td>`
      : '';
    return `<tr class="${siteGroupStart ? 'site-group-start' : ''}">
      ${siteCell}${mobileSiteCell}${towerCell}${mobileTowerCell}
      <td data-column="dock" data-label="Dock ID">${dockId ? `<span class="dock-id">${escapeHtml(dockId)}</span>` : '<span class="muted-text">Not recorded</span>'}</td>
      <td data-column="zip" data-label="ZIP ID"><div class="zip-list">${zipDisplay}</div></td>
      <td data-column="rtk-ip" data-label="RTK Local IP">${rtkLocalIpDisplay}</td>
      <td data-column="switch" data-label="Network Switch">${networkSwitches}</td>
      <td data-column="status" data-label="RTK Status"><div class="unit-status-list">${statusControls}</div>${alert ? '<span class="zip-flag">Not active</span>' : ''}</td>
      <td data-column="raised" data-label="Tower Position">${positionControlForTower(site)}</td>
      <td data-column="lock" data-label="Lock Code">${lockControl}</td>
    </tr>`;
  }).join('');
  const noResults = displayRows.length === 0;
  $('#empty-state').hidden = !noResults;
  $('table').hidden = noResults;
  applyColumnState();
  syncStickyTableHeader();
  $('#empty-title').textContent = sites.length ? 'No matching results' : 'No site records loaded';
  $('#empty-title').textContent = emptyStateMessage?.title || (sites.length ? 'No matching results' : 'No site records loaded');
  $('#empty-copy').textContent = emptyStateMessage?.copy || (sites.length
    ? 'No sites or units match these filters. Try editing a filter or clear all to see every result.'
    : 'Site and tower records will appear here when the site data source is connected. No sites can be created from this dashboard.');
}

function renderActiveFilters(filters) {
  const labels = { site: 'Site ID', tower: 'Tower ID', dock: 'Dock ID', zip: 'ZIP ID', position: 'Tower Position' };
  const chips = Object.entries(filters).filter(([, value]) => value).map(([key, value]) =>
    `<button class="filter-chip" type="button" data-clear-filter="${key}" aria-label="Remove ${labels[key]} filter: ${escapeHtml(value)}"><span>${labels[key]}:</span> ${escapeHtml(value)} <span class="chip-remove" aria-hidden="true">×</span></button>`);
  if (currentFilter !== 'all') chips.push(`<button class="filter-chip" type="button" data-clear-filter="status"><span>RTK Status:</span> ${displayStatus(currentFilter)} <span class="chip-remove" aria-hidden="true">×</span></button>`);
  const container = $('#active-filters');
  container.innerHTML = chips.join('');
  container.hidden = chips.length === 0;
  $('#clear-filters').hidden = chips.length === 0;
}

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers } });
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error || 'Could not save changes.');
  return result;
}

async function refresh() {
  $('#refresh-button').classList.add('spinning');
  emptyStateMessage = { title: 'Loading Snowflake data', copy: 'Waiting for the live Snowflake query to finish.' };
  sites = [];
  render();
  try {
    const [savedSites, liveTowerOverrides] = await Promise.all([
      request('/api/sites'),
      request('/api/live-tower-overrides'),
    ]);
    await refreshLiveDockZips(savedSites, liveTowerOverrides);
  } catch (error) {
    sites = [];
    emptyStateMessage = { title: 'Snowflake data unavailable', copy: error.message };
    render();
    showToast(error.message, true);
  } finally {
    $('#refresh-button').classList.remove('spinning');
  }
}

function watchForSnowflakeLogin() {
  if (snowflakeLoginWatchActive) return;
  snowflakeLoginWatchActive = true;
  const deadline = Date.now() + 115000;
  const poll = async () => {
    if (!snowflakeLoginWatchActive) return;
    try {
      const { url } = await request('/api/snowflake-login');
      if (url) {
        const link = $('#snowflake-login-link');
        link.href = url;
        link.hidden = false;
        snowflakeLoginWatchActive = false;
        return;
      }
    } catch { /* The saved site data remains available if sign-in lookup fails. */ }
    if (Date.now() >= deadline) {
      snowflakeLoginWatchActive = false;
      return;
    }
    snowflakeLoginPollTimer = setTimeout(poll, 700);
  };
  void poll();
}

async function refreshLiveDockZips(savedSites, liveTowerOverrides) {
  watchForSnowflakeLogin();
  const { rows } = await request('/api/rtk-dock-zips');
  const sitesByTower = new Map();
  savedSites.forEach(site => {
    for (const towerId of (site.towerIds?.length ? site.towerIds : site.towerId ? [site.towerId] : [])) {
      sitesByTower.set(String(towerId).trim().toLowerCase(), site);
    }
  });
  const liveByTower = new Map();
  const towerSource = new Map();
  const livePositionByTower = new Map();
  rows.forEach(row => {
    if (!row.TOWER_ID) return;
    const towerId = String(row.TOWER_ID).trim().toLowerCase();
    if (!liveByTower.has(towerId)) liveByTower.set(towerId, new Map());
    if (!towerSource.has(towerId)) towerSource.set(towerId, row);
    const telemetryPosition = towerPositionFromLowered(row.IS_LOWERED);
    if (telemetryPosition) {
      const timestamp = Date.parse(row.LOWERED_STATUS_TS || '') || 0;
      const previous = livePositionByTower.get(towerId);
      if (!previous || timestamp > previous.timestamp) {
        livePositionByTower.set(towerId, { position: telemetryPosition, timestamp });
      }
    }
    if (!row.DOCK_ID) return;
    const liveDocks = liveByTower.get(towerId);
    if (!liveDocks.has(row.DOCK_ID)) liveDocks.set(row.DOCK_ID, { zipIds: [], lastSeenUtc: null });
    const dockData = liveDocks.get(row.DOCK_ID);
    if (row.ZIP_ID && !dockData.zipIds.includes(row.ZIP_ID)) dockData.zipIds.push(row.ZIP_ID);
    if (row.ZIP_LAST_SEEN_UTC) dockData.lastSeenUtc = row.ZIP_LAST_SEEN_UTC;
  });
  sites = [...liveByTower].flatMap(([towerId, liveDocks]) => {
    const saved = sitesByTower.get(towerId);
    const sourceRow = towerSource.get(towerId);
    const originalTowerId = sourceRow?.TOWER_ID || towerId;
    const site = saved ? structuredClone(saved) : {
      id: `snowflake-unmatched-${towerId}`,
      siteId: sourceRow?.SITE_ID || 'Site mapping missing',
      siteName: sourceRow?.SITE_NAME || '',
      towerName: '',
      towerId: originalTowerId,
      towerIds: [originalTowerId],
      dock: '',
      zips: [],
      lockCode: liveTowerOverrides[towerId]?.lockCode || '',
      units: [{
        id: `unit-${towerId}-rtk`,
        label: 'RTK',
        type: 'RTK',
        status: ['Active', 'In progress', 'Down'].includes(liveTowerOverrides[towerId]?.rtkStatus)
          ? liveTowerOverrides[towerId].rtkStatus
          : 'Active',
      }],
      tags: sourceRow?.TOWER_RTK_TAGS || [],
      towerPosition: liveTowerOverrides[towerId]?.towerPosition || 'Choose',
      unmatched: true,
      querySiteId: sourceRow?.QUERY_SITE_NAME || '',
    };
    if (sourceRow?.TOWER_RTK_TAGS?.length) site.tags = sourceRow.TOWER_RTK_TAGS;
    const telemetryPosition = livePositionByTower.get(towerId)?.position;
    if (telemetryPosition) site.towerPosition = telemetryPosition;
    site.dockZipIds = Object.fromEntries([...liveDocks].map(([dockId, data]) => [dockId, data.zipIds]));
    site.dockLastFlights = Object.fromEntries([...liveDocks].map(([dockId, data]) => [dockId, data.lastSeenUtc]));
    site.dockIds = [...liveDocks.keys()];
    site.zips = [...new Set([...liveDocks.values()].flatMap(data => data.zipIds))];
    return [site];
  });
  emptyStateMessage = sites.length ? null : {
    title: 'No Snowflake dock and ZIP rows',
    copy: rows.length
      ? `Snowflake returned ${rows.length} rows, but none contained a tower ID.`
      : 'Snowflake returned no rows for the live RTK dock and ZIP query.',
  };
  snowflakeLoginWatchActive = false;
  clearTimeout(snowflakeLoginPollTimer);
  $('#snowflake-login-link').hidden = true;
  render();
}

function showToast(message, isError = false) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('visible');
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove('visible'), 3300);
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  $('#theme-label').textContent = dark ? 'Light mode' : 'Dark mode';
  $('#theme-toggle').setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} mode`);
}

function optionsFor(trigger) {
  const menu = document.getElementById(trigger.getAttribute('aria-controls'));
  return [...menu.querySelectorAll('[role="option"]')];
}

function setActiveOption(trigger, index) {
  const options = optionsFor(trigger);
  const bounded = Math.max(0, Math.min(index, options.length - 1));
  const option = options[bounded];
  trigger.setAttribute('aria-activedescendant', option.id);
  options.forEach(item => item.classList.toggle('is-active', item === option));
}

function closeStatusMenus(returnFocus = false) {
  document.querySelectorAll('.status-trigger[aria-expanded="true"]').forEach(trigger => {
    const menu = document.getElementById(trigger.getAttribute('aria-controls'));
    if (menu) menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  });
}

function openStatusMenu(trigger) {
  closeStatusMenus();
  const menu = document.getElementById(trigger.getAttribute('aria-controls'));
  const rect = trigger.getBoundingClientRect();
  const width = rect.width;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  menu.style.left = `${left}px`;
  menu.style.top = `${rect.bottom + 4}px`;
  menu.style.width = `${width}px`;
  menu.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  const options = optionsFor(trigger);
  const current = options.findIndex(option => option.getAttribute('aria-selected') === 'true');
  setActiveOption(trigger, current < 0 ? 0 : current);
}

async function saveStatus(siteId, unitId, status) {
  const site = sites.find(item => item.id === siteId);
  const unit = site?.units.find(item => item.id === unitId);
  if (!site || !unit || site.units.every(item => item.status === status) || site.units.some(item => pendingUnits.has(item.id))) return;
  const previous = new Map(site.units.map(item => [item.id, item.status]));
  site.units.forEach(item => { pendingUnits.add(item.id); item.status = status; });
  closeStatusMenus();
  render();
  try {
    await request(site.unmatched
      ? `/api/live-tower-overrides/${encodeURIComponent(site.towerId)}`
      : `/api/sites/${encodeURIComponent(site.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(site.unmatched
        ? { rtkStatus: status }
        : { units: site.units.map(item => ({ id: item.id, status: item.status })) }),
    });
    showToast('RTK status updated.');
  } catch (error) {
    site.units.forEach(item => { item.status = previous.get(item.id); });
    showToast(error.message, true);
  } finally {
    site.units.forEach(item => pendingUnits.delete(item.id));
    render();
    const updatedTrigger = [...document.querySelectorAll('.status-trigger')].find(item => item.dataset.unitId === unitId);
    if (updatedTrigger) updatedTrigger.focus();
  }
}

async function saveLockCode(siteId, lockCode) {
  const site = sites.find(item => item.id === siteId);
  if (!site) return;
  const previous = site.lockCode || '';
  const next = String(lockCode).trim();
  if (next === previous) return;
  site.lockCode = next;
  shownLocks.add(siteId);
  render();
  try {
    await request(site.unmatched
      ? `/api/live-tower-overrides/${encodeURIComponent(site.towerId)}`
      : `/api/sites/${encodeURIComponent(site.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ lockCode: next }),
    });
    showToast(next ? 'Lock code updated.' : 'Lock code cleared.');
  } catch (error) {
    site.lockCode = previous;
    showToast(error.message, true);
  }
  render();
}

$('#theme-toggle').addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('rtk-theme-mode', nextTheme);
  setTheme(nextTheme);
});
const deviceTheme = window.matchMedia('(prefers-color-scheme: dark)');
setTheme(localStorage.getItem('rtk-theme-mode') || (deviceTheme.matches ? 'dark' : 'light'));
deviceTheme.addEventListener('change', event => {
  if (!localStorage.getItem('rtk-theme-mode')) setTheme(event.matches ? 'dark' : 'light');
});

$('#refresh-button').addEventListener('click', refresh);
['#filter-site', '#filter-tower', '#filter-dock', '#filter-zip'].forEach(selector => $(selector).addEventListener('input', render));

$('#clear-filters').addEventListener('click', () => {
  ['#filter-site', '#filter-tower', '#filter-dock', '#filter-zip'].forEach(selector => { $(selector).value = ''; });
  setCurrentFilter('all');
  setCurrentPositionFilter('all');
  render();
  $('#filter-site').focus();
});

$('#active-filters').addEventListener('click', event => {
  const chip = event.target.closest('[data-clear-filter]');
  if (!chip) return;
  const key = chip.dataset.clearFilter;
  const selectors = { site: '#filter-site', tower: '#filter-tower', dock: '#filter-dock', zip: '#filter-zip' };
  if (selectors[key]) $(selectors[key]).value = '';
  else if (key === 'status') setCurrentFilter('all');
  else if (key === 'position') setCurrentPositionFilter('all');
  render();
});

function setCurrentFilter(value) {
  currentFilter = value;
  const trigger = $('#status-filter-trigger');
  const label = value === 'all' ? 'All statuses' : displayStatus(value);
  const option = optionsFor(trigger).find(item => item.dataset.filterValue === value);
  $('#status-filter-label').textContent = label;
  trigger.setAttribute('aria-valuetext', label);
  if (option) trigger.setAttribute('aria-activedescendant', option.id);
  optionsFor(trigger).forEach(item => item.setAttribute('aria-selected', String(item === option)));
}

function setCurrentPositionFilter(value) {
  currentPositionFilter = value;
  const trigger = $('#position-filter-trigger');
  const label = value === 'all' ? 'All positions' : value;
  const option = optionsFor(trigger).find(item => item.dataset.filterValue === value);
  $('#position-filter-label').textContent = label;
  trigger.setAttribute('aria-valuetext', label);
  if (option) trigger.setAttribute('aria-activedescendant', option.id);
  optionsFor(trigger).forEach(item => item.setAttribute('aria-selected', String(item === option)));
}

function chooseOption(trigger, option) {
  closeStatusMenus();
  if (trigger.id === 'status-filter-trigger') {
    setCurrentFilter(option.dataset.filterValue);
    render();
    trigger.focus();
  } else if (trigger.id === 'position-filter-trigger') {
    setCurrentPositionFilter(option.dataset.filterValue);
    render();
    trigger.focus();
  } else {
    saveStatus(trigger.dataset.siteId, trigger.dataset.unitId, option.dataset.status);
  }
}

document.addEventListener('mousedown', event => {
  if (event.target.closest('.status-option')) event.preventDefault();
});

sitesBody.addEventListener('click', event => {
  const editLockButton = event.target.closest('.lock-code-edit');
  if (editLockButton) {
    const site = sites.find(item => item.id === editLockButton.dataset.lockEditId);
    if (!site) return;
    const lockCode = window.prompt(`Enter lock code for ${site.siteId || site.towerId}`, site.lockCode || '');
    if (lockCode !== null) saveLockCode(site.id, lockCode);
    return;
  }
  const lockButton = event.target.closest('.lock-code-toggle');
  if (lockButton) {
    const siteId = lockButton.dataset.lockId;
    if (shownLocks.has(siteId)) shownLocks.delete(siteId);
    else shownLocks.add(siteId);
    render();
  }
});

document.addEventListener('click', event => {
  const trigger = event.target.closest('.status-trigger');
  if (trigger) {
    if (trigger.getAttribute('aria-expanded') === 'true') closeStatusMenus();
    else openStatusMenu(trigger);
    return;
  }
  const option = event.target.closest('.status-option');
  if (option) {
    chooseOption(option.closest('.status-dropdown').querySelector('.status-trigger'), option);
    return;
  }
  if (!event.target.closest('.status-dropdown')) closeStatusMenus();
});

document.addEventListener('keydown', event => {
  const trigger = event.target.closest('.status-trigger');
  if (!trigger) return;
  const open = trigger.getAttribute('aria-expanded') === 'true';
  const options = optionsFor(trigger);
  const activeIndex = Math.max(0, options.findIndex(option => option.id === trigger.getAttribute('aria-activedescendant')));
  if (event.key === 'Escape' && open) {
    event.preventDefault();
    closeStatusMenus(true);
  } else if (event.key === 'Tab' && open) {
    closeStatusMenus();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!open) openStatusMenu(trigger);
    else setActiveOption(trigger, activeIndex + (event.key === 'ArrowDown' ? 1 : -1));
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    if (!open) openStatusMenu(trigger);
    setActiveOption(trigger, event.key === 'Home' ? 0 : options.length - 1);
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!open) openStatusMenu(trigger);
    else {
      const option = options.find(item => item.id === trigger.getAttribute('aria-activedescendant'));
      if (option) chooseOption(trigger, option);
    }
  }
});

document.addEventListener('scroll', () => closeStatusMenus(), true);
window.addEventListener('resize', () => closeStatusMenus());

function closeColumnMenus(returnFocus = false) {
  document.querySelectorAll('.column-menu-trigger[aria-expanded="true"]').forEach(trigger => {
    const menu = trigger.parentElement.querySelector('.column-menu');
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  });
}

function openColumnMenu(trigger) {
  closeColumnMenus();
  const menu = trigger.parentElement.querySelector('.column-menu');
  const rect = trigger.getBoundingClientRect();
  const width = 198;
  menu.style.left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)) + 'px';
  menu.style.top = Math.min(rect.bottom + 4, window.innerHeight - 185) + 'px';
  menu.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  menu.querySelector('[role^="menuitem"]').focus();
}

function activateColumnAction(trigger, item) {
  const columnId = trigger.closest('th').dataset.column;
  const action = item.dataset.columnAction;
  if (action === 'pin-left' || action === 'pin-right') {
    const side = action === 'pin-left' ? 'left' : 'right';
    if (columnState.pinned[columnId] === side) delete columnState.pinned[columnId];
    else columnState.pinned[columnId] = side;
    applyColumnState();
    openColumnMenu(trigger);
  } else if (action === 'hide') {
    if (COLUMNS.filter(column => !columnState.hidden.includes(column.id)).length > 1) columnState.hidden.push(columnId);
    applyColumnState();
    closeColumnMenus();
    const next = [...document.querySelectorAll('.column-menu-trigger')].find(item => !item.closest('th').hidden);
    if (next) next.focus();
  } else if (action === 'manage') {
    lastColumnMenuTrigger = trigger;
    closeColumnMenus();
    renderManageColumns();
    $('#manage-columns-dialog').showModal();
    $('#manage-column-list input:not(:checked)')?.focus();
    if (!$('#manage-column-list input:not(:checked)')) $('#manage-column-list input')?.focus();
  }
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('.column-menu-trigger');
  if (trigger) {
    if (trigger.getAttribute('aria-expanded') === 'true') closeColumnMenus();
    else openColumnMenu(trigger);
    return;
  }
  const item = event.target.closest('.column-menu [role^="menuitem"]');
  if (item) {
    activateColumnAction(item.closest('.column-menu').parentElement.querySelector('.column-menu-trigger'), item);
    return;
  }
  if (!event.target.closest('.column-menu')) closeColumnMenus();
});

document.addEventListener('keydown', event => {
  const trigger = event.target.closest('.column-menu-trigger');
  if (trigger && (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown')) {
    event.preventDefault();
    openColumnMenu(trigger);
    return;
  }
  const item = event.target.closest('.column-menu [role^="menuitem"]');
  if (!item) return;
  const menu = item.closest('.column-menu');
  const items = [...menu.querySelectorAll('[role^="menuitem"]')];
  const index = items.indexOf(item);
  if (event.key === 'Escape') {
    event.preventDefault();
    closeColumnMenus(true);
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
    items[next].focus();
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    activateColumnAction(item.closest('.column-menu').parentElement.querySelector('.column-menu-trigger'), item);
  } else if (event.key === 'Tab') closeColumnMenus();
});

$('#manage-columns-dialog').addEventListener('close', () => {
  applyColumnState();
  if (lastColumnMenuTrigger?.isConnected) lastColumnMenuTrigger.focus();
});

$('#restore-columns').addEventListener('click', () => {
  columnState.hidden = [];
  renderManageColumns();
  applyColumnState();
});

document.addEventListener('scroll', () => closeColumnMenus(), true);
window.addEventListener('resize', () => { closeColumnMenus(); applyColumnState(); });

refresh();
updateStickyFilterOffset();


