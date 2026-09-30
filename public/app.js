const $ = (selector, root = document) => root.querySelector(selector);
const sitesBody = $('#sites-body');
const STATUS_CHOICES = ['Choose', 'Active', 'In progress', 'Down'];
const COLUMNS = [{ id: 'site', label: 'Site ID' }, { id: 'tower', label: 'Tower ID' }, { id: 'dock', label: 'Dock ID' }, { id: 'zip', label: 'ZIP ID' }, { id: 'unit', label: 'RTK Unit' }, { id: 'switch', label: 'Network Switch' }, { id: 'status', label: 'RTK Status' }, { id: 'raised', label: 'Tower Position' }, { id: 'lock', label: 'Lock Code' }];
let sites = [];
let currentFilter = 'all';
let columnState = (() => {
  try { return { hidden: [], pinned: {}, ...JSON.parse(localStorage.getItem('rtk-column-state') || '{}') }; }
  catch { return { hidden: [], pinned: {} }; }
})();
columnState.hidden = columnState.hidden.filter(id => id !== 'raised');
let lastColumnMenuTrigger = null;
const shownLocks = new Set();
const pendingUnits = new Set();

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function displayStatus(status) {
  return status === 'In progress' ? 'In Progress' : status;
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
  const active = sites.reduce((count, site) => count + site.units.filter(unit => unit.status === 'Active').length, 0);
  const inProgressUnits = sites.reduce((count, site) => count + site.units.filter(unit => unit.status === 'In progress').length, 0);
  const zipIssues = sites.filter(site => site.units.some(unit => unit.type === 'ZIPRTK' && ['Down', 'In progress'].includes(unit.status)));
  const siteCount = new Set(sites.map(site => site.siteName || site.siteId || site.id)).size;
  $('#total-sites').textContent = siteCount;
  $('#active-units').textContent = active;
  $('#in-progress-count').textContent = inProgressUnits;
  $('#zip-alerts').textContent = zipIssues.length;
  $('#site-pill').textContent = `${siteCount} ${siteCount === 1 ? 'site' : 'sites'}`;
  const filters = {
    site: $('#filter-site').value.trim().toLowerCase(),
    tower: $('#filter-tower').value.trim().toLowerCase(),
    dock: $('#filter-dock').value.trim().toLowerCase(),
    zip: $('#filter-zip').value.trim().toLowerCase(),
    unit: $('#filter-unit').value.trim().toLowerCase(),
  };
  const visibleSites = sites.filter(site => {
    if (filters.site && ![site.siteId, site.siteName, site.id].some(value => String(value || '').toLowerCase().includes(filters.site))) return false;
    if (filters.tower && ![site.towerName, site.towerId, ...(site.towerIds || [])].some(value => String(value || '').toLowerCase().includes(filters.tower))) return false;
    if (filters.dock && ![site.dock, ...(site.dockIds || [])].some(value => String(value || '').toLowerCase().includes(filters.dock))) return false;
    if (filters.zip && !site.zips.some(value => String(value).toLowerCase().includes(filters.zip))) return false;
    return true;
  });

  const rows = visibleSites.filter(site => {
    const matchingUnit = site.units.some(unit => !filters.unit || [unit.label, unit.id].some(value => String(value || '').toLowerCase().includes(filters.unit)));
    const matchingStatus = currentFilter === 'all' || site.units.some(unit => unit.status === currentFilter);
    return matchingUnit && matchingStatus;
  });

  renderActiveFilters(filters);

  const statusControlForTower = site => {
      const unit = site.units[0];
      const status = site.units[0].status || 'Choose';
      const menuId = `status-menu-${site.id}-tower`;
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
    const choices = ['Choose', 'Raised', 'Lowered'];
    const position = site.towerPosition || 'Choose';
    const menuId = `position-menu-${site.id}`;
    const selectedOptionId = `${menuId}-option-${choices.indexOf(position)}`;
    const options = choices.map((choice, index) => `
      <div id="${menuId}-option-${index}" class="status-option" role="option" aria-selected="${choice === position}" data-status="${choice}">
        <span class="status-dot dot-${statusTone(choice)}" aria-hidden="true"></span>
        <span>${choice}</span>
      </div>`).join('');
    return `<div class="status-dropdown">
      <button type="button" class="status-trigger" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${menuId}" aria-activedescendant="${selectedOptionId}" aria-label="Tower position for ${escapeHtml(site.towerId || site.siteId)}" aria-valuetext="${position}" data-site-id="${escapeHtml(site.id)}" data-position-control="true">
        <span class="status-dot dot-${statusTone(position)}" aria-hidden="true"></span>
        <span class="status-trigger-label">${position}</span>
        <svg class="status-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg>
      </button>
      <div id="${menuId}" class="status-menu" role="listbox" aria-label="Tower position choices for ${escapeHtml(site.towerId || site.siteId)}" hidden>${options}</div>
    </div>`;
  };

  sitesBody.innerHTML = rows.map(site => {
    const lockIsShown = shownLocks.has(site.id);
    const lockCode = site.lockCode || '-';
    const statusControls = site.units.length ? statusControlForTower(site) : '<span class="muted-text">No unit listed</span>';
    const lockControl = site.lockCode
      ? `<button type="button" class="lock-code-toggle" data-lock-id="${escapeHtml(site.id)}" aria-label="${lockIsShown ? 'Hide' : 'Show'} lock code for ${escapeHtml(site.siteId)}">${lockIsShown ? escapeHtml(lockCode) : '***'}</button>`
      : '<span class="muted-text">Not recorded</span>';
    const towerIds = site.towerIds?.length ? site.towerIds : site.towerId ? [site.towerId] : [];
    const dockIds = site.dockIds?.length ? site.dockIds : site.dock ? [site.dock] : [];
    const dockZipGroups = Object.entries(site.dockZipIds || {});
    const zipDisplay = dockZipGroups.length
      ? dockZipGroups.map(([dockId, zipIds]) => `<div class="dock-zip-group"><span class="dock-zip-label">${escapeHtml(dockId)}</span><div class="zip-list">${zipIds.length ? zipIds.map(zip => `<span class="zip-chip">${escapeHtml(zip)}</span>`).join('') : '<span class="muted-text">-</span>'}</div></div>`).join('')
      : site.zips.map(zip => `<span class="zip-chip">${escapeHtml(zip)}</span>`).join('');
    const unitDisplay = site.units.map(unit => `<div class="tower-unit"><span class="unit-count">${escapeHtml(unit.label)}</span><small class="unit-summary">${escapeHtml(unit.type)}</small></div>`).join('') || '-';
    const networkSwitches = site.units.map(unit => unit.networkSwitch ? `<div>${escapeHtml(unit.networkSwitch)}</div>` : '').join('') || '<span class="muted-text">Not recorded</span>';
    const alert = site.units.some(unit => unit.type === 'ZIPRTK' && ['Down', 'In progress'].includes(unit.status));
    return `<tr>
      <td data-column="site"><strong class="table-primary">${escapeHtml(site.siteId)}</strong></td>
      <td data-column="tower">${site.towerName ? `<span class="tower-cell">${escapeHtml(site.towerName)}</span>` : ''}${towerIds.map(id => `<span class="tower-id">${escapeHtml(id)}</span>`).join('')}</td>
      <td data-column="dock">${dockIds.map(id => `<span class="dock-id">${escapeHtml(id)}</span>`).join('') || '<span class="muted-text">-</span>'}</td>
      <td data-column="zip"><div class="zip-list">${zipDisplay}</div></td>
      <td data-column="unit">${unitDisplay}</td>
      <td data-column="switch">${networkSwitches}</td>
      <td data-column="status"><div class="unit-status-list">${statusControls}</div>${alert ? '<span class="zip-flag">ZIPRTK alert</span>' : ''}</td>
      <td data-column="raised">${positionControlForTower(site)}</td>
      <td data-column="lock">${lockControl}</td>
    </tr>`;
  }).join('');
  const noResults = rows.length === 0;
  $('#empty-state').hidden = !noResults;
  $('table').hidden = noResults;
  applyColumnState();
  $('#empty-title').textContent = sites.length ? 'No matching results' : 'No site records loaded';
  $('#empty-copy').textContent = sites.length
    ? 'No sites or units match these filters. Try editing a filter or clear all to see every result.'
    : 'Site and tower records will appear here when the site data source is connected. No sites can be created from this dashboard.';
}

function renderActiveFilters(filters) {
  const labels = { site: 'Site ID', tower: 'Tower ID', dock: 'Dock ID', zip: 'ZIP ID', unit: 'RTK Unit' };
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
  try {
    sites = await request('/api/sites');
    render();
  } catch (error) {
    showToast(error.message, true);
  } finally {
    $('#refresh-button').classList.remove('spinning');
  }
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
    await request(`/api/sites/${encodeURIComponent(site.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ units: site.units.map(item => ({ id: item.id, status: item.status })) }),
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

async function saveTowerPosition(siteId, towerPosition) {
  const site = sites.find(item => item.id === siteId);
  if (!site || site.towerPosition === towerPosition) return;
  const previous = site.towerPosition || '';
  site.towerPosition = towerPosition;
  render();
  try {
    await request(`/api/sites/${encodeURIComponent(site.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ towerPosition }),
    });
    showToast('Tower position updated.');
  } catch (error) {
    site.towerPosition = previous;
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
['#filter-site', '#filter-tower', '#filter-dock', '#filter-zip', '#filter-unit'].forEach(selector => $(selector).addEventListener('input', render));

$('#clear-filters').addEventListener('click', () => {
  ['#filter-site', '#filter-tower', '#filter-dock', '#filter-zip', '#filter-unit'].forEach(selector => { $(selector).value = ''; });
  setCurrentFilter('all');
  render();
  $('#filter-site').focus();
});

$('#active-filters').addEventListener('click', event => {
  const chip = event.target.closest('[data-clear-filter]');
  if (!chip) return;
  const key = chip.dataset.clearFilter;
  const selectors = { site: '#filter-site', tower: '#filter-tower', dock: '#filter-dock', zip: '#filter-zip', unit: '#filter-unit' };
  if (selectors[key]) $(selectors[key]).value = '';
  else if (key === 'status') setCurrentFilter('all');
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

function chooseOption(trigger, option) {
  closeStatusMenus();
  if (trigger.id === 'status-filter-trigger') {
    setCurrentFilter(option.dataset.filterValue);
    render();
    trigger.focus();
  } else if (trigger.dataset.positionControl === 'true') {
    saveTowerPosition(trigger.dataset.siteId, option.dataset.status);
  } else {
    saveStatus(trigger.dataset.siteId, trigger.dataset.unitId, option.dataset.status);
  }
}

document.addEventListener('mousedown', event => {
  if (event.target.closest('.status-option')) event.preventDefault();
});

sitesBody.addEventListener('click', event => {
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


