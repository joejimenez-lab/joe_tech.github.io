(() => {
  const gallery = document.getElementById('gallery');
  if (!gallery || typeof gallery.showModal !== 'function') return;
  const photos = [...document.getElementById('photo-data').content.querySelectorAll('a')];
  const img = document.getElementById('gallery-image');
  const caption = document.getElementById('gallery-caption');
  const close = gallery.querySelector('[data-close]');
  let index = 0;
  let opener;
  function show(n) {
    index = (n + photos.length) % photos.length;
    const item = photos[index];
    img.src = item.href;
    img.alt = item.dataset.alt;
    caption.textContent = (index + 1) + ' of ' + photos.length + ' · ' + item.textContent;
  }
  document.querySelectorAll('[data-open-gallery]').forEach(link => {
    link.addEventListener('click', e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      opener = link;
      show(0);
      gallery.showModal();
      document.body.classList.add('gallery-open');
      close.focus();
    });
  });
  gallery.querySelector('[data-prev]').addEventListener('click', () => show(index - 1));
  gallery.querySelector('[data-next]').addEventListener('click', () => show(index + 1));
  close.addEventListener('click', () => gallery.close());
  gallery.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); show(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  gallery.addEventListener('click', e => {
    if (e.target !== gallery) return;
    const r = gallery.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) gallery.close();
  });
  gallery.addEventListener('close', () => {
    document.body.classList.remove('gallery-open');
    if (opener) opener.focus({preventScroll:true});
  });
})();
