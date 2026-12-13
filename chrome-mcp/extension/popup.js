const dot = document.getElementById('dot');
const label = document.getElementById('label');
const btn = document.getElementById('reconnect');

function render(status) {
  const on = status === 'connected';
  dot.classList.toggle('on', on);
  label.textContent = on ? 'Connected (127.0.0.1:9229)' : 'Disconnected (waiting for agent)';
}

chrome.runtime.sendMessage({ type: 'status' }, (res) => {
  render(res?.status || 'disconnected');
});

btn.addEventListener('click', () => {
  label.textContent = 'Reconnecting...';
  chrome.runtime.sendMessage({ type: 'reconnect' }, (res) => {
    render(res?.status || 'disconnected');
  });
});
