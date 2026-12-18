const dot = document.getElementById('dot');
const label = document.getElementById('label');
const btn = document.getElementById('reconnect');

function render(status) {
  const on = status === 'connected';
  dot.classList.remove('busy');
  dot.classList.toggle('on', on);
  label.textContent = on ? 'Connected' : 'Waiting for agent';
  btn.classList.toggle('primary', !on);
  btn.textContent = on ? 'Reconnect' : 'Connect Bridge';
}

chrome.runtime.sendMessage({ type: 'status' }, (res) => {
  render(res?.status || 'disconnected');
});

btn.addEventListener('click', () => {
  dot.classList.remove('on');
  dot.classList.add('busy');
  label.textContent = 'Reconnecting...';
  chrome.runtime.sendMessage({ type: 'reconnect' }, (res) => {
    render(res?.status || 'disconnected');
  });
});

const visualButton = document.getElementById('visual-control');
const visualStatus = document.getElementById('visual-status');
async function refreshVisual() {
  const enabled = await chrome.permissions.contains({ permissions: ['debugger'] });
  visualButton.hidden = enabled;
  visualStatus.hidden = !enabled;
  visualStatus.textContent = enabled ? 'Background visual control enabled' : '';
}
visualButton.addEventListener('click', async () => {
  try {
    await chrome.permissions.request({ permissions: ['debugger'] });
    await refreshVisual();
  } catch (err) {
    visualStatus.hidden = false;
    visualStatus.textContent = err.message;
  }
});
refreshVisual();
