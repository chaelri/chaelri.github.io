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

let v2Collapsed = false; // desktop: tapping the open guard again closes it
let v2Rise = true; // cards rise in once per screen, never on a click or keystroke
const v2Desk = () => innerWidth >= 1024;
renderRecordList = () => {
  const list = v2$('record-list'), home = v2$('v2-interview'), secs = v2$('col-sections');
  const q = v2$('v2-find').value.trim().toLowerCase();
  const rows = records.map((r, i) => ({ r, i }))
    .filter(({ r, i }) => !q || `${v2Name(r, i)} ${r.detachment || ''}`.toLowerCase().includes(q));
  const sort = v2$('v2-sort').value, byName = (a, b) => v2Name(a.r, a.i).localeCompare(v2Name(b.r, b.i), undefined, { sensitivity: 'base' });
  rows.sort(sort === 'az' ? byName : sort === 'za' ? (a, b) => byName(b, a) : sort === 'old' ? (a, b) => a.i - b.i : (a, b) => b.i - a.i);
  const shape = rows.map(x => x.i).join(',') + `|${records.length > 1}|${q}`;
  const parts = r => { const n = v2Done(r).filter(Boolean).length; return [n, n === SECTIONS.length ? 'Complete' : `${n} of ${SECTIONS.length} parts`]; };
  if (list.dataset.shape !== shape) {
    // The set of guards changed: rebuild. Park the sections strip first so it survives.
    if (secs.parentElement !== home) home.appendChild(secs);
    list.innerHTML = rows.map(({ r, i }, k) => {
      const [n, label] = parts(r);
      return `<div class="v2-card" data-idx="${i}" style="--i:${Math.min(k, 8)}">
        <button class="v2-open-record" data-idx="${i}" title="${escHtml(r.detachment || '')}">
          <span class="v2-who"><b>${escHtml(v2Name(r, i))}</b><small>${escHtml(r.detachment || 'No detachment yet')}</small></span>
          <span class="v2-progress"><span><i style="width:${n / SECTIONS.length * 100}%"></i></span><small>${label}</small><em class="v2-count${n === SECTIONS.length ? ' full' : ''}">${n}/${SECTIONS.length}</em></span>
        </button>
        ${records.length > 1 ? `<button class="btn-delete-record" data-idx="${i}" title="Delete" aria-label="Delete ${escHtml(v2Name(r, i))}"><span class="material-icons">delete_outline</span></button>` : ''}
      </div>`;
    }).join('') || `<p class="v2-none">No one matches “${escHtml(q)}”.</p>`;
    list.dataset.shape = shape;
    list.querySelectorAll('.v2-open-record').forEach(b => b.onclick = () => v2Open(+b.dataset.idx));
    list.querySelectorAll('.btn-delete-record').forEach(b => b.onclick = () => confirmDelete(+b.dataset.idx));
    if (v2Rise) {
      v2Rise = false;
      list.classList.add('rise');
      setTimeout(() => list.classList.remove('rise'), 900);
    }
  } else {
    // Same guards: just patch the text, so nothing flashes while typing or clicking.
    rows.forEach(({ r, i }) => {
      const card = list.querySelector(`.v2-card[data-idx="${i}"]`), [n, label] = parts(r);
      card.querySelector('.v2-who b').textContent = v2Name(r, i);
      card.querySelector('.v2-who small').textContent = r.detachment || 'No detachment yet';
      card.querySelector('.v2-progress i').style.width = `${n / SECTIONS.length * 100}%`;
      card.querySelector('.v2-progress small').textContent = label;
      const em = card.querySelector('.v2-count');
      em.textContent = `${n}/${SECTIONS.length}`;
      em.classList.toggle('full', n === SECTIONS.length);
    });
  }
  const open = (v2Desk() || v2$('panel-container').classList.contains('v2-open')) && !v2Collapsed;
  list.querySelectorAll('.v2-card').forEach(c => c.classList.toggle('active', open && +c.dataset.idx === activeRecordIdx));
  // Desktop: the open guard shows its sections right inside its card. Phone: strip above the form.
  const card = list.querySelector('.v2-card.active');
  const spot = v2Desk() && card ? card : home;
  if (secs.parentElement !== spot) spot.appendChild(secs);
};
function v2Open(i) {
  if (v2Desk() && !v2Collapsed && i === activeRecordIdx) {
    v2Collapsed = true;
    v2$('form-content').dataset.tag = '';
    renderRecordList();
    renderFormSection();
    return;
  }
  v2Collapsed = false;
  activeRecordIdx = i;
  activeSectionId = 'guard-info';
  renderAll();
  setMobilePanel('form');
  v2$('col-form').scrollTop = 0;
  requestAnimationFrame(() => document.querySelector('.v2-card.active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
}
const v2AddRecord = addRecord;
addRecord = () => { if (!isEditor) return; v2Collapsed = false; v2$('v2-find').value = ''; v2AddRecord(); setMobilePanel('form'); };

// ─── Interview screen ───
const v2Section = renderFormSection;
renderFormSection = () => {
  if (v2Collapsed && v2Desk()) {
    v2$('form-content').innerHTML = '<div class="v2-empty"><span class="material-icons">touch_app</span><p>Pick a guard on the left</p></div>';
    return;
  }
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
  // Rise only when a different guard opens; switching sections inside one stays still.
  const tag = `${activeRecordIdx}`, box = v2$('form-content');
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
  if (view === 'form') { v2Rise = true; v2$('record-list').dataset.shape = ''; renderRecordList(); }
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

v2$('v2-sort').value = localStorage.getItem('gei_sort') || 'az';
v2$('v2-sort').addEventListener('change', () => { localStorage.setItem('gei_sort', v2$('v2-sort').value); renderRecordList(); });
v2$('v2-find').addEventListener('input', renderRecordList);
v2$('v2-back').addEventListener('click', () => { renderRecordList(); setMobilePanel('records'); });
// Switching company returns to its list.
const v2Company = switchCompany;
switchCompany = id => {
  if (currentCompany === id) return;
  v2Company(id);
  setTimeout(() => {
    v2$('v2-find').value = v2$('detachment-search-input').value = '';
    v2Rise = true;
    v2$('record-list').dataset.shape = '';
    renderRecordList();
    setMobilePanel('records');
    if (currentView === 'det') v2Detachments();
  }, 450);
};

addEventListener('resize', renderRecordList);


// ─── Summary: big number + list ───
renderSummaryCharts = function () {
  const container = v2$('summary-content');
  let div = v2$('summary-charts');
  if (!div) { div = document.createElement('div'); div.id = 'summary-charts'; container.appendChild(div); }
  const done = getFilteredCompleted();
  const badge = v2$('summary-count-badge');
  if (badge) badge.innerHTML = `<strong>${done.length}</strong> record${done.length !== 1 ? 's' : ''}`;
  updateResetButtonState();

  // trend = the 6 months ending at the latest exit date (or this month if there are none)
  const dts = done.map(r => new Date(String(r.dateOfExit))).filter(x => !isNaN(x));
  const last = dts.length ? new Date(Math.max(...dts)) : new Date();
  const months = Array.from({ length: 6 }, (_, k) => {
    const d = new Date(last.getUTCFullYear(), last.getUTCMonth() - 5 + k, 1);
    const y = d.getFullYear(), m = d.getMonth() + 1;
    const n = dts.filter(x => x.getUTCFullYear() === y && x.getUTCMonth() + 1 === m).length;
    return { n, name: d.toLocaleString('default', { month: 'short' }) + (m === 1 || k === 0 ? ' ' + String(y).slice(2) : '') };
  });
  const maxM = Math.max(...months.map(m => m.n), 1);
  const busiest = months.reduce((a, b) => (b.n > a.n ? b : a), months[0]);

  // main reason = Main Factor if filled in, else the exit-reason category most guards ticked
  const factors = done.map(r => r.mainExitFactor).filter(Boolean);
  let top = factors.length ? mode(factors) : '', topN = top ? factors.filter(f => f === top).length : 0, topSub = 'Most cited main exit factor';
  if (!top) {
    const cats = EXIT_REASON_CATEGORIES.map(c => ({ label: c.label, n: done.filter(r => c.items.some(l => r[`er_${key(l)}`] === true)).length }));
    const best = cats.reduce((a, b) => (b.n > a.n ? b : a), { n: 0 });
    if (best.n) { top = best.label; topN = best.n; topSub = 'Most ticked exit reason'; }
  }
  const rec = done.filter(r => r.wouldRecommend);
  const recYes = rec.filter(r => r.wouldRecommend === 'Yes').length;
  const trust = done.flatMap(r => TRUST_FIELDS.map(f => r[`ti_${key(f)}`]).filter(v => v != null));
  const avgTrust = trust.length ? (trust.reduce((a, b) => a + b, 0) / trust.length).toFixed(1) : '';
  const safe = done.filter(r => r.safeToSpeak);
  const sc = { Yes: 0, Somewhat: 0, No: 0 };
  safe.forEach(r => { if (sc[r.safeToSpeak] !== undefined) sc[r.safeToSpeak]++; });

  const item = (t, s, tag, cls) => `<div class="v2s-li"><div><b>${t}</b><br><span>${s}</span></div><span class="v2s-tag ${cls}">${tag}</span></div>`;
  div.innerHTML = `<div class="v2s">
    <div class="v2s-hero"><div><span class="v2s-lbl">Completed exits</span><div class="v2s-num">${done.length}</div><p>${escHtml(summaryPeriod.detachment || 'All detachments')}</p></div>
      <div class="v2s-bars">${months.map(m => `<div><b>${m.n || ''}</b><i style="height:${Math.round(m.n / maxM * 64)}px" class="${m.n && m === busiest ? 'top' : ''}"></i><span>${m.name}</span></div>`).join('')}</div></div>
    <div class="v2s-card">
      ${item('Main reason', top ? `${topSub}, ${topN} of ${done.length}` : 'No exit reason recorded yet', top ? escHtml(top) : 'No data', 'up')}
      ${item('Busiest month', dts.length ? `Exits, ${months[0].name} to ${months[5].name}` : 'No exit dates recorded', busiest.n ? `${busiest.name}, ${busiest.n}` : 'No data', 'in')}
      ${item('Would recommend', rec.length ? `${recYes} of ${rec.length} guards` : 'Not answered yet', rec.length ? Math.round(recYes / rec.length * 100) + '%' : 'No data', 'ok')}
      ${item('Average trust', 'Across all trust fields', avgTrust ? avgTrust + ' / 5' : 'No data', 'in')}
      ${item('Safe to speak up', safe.length ? `Yes ${sc.Yes} · Somewhat ${sc.Somewhat} · No ${sc.No}` : 'Not answered yet', safe.length ? Math.round(sc.Yes / safe.length * 100) + '% yes' : 'No data', 'ok')}
    </div></div>`;
};
