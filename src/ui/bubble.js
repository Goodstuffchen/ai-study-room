const bubble = document.getElementById('bubble');
study.onState(({ text, ms }) => {
  bubble.textContent = text;
  const r = bubble.getBoundingClientRect();
  study.send('bubble-size', r.width, r.height);
  window.linger(document.documentElement, ms, () => study.send('close'));
});
window.addEventListener('click', () => study.send('open'));
