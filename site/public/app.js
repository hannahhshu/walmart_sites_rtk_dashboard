// Workflow links land on the outer Site page; the dashboard runs in a same-origin iframe.
function workflowQueryValue(name) {
  const local = new URLSearchParams(location.search).get(name);
  if (local) return local;
  try { return new URLSearchParams(window.parent.location.search).get(name); }
  catch { return null; }
}
const $ = (selector, root = document) => root.querySelector(selector);
const sitesBody = $('#sites-body');
const filterPanel = $('.filter-panel');
const sitesPanel = $('.sites-panel');
const NTRIP_STATUS_CHOICES = ['Not recorded', 'Enabled', 'Disabled'];
const pendingNtripStatus = new Set();
const STATUS_CHOICES = ['Active', 'Not active, survey completed', 'In progress', 'Down'];
const SURVEY_ACTIVATION_CHOICES = ['Not recorded', 'Survey completed / Not active', 'Survey not completed / Active', 'Survey not completed / Not active'];
const COLUMNS = [{ id: 'site', label: 'Site Name' }, { id: 'tower', label: 'Tower ID' }, { id: 'dock', label: 'Dock ID' }, { id: 'zip', label: 'ZIP ID' }, { id: 'rtk-ip', label: 'RTK Local IP' }, { id: 'switch', label: 'Network Switch' }, { id: 'status', label: 'RTK Status' }, { id: 'health', label: 'RTK Health' }, { id: 'raised', label: 'Tower Position' }, { id: 'lock', label: 'Lock Code' }];
COLUMNS.push({ id: 'lowering-request', label: 'Lowering Request' });
COLUMNS.splice(COLUMNS.findIndex(column => column.id === 'rtk-ip') + 1, 0, { id: 'station-mac', label: 'Station MAC address' });
// Initial RTK Computer Info values, tab 1640054386, read December 11, 2026.
// Exact tower IDs only. Saved overrides, including clearing, take priority.
const STATION_MAC_BY_TOWER = Object.freeze({
  "p2-tower-265": "8C:1C:DA:53:B4:04",
  "p2-tower-264": "8C:1C:DA:56:09:7F",
  "p2-tower-140": "8C:1C:DA:53:AF:FF",
  "p2-tower-139": "8C:1C:DA:58:36:27",
  "p2-tower-237": "8C:1C:DA:53:B6:82",
  "p2-tower-238": "8C:1C:DA:58:36:E1",
  "p2-tower-218": "8C:1C:DA:53:B6:81",
  "p2-tower-217": "8C:1C:DA:58:36:13",
  "p2-tower-151": "8C:1C:DA:53:B4:00",
  "p2-tower-150": "8C:1C:DA:58:36:CB",
  "p2-tower-318": "8C:1C:DA:53:B6:77",
  "p2-tower-317": "8C:1C:DA:58:37:29",
  "p2-tower-179": "8C:1C:DA:53:B4:07",
  "p2-tower-180": "8C:1C:DA:58:36:D9",
  "p2-tower-190": "8C:1C:DA:53:B4:0E",
  "p2-tower-191": "8C:1C:DA:58:37:33",
  "p2-tower-89": "8C:1C:DA:53:B0:42",
  "p2-tower-88": "8C:1C:DA:58:37:5B",
  "p2-tower-101": "8C:1C:DA:58:36:B6",
  "p2-tower-100": "8C:1C:DA:58:37:15",
  "p2-tower-200": "8C:1C:DA:53:B6:8B",
  "p2-tower-199": "8C:1C:DA:58:36:DC",
  "p2-tower-257": "8C:1C:DA:53:B6:85",
  "p2-tower-256": "8C:1C:DA:56:09:79",
  "p2-tower-275": "8C:1C:DA:53:B3:FF",
  "p2-tower-276": "8C:1C:DA:56:09:92",
  "p2-tower-236": "8C:1C:DA:53:B6:91",
  "p2-tower-235": "8C:1C:DA:58:36:D6",
  "p2-tower-223": "8C:1C:DA:53:B6:89",
  "p2-tower-222": "8C:1C:DA:56:09:94",
  "p2-tower-156": "8C:1C:DA:53:AF:D6",
  "p2-tower-157": "8C:1C:DA:58:36:C0",
  "p2-tower-73": "8C:1C:DA:53:AF:FE",
  "p2-tower-72": "8C:1C:DA:58:36:F2",
  "p2-tower-127": "8C:1C:DA:53:B6:8A",
  "p2-tower-126": "8C:1C:DA:58:37:2C"
});
const RTK_LOCAL_IP_BY_TOWER = Object.freeze({
  'p2-tower-265': '192.168.217.79',
  'p2-tower-267': '192.168.217.79',
  'p2-tower-134': '192.168.217.209',
  'p2-tower-140': '192.168.217.90',
  'p2-tower-237': '192.168.103.68',
  'p2-tower-242': '192.168.103.68',
  'p2-tower-212': '192.168.98.125',
  'p2-tower-218': '192.168.98.125',
  'p2-tower-145': '192.168.217.75',
  'p2-tower-151': '192.168.217.75',
  'p2-tower-312': '192.168.217.49',
  'p2-tower-318': '192.168.217.49',
  'p2-tower-177': '192.168.106.217',
  'p2-tower-179': '192.168.106.217',
  'p2-tower-190': '192.168.106.9',
  'p2-tower-196': '192.168.106.9',
  'p2-tower-82': '192.168.50.6',
  'p2-tower-89': '192.168.217.151',
  'p2-tower-91': '192.168.217.147',
  'p2-tower-200': '192.168.110.87',
  'p2-tower-204': '192.168.110.87',
  'p2-tower-250': '192.168.50.60',
  'p2-tower-257': '192.168.50.63',
  'p2-tower-275': '192.168.50.41',
  'p2-tower-279': '192.168.50.85',
  'p2-tower-229': '192.168.108.167',
  'p2-tower-236': '192.168.108.167',
  'p2-tower-222': '192.168.50.87',
  'p2-tower-223': '192.168.50.67',
  'p2-tower-156': '192.168.103.21',
  'p2-tower-162': '192.168.103.21',
  'p2-tower-73': '192.168.98.5',
  'p2-tower-74': '192.168.98.5',
  'p2-tower-127': '192.168.101.86',
  'p2-tower-129': '192.168.101.86',
});
let sites = [];
let rtkHealthByStore = {};
let rtkHealthError = null;
let rtkHealthLoading = false;
let rtkHealthSource = 'snowflake';
let rtkHealthNextRefreshAt = 0;
let refreshInProgress = false;
let rtkStatusRevision = 0;
const statusSaveErrors = new Map();
let canEditDashboard = false;
let canManageEditorAccess = false;
let canConfirmNtrip = false;
let ntripRequests = [];
let towerWorkflows = {};
let workflowLoaded = false;
let ntripAccessError = null;
const pendingNtripConfirmations = new Set();
const pendingLoweringCancellations = new Set();
let emptyStateMessage = null;
let currentFilter = 'all';
let currentPositionFilter = 'all';
let currentRtkHealthFilter = 'all';
let columnState = (() => {
  try { return { hidden: [], pinned: {}, ...JSON.parse(localStorage.getItem('rtk-column-state') || '{}') }; }
  catch { return { hidden: [], pinned: {} }; }
})();
columnState.hidden = columnState.hidden.filter(id => id !== 'raised');
let lastColumnMenuTrigger = null;
const shownLocks = new Set();
const pendingUnits = new Set();
const pendingLoweringRequests = new Set();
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

function normalizeRtkStatus(status) {
  const normalized = String(status || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (normalized === 'not active, survey completed') return 'Not active, survey completed';
  if (['down', 'not active', 'inactive', 'not operational'].includes(normalized)) return 'Down';
  if (['in progress', 'surveying in progress'].includes(normalized)) return 'In progress';
  return 'Active';
}

function isRtkUnit(unit) {
  return String(unit?.type || '').toUpperCase().includes('RTK');
}

function isNotActiveStatus(status) {
  return ['Down', 'Not active, survey completed'].includes(normalizeRtkStatus(status));
}

function formatLocalTimestamp(value) {
  if (!value) return '';
  const raw = value instanceof Date ? value.toISOString() : String(value).trim();
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  const isoLike = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const date = new Date(hasTimezone ? isoLike : `${isoLike}Z`);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(date);
}

function displaySiteId(siteId) {
  const location = String(siteId || '').match(/\(([^()]*)\)\s*$/);
  return location?.[1] || siteId || '';
}

function displaySiteName(site) {
  const rawName = String(site?.siteName || '');
  const parts = rawName.split('/').map(part => part.trim()).filter(Boolean);
  const dfwIndex = parts.findIndex(part => part.toLowerCase() === 'dfw');
  const city = dfwIndex >= 0 ? parts[dfwIndex + 1] : '';
  if (!city) return rawName || displaySiteId(site?.siteId) || site?.siteId || '';
  if (city.toLowerCase() === 'dallas') {
    const walmart = parts.slice(dfwIndex + 2).find(part => /^walmart(?:-|$)/i.test(part));
    if (walmart) return `${city} (${walmart})`;
  }
  return city;
}

function towerPositionFromLowered(value) {
  if (value === true || value === 1 || (typeof value === 'string' && ['true', '1'].includes(value.trim().toLowerCase()))) return 'Lowered';
  if (value === false || value === 0 || (typeof value === 'string' && ['false', '0'].includes(value.trim().toLowerCase()))) return 'Raised';
  return '';
}

function statusTone(status) {
  return status === 'Not active, survey completed' ? 'surveyed-inactive' : status === 'Down' ? 'down' : status === 'In progress' ? 'progress' : status === 'Active' ? 'active' : 'choose';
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
  renderLinkedNtripRequest();
  sites.forEach(site => {
    site.units = (site.units || []).map(unit => ({
      ...unit,
      status: normalizeRtkStatus(unit.status),
    }));
  });
  const active = sites.reduce((count, site) => count + site.units.filter(unit => unit.status === 'Active').length, 0);
  const inProgressUnits = sites.reduce((count, site) => count + site.units.filter(unit => unit.status === 'In progress').length, 0);
  const notActiveSites = sites.filter(site => site.units.some(unit => isRtkUnit(unit) && isNotActiveStatus(unit.status)));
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
    rtkLocalIp: $('#filter-rtk-ip').value.trim().toLowerCase(),
    networkSwitch: $('#filter-network-switch').value.trim().toLowerCase(),
    rtkHealth: currentRtkHealthFilter === 'all' ? '' : currentRtkHealthFilter,
    position: currentPositionFilter === 'all' ? '' : currentPositionFilter,
  };
  const visibleSites = sites.filter(site => {
    if (filters.site && ![site.siteName, site.siteId, site.id].some(value => String(value || '').toLowerCase().includes(filters.site))) return false;
    if (filters.tower && ![site.towerName, site.towerId, ...(site.towerIds || [])].some(value => String(value || '').toLowerCase().includes(filters.tower))) return false;
    if (filters.dock && ![site.dock, ...(site.dockIds || [])].some(value => String(value || '').toLowerCase().includes(filters.dock))) return false;
    if (filters.zip && !site.zips.some(value => String(value).toLowerCase().includes(filters.zip))) return false;
    const localIps = [site.rtkLocalIp, site.rtkLocalIpAddress, site.localIpAddress, site.ipAddress,
      ...(site.units || []).flatMap(unit => [unit.rtkLocalIp, unit.rtkLocalIpAddress, unit.localIpAddress, unit.ipAddress])].filter(Boolean);
    if (filters.rtkLocalIp && !localIps.some(value => String(value).toLowerCase().includes(filters.rtkLocalIp))) return false;
    const networkSwitches = [site.networkSwitch, ...(site.units || []).map(unit => unit.networkSwitch)].filter(Boolean);
    if (filters.networkSwitch && !networkSwitches.some(value => String(value).toLowerCase().includes(filters.networkSwitch))) return false;
    if (filters.rtkHealth && rtkHealthState(site) !== filters.rtkHealth) return false;
    const position = ['Raised', 'Lowered'].includes(site.towerPosition) ? site.towerPosition : 'Not recorded';
    if (filters.position && filters.position !== position) return false;
    return true;
  });

  const rows = visibleSites.filter(site => {
    const matchingStatus = currentFilter === 'all' || site.units.some(unit => unit.status === currentFilter);
    return matchingStatus;
  });

  const siteGroupKey = site => {
    const name = String(site.siteName || site.siteId || '').trim().toLowerCase();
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
      if (!canEditDashboard) {
        const statusDot = `<span class="status-dot dot-${statusTone(status)}" aria-hidden="true"></span>`;
        return `<span class="position-readonly">${statusDot}${displayStatus(status)}</span>`;
      }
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
            <span class="status-trigger-label">${site.units.some(item => pendingUnits.has(item.id)) ? 'Saving…' : displayStatus(status)}</span>
            <svg class="status-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg>
          </button>
          <div id="${menuId}" class="status-menu" role="listbox" aria-label="RTK status choices for ${escapeHtml(unit.label)}" hidden>${options}</div>
      </div>${statusSaveErrors.has(site.towerId) ? `<small class="status-save-error" role="alert">${escapeHtml(statusSaveErrors.get(site.towerId))}</small>` : ''}`;
  };

  const positionControlForTower = site => {
    const position = ['Raised', 'Lowered'].includes(site.towerPosition) ? site.towerPosition : 'Not recorded';
    const positionDot = position === 'Raised'
      ? '<span class="status-dot dot-active" aria-hidden="true"></span>'
      : position === 'Lowered' ? '<span class="status-dot dot-down" aria-hidden="true"></span>' : '';
    const detail = site.positionObservedAt
      ? `Dock reading: ${new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(site.positionObservedAt))}`
      : site.dockIds?.length ? 'No recent dock position telemetry' : 'No assigned dock to read position';
    return `<div class="tower-position-details"><span class="position-readonly">${positionDot}${position}</span><small class="muted-text">${escapeHtml(detail)}</small></div>`;
  };

  sitesBody.innerHTML = displayRows.map(({ site, dockId, zipId }, index) => {
    const lockIsShown = shownLocks.has(site.id);
    const statusControls = site.units.length ? statusControlForTower(site, index) : '<span class="muted-text">No unit listed</span>';
    const lockControl = canEditDashboard
      ? `<span class="lock-code-controls"><button type="button" class="lock-code-toggle" data-lock-id="${escapeHtml(site.id)}" aria-label="${lockIsShown ? 'Hide' : 'Show'} lock code for ${escapeHtml(site.siteId)}">${lockIsShown ? escapeHtml(site.lockCode || 'Not recorded') : '***'}</button><button type="button" class="lock-code-edit" data-lock-edit-id="${escapeHtml(site.id)}" aria-label="Edit lock code for ${escapeHtml(site.siteId)}">Edit</button></span>`
      : '<span class="muted-text">Restricted</span>';
    const towerIds = site.towerIds?.length ? site.towerIds : site.towerId ? [site.towerId] : [];
    const lastFlightLocal = dockId ? formatLocalTimestamp(site.dockLastFlights?.[dockId]) : '';
    const zipDisplay = zipId
      ? `<span class="zip-chip">${escapeHtml(zipId)}</span>${lastFlightLocal ? `<small class="dock-last-flight">ZIP last seen (local): ${escapeHtml(lastFlightLocal)}</small>` : ''}`
      : '<span class="muted-text">Not recorded</span>';
    const rtkLocalIps = site.units.map(unit => unit.rtkLocalIp || unit.rtkLocalIpAddress || unit.localIpAddress || unit.ipAddress).filter(Boolean);
    if (!rtkLocalIps.length) {
      const siteIp = site.rtkLocalIp || site.rtkLocalIpAddress || site.localIpAddress || site.ipAddress;
      if (siteIp) rtkLocalIps.push(siteIp);
    }
    if (Object.hasOwn(site, 'rtkLocalIpOverride')) {
      rtkLocalIps.splice(0, rtkLocalIps.length, ...(site.rtkLocalIpOverride ? [site.rtkLocalIpOverride] : []));
    }
    const rtkLocalIpValue = rtkLocalIps.length
      ? rtkLocalIps.map(ip => `<div class="rtk-local-ip">${escapeHtml(ip)}</div>`).join('')
      : '<span class="muted-text">Not recorded</span>';
    const rtkLocalIpDisplay = canEditDashboard
      ? `<div class="network-switch-value">${rtkLocalIpValue}<button type="button" class="rtk-ip-edit" data-site-id="${escapeHtml(site.id)}" aria-label="Edit RTK local IP for tower ${escapeHtml(site.towerId || site.siteId)}">Edit</button></div>`
      : rtkLocalIpValue;
    const computerNameValue = site.rtkComputerName ? escapeHtml(site.rtkComputerName) : '<span class="muted-text">Not recorded</span>';
    const networkSwitches = site.units.map(unit => {
      const value = unit.networkSwitch || '';
      const displayedValue = value ? escapeHtml(value) : '<span class="muted-text">Not recorded</span>';
      return canEditDashboard
        ? `<div class="network-switch-value">${displayedValue}<button type="button" class="network-switch-edit" data-site-id="${escapeHtml(site.id)}" data-unit-id="${escapeHtml(unit.id)}" aria-label="Edit network switch for tower ${escapeHtml(site.towerId || site.siteId)}">Edit</button></div>`
        : `<div>${displayedValue}</div>`;
    }).join('') || '<span class="muted-text">Not recorded</span>';
    const alert = site.units.some(unit => isRtkUnit(unit) && isNotActiveStatus(unit.status));
    const siteGroupStart = index === 0 || siteGroupKey(displayRows[index - 1].site) !== siteGroupKey(site);
    const siteGroupSize = siteGroupSizes.get(index) || 1;
    const siteCellContent = `<div class="site-name-details"><strong class="table-primary">${escapeHtml(displaySiteName(site))}</strong><small class="site-rtk-computer">RTK computer name: ${computerNameValue}</small>${site.unmatched && site.querySiteId ? `<small class="unmatched-site-source">Snowflake location: ${escapeHtml(site.querySiteId)}</small>` : ''}</div>`;
    const siteCell = siteGroupStart
      ? `<td class="site-id-cell${siteGroupSize > 1 ? ' site-id-cell-merged' : ''}" data-column="site" data-label="Site Name"${siteGroupSize > 1 ? ` rowspan="${siteGroupSize}"` : ''}>${siteCellContent}</td>`
      : '';
    const mobileSiteCell = siteGroupSize > 1
      ? `<td class="site-id-cell-mobile" data-column="site" data-label="Site Name">${siteCellContent}</td>`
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
    // Desktop shares tower-level values across all dock/ZIP rows. Mobile cards
    // retain their own controls, with unique IDs generated from each row index.
    const towerDetailCell = (column, label, content) => towerGroupStart
      ? `<td class="tower-detail-cell" data-column="${column}" data-label="${label}"${towerGroupSize > 1 ? ` rowspan="${towerGroupSize}"` : ''}>${content}</td>`
      : `<td class="tower-detail-cell-mobile" data-column="${column}" data-label="${label}">${content}</td>`;
    return `<tr class="${siteGroupStart ? 'site-group-start' : ''}">
      ${siteCell}${mobileSiteCell}${towerCell}${mobileTowerCell}
      <td data-column="dock" data-label="Dock ID">${dockId ? `<span class="dock-id">${escapeHtml(dockId)}</span>` : '<span class="muted-text">No dock assigned</span>'}</td>
      <td data-column="zip" data-label="ZIP ID"><div class="zip-list">${zipDisplay}</div></td>
      ${towerDetailCell('rtk-ip', 'RTK Local IP', rtkLocalIpDisplay)}
      ${towerDetailCell('station-mac', 'Station MAC address', stationMacControl(site))}
      ${towerDetailCell('switch', 'Network Switch', networkSwitches)}
      ${towerDetailCell('status', 'RTK Status', `<div class="unit-status-list">${statusControls}</div>${alert ? '<span class="zip-flag">Not active</span>' : ''}`)}
      ${towerDetailCell('health', 'RTK Health', rtkHealthCell(site))}
      ${towerDetailCell('raised', 'Tower Position', positionControlForTower(site))}
      ${towerDetailCell('lock', 'Lock Code', lockControl)}
      ${towerDetailCell('lowering-request', 'Lowering Request', loweringControls(site))}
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


function healthStateAt(station) {
  return ['Healthy','Unhealthy','Disconnected'].includes(station?.state) ? station.state : 'Unavailable';
}
function rtkHealthCell(site) {
    const {number,station}=rtkStationForTower(site);
    const state=rtkHealthState(site);
    const usable=state!=='Unavailable' && typeof station?.rate==='number' && Number.isFinite(station.rate) && station.rate>=0;
    const label=usable?(state==='Disconnected'?'Off':state):'No data';
    // Keep fractional rates below 7 visibly below the healthy threshold.
    const rate=usable?(station.rate===0?'0':station.rate<0.01?'<0.01':String(Math.floor(station.rate*100)/100)):null;
    const identity=station?.id?' · ID '+escapeHtml(String(station.id)):'';
    const reading='<div class="health-station"><span class="health-station-name">'+(number?'Station '+number:'Station not mapped')+identity+'</span><span class="health-badge health-'+(usable?state.toLowerCase():'unavailable')+'">'+(rate===null?'':rate+' msg/s · ')+label+'</span></div>';
  const observed=usable && Number.isFinite(station.observedAt) && station.observedAt>0?'<small>As of '+new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(station.observedAt))+'</small>':'';
  return '<div class="rtk-health">'+(rtkHealthLoading?'<small>Loading…</small>':'')+reading+'<small>'+(rtkHealthSource==='grafana'?'Live Grafana · 1-minute rate':rtkHealthSource==='kafka'?'Live Kafka · 60-second rate':rtkHealthSource==='unavailable'?'Health source unavailable':'Snowflake archive · delayed')+'</small>'+observed+'</div>';
}
function rtkStationForTower(site) {
  // Owner-selected correspondence: current Zerp station tag -> metadata slot.
  // Never choose by tower number, row ordering, dock, or the peer's rate.
  const tags=Array.isArray(site.tags)?site.tags.map(tag=>String(tag).trim().toLowerCase()):[];
  const first=tags.includes('zip rtk station'),second=tags.includes('#2 zip rtk station');
  const number=first===second?null:second?2:1;
  const store=String(site.siteName||'').match(/\/Walmart-(\d{4})\/?$/i)?.[1];
  const item=rtkHealthByStore[store];
  const matches=number && Array.isArray(item?.stations)?item.stations.filter(station=>station.kind==='Zipline '+number):[];
  return {number,station:matches.length===1?matches[0]:null};
}
function rtkHealthState(site) {
  const {station}=rtkStationForTower(site);
  if(['kafka','grafana'].includes(rtkHealthSource)&&(!Number.isFinite(station?.observedAt)||Date.now()-station.observedAt>(rtkHealthSource==='grafana'?120000:30000)))return 'Unavailable';
  return typeof station?.rate==='number' && Number.isFinite(station.rate) && station.rate>=0?healthStateAt(station):'Unavailable';
}

async function refreshRtkHealth() {
  if(rtkHealthLoading || Date.now()<rtkHealthNextRefreshAt)return;
  rtkHealthLoading=true;rtkHealthByStore={};rtkHealthError=null;
  try {const result=await request('/api/rtk-health',{method:'POST'});rtkHealthByStore=result.healthByStore||{};rtkHealthSource=['grafana','kafka'].includes(result.source)?result.source:'snowflake';rtkHealthNextRefreshAt=Date.now()+(['grafana','kafka'].includes(rtkHealthSource)?15000:300000);}
  catch {rtkHealthByStore={};rtkHealthError='Health source unavailable. Verify in NOC.';rtkHealthSource='unavailable';rtkHealthNextRefreshAt=Date.now()+300000;}
  finally{rtkHealthLoading=false;render();}
}
setInterval(()=>{if(!document.hidden && sites.length && Date.now()>=rtkHealthNextRefreshAt)void refreshRtkHealth();},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&sites.length)void refreshRtkHealth();});

function renderActiveFilters(filters) {
  const labels = { site: 'Site Name', tower: 'Tower ID', dock: 'Dock ID', zip: 'ZIP ID', rtkLocalIp: 'RTK Local IP', networkSwitch: 'Network Switch', rtkHealth: 'RTK Health', position: 'Tower Position' };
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
  let result;
  try { result = await response.json(); }
  catch (cause) {
    const error = new Error('The server did not return a readable response.');
    error.httpStatus = response.status;
    throw error;
  }
  if (!response.ok || (result?.status && result.status !== 'success')) {
    const error = new Error(result?.error || result?.message || 'Could not complete the request.');
    error.status = result?.status;
    error.action = result?.action;
    error.httpStatus = response.status;
    error.retryAfterMs = result?.retryAfterMs;
    throw error;
  }
  return result;
}

async function refresh() {
  if (refreshInProgress || pendingUnits.size) return;
  const statusRevision = rtkStatusRevision;
  refreshInProgress = true;
  const previousSites = sites;
  $('#refresh-button').classList.add('spinning');
  $('#refresh-button').disabled = true;
  setDirectoryLoadStatus(sites.length ? 'Refreshing Snowflake data. Existing rows may be out of date.' : 'Loading Snowflake data. You can leave this page open.');
  if (!sites.length) {
    emptyStateMessage = { title: 'Loading Snowflake data', copy: 'Waiting for the live Snowflake query to finish.' };
    render();
  }
  try {
    // Secondary panels must not hold the main tower directory behind Slack,
    // editor-access, or the separate RTK health Snowflake query.
    void refreshNtripRequests();
    void refreshEditorAccess();
    await waitForDirectoryRead(async () => {
      // Re-read overrides on every attempt so a long wait cannot reuse old edits.
      const [savedSites, liveTowerData] = await Promise.all([
        request('/api/sites'),
        request('/api/live-tower-overrides'),
      ]);
      canEditDashboard = liveTowerData.canEdit === true;
      await refreshLiveDockZips(savedSites, liveTowerData.overrides || {}, liveTowerData.rtkComputers || {}, statusRevision);
    }, delay => {
      const message = `Snowflake is taking longer than usual. Keeping this page open and checking again in ${Math.ceil(delay / 1000)} seconds.${sites.length ? ' Existing rows may be out of date.' : ''}`;
      setDirectoryLoadStatus(message);
      if (!sites.length) {
        emptyStateMessage = { title: 'Waiting for Snowflake data', copy: message };
        render();
      }
    });
    setDirectoryLoadStatus('');
    // RTK health scans a separate telemetry archive. Load it after the table
    // so health latency cannot keep the dashboard's initial view empty.
    void refreshRtkHealth();
  } catch (error) {
    if (statusRevision !== rtkStatusRevision || pendingUnits.size) return;
    sites = previousSites;
    setDirectoryLoadStatus(sites.length ? `Data may be out of date: ${error.message}` : '');
    if (!sites.length) {
      emptyStateMessage = { title: 'Snowflake data unavailable', copy: error.message };
      render();
    }
    if (error.status === 'reauthentication_required') {
      try {
        const { url } = await request('/api/snowflake-login');
        if (url) {
          const link = $('#snowflake-login-link');
          link.href = url;
          link.hidden = false;
        }
      } catch { /* Keep the current data visible if sign-in recovery is unavailable. */ }
    }
    showToast(sites.length ? `Data may be stale: ${error.message}` : error.message, true);
  } finally {
    $('#refresh-button').classList.remove('spinning');
    $('#refresh-button').disabled = false;
    refreshInProgress = false;
  }
}

function setDirectoryLoadStatus(message) {
  const status = $('#data-load-status');
  if (status) { status.textContent = message; status.hidden = !message; }
}

// Only the read-only directory pipeline uses recovery. Never replay workflow
// mutations, Slack delivery, or status saves after an uncertain response.
async function waitForDirectoryRead(read, onWait, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), isHidden = () => document.hidden) {
  for (;;) {
    try { return await read(); }
    catch (error) {
      const transient = ['upstream_error', 'request_context_expired', 'rate_limited', 'internal_error'].includes(error.status)
        || [408, 429, 502, 503, 504].includes(error.httpStatus)
        || error.name === 'TypeError'
        || (error.status === 'tool_error' && /timed?\s*out|timeout/i.test(error.message));
      // Explicit access/schema failures always need attention, even on a 5xx.
      if (!transient || ['reauthentication_required', 'connector_access_disabled', 'tool_not_allowed', 'tool_not_found', 'invalid_request', 'binding_unavailable'].includes(error.status)) throw error;
      // A timed-out read may still be running upstream. Cool down instead of
      // immediately adding another query to the shared warehouse queue.
      const minimum = error.status === 'rate_limited' || error.httpStatus === 429 ? 30_000 : 120_000;
      const delay = Number.isSafeInteger(error.retryAfterMs) && error.retryAfterMs >= 0 ? Math.max(minimum, error.retryAfterMs) : minimum;
      onWait(delay);
      await sleep(delay);
      while (isHidden()) await sleep(5_000);
    }
  }
}

async function refreshLiveDockZips(savedSites, liveTowerOverrides, rtkComputers = {}, statusRevision = rtkStatusRevision) {
  const { rows } = await request('/api/rtk-dock-zips', { method: 'POST' });
  // Discard snapshots taken before or during an edit, including slow Snowflake responses.
  if (statusRevision !== rtkStatusRevision || pendingUnits.size) return;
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
      lockCode: canEditDashboard ? liveTowerOverrides[towerId]?.lockCode || '' : '',
      units: [{
        id: `unit-${towerId}-rtk`,
        label: 'RTK',
        type: 'RTK',
        status: STATUS_CHOICES.includes(liveTowerOverrides[towerId]?.rtkStatus)
          ? liveTowerOverrides[towerId].rtkStatus
          : 'Active',
        networkSwitch: liveTowerOverrides[towerId]?.networkSwitch || '',
      }],
      tags: sourceRow?.TOWER_RTK_TAGS || [],
      towerPosition: liveTowerOverrides[towerId]?.towerPosition || 'Choose',
      unmatched: true,
      querySiteId: sourceRow?.QUERY_SITE_NAME || '',
    };
    // Identity, location and tags always come from the current live row.
    site.towerId = originalTowerId;
    site.towerIds = [originalTowerId];
    site.towerName = '';
    site.siteName = sourceRow.SITE_NAME;
    site.tags = sourceRow.TOWER_RTK_TAGS || [];
    const towerOverride = liveTowerOverrides[towerId] || {};
    site.ntripStatus = NTRIP_STATUS_CHOICES.includes(towerOverride.ntripStatus) ? towerOverride.ntripStatus : 'Not recorded';
    site.surveyActivation = typeof towerOverride.surveyActivation === 'string' ? towerOverride.surveyActivation : 'Not recorded';
    const storeNumber = String(sourceRow.SITE_NAME || '').match(/\/Walmart-(\d{4})(?:\/|$)/i)?.[1];
    site.rtkComputerName = rtkComputers[storeNumber] || '';
    if (canEditDashboard && Object.hasOwn(towerOverride, 'lockCode')) {
      site.lockCode = towerOverride.lockCode;
    } else if (!canEditDashboard) {
      delete site.lockCode;
      shownLocks.delete(site.id);
    }
    site.units.forEach(unit => {
      if (typeof towerOverride.networkSwitch === 'string') unit.networkSwitch = towerOverride.networkSwitch;
      if (STATUS_CHOICES.includes(towerOverride.rtkStatus)) unit.status = towerOverride.rtkStatus;
    });
    const rtkLocalIp = RTK_LOCAL_IP_BY_TOWER[towerId];
    if (rtkLocalIp) site.rtkLocalIp = rtkLocalIp;
    if (typeof towerOverride.rtkLocalIp === 'string') {
      site.rtkLocalIp = towerOverride.rtkLocalIp;
      site.rtkLocalIpOverride = towerOverride.rtkLocalIp;
      site.units.forEach(unit => { unit.rtkLocalIp = towerOverride.rtkLocalIp; });
    }
    site.stationMacAddress = typeof towerOverride.stationMacAddress === 'string' ? towerOverride.stationMacAddress : (STATION_MAC_BY_TOWER[towerId] || '');
    const telemetry = livePositionByTower.get(towerId);
    // Never keep a saved position after its current dock or telemetry disappears.
    site.towerPosition = telemetry?.position || 'Choose';
    site.positionObservedAt = telemetry?.timestamp ? new Date(telemetry.timestamp).toISOString() : null;
    site.overrideTowerId = originalTowerId;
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

function renderEditorAccess(editors) {
  $('#editor-access-count').textContent = `(${editors.length})`;
  $('#editor-access-list').innerHTML = editors.map(person => `<li><span>${escapeHtml(person.email)}</span><small>${person.canManageAccess ? 'Access manager' : 'Editor'}</small></li>`).join('');
}

async function refreshEditorAccess() {
  try {
    const result = await request('/api/dashboard-editors');
    canManageEditorAccess = result.canManage === true;
    $('#editor-access-open').hidden = !canManageEditorAccess;
    if (!canManageEditorAccess) $('#editor-access-dialog').close();
    if (result.canManage) renderEditorAccess(result.editors);
  } catch {
    canManageEditorAccess = false;
    $('#editor-access-open').hidden = true;
    $('#editor-access-dialog').close();
  }
}

$('#editor-access-open').addEventListener('click', () => {
  if (!canManageEditorAccess) return;
  $('#editor-access-status').textContent = '';
  $('#editor-access-dialog').showModal();
});
$('#editor-access-close').addEventListener('click', () => $('#editor-access-dialog').close());
$('#editor-access-dialog').addEventListener('close', () => $('#editor-access-open').focus());

$('#editor-access-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!canManageEditorAccess) return;
  const button = $('#editor-access-add');
  if (button.disabled) return;
  const email = $('#editor-access-email').value.trim();
  button.disabled = true;
  button.textContent = 'Adding…';
  $('#editor-access-status').textContent = '';
  try {
    const result = await request('/api/dashboard-editors', {method:'POST',body:JSON.stringify({email})});
    renderEditorAccess(result.editors);
    $('#editor-access-status').textContent = `${result.email} has editing access. They can refresh the dashboard after signing in with that email.`;
    $('#editor-access-email').value = '';
  } catch (error) { $('#editor-access-status').textContent = error.message; }
  finally { button.disabled = false; button.textContent = 'Add editor'; }
});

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

function surveyActivationControl(site, rowIndex) {
  const value = site.surveyActivation === 'Survey completed / Active' ? 'Review required' : SURVEY_ACTIVATION_CHOICES.includes(site.surveyActivation) ? site.surveyActivation : 'Not recorded';
  if (!canEditDashboard) return '<span class="survey-activation-value">' + escapeHtml(value) + '</span>';
  const menuId = 'survey-menu-' + site.id + '-' + rowIndex;
  const busy = pendingUnits.has('survey:' + site.id);
  return '<div class="status-dropdown survey-activation-control"><button type="button" class="status-trigger" data-survey-site-id="' + escapeHtml(site.id) + '" role="combobox" aria-label="Survey / Activation for tower ' + escapeHtml(site.towerId) + '" aria-valuetext="' + escapeHtml(value) + '" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + escapeHtml(menuId) + '" aria-activedescendant="' + escapeHtml(menuId) + '-' + Math.max(0, SURVEY_ACTIVATION_CHOICES.indexOf(value)) + '" ' + (busy ? 'disabled' : '') + '><span class="status-trigger-label">' + (busy ? 'Saving…' : escapeHtml(value)) + '</span><svg class="status-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg></button><div id="' + escapeHtml(menuId) + '" class="status-menu survey-activation-menu" role="listbox" aria-label="Survey / Activation choices" hidden>' + SURVEY_ACTIVATION_CHOICES.map((choice,index) => '<div id="' + escapeHtml(menuId) + '-' + index + '" class="status-option" role="option" aria-selected="' + (choice === value) + '" data-survey-activation="' + escapeHtml(choice) + '">' + escapeHtml(choice) + '</div>').join('') + '</div></div>';
}

async function saveSurveyActivation(siteId, value) {
  const site = sites.find(item => item.id === siteId);
  const marker = 'survey:' + siteId;
  if (!canEditDashboard || !site || !SURVEY_ACTIVATION_CHOICES.includes(value) || pendingUnits.has(marker)) return;
  const previous = site.surveyActivation || 'Not recorded';
  if (previous === value) return;
  rtkStatusRevision += 1;
  pendingUnits.add(marker); site.surveyActivation = value; render();
  try {
    await request('/api/live-tower-overrides/' + encodeURIComponent(site.overrideTowerId || site.towerId), {method:'PATCH',body:JSON.stringify({surveyActivation:value})});
    showToast('Survey / Activation saved.');
  } catch (error) {
    site.surveyActivation = previous; showToast('Survey / Activation was not saved: ' + error.message, true);
  } finally {
    rtkStatusRevision += 1; pendingUnits.delete(marker); render();
  }
}

function isEnnisTower(site) {
  return /\/Ennis\/Walmart-[^/]+\/?$/i.test(String(site.siteName || ''));
}

function ntripStatusControl(site) {
  if (!isEnnisTower(site)) return '';
  const status = NTRIP_STATUS_CHOICES.includes(site.ntripStatus) ? site.ntripStatus : 'Not recorded';
  if (!canEditDashboard) return '<span class="position-readonly">' + status + '</span>';
  return '<select class="ntrip-status-select" aria-label="NTRIP status for tower ' + escapeHtml(site.towerId || site.siteId) + '" data-ntrip-site-id="' + escapeHtml(site.id) + '" ' + (pendingNtripStatus.has(site.id) ? 'disabled' : '') + '>' + NTRIP_STATUS_CHOICES.map(choice => '<option value="' + choice + '"' + (choice === status ? ' selected' : '') + '>' + choice + '</option>').join('') + '</select>';
}

async function saveNtripStatus(siteId, status) {
  const site = sites.find(item => item.id === siteId);
  if (!canEditDashboard || !site || !isEnnisTower(site) || !NTRIP_STATUS_CHOICES.includes(status) || pendingNtripStatus.has(siteId)) return;
  const previous = site.ntripStatus || 'Not recorded';
  if (previous === status) return;
  pendingNtripStatus.add(siteId);site.ntripStatus = status;render();
  try {
    await request('/api/live-tower-overrides/' + encodeURIComponent(site.overrideTowerId || site.towerId), {method:'PATCH',body:JSON.stringify({ntripStatus:status})});
    showToast('NTRIP status updated.');
  } catch(error) {site.ntripStatus = previous;showToast(error.message,true);}
  finally {pendingNtripStatus.delete(siteId);render();}
}

document.addEventListener('change', event => {
  const control = event.target.closest('.ntrip-status-select');
  if (control) void saveNtripStatus(control.dataset.ntripSiteId, control.value);
});

async function saveStatus(siteId, unitId, status) {
  const site = sites.find(item => item.id === siteId);
  const unit = site?.units.find(item => item.id === unitId);
  if (!canEditDashboard || !site || !unit || site.units.every(item => item.status === status) || site.units.some(item => pendingUnits.has(item.id))) return;
  if (!STATUS_CHOICES.includes(status)) return;
  rtkStatusRevision += 1;
  statusSaveErrors.delete(site.towerId);
  const previous = new Map(site.units.map(item => [item.id, item.status]));
  site.units.forEach(item => { pendingUnits.add(item.id); item.status = status; });
  closeStatusMenus();
  render();
  try {
    const result = await request(`/api/live-tower-overrides/${encodeURIComponent(site.overrideTowerId || site.towerId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ rtkStatus: status }),
    });
    let savedStatus = result.rtkStatus;
    if (result.saved === true && savedStatus === undefined) {
      // Reconcile older acknowledgements with storage using a read, never a
      // second PATCH. This does not wait for Snowflake or reload the page.
      const latest = await request('/api/live-tower-overrides');
      savedStatus = latest.overrides?.[site.overrideTowerId || site.towerId]?.rtkStatus;
    }
    if (result.saved !== true || savedStatus !== status) throw new Error('The saved RTK status could not be confirmed. Please check the current status before retrying.');
    showToast('RTK status saved.');
  } catch (error) {
    site.units.forEach(item => { item.status = previous.get(item.id); });
    statusSaveErrors.set(site.towerId, 'RTK status was not confirmed saved: ' + error.message);
    showToast(error.message, true);
  } finally {
    rtkStatusRevision += 1;
    site.units.forEach(item => pendingUnits.delete(item.id));
    render();
    const updatedTrigger = [...document.querySelectorAll('.status-trigger')].find(item => item.dataset.unitId === unitId);
    if (updatedTrigger) updatedTrigger.focus();
  }
}

async function saveLockCode(siteId, lockCode) {
  if (!canEditDashboard) return;
  const site = sites.find(item => item.id === siteId);
  if (!site) return;
  const previous = site.lockCode || '';
  const next = String(lockCode).trim();
  if (next === previous) return;
  site.lockCode = next;
  shownLocks.add(siteId);
  render();
  try {
    await request(`/api/live-tower-overrides/${encodeURIComponent(site.overrideTowerId || site.towerId)}`, {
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

async function saveNetworkSwitch(siteId, unitId, networkSwitch) {
  if (!canEditDashboard) return;
  const site = sites.find(item => item.id === siteId);
  const unit = site?.units.find(item => item.id === unitId);
  if (!site || !unit) return;
  const next = String(networkSwitch).trim();
  const previous = unit.networkSwitch || '';
  if (next === previous) return;
  site.units.forEach(item => { item.networkSwitch = next; });
  render();
  try {
    await request(`/api/live-tower-overrides/${encodeURIComponent(site.overrideTowerId || site.towerId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ networkSwitch: next }),
    });
    showToast('Network switch updated.');
  } catch (error) {
    site.units.forEach(item => { item.networkSwitch = previous; });
    showToast(error.message, true);
  }
  render();
}

function stationMacControl(site) {
  const value = site.stationMacAddress ? `<span class="station-mac-address">${escapeHtml(site.stationMacAddress)}</span>` : '<span class="muted-text">Not recorded</span>';
  return canEditDashboard ? `<div class="network-switch-value">${value}<button type="button" class="rtk-ip-edit station-mac-edit" data-site-id="${escapeHtml(site.id)}" aria-label="Edit station MAC address for tower ${escapeHtml(site.towerId || site.siteId)}">Edit</button></div>` : value;
}

const pendingMacEdits = new Set();
async function saveStationMacAddress(siteId, value) {
  const site = sites.find(item => item.id === siteId);
  if (!canEditDashboard || !site || pendingMacEdits.has(siteId) || site.units.some(unit => pendingUnits.has(unit.id))) return;
  const next = String(value).trim().replace(/-/g, ':').toUpperCase();
  if (next && !/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(next)) { showToast('Enter six hexadecimal pairs, for example AA:BB:CC:DD:EE:FF.', true); return; }
  pendingMacEdits.add(siteId);rtkStatusRevision++;
  site.units.forEach(unit => pendingUnits.add(unit.id));
  try {
    const result = await request(`/api/live-tower-overrides/${encodeURIComponent(site.overrideTowerId || site.towerId)}`, {method:'PATCH',body:JSON.stringify({stationMacAddress:next})});
    if (result.saved !== true || result.stationMacAddress !== next) throw new Error('The saved MAC address could not be confirmed.');
    site.stationMacAddress = result.stationMacAddress;
    showToast(next ? 'Station MAC address saved.' : 'Station MAC address cleared.');
  } catch(error) { showToast(error.message, true); }
  finally { pendingMacEdits.delete(siteId);site.units.forEach(unit => pendingUnits.delete(unit.id));rtkStatusRevision++;render(); }
}

const pendingIpEdits = new Set();
async function saveRtkLocalIp(siteId, value) {
  if (!canEditDashboard || pendingIpEdits.has(siteId)) return;
  const site = sites.find(item => item.id === siteId);
  if (!site) return;
  pendingIpEdits.add(siteId);
  try {
    const next = String(value).trim();
    await request(`/api/live-tower-overrides/${encodeURIComponent(site.overrideTowerId || site.towerId)}`, {
      method: 'PATCH', body: JSON.stringify({ rtkLocalIp: next }),
    });
    site.rtkLocalIp = next;
    site.rtkLocalIpOverride = next;
    site.units.forEach(unit => { unit.rtkLocalIp = next; });
    showToast(next ? 'RTK local IP updated.' : 'RTK local IP cleared.');
    render();
  } catch (error) {
    showToast(error.message, true);
  } finally {
    pendingIpEdits.delete(siteId);
  }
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
['#filter-site', '#filter-tower', '#filter-dock', '#filter-zip', '#filter-rtk-ip', '#filter-network-switch'].forEach(selector => $(selector).addEventListener('input', render));

$('#clear-filters').addEventListener('click', () => {
  ['#filter-site', '#filter-tower', '#filter-dock', '#filter-zip', '#filter-rtk-ip', '#filter-network-switch'].forEach(selector => { $(selector).value = ''; });
  setCurrentFilter('all');
  setCurrentPositionFilter('all');
  setCurrentRtkHealthFilter('all');
  render();
  $('#filter-site').focus();
});

$('#active-filters').addEventListener('click', event => {
  const chip = event.target.closest('[data-clear-filter]');
  if (!chip) return;
  const key = chip.dataset.clearFilter;
  const selectors = { site: '#filter-site', tower: '#filter-tower', dock: '#filter-dock', zip: '#filter-zip', rtkLocalIp: '#filter-rtk-ip', networkSwitch: '#filter-network-switch' };
  if (selectors[key]) $(selectors[key]).value = '';
  else if (key === 'status') setCurrentFilter('all');
  else if (key === 'position') setCurrentPositionFilter('all');
  else if (key === 'rtkHealth') setCurrentRtkHealthFilter('all');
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

function setCurrentRtkHealthFilter(value) {
  currentRtkHealthFilter = value;
  const trigger = $('#rtk-health-filter-trigger');
  const label = value === 'all' ? 'All RTK health' : value === 'Disconnected' ? 'Off' : value === 'Unavailable' ? 'No data' : value;
  const option = optionsFor(trigger).find(item => item.dataset.filterValue === value);
  $('#rtk-health-filter-label').textContent = label;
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
  } else if (trigger.id === 'rtk-health-filter-trigger') {
    setCurrentRtkHealthFilter(option.dataset.filterValue);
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
  const loweringButton = event.target.closest('.lowering-request-button');
  if (loweringButton) {
    const site = sites.find(item => item.id === loweringButton.dataset.loweringSiteId);
    if (site) sendLoweringRequest(site);
    return;
  }
  const editIpButton = event.target.closest('.rtk-ip-edit');
  const editMacButton = event.target.closest('.station-mac-edit');
  if (editMacButton) {
    if (!canEditDashboard) return;
    const site = sites.find(item => item.id === editMacButton.dataset.siteId);
    if (!site || pendingMacEdits.has(site.id)) return;
    const value = window.prompt(`Enter station MAC address for ${site.towerId || site.siteId}. Leave blank to clear.`, site.stationMacAddress || '');
    if (value !== null) void saveStationMacAddress(site.id, value);
    return;
  }
  if (editIpButton) {
    if (!canEditDashboard) return;
    const site = sites.find(item => item.id === editIpButton.dataset.siteId);
    if (!site || pendingIpEdits.has(site.id)) return;
    const unit = site.units.find(unit => unit.rtkLocalIp || unit.rtkLocalIpAddress || unit.localIpAddress || unit.ipAddress);
    const current = site.rtkLocalIpOverride ?? (unit?.rtkLocalIp || unit?.rtkLocalIpAddress || unit?.localIpAddress || unit?.ipAddress || site.rtkLocalIp || '');
    const value = window.prompt(`Enter RTK local IP for ${site.towerId || site.siteId}. Leave blank to clear.`, current);
    if (value !== null) saveRtkLocalIp(site.id, value);
    return;
  }
  const editSwitchButton = event.target.closest('.network-switch-edit');
  if (editSwitchButton) {
    const site = sites.find(item => item.id === editSwitchButton.dataset.siteId);
    const unit = site?.units.find(item => item.id === editSwitchButton.dataset.unitId);
    if (!site || !unit || !canEditDashboard) return;
    const networkSwitch = window.prompt(`Enter network switch for ${site.towerId || site.siteId}`, unit.networkSwitch || '');
    if (networkSwitch !== null) saveNetworkSwitch(site.id, unit.id, networkSwitch);
    return;
  }
  const editLockButton = event.target.closest('.lock-code-edit');
  if (editLockButton) {
    if (!canEditDashboard) return;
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

async function sendLoweringRequest(site) {
  const towerId = site.towerId;
  if (!towerId || !canRequestTowerLowering(site) || pendingLoweringRequests.has(towerId)) return;
  pendingLoweringRequests.add(towerId);
  render();
  try {
    const result = await request('/api/tower-lowering-requests', {
      method: 'POST',
      body: JSON.stringify({ towerId, siteName: site.siteName }),
    });
    if (result.sent !== true) throw new Error('Slack delivery was not confirmed. Check the channel before trying again.');
    await refreshNtripRequests();
    showToast(result.warning || `Request sent for ${towerId}. Lock code is held until NTRIP is confirmed disabled.`, Boolean(result.warning));
  } catch (error) {
    showToast(error.message, true);
  } finally {
    pendingLoweringRequests.delete(towerId);
    render();
  }
}

async function refreshNtripRequests() {
  try {
    const result = await request('/api/ntrip-confirmations');
    canConfirmNtrip = result.canConfirm === true;
    ntripAccessError = result.accessError || null;
    ntripRequests = result.requests || [];
    towerWorkflows = result.workflows || {};
    workflowLoaded = true;
  } catch {
    canConfirmNtrip = false;
    ntripRequests = [];
    towerWorkflows = {};
    workflowLoaded = false;
  }
  renderLinkedNtripRequest();
}

function renderLinkedNtripRequest() {
  const id = workflowQueryValue('ntripRequest');
  if (!id) return;
  let panel = document.getElementById('ntrip-linked-request');
  if (!panel) {
    panel = document.createElement('section');
    panel.id = 'ntrip-linked-request';
    panel.className = 'ntrip-linked-request';
    document.querySelector('.topbar').after(panel);
  }
  const item = ntripRequests.find(value => value.id === id);
  const completed = Object.entries(towerWorkflows).find(([, workflow]) => workflow.requestId === id);
  panel.innerHTML = item
    ? `<h2>Tower lowering request · ${escapeHtml(item.towerId)}</h2><p>${escapeHtml(item.siteName)}<br>Requested by ${escapeHtml(item.requester)}</p><div class="lowering-request-actions">${ntripRequestActions(item)}</div>${canConfirmNtrip && item.status === 'pending' ? '<p>Confirm only after NTRIP is disabled. The lock code will be sent into the original Slack thread.</p>' : ''}`
    : completed ? '<h2>Tower lowering request</h2>' + workflowStatus({towerId:completed[0]}) : '<h2>Tower lowering request</h2><p>This request is completed, cancelled, expired, or unavailable to your account.</p>';
  if(ntripAccessError)panel.innerHTML+='<p role="status">NTRIP authorization could not be verified: '+escapeHtml(ntripAccessError)+'. Code release is unavailable until Slack membership access is restored.</p>';
}

document.addEventListener('click', event => {
  const cancel = event.target.closest('.lowering-cancel-button');
  if (cancel) { cancelLoweringRequest(cancel.dataset.parentTs); return; }
  const button = event.target.closest('.ntrip-confirm-button');
  if (button) confirmNtrip(button.dataset.parentTs);
});

function canRequestTowerLowering(site) {
  return loweringBlockReason(site) === '';
}

function loweringBlockReason(site) {
  return site?.towerId && site?.siteName ? '' : 'Tower or site information is unavailable.';
}

function workflowStatus(site) {
  const item = typeof towerWorkflows === 'undefined' ? null : towerWorkflows[site.towerId];
  if (!item) return '<div class="tower-workflow tower-workflow-empty"><span class="muted-text">' + (typeof workflowLoaded !== 'undefined' && workflowLoaded ? 'No request or survey recorded' : 'Workflow status unavailable') + '</span></div>';
  const tone = ['waiting','confirmed','assigned','attention'].includes(item.tone) ? item.tone : 'waiting';
  const volunteer = /^[UW][A-Z0-9]{8,}$/.test(item.volunteerSlackId || '') ? '<a class="workflow-volunteer" href="https://app.slack.com/team/' + escapeHtml(item.volunteerSlackId) + '" target="_blank" rel="noopener noreferrer">View volunteer in Slack ↗</a>' : '';
  const when = item.updatedAt ? new Date(item.updatedAt).toLocaleString('en-US', {timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}) : '';
  const thread = /^\d+\.\d+$/.test(item.parentTs || '') ? '<a class="slack-request-link workflow-thread" href="https://flyzipline.enterprise.slack.com/archives/C0C4DH5MTHB/p' + escapeHtml(item.parentTs.replace('.','')) + '" target="_blank" rel="noopener noreferrer">' + slackLogo() + '<span>Open workflow thread</span></a>' : '';
  const claim = item.surveyId && !item.volunteerSlackId && canConfirmNtrip ? '<a class="workflow-survey-link" href="https://walmart-dds-towers.zipline.chatgpt.site/?surveyClaim=' + encodeURIComponent(item.surveyId) + '" target="_top">I’ll do this survey</a>' : '';
  const complete = item.surveyId && !item.completedAt && canConfirmNtrip ? '<a class="workflow-survey-link" href="https://walmart-dds-towers.zipline.chatgpt.site/?surveyComplete=' + encodeURIComponent(item.surveyId) + '" target="_top">Complete survey</a>' : '';
  return '<div class="tower-workflow"><span class="workflow-badge workflow-' + tone + '">' + escapeHtml(item.label) + '</span>' + (item.detail ? '<small class="workflow-detail">' + escapeHtml(item.detail) + '</small>' : '') + volunteer + (when ? '<small class="workflow-time">' + escapeHtml(when) + '</small>' : '') + claim + complete + thread + '</div>';
}

function loweringControls(site) {
  const approvals = ntripRequests.filter(item => item.towerId === site.towerId);
  const eligible = canRequestTowerLowering(site);
  const sending = pendingLoweringRequests.has(site.towerId);
  const requestButton = `<button type="button" class="lowering-request-button" data-lowering-site-id="${escapeHtml(site.id)}" ${!eligible || sending ? 'disabled' : ''}>${sending ? 'Sending…' : eligible ? 'Request Tower Lowering' : 'Cannot request lowering'}</button><span class="muted-text">${eligible ? 'Code held for NTRIP confirmation' : escapeHtml(loweringBlockReason(site))}</span>`;
  return `<div class="lowering-request-placeholder">${requestButton}${approvals.map(item => `<div class="ntrip-approval"><small>${escapeHtml(item.requester)} · ${escapeHtml(new Date(item.createdAt).toLocaleString())}</small>${ntripRequestActions(item)}<a class="slack-request-link" href="https://flyzipline.slack.com/archives/C0C4DH5MTHB/p${escapeHtml(item.parentTs.replace('.', ''))}" target="_blank" rel="noopener noreferrer">${slackLogo()}<span>View in Slack</span><span class="slack-link-arrow" aria-hidden="true">↗</span></a></div>`).join('')}</div>`;
}

function slackLogo() {
  return '<svg class="slack-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#36C5F0" d="M5.1 14.6a2.4 2.4 0 1 1-2.4-2.4h2.4zm1.2 0a2.4 2.4 0 0 1 4.8 0v6.7a2.4 2.4 0 0 1-4.8 0z"/><path fill="#2EB67D" d="M9.4 5.1A2.4 2.4 0 1 1 11.8 2.7v2.4zm0 1.2a2.4 2.4 0 0 1 0 4.8H2.7a2.4 2.4 0 0 1 0-4.8z"/><path fill="#ECB22E" d="M18.9 9.4a2.4 2.4 0 1 1 2.4 2.4h-2.4zm-1.2 0a2.4 2.4 0 0 1-4.8 0V2.7a2.4 2.4 0 0 1 4.8 0z"/><path fill="#E01E5A" d="M14.6 18.9a2.4 2.4 0 1 1-2.4 2.4v-2.4zm0-1.2a2.4 2.4 0 0 1 0-4.8h6.7a2.4 2.4 0 0 1 0 4.8z"/></svg>';
}

function ntripRequestActions(item) {
  const busy = pendingNtripConfirmations.has(item.parentTs) || pendingLoweringCancellations.has(item.parentTs);
  const confirm = canConfirmNtrip && item.status === 'pending' && item.confirmable !== false ? `<button type="button" class="ntrip-confirm-button" data-parent-ts="${escapeHtml(item.parentTs)}" ${busy ? 'disabled' : ''}>${pendingNtripConfirmations.has(item.parentTs) ? 'Sending…' : 'Confirm NTRIP disabled'}</button>` : '';
  const cancel = item.canCancel ? `<button type="button" class="lowering-cancel-button" data-parent-ts="${escapeHtml(item.parentTs)}" ${busy ? 'disabled' : ''}>${pendingLoweringCancellations.has(item.parentTs) ? 'Cancelling…' : item.status === 'cancel_failed' || item.status === 'cancelling' ? 'Retry cancellation' : 'Cancel request'}</button>` : '';
  const status = item.status === 'cancelling' ? '<small>Cancellation in progress; code release is blocked.</small>' : item.status === 'cancel_failed' ? '<small>Slack deletion was not confirmed. Retry cancellation; code release is blocked.</small>' : item.status !== 'pending' ? '<small>Release in progress or uncertain. Check Slack before retrying.</small>' : item.confirmable === false ? '<small>Confirmation expired. Cancel this request or create a new one.</small>' : '';
  const withheld = item.status === 'pending' && item.confirmedAt ? '<small class="status-save-error" role="status">NTRIP confirmation is recorded, but no lock code has been sent. An RTK resurveyor can retry confirmation after the delivery issue is fixed.</small>' : '';
  return confirm + status + withheld + cancel;
}

async function cancelLoweringRequest(parentTs) {
  const item = ntripRequests.find(value => value.parentTs === parentTs);
  if (!item?.canCancel || pendingLoweringCancellations.has(parentTs) || pendingNtripConfirmations.has(parentTs)) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'ntrip-confirm-dialog';
  dialog.setAttribute('aria-label', 'Cancel lowering request');
  dialog.innerHTML = `<form method="dialog"><h2>Cancel lowering request?</h2><p>${escapeHtml(item.towerId)}<br>${escapeHtml(item.siteName)}</p><p>This deletes the original Slack request and blocks lock-code release. It does not change the tower or its NTRIP connection.</p><div class="ntrip-dialog-actions"><button value="keep">Keep request</button><button value="cancel">Cancel request</button></div></form>`;
  document.body.append(dialog);
  dialog.showModal();
  const confirmed = await new Promise(resolve => dialog.addEventListener('close', () => {const yes=dialog.returnValue==='cancel';dialog.remove();resolve(yes);},{once:true}));
  if (!confirmed) return;
  pendingLoweringCancellations.add(parentTs);
  render();
  try {
    await request('/api/tower-lowering-requests/cancel',{method:'POST',body:JSON.stringify({parentTs})});
    showToast('Lowering request cancelled and deleted from Slack.');
  } catch (error) { showToast(error.message,true); }
  finally { await refreshNtripRequests();pendingLoweringCancellations.delete(parentTs);render(); }
}

async function confirmNtrip(parentTs) {
  const item = ntripRequests.find(value => value.parentTs === parentTs);
  if (!canConfirmNtrip || !item || pendingNtripConfirmations.has(parentTs) || pendingLoweringCancellations.has(parentTs)) return;
  if (!await askNtripConfirmation(item)) return;
  pendingNtripConfirmations.add(parentTs);
  render();
  try {
    const result = await request('/api/ntrip-confirmations', {method:'POST', body:JSON.stringify({parentTs,ntripDisabled:true})});
    showToast(result.warning || 'NTRIP confirmed disabled. Lock code sent in the original Slack thread.', Boolean(result.warning));
  } catch (error) { showToast(error.message, true); }
  finally {
    await refreshNtripRequests();
    pendingNtripConfirmations.delete(parentTs);
    render();
  }
}

function askNtripConfirmation(item) {
  const dialog = document.createElement('dialog');
  dialog.className = 'ntrip-confirm-dialog';
  dialog.setAttribute('aria-label', 'Confirm NTRIP disabled');
  dialog.innerHTML = `<form method="dialog"><h2>Confirm NTRIP disabled</h2><p>${escapeHtml(item.towerId)}<br>${escapeHtml(item.siteName)}</p><p>Confirm only after you have disabled NTRIP for this tower. This releases its lock code into the original Slack request thread.</p><div class="ntrip-dialog-actions"><button value="cancel">Cancel</button><button value="confirm">NTRIP is disabled — release code</button></div></form>`;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => {
    const confirmed = dialog.returnValue === 'confirm';
    dialog.remove();
    resolve(confirmed);
  }, {once:true}));
}

setInterval(async () => {
  if (document.hidden || refreshInProgress || pendingNtripConfirmations.size || pendingLoweringCancellations.size) return;
  const previous = JSON.stringify([canConfirmNtrip, ntripRequests, towerWorkflows]);
  await refreshNtripRequests();
  if (JSON.stringify([canConfirmNtrip, ntripRequests, towerWorkflows]) !== previous) render();
}, 30000);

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

window.setInterval(() => {
  if (!document.hidden) void refresh();
}, 5 * 60_000);

refresh();
updateStickyFilterOffset();



// The read-only guide is available to every dashboard visitor.
$('#dashboard-info-open').addEventListener('click', () => $('#dashboard-info-dialog').showModal());
for (const id of ['dashboard-info-close', 'dashboard-info-done']) {
  $('#' + id).addEventListener('click', () => $('#dashboard-info-dialog').close());
}
$('#dashboard-info-dialog').addEventListener('close', () => $('#dashboard-info-open').focus());
$('#dashboard-info-dialog').addEventListener('click', event => {
  const dialog = event.currentTarget;
  const rect = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
});

// Slack links only open this panel. Ownership changes require explicit POST confirmation.
let surveyClaimBusy = false;
let linkedSurvey = null;
const linkedSurveyId = workflowQueryValue('surveyClaim') || workflowQueryValue('surveyComplete');
async function refreshLinkedSurvey() {
  if (!linkedSurveyId || surveyClaimBusy) return;
  let panel = document.getElementById('survey-linked-claim');
  if (!panel) {
    panel = document.createElement('section'); panel.id = 'survey-linked-claim'; panel.className = 'ntrip-linked-request survey-linked-claim';
    panel.setAttribute('aria-live','polite'); document.querySelector('.topbar').after(panel);
  }
  try {
    linkedSurvey = await request('/api/survey-claims?id=' + encodeURIComponent(linkedSurveyId));
    const item = linkedSurvey;
    const owner = item.claimedName || item.claimedSlackId || 'another volunteer';
    const claimButton = !item.completedAt && item.isResurveyor && (item.canClaim || (item.isMine && item.noticeState === 'retryable'));
    panel.innerHTML = `<h2>RTK survey · ${escapeHtml(item.towerId)}</h2><p>${escapeHtml(item.siteName)}</p><p>${item.claimedAt ? 'Survey volunteer: ' + escapeHtml(owner) + (item.isMine ? ' (you)' : '') : item.accessError ? 'Survey access could not be verified: ' + escapeHtml(item.accessError) : !item.isResurveyor ? 'Only current @rtk-resurveyors members can volunteer for this survey.' : 'Can you take this survey? Confirm below to volunteer.'}</p><p>${item.testOnly ? "THIS IS A TEST. No real tower, survey, or work order is involved." : "The MX shift lead still needs to create and assign the Zerp work order and share its link in the Slack thread."}</p>${item.isMine && ['sending','uncertain','retryable'].includes(item.noticeState) ? '<p>Your claim is reserved. Slack notification is ' + escapeHtml(item.noticeState) + '. Check the thread before proceeding.</p>' : ''}<div class="lowering-request-actions">${claimButton ? '<button type="button" class="lowering-request-button" id="survey-claim-confirm">' + (item.canClaim ? 'I’ll do this survey' : 'Retry Slack notification') + '</button>' : ''}<a class="slack-request-link" href="${escapeHtml(item.slackUrl)}" target="_blank" rel="noopener noreferrer">${slackLogo()}<span>View survey thread</span></a></div>`;
    if(item.completedAt) {
      panel.innerHTML='<h2>Survey completed / closed · '+escapeHtml(item.towerId)+'</h2><p>'+escapeHtml(item.siteName)+'</p><p>Closed by '+escapeHtml(item.completedName||'an RTK resurveyor')+'.</p><p>'+ (item.testOnly?'THIS IS A TEST. No real status change is required.':'Update RTK Status based on NTRIP: choose “Active” if NTRIP is enabled, or “Not active, survey completed” if NTRIP remains disabled. Survey closure does not change RTK status automatically.') +'</p><a class="slack-request-link" href="'+escapeHtml(item.slackUrl)+'" target="_blank" rel="noopener noreferrer">'+slackLogo()+'<span>View survey thread</span></a>';
      if(item.completionNoticeState!=='sent')panel.innerHTML+='<p>Survey closure is saved. Slack notification is '+escapeHtml(item.completionNoticeState||'unconfirmed')+'. Check the thread before retrying.</p>';
    }
    if(item.isResurveyor && (item.canComplete || (item.completedIsMine && item.completionNoticeState==='retryable')))panel.innerHTML+='<button type="button" class="lowering-request-button survey-complete-button" id="survey-complete-confirm">'+(item.completedAt?'Retry completion notice':'Survey completed / close')+'</button>';
  } catch(error) { linkedSurvey=null; panel.innerHTML='<h2>RTK survey</h2><p>'+escapeHtml(error.message)+'</p>'; }
}
document.addEventListener('click', async event => {
  if (!event.target.closest('#survey-claim-confirm') || !linkedSurvey || surveyClaimBusy) return;
  const item = linkedSurvey;
  const dialog=document.createElement('dialog');dialog.className='ntrip-confirm-dialog';dialog.setAttribute('aria-label','Take this RTK survey');
  dialog.innerHTML=`<form method="dialog"><h2>Take this RTK survey?</h2><p>${escapeHtml(item.towerId)}<br>${escapeHtml(item.siteName)}</p><p>${item.testOnly ? "THIS IS A TEST. Confirming mentions you only in the test thread. No real work order is needed." : "This records you as the volunteer and mentions you in the Slack thread. An MX shift lead must still create and assign your work order. When starting the survey, set RTK Status to Surveying in progress."}</p><div class="ntrip-dialog-actions"><button value="cancel" autofocus>Go back</button><button value="confirm">Confirm — I’ll do the survey</button></div></form>`;
  document.body.append(dialog);dialog.showModal();
  const yes=await new Promise(resolve=>dialog.addEventListener('close',()=>{const confirmed=dialog.returnValue==='confirm';dialog.remove();resolve(confirmed)},{once:true}));
  if(!yes)return;
  surveyClaimBusy=true;const button=document.getElementById('survey-claim-confirm');if(button){button.disabled=true;button.textContent='Saving…';}
  try {const result=await request('/api/survey-claims',{method:'POST',body:JSON.stringify({id:item.id,confirm:true})});showToast(result.warning || 'You volunteered for this survey. MX shift leads can assign the work order.',Boolean(result.warning));}
  catch(error){showToast(error.message,true);}
  finally{surveyClaimBusy=false;await refreshLinkedSurvey();await refreshNtripRequests();render();}
});
void refreshLinkedSurvey();
setInterval(()=>{if(!document.hidden)void refreshLinkedSurvey();},30000);


// A Slack completion URL is read-only until this explicit signed-in confirmation.
document.addEventListener('click',async event=>{
  if(!event.target.closest('#survey-complete-confirm') || !linkedSurvey || surveyClaimBusy || !linkedSurvey.isResurveyor)return;
  const item=linkedSurvey;const dialog=document.createElement('dialog');dialog.className='ntrip-confirm-dialog';dialog.setAttribute('aria-label','Complete this RTK survey');
  dialog.innerHTML='<form method="dialog"><h2>Complete and close this survey?</h2><p>'+escapeHtml(item.towerId)+'<br>'+escapeHtml(item.siteName)+'</p><p>'+(item.testOnly?'THIS IS A TEST. No real survey or status change is required.':'Confirm only if the RTK survey is complete. The bot will mention you in the original Slack thread. Afterward, choose RTK Status “Active” if NTRIP is enabled, or “Not active, survey completed” if NTRIP remains disabled.')+'</p><div class="ntrip-dialog-actions"><button value="cancel" autofocus>Go back</button><button value="confirm">Confirm — survey completed</button></div></form>';
  document.body.append(dialog);dialog.showModal();const yes=await new Promise(resolve=>dialog.addEventListener('close',()=>{const accepted=dialog.returnValue==='confirm';dialog.remove();resolve(accepted)},{once:true}));if(!yes)return;
  surveyClaimBusy=true;
  try{const result=await request('/api/survey-claims',{method:'POST',body:JSON.stringify({id:item.id,confirm:true,action:'complete'})});showToast(result.warning||'Survey closed. Update RTK Status based on NTRIP.',Boolean(result.warning));}
  catch(error){showToast(error.message,true);}
  finally{surveyClaimBusy=false;await refreshLinkedSurvey();await refreshNtripRequests();render();}
});
