(() => {
  const frame = document.querySelector('.reel-frame');
  if (!frame) return;
  const buttons = document.querySelectorAll('.reel-tabs button');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const {key,poster,kind} = button.dataset;
      frame.href = key + '.html';
      frame.querySelector('img').src = poster;
      frame.querySelector('span').textContent = button.textContent + ' · ' + kind + ' ↗';
      for (const item of buttons) item.setAttribute('aria-pressed', String(button === item));
    });
  }
})();
