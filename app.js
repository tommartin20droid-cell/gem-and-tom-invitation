const details = window.EVENT_DETAILS;
const localPreview = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const apiBaseUrl = localPreview ? '' : details.apiUrl.replace(/\/$/, '');
window.onTurnstileLoad = () => document.dispatchEvent(new Event('turnstile-ready'));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function populateEventDetails() {
  document.title = `${details.couple} — ${details.date.display}`;
  document.getElementById('venue-name').textContent = details.venue.name;
  const address = document.getElementById('venue-address');
  address.replaceChildren(...details.venue.addressLines.flatMap((line, index) => {
    const nodes = [document.createTextNode(line)];
    if (index < details.venue.addressLines.length - 1) nodes.push(document.createElement('br'));
    return nodes;
  }));
  document.getElementById('venue-note').textContent = details.venue.note;
  document.getElementById('map-link').href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(details.venue.mapQuery)}`;
  document.getElementById('venue-website').href = details.venue.website;
  const credit = document.getElementById('photo-credit');
  credit.textContent = details.venue.photoCredit;
  credit.href = details.venue.galleryUrl;
  credit.append(document.createTextNode(' ↗'));

  const gallery = document.getElementById('photo-gallery');
  const viewport = element('div', 'carousel-viewport');
  const figure = element('figure', 'venue-photo');
  const image = document.createElement('img');
  image.width = 1000;
  image.height = 750;
  image.decoding = 'async';
  const caption = element('figcaption', '');
  figure.append(image, caption);

  const previous = element('button', 'carousel-arrow carousel-previous', '←');
  previous.type = 'button';
  previous.setAttribute('aria-label', 'Previous venue photograph');
  const next = element('button', 'carousel-arrow carousel-next', '→');
  next.type = 'button';
  next.setAttribute('aria-label', 'Next venue photograph');
  viewport.append(previous, figure, next);

  const meta = element('div', 'carousel-meta');
  meta.setAttribute('aria-live', 'polite');
  const counter = element('span', 'carousel-counter');
  const dots = element('div', 'carousel-dots');
  dots.setAttribute('aria-label', 'Choose a venue photograph');
  meta.append(counter, dots);
  gallery.append(viewport, meta);

  let currentPhoto = 0;
  const dotButtons = details.venue.photos.map((photo, index) => {
    const dot = element('button', 'carousel-dot');
    dot.type = 'button';
    dot.setAttribute('aria-label', `Show photograph ${index + 1}: ${photo.caption}`);
    dot.addEventListener('click', () => showPhoto(index));
    dots.append(dot);
    return dot;
  });

  function showPhoto(index) {
    currentPhoto = (index + details.venue.photos.length) % details.venue.photos.length;
    const photo = details.venue.photos[currentPhoto];
    image.src = photo.src;
    image.alt = photo.alt;
    caption.textContent = photo.caption;
    counter.textContent = `${currentPhoto + 1} / ${details.venue.photos.length}`;
    dotButtons.forEach((dot, dotIndex) => {
      const selected = dotIndex === currentPhoto;
      dot.classList.toggle('carousel-dot-active', selected);
      dot.setAttribute('aria-current', selected ? 'true' : 'false');
    });
  }
  previous.addEventListener('click', () => showPhoto(currentPhoto - 1));
  next.addEventListener('click', () => showPhoto(currentPhoto + 1));
  gallery.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); showPhoto(currentPhoto - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); showPhoto(currentPhoto + 1); }
  });
  let touchStartX = 0;
  gallery.addEventListener('touchstart', event => { touchStartX = event.changedTouches[0].clientX; }, { passive: true });
  gallery.addEventListener('touchend', event => {
    const distance = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(distance) > 50) showPhoto(currentPhoto + (distance < 0 ? 1 : -1));
  }, { passive: true });
  details.venue.photos.forEach(photo => { const preload = new Image(); preload.src = photo.src; });
  showPhoto(0);

  document.getElementById('travel-intro').textContent = details.travel.intro;
  document.getElementById('travel-note').textContent = details.travel.note;
  document.getElementById('rsvp-deadline').textContent = details.date.rsvpDeadline;
  document.getElementById('itinerary-note').textContent = details.itineraryNote;
  document.getElementById('admin-link').href = `${apiBaseUrl}/admin`;

  const email = document.getElementById('contact-email');
  email.textContent = details.contact.email;
  email.href = `mailto:${details.contact.email}`;

  const travelCards = document.getElementById('travel-cards');
  details.travel.airports.forEach(journey => {
    const card = element('article', 'travel-card');
    card.append(
      element('p', 'airport', journey.airport),
      element('h3', '', journey.title),
      element('p', 'summary', journey.summary)
    );
    const list = document.createElement('ol');
    journey.steps.forEach(step => list.append(element('li', '', step)));
    card.append(list);
    travelCards.append(card);
  });

  const venueQuery = encodeURIComponent(details.venue.mapQuery);
  document.getElementById('nearby-intro').textContent = details.nearby.intro;
  document.getElementById('nearby-note').textContent = details.nearby.travelNote;
  document.getElementById('nearby-map').src = `https://www.google.com/maps?q=${venueQuery}&output=embed`;
  document.getElementById('nearby-map-link').href = `https://www.google.com/maps/search/?api=1&query=${venueQuery}`;
  const destinations = document.getElementById('nearby-destinations');
  details.nearby.destinations.forEach(destination => {
    const card = element('article', 'destination-card');
    const image = document.createElement('img');
    image.src = destination.image;
    image.alt = destination.alt;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.width = 1200;
    image.height = 800;

    const body = element('div', 'destination-body');
    body.append(
      element('h3', '', destination.name),
      element('p', 'destination-description', destination.description)
    );
    const journeys = element('div', 'destination-journeys');
    const car = element('div', 'journey-option');
    car.append(element('strong', '', 'By car'), element('span', '', destination.car));
    const publicTransport = element('div', 'journey-option');
    publicTransport.append(element('strong', '', 'Public transport'), element('span', '', destination.publicTransport));
    journeys.append(car, publicTransport);

    const directions = element('a', 'text-link', 'Plan this journey ↗');
    directions.href = `https://www.google.com/maps/dir/?api=1&origin=${venueQuery}&destination=${encodeURIComponent(`${destination.name}, Tuscany, Italy`)}&travelmode=driving`;
    directions.target = '_blank';
    directions.rel = 'noopener';

    const credit = element('p', 'destination-credit');
    const author = element('a', '', `Photo: ${destination.credit}`);
    author.href = destination.sourceUrl;
    author.target = '_blank';
    author.rel = 'noopener';
    const licence = element('a', '', destination.license);
    licence.href = destination.licenseUrl;
    licence.target = '_blank';
    licence.rel = 'noopener';
    credit.append(author, document.createTextNode(' · '), licence);
    body.append(journeys, directions, credit);
    card.append(image, body);
    destinations.append(card);
  });

  function renderTimeline(containerId, items) {
    const timeline = document.getElementById(containerId);
    items.forEach(item => {
      const row = element('article', 'timeline-item');
      const copy = element('div');
      copy.append(element('h3', '', item.title), element('p', '', item.description));
      row.append(element('span', 'timeline-time', item.time), copy);
      timeline.append(row);
    });
  }
  document.getElementById('welcome-evening-date').textContent = details.welcomeEvening.date;
  document.getElementById('welcome-evening-title').textContent = details.welcomeEvening.title;
  renderTimeline('welcome-itinerary-list', details.welcomeEvening.events);
  renderTimeline('itinerary-list', details.itinerary);
}

function setupRsvp() {
  const form = document.getElementById('rsvp-form');
  const attendingFields = document.getElementById('attending-fields');
  const partySize = document.getElementById('party-size');
  const errorBox = document.getElementById('form-error');
  const success = document.getElementById('form-success');
  const submit = form.querySelector('button[type="submit"]');
  const submitLabel = submit.querySelector('.submit-label');
  const submitLoading = submit.querySelector('.submit-loading');
  let formStartedAt = Date.now();
  let turnstileWidgetId = null;

  function renderTurnstile() {
    if (turnstileWidgetId !== null || !window.turnstile) return;
    turnstileWidgetId = window.turnstile.render('#turnstile-widget', {
      sitekey: details.turnstileSiteKey,
      theme: 'light',
      action: 'rsvp'
    });
  }
  document.addEventListener('turnstile-ready', renderTurnstile);
  renderTurnstile();

  function selectedAttendance() {
    return form.querySelector('input[name="attending"]:checked')?.value;
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  form.querySelectorAll('input[name="attending"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const attending = selectedAttendance() === 'yes';
      attendingFields.hidden = !attending;
      partySize.required = attending;
      errorBox.hidden = true;
    });
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    errorBox.hidden = true;
    const attendance = selectedAttendance();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    if (!attendance) {
      showError('Please let us know whether you can join us.');
      form.querySelector('input[name="attending"]').focus();
      return;
    }

    const turnstileToken = turnstileWidgetId !== null
      ? window.turnstile.getResponse(turnstileWidgetId)
      : '';
    if (!turnstileToken) {
      showError('Please complete the anti-spam check before sending your response.');
      return;
    }

    const data = new FormData(form);
    const payload = {
      guestName: data.get('guestName'),
      attending: attendance === 'yes',
      partySize: attendance === 'yes' ? Number(data.get('partySize')) : 0,
      additionalGuests: data.get('additionalGuests'),
      dietary: data.get('dietary'),
      email: data.get('email'),
      phone: data.get('phone'),
      message: data.get('message'),
      website: data.get('website'),
      formStartedAt,
      turnstileToken
    };

    submit.disabled = true;
    submitLabel.hidden = true;
    submitLoading.hidden = false;

    try {
      const response = await fetch(`${apiBaseUrl}/api/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Please try again.');

      const guestName = String(payload.guestName).trim().split(/\s+/)[0];
      document.getElementById('success-title').textContent = `Thank you, ${guestName}!`;
      document.getElementById('success-message').textContent = result.attending
        ? `We’re delighted you can join us. Your response for ${result.partySize} ${result.partySize === 1 ? 'person' : 'people'} has been saved. We can’t wait to celebrate together in Tuscany.`
        : 'Thank you for letting us know. You’ll be missed, and we’ll be raising a glass to you in Tuscany.';
      form.hidden = true;
      success.hidden = false;
      success.focus();
    } catch (error) {
      showError(error.message === 'Failed to fetch'
        ? 'We couldn’t reach the RSVP service. Please check your connection and try again.'
        : error.message);
    } finally {
      submit.disabled = false;
      submitLabel.hidden = false;
      submitLoading.hidden = true;
      if (turnstileWidgetId !== null) window.turnstile.reset(turnstileWidgetId);
    }
  });

  document.getElementById('edit-response').addEventListener('click', () => {
    form.reset();
    formStartedAt = Date.now();
    attendingFields.hidden = true;
    partySize.required = false;
    errorBox.hidden = true;
    success.hidden = true;
    form.hidden = false;
    document.getElementById('guest-name').focus();
  });
}

populateEventDetails();
setupRsvp();
