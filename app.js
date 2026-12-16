const details = window.EVENT_DETAILS;
const localPreview = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const apiBaseUrl = localPreview ? '' : details.apiUrl.replace(/\/$/, '');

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
  details.venue.photos.forEach((photo, index) => {
    const figure = element('figure', index === 0 ? 'venue-photo venue-photo-featured' : 'venue-photo');
    const image = document.createElement('img');
    image.src = photo.src;
    image.alt = photo.alt;
    image.width = 1000;
    image.height = 750;
    image.loading = index === 0 ? 'eager' : 'lazy';
    image.decoding = 'async';
    figure.append(image, element('figcaption', '', photo.caption));
    gallery.append(figure);
  });

  document.getElementById('travel-intro').textContent = details.travel.intro;
  document.getElementById('travel-note').textContent = details.travel.note;
  document.getElementById('rsvp-deadline').textContent = details.date.rsvpDeadline;
  document.getElementById('itinerary-note').textContent = details.itineraryNote;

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
