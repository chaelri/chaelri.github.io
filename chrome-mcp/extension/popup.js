const dot = document.getElementById('dot');
const label = document.getElementById('label');
const sub = document.getElementById('sub');
const portEl = document.getElementById('port');
const btn = document.getElementById('reconnect');

function render(res) {
  const status = typeof res === 'string' ? res : res?.status;
  const on = status === 'connected';
  dot.classList.remove('busy');
  dot.classList.toggle('on', on);
  const dbg = res?.debugTabs ? ` · ${res.debugTabs} active` : '';
  label.textContent = on ? `Connected${dbg}` : 'Waiting for agent';
  if (sub && res?.version) sub.textContent = `Local browser bridge · v${res.version}`;
  if (portEl && res?.port) portEl.textContent = `:${res.port}`;
  btn.classList.toggle('primary', !on);
  btn.textContent = on ? 'Reconnect' : 'Connect Bridge';
}

chrome.runtime.sendMessage({ type: 'status' }, (res) => {
  render(res || { status: 'disconnected' });
});

btn.addEventListener('click', () => {
  dot.classList.remove('on');
  dot.classList.add('busy');
  label.textContent = 'Reconnecting...';
  chrome.runtime.sendMessage({ type: 'reconnect' }, (res) => {
    render(res || { status: 'disconnected' });
  });
});
