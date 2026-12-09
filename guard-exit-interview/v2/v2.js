// New look for the tracker. Data and save logic stay in ../app.js; this only replaces screens.
const v2$ = id => document.getElementById(id);

// One layout for every screen size: list screen slides to the interview screen.
isMobile = () => true;
setMobilePanel = panel => {
  mobilePanelState = panel;
  v2$('panel-container').classList.toggle('v2-open', panel !== 'records');
  updateMobileBreadcrumb();
};

// ─── Interview list ───
const V2_SECTION_KEYS = [
  ['fullName', 'detachment', 'typeOfExit'], ['ip_'], ['er_'], ['os_'], ['sv_', 'safeToSpeak'], ['cp_'],
  ['mainExitFactor', 'secondaryFactor', 'breakingPoint', 'wouldRecommend', 'bpc_'], ['sf_', 'otherSuggestions'], ['ti_'],
];
function v2Done(r) {
  const filled = Object.keys(r).filter(k => r[k] !== null && r[k] !== '' && r[k] !== false);
  return V2_SECTION_KEYS.map(keys => filled.some(k => keys.some(p => p.endsWith('_') ? k.startsWith(p) : k === p)));
}
const v2Name = (r, i) => (r.fullName && r.fullName.trim()) || `Record #${String(i + 1).padStart(4, '0')}`;

renderRecordList = () => {
  const list = v2$('record-list');
  const q = v2$('v2-find').value.trim().toLowerCase();
  const rows = records.map((r, i) => ({ r, i }))
    .filter(({ r, i }) => !q || `${v2Name(r, i)} ${r.detachment || ''}`.toLowerCase().includes(q))
    .reverse();
  list.innerHTML = rows.map(({ r, i }) => {
    const n = v2Done(r).filter(Boolean).length, all = SECTIONS.length;
    return `<div class="v2-card" style="--i:${Math.min(rows.findIndex(x => x.i === i), 8)}">
      <button class="v2-open-record" data-idx="${i}">
        <span class="v2-who"><b>${escHtml(v2Name(r, i))}</b><small>${escHtml(r.detachment || 'No detachment yet')}</small></span>
        <span class="v2-progress"><span><i style="width:${n / all * 100}%"></i></span><small>${n === all ? 'Complete' : `${n} of ${all} parts`}</small></span>
      </button>
      ${records.length > 1 ? `<button class="btn-delete-record" data-idx="${i}" title="Delete" aria-label="Delete ${escHtml(v2Name(r, i))}"><span class="material-icons">delete_outline</span></button>` : ''}
    </div>`;
  }).join('') || `<p class="v2-none">No one matches “${escHtml(q)}”.</p>`;
  list.querySelectorAll('.v2-open-record').forEach(b => b.onclick = () => v2Open(+b.dataset.idx));
  list.querySelectorAll('.btn-delete-record').forEach(b => b.onclick = () => confirmDelete(+b.dataset.idx));
};
function v2Open(i) {
  activeRecordIdx = i;
  activeSectionId = 'guard-info';
  renderAll();
  setMobilePanel('form');
}
const v2AddRecord = addRecord;
addRecord = () => { if (!isEditor) return; v2$('v2-find').value = ''; v2AddRecord(); setMobilePanel('form'); };

// ─── Interview screen ───
const v2Section = renderFormSection;
renderFormSection = () => {
  v2Section();
  const r = records[activeRecordIdx];
  if (!r) return;
  v2$('v2-name').textContent = v2Name(r, activeRecordIdx);
  const done = v2Done(r);
  document.querySelectorAll('.section-nav-item').forEach((el, i) => el.classList.toggle('v2-done', done[i]));
  const chip = document.querySelector('.section-nav-item.active'), strip = v2$('col-sections');
  if (chip) strip.scrollTo({ left: chip.offsetLeft - 16, behavior: 'smooth' });
  const at = SECTIONS.findIndex(s => s.id === activeSectionId), next = SECTIONS[at + 1];
  const btn = document.createElement('button');
  btn.className = 'v2-primary v2-next';
  btn.textContent = next ? `Next: ${next.label}` : 'Done, back to list';
  btn.onclick = () => {
    if (!next) { renderRecordList(); return setMobilePanel('records'); }
    activeSectionId = next.id;
    renderFormSection();
    v2$('col-form').scrollTop = 0;
  };
  v2$('form-content').appendChild(btn);
  // Replay the rise only when the section changes, not on every re-render.
  const tag = `${activeRecordIdx}:${activeSectionId}`, box = v2$('form-content');
  if (box.dataset.tag !== tag) {
    box.dataset.tag = tag;
    box.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
};

// ─── Views ───
const v2Switch = switchView;
switchView = view => {
  if (view === 'form' && currentView === 'form') setMobilePanel('records');
  v2Switch(view);
  v2$('det-view').classList.toggle('hidden', view !== 'det');
  v2$('btn-settings').classList.toggle('active-tab', view === 'det');
  v2$('mobile-nav-settings').classList.toggle('active-mobile-nav', view === 'det');
  if (view === 'form') renderRecordList();
  if (view === 'det') v2Detachments();
  const el = v2$(view === 'form' ? 'form-view' : `${view}-view`);
  el.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
};
openSettingsModal = () => switchView('det');

// ─── Detachments page ───
const v2Exists = name => detachments.some(d => d.toLowerCase() === name.toLowerCase());
function v2Detachments() {
  renderDetachmentManager();
  const name = v2$('detachment-search-input').value.trim();
  v2$('v2-det-add').disabled = !name || v2Exists(name);
}
const v2Manager = renderDetachmentManager;
renderDetachmentManager = () => {
  v2Manager();
  v2$('v2-det-count').textContent = `${detachments.length} in ${COMPANIES[currentCompany].name}`;
};
function v2Add(name) {
  return addDetachment(name)
    .then(() => { showToast(`Added "${name}" to ${COMPANIES[currentCompany].name}`, 'success'); return true; })
    .catch(err => { showToast(typeof err === 'string' ? err : 'Failed to add', 'error'); return false; });
}
v2$('detachment-search-input').addEventListener('input', v2Detachments);
v2$('v2-det-form').addEventListener('submit', e => {
  e.preventDefault();
  const inp = v2$('detachment-search-input'), name = inp.value.trim();
  if (name && !v2Exists(name)) v2Add(name).then(ok => { if (ok) v2Detachments(); });
});

// ─── Detachment picker inside an interview (search, pick, or add on the spot) ───
makeDetachmentField = (label, fieldKey, value) => {
  const div = document.createElement('div');
  div.className = 'field-group';
  div.innerHTML = `<label class="field-label">${escHtml(label)}</label>
    <button type="button" class="field-input v2-pick" data-pick-key="${escHtml(fieldKey)}">
      <span>${escHtml(value || 'Choose detachment')}</span><span class="material-icons">expand_more</span></button>`;
  return div;
};
wireDetachmentInputs = (container, r) => {
  container.querySelectorAll('.v2-pick').forEach(b => b.onclick = () => v2Picker(r, b.dataset.pickKey));
};
function v2Picker(r, field) {
  if (!isEditor) return;
  const d = document.createElement('dialog');
  d.id = 'v2-picker';
  d.innerHTML = `<div class="v2-title"><h2>Detachment</h2><button type="button" data-close aria-label="Close"><span class="material-icons">close</span></button></div>
    <input class="v2-input" type="search" placeholder="Type a name" aria-label="Find or add a detachment" autocomplete="off" />
    <div class="v2-options"></div>`;
  document.body.appendChild(d);
  const inp = d.querySelector('input'), box = d.querySelector('.v2-options');
  const choose = name => { r[field] = name; saveToLocalStorage(); renderAll(); d.close(); };
  const draw = () => {
    const q = inp.value.trim();
    const found = detachments.filter(x => x.toLowerCase().includes(q.toLowerCase()));
    box.innerHTML = (q && !v2Exists(q) ? `<button type="button" class="v2-primary" data-add><span class="material-icons">add</span>Add “${escHtml(q)}”</button>` : '')
      + found.map(x => `<button type="button" data-name="${escHtml(x)}" class="${x === r[field] ? 'on' : ''}">${escHtml(x)}</button>`).join('');
  };
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.name) return choose(b.dataset.name);
    const name = inp.value.trim();
    v2Add(name).then(ok => { if (ok) choose(name); });
  };
  inp.oninput = draw;
  d.querySelector('[data-close]').onclick = () => d.close();
  d.onclick = e => { if (e.target === d) d.close(); };
  d.onclose = () => d.remove();
  draw();
  d.showModal();
  inp.focus();
}

v2$('v2-find').addEventListener('input', renderRecordList);
v2$('v2-back').addEventListener('click', () => { renderRecordList(); setMobilePanel('records'); });
// Switching company returns to its list.
const v2Company = switchCompany;
switchCompany = id => {
  if (currentCompany === id) return;
  v2Company(id);
  setTimeout(() => {
    v2$('v2-find').value = v2$('detachment-search-input').value = '';
    setMobilePanel('records');
    if (currentView === 'det') v2Detachments();
  }, 450);
};
