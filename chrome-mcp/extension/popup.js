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
