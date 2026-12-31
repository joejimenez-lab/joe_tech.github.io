'use strict';

const menuButton = document.querySelector('.menu-toggle');
const navigation = document.getElementById('navigation');
menuButton.hidden = false;
function setMenu(open) {
  navigation.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
}
menuButton.addEventListener('click', event => {
  const opening = !navigation.classList.contains('is-open');
  setMenu(opening);
  if (opening && event.detail === 0) navigation.querySelector('a').focus();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && navigation.classList.contains('is-open')) {
    setMenu(false);
    menuButton.focus();
  }
});
document.addEventListener('click', event => {
  if (!menuButton.contains(event.target) && !navigation.contains(event.target)) setMenu(false);
});
document.addEventListener('focusin', event => {
  if (event.target !== menuButton && !navigation.contains(event.target)) setMenu(false);
});
window.addEventListener('pagehide', () => setMenu(false));
window.matchMedia('(min-width: 981px)').addEventListener('change', () => setMenu(false));
document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

// Keep the expanded description and its quote link visible, including inside the device dialog.
function openLinkedService() {
  const linked = document.getElementById(location.hash.slice(1));
  if (linked?.matches('details.service-option')) linked.open = true;
}
openLinkedService();
window.addEventListener('hashchange', openLinkedService);
document.addEventListener('toggle', event => {
  const row = event.target;
  if (row.open && row.matches('.service-option')) row.scrollIntoView({block: 'nearest'});
}, true);

// Reuse the service descriptions in the home page picker. The links also work without JavaScript.
const options = document.getElementById('device-options');
if (options && typeof options.showModal === 'function') {
  const cards = document.querySelectorAll('.device-card');
  const body = options.querySelector('.options-body');
  function wireOptions(page) {
    for (const card of cards) {
      const article = page.getElementById(card.hash.slice(1));
      if (!article) continue;
      card.setAttribute('aria-haspopup', 'dialog');
      card.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
        event.preventDefault();
        body.replaceChildren(...Array.from(article.children, child => child.cloneNode(true)));
        body.querySelector('h2').id = 'device-title';
        options.showModal();
      });
    }
  }
  fetch('services.html')
    .then(response => response.ok ? response.text() : '')
    .then(html => wireOptions(new DOMParser().parseFromString(html, 'text/html')))
    .catch(() => { /* The device links lead directly to the service page. */ });
  options.querySelector('.close-options').addEventListener('click', () => options.close());
  options.addEventListener('click', event => {
    if (event.target !== options) return;
    const {top, bottom, left, right} = options.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) options.close();
  });
  window.addEventListener('pagehide', () => options.close());
}

const form = document.getElementById('repair-form');
if (form) {
  const { device, service, display, issue, budget } = form.elements;
  const deviceGroup = document.getElementById('device-field');
  const budgetGroup = document.getElementById('budget-field');
  const issueLabel = form.querySelector('label[for="issue"]');
  const defaultLabel = issueLabel.textContent;
  const defaultPlaceholder = issue.placeholder;
  const displayGroup = document.getElementById('display-preference');
  const status = document.getElementById('form-status');
  const fields = document.getElementById('request-fields');
  const sendLabel = document.querySelector('#send-request span');
  const confirmation = document.getElementById('quote-confirmation');
  const preview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (preview) {
    document.getElementById('preview-note').hidden = false;
    confirmation.querySelector('h2').textContent = 'Preview complete';
    confirmation.querySelector('p').textContent = 'The local form passed validation. No email was sent.';
  }
  const params = new URLSearchParams(location.search);

  function selectOption(field, value) {
    if (Array.from(field.options).some(option => option.value === value)) field.value = value;
  }
  function updateService() {
    const building = service.value === 'Custom PC build';
    const cleaning = service.value === 'Device cleaning';
    deviceGroup.hidden = device.disabled = building;
    device.required = !building;
    budgetGroup.hidden = budget.disabled = !building;
    displayGroup.hidden = display.disabled = service.value !== 'Screen repair';
    issueLabel.textContent = building ? 'What will you use the PC for?' :
      cleaning ? 'What would you like cleaned?' : defaultLabel;
    issue.placeholder = building ? 'Tell me which games or apps you use and any parts you already have.' :
      cleaning ? 'For example, the vents and fans in my laptop are dusty.' : defaultPlaceholder;
  }
  selectOption(service, params.get('repair'));
  const suggestedIssue = params.get('issue')?.slice(0, issue.maxLength);
  if (suggestedIssue && !issue.value) issue.value = suggestedIssue;
  updateService();
  if (!display.disabled) selectOption(display, params.get('display'));
  service.addEventListener('change', () => {
    if (issue.value === suggestedIssue) issue.value = '';
    updateService();
  });
  form.addEventListener('input', event => {
    event.target.setCustomValidity('');
    status.textContent = '';
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (fields.disabled) return;
    for (const field of [device, issue, form.elements.namedItem('name')]) {
      if (field.required && !field.value.trim()) {
        field.setCustomValidity('Please fill out this field.');
        field.reportValidity();
        return;
      }
    }

    // Capture the active fields before disabling the controls during the request.
    const body = new URLSearchParams(new FormData(form));
    body.set('form-name', form.getAttribute('name'));
    if (body.get('bot-field')) {
      status.textContent = 'Please reload the page and try again.';
      return;
    }

    fields.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = '';
    sendLabel.textContent = 'Sending…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: controller.signal
      });
      if (!response.ok) throw new Error('Quote submission failed');
      form.reset();
      updateService();
      form.hidden = true;
      confirmation.hidden = false;
      confirmation.focus();
    } catch {
      status.textContent = 'We couldn’t confirm your request. Your details are still here. Please try again or call (626) 344-2562.';
    } finally {
      clearTimeout(timeout);
      fields.disabled = false;
      form.removeAttribute('aria-busy');
      sendLabel.textContent = 'Send quote request';
    }
  });
  confirmation.querySelector('button').addEventListener('click', () => {
    confirmation.hidden = true;
    form.hidden = false;
    service.focus();
  });
}

// Leave every photo available without JavaScript.
const filters = document.querySelector('.filters');
if (filters) {
  const photos = Array.from(document.querySelectorAll('.gallery figure'));
  const more = document.querySelector('.gallery-more');
  let group = 'All';
  let expanded = false;
  function updatePhotos() {
    let count = 0;
    for (const photo of photos) {
      const matches = group === 'All' || group === photo.dataset.group;
      if (matches) count++;
      photo.hidden = !matches || (!expanded && count > 8);
    }
    more.hidden = count <= 8;
    more.textContent = expanded ? 'Show fewer photos' : 'Show all ' + count + ' photos';
    more.setAttribute('aria-expanded', String(expanded));
  }
  filters.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const item of filters.children) item.setAttribute('aria-pressed', String(item === button));
    group = button.textContent.trim();
    expanded = false;
    updatePhotos();
  });
  more.addEventListener('click', () => {
    expanded = !expanded;
    updatePhotos();
    if (!expanded) filters.scrollIntoView({block: 'start'});
    else document.querySelectorAll('.gallery figure:not([hidden]) a')[8]?.focus({preventScroll: true});
  });
  filters.hidden = false;
  updatePhotos();
}

// The image links work on their own. In the viewer, arrows and swipes follow the active filter.
const photoLinks = Array.from(document.querySelectorAll('a[data-photo]'));
if (photoLinks.length && typeof HTMLDialogElement !== 'undefined') {
  const viewer = document.createElement('dialog');
  viewer.className = 'photo-viewer';
  viewer.setAttribute('aria-labelledby', 'viewer-title');
  viewer.innerHTML = `
    <div class="viewer-top">
      <h2 id="viewer-title" class="viewer-title" aria-live="polite"></h2>
      <button class="viewer-close" type="button" autofocus>Close</button>
    </div>
    <div class="viewer-canvas"><img class="viewer-image" alt=""></div>
    <div class="viewer-bottom">
      <div class="viewer-buttons">
        <button class="viewer-step viewer-prev" type="button" aria-label="Previous photo">‹</button>
        <button class="viewer-step viewer-next" type="button" aria-label="Next photo">›</button>
      </div>
      <span class="viewer-count"></span>
      <a class="viewer-original" target="_blank" rel="noopener noreferrer">Full size</a>
    </div>`;
  document.body.append(viewer);
  const photo = viewer.querySelector('.viewer-image');
  const title = viewer.querySelector('.viewer-title');
  const count = viewer.querySelector('.viewer-count');
  let active = [];
  let index = 0;
  let opener, touch;

  function showPhoto(position) {
    index = (position + active.length) % active.length;
    const link = active[index];
    photo.src = link.href;
    photo.alt = link.querySelector('img').alt;
    title.textContent = link.closest('figure').querySelector('figcaption').textContent;
    viewer.querySelector('.viewer-original').href = link.href;
    count.textContent = `${index + 1} / ${active.length}`;
  }

  photoLinks.forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    opener = link;
    const gallery = link.closest('.gallery');
    const filter = filters?.querySelector('[aria-pressed=true]')?.textContent;
    active = photoLinks.filter(item => {
      if (item.closest('.gallery') !== gallery) return false;
      if (!gallery || !filter || filter === 'All') return true;
      return item.closest('figure').dataset.group === filter;
    });
    viewer.querySelector('.viewer-buttons').hidden = count.hidden = active.length < 2;
    showPhoto(active.indexOf(link));
    viewer.showModal();
  }));
  viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
  viewer.querySelector('.viewer-prev').addEventListener('click', () => showPhoto(index - 1));
  viewer.querySelector('.viewer-next').addEventListener('click', () => showPhoto(index + 1));
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showPhoto(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  photo.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  photo.addEventListener('touchend', event => {
    if (!touch || active.length < 2) return;
    const dx = event.changedTouches[0].clientX - touch.clientX;
    const dy = event.changedTouches[0].clientY - touch.clientY;
    if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.4)) showPhoto(index + (dx < 0 ? 1 : -1));
    touch = null;
  }, {passive: true});
  viewer.addEventListener('close', () => opener?.focus({preventScroll: true}));
}
