const crypto = require('node:crypto');

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const MAX_FORM_BYTES = 16 * 1024;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function layout(title, content) {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#344a38">
  <title>${escapeHtml(title)} · Gem & Tom</title>
  <style>
    :root { color-scheme: light; --forest:#344a38; --olive:#788052; --paper:#f8f2e7; --ink:#3f4034; --muted:#777568; --line:#ddd4c1; --terra:#b56e50; }
    * { box-sizing: border-box; }
    body { margin:0; color:var(--ink); background:var(--paper); font-family:Baskerville,"Iowan Old Style",Palatino,Georgia,serif; line-height:1.55; }
    header { display:flex; align-items:center; justify-content:space-between; gap:20px; padding:22px 4vw; color:#f7f0df; background:var(--forest); }
    .brand { font-size:24px; text-decoration:none; color:inherit; }
    header nav { display:flex; align-items:center; gap:20px; font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:12px; }
    header a { color:inherit; }
    main { max-width:1500px; margin:auto; padding:48px 4vw 70px; }
    h1,h2 { margin:0 0 16px; color:var(--forest); font-weight:400; line-height:1.15; }
    h1 { font-size:44px; }
    h2 { font-size:30px; }
    p { margin:0 0 20px; }
    .eyebrow { margin-bottom:10px; color:var(--olive); font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:11px; font-weight:600; letter-spacing:.18em; text-transform:uppercase; }
    .login-shell { max-width:480px; margin:7vh auto; padding:42px; background:#fffdf7; border:1px solid var(--line); box-shadow:0 24px 70px rgba(50,57,39,.1); }
    label { display:block; margin:22px 0 7px; color:var(--forest); font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:12px; font-weight:600; }
    input { width:100%; min-height:48px; padding:11px 13px; color:var(--ink); background:white; border:1px solid #cfc5b2; font:15px "Avenir Next",Avenir,"Segoe UI",sans-serif; }
    input:focus { outline:3px solid rgba(120,128,82,.2); border-color:var(--olive); }
    button,.button { display:inline-flex; align-items:center; justify-content:center; min-height:46px; padding:11px 22px; color:#fffdf7; background:var(--forest); border:1px solid var(--forest); font:600 12px "Avenir Next",Avenir,"Segoe UI",sans-serif; letter-spacing:.08em; text-decoration:none; text-transform:uppercase; cursor:pointer; }
    button:hover,.button:hover { background:#24392d; }
    .login-button { width:100%; margin-top:28px; }
    .error { padding:12px 15px; color:#7e352b; background:#f6e3dc; border-left:3px solid #a95647; font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:13px; }
    .muted { color:var(--muted); font-size:15px; }
    .summary { display:grid; grid-template-columns:repeat(4,1fr); gap:16px; margin:30px 0; }
    .summary-card { padding:22px; background:#fffdf7; border:1px solid var(--line); }
    .summary-card strong { display:block; color:var(--forest); font-size:34px; font-weight:400; }
    .summary-card span { color:var(--muted); font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:11px; letter-spacing:.08em; text-transform:uppercase; }
    .toolbar { display:flex; align-items:center; justify-content:space-between; gap:20px; margin-bottom:22px; }
    .toolbar p { margin:0; }
    .table-wrap { overflow-x:auto; background:#fffdf7; border:1px solid var(--line); }
    table { width:100%; border-collapse:collapse; font-size:14px; }
    th { padding:15px 14px; color:var(--forest); background:#ece5d5; font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:10px; letter-spacing:.08em; text-align:left; text-transform:uppercase; white-space:nowrap; }
    td { padding:15px 14px; border-top:1px solid #e6dece; vertical-align:top; }
    tr:hover td { background:#faf6ec; }
    .guest-name { color:var(--forest); font-size:16px; font-weight:600; }
    .attending { display:inline-block; padding:3px 8px; font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:10px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; }
    .yes { color:#285c38; background:#e4eee0; }
    .no { color:#805149; background:#f1e3dd; }
    .party { text-align:center; font-size:18px; }
    .date { white-space:nowrap; }
    .empty { padding:60px 25px; text-align:center; }
    .logout-form { margin:0; }
    .logout-form button { color:#f7f0df; background:transparent; border-color:#98a386; }
    .small-print { margin-top:22px; color:var(--muted); font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:11px; }
    .site-link { color:var(--forest); }
    .notice { padding:14px 18px; color:var(--forest); background:#e7eddf; border-left:3px solid var(--olive); }
    .email-panel { margin:0 0 28px; background:#fffdf7; border:1px solid var(--line); }
    .email-panel summary { padding:20px 22px; color:var(--forest); background:#ece5d5; font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:13px; font-weight:600; cursor:pointer; }
    .email-form { padding:10px 24px 25px; }
    .email-grid { display:grid; grid-template-columns:1fr 1fr; gap:25px; }
    fieldset { margin:18px 0; padding:0; border:0; }
    legend { margin-bottom:8px; color:var(--forest); font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:12px; font-weight:600; }
    .choice { display:block; margin:9px 0; font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:12px; font-weight:400; }
    .choice input,.guest-choice input { width:auto; min-height:0; margin-right:8px; }
    select,textarea { width:100%; padding:12px; color:var(--ink); background:white; border:1px solid #cfc5b2; font:14px "Avenir Next",Avenir,"Segoe UI",sans-serif; }
    textarea { resize:vertical; }
    .recipient-checkboxes { max-height:290px; padding:14px 16px; overflow-y:auto; border:1px solid var(--line); }
    .guest-choice { display:grid; grid-template-columns:1fr auto; gap:5px; padding:7px 0; font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:11px; }
    .guest-choice small { color:var(--muted); }
    @media (max-width:700px) { .email-grid { grid-template-columns:1fr; gap:0; } }
    @media (max-width:900px) { .summary { grid-template-columns:1fr 1fr; } }
    @media (max-width:700px) {
      main { padding:30px 18px 50px; }
      h1 { font-size:36px; }
      header { padding:16px 18px; }
      .brand { font-size:20px; }
      .login-shell { padding:28px 22px; }
      .toolbar { align-items:flex-start; flex-direction:column; }
      table, tbody, tr, td { display:block; width:100%; }
      thead { display:none; }
      tr { padding:15px 18px; border-top:1px solid var(--line); }
      td { display:grid; grid-template-columns:110px 1fr; gap:12px; padding:7px 0; border:0; }
      td::before { content:attr(data-label); color:var(--muted); font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif; font-size:10px; font-weight:600; letter-spacing:.07em; text-transform:uppercase; }
      td:first-child { padding-top:0; }
      td:last-child { padding-bottom:0; }
      .party { text-align:left; }
      .date { white-space:normal; }
    }
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">Gem & Tom · RSVP administration</a>
    <nav><a href="/">Invitation</a>${title === 'Responses' ? '<form class="logout-form" method="post" action="/admin/logout"><input type="hidden" name="csrf" value="__CSRF__"><button type="submit">Log out</button></form>' : ''}</nav>
  </header>
  <main>${content}</main>
</body>
</html>`;
}

function loginPage(error = '') {
  return layout('Administrator login', `
    <section class="login-shell">
      <p class="eyebrow">Private area</p>
      <h1>Administrator login</h1>
      <p class="muted">Sign in to view and download guest responses.</p>
      ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
      <form method="post" action="/admin/login">
        <label for="username">Username</label>
        <input id="username" name="username" type="text" autocomplete="username" required autofocus maxlength="120">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required maxlength="500">
        <button class="login-button" type="submit">Sign in securely</button>
      </form>
      <p class="small-print">Sessions expire after 8 hours. Please log out on shared devices.</p>
    </section>`);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London'
  }).format(date);
}

function emailForm(responses, csrf) {
  const recipients = responses.filter(response => response.email);
  const attendingCount = recipients.filter(response => response.attending).length;
  const checkboxes = recipients.map(response => `
    <label class="guest-choice"><input type="checkbox" name="recipientIds" value="${escapeHtml(response.id)}">
      <span>${escapeHtml(response.guestName)} · ${escapeHtml(response.email)}</span>
      <small>${response.attending ? 'Attending' : 'Declined'}</small>
    </label>`).join('');
  return `<details class="email-panel">
    <summary>Email registered guests</summary>
    <form method="post" action="/admin/email" class="email-form">
      <input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
      <div class="email-grid">
        <fieldset>
          <legend>Recipients</legend>
          <label class="choice"><input type="radio" name="recipientMode" value="attending" checked> Attending guests with email addresses (${attendingCount})</label>
          <label class="choice"><input type="radio" name="recipientMode" value="all"> All respondents with email addresses (${recipients.length})</label>
          <label class="choice"><input type="radio" name="recipientMode" value="selected"> Only selected guests</label>
        </fieldset>
        <fieldset>
          <legend>Message type</legend>
          <select name="template">
            <option value="custom">Custom message</option>
            <option value="itinerary">Itinerary update, with a link to the latest schedule</option>
          </select>
        </fieldset>
      </div>
      <fieldset class="recipient-checkboxes">
        <legend>Or choose individual guests</legend>
        <p class="muted">Used only when “Only selected guests” is selected.</p>
        ${checkboxes || '<p class="muted">No guest email addresses are available yet.</p>'}
      </fieldset>
      <label for="email-subject">Subject</label>
      <input id="email-subject" name="subject" type="text" required maxlength="200" value="A message from Gem & Tom">
      <label for="email-message">Message</label>
      <textarea id="email-message" name="message" rows="6" required maxlength="10000">We’ve updated our celebration itinerary and would love you to take a look.</textarea>
      <p class="muted">Each recipient receives an individual email. Guest addresses are never shared with other recipients.</p>
      <button type="submit">Send emails</button>
    </form>
  </details>`;
}

function dashboard(responses, csrf, emailStatus = '') {
  const attending = responses.filter(response => response.attending);
  const attendees = attending.reduce((total, response) => total + response.partySize, 0);
  const rows = responses.map(response => `
    <tr>
      <td data-label="Guest"><span class="guest-name">${escapeHtml(response.guestName)}</span></td>
      <td data-label="Attendance"><span class="attending ${response.attending ? 'yes' : 'no'}">${response.attending ? 'Attending' : 'Declined'}</span></td>
      <td data-label="Party size" class="party">${response.partySize}</td>
      <td data-label="Other guests">${escapeHtml(response.additionalGuests) || '—'}</td>
      <td data-label="Email">${response.email ? `<a class="site-link" href="mailto:${escapeHtml(response.email)}">${escapeHtml(response.email)}</a>` : '—'}</td>
      <td data-label="Phone">${escapeHtml(response.phone) || '—'}</td>
      <td data-label="Dietary">${escapeHtml(response.dietary) || '—'}</td>
      <td data-label="Message">${escapeHtml(response.message) || '—'}</td>
      <td data-label="Received" class="date">${escapeHtml(formatDate(response.createdAt))}</td>
    </tr>`).join('');

  return layout('Responses', `
    <p class="eyebrow">Gem & Tom · 28 August 2027</p>
    <h1>Guest responses</h1>
    <p class="muted">All RSVP submissions, with the most recent responses last.</p>
    ${emailStatus ? `<p class="notice" role="status">${escapeHtml(emailStatus)}</p>` : ''}
    <section class="summary" aria-label="Response summary">
      <div class="summary-card"><strong>${responses.length}</strong><span>Total responses</span></div>
      <div class="summary-card"><strong>${attending.length}</strong><span>Accepted</span></div>
      <div class="summary-card"><strong>${responses.length - attending.length}</strong><span>Declined</span></div>
      <div class="summary-card"><strong>${attendees}</strong><span>People attending</span></div>
    </section>
    <div class="toolbar">
      <p class="muted">Maximum 6 people per response.</p>
      <a class="button" href="/api/admin/rsvps.csv" download>Download CSV</a>
    </div>
    ${emailForm(responses, csrf)}
    <div class="table-wrap">
      ${responses.length ? `<table>
        <thead><tr><th>Guest</th><th>Attendance</th><th>Party</th><th>Other guests</th><th>Email</th><th>Phone</th><th>Dietary</th><th>Message</th><th>Received</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>` : '<div class="empty"><h2>No responses yet</h2><p class="muted">Guest responses will appear here as soon as they arrive.</p></div>'}
    </div>
    <p class="small-print">This page contains personal information. Please do not share it publicly.</p>`,
  ).replace('__CSRF__', escapeHtml(csrf));
}

function createAdminSite({ username, passwordHash, clientIp, emailService }) {
  const sessions = new Map();
  const loginAttempts = new Map();
  const emailBatches = new Map();

  function sendHtml(res, status, html) {
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Vary': 'Cookie',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    });
    return res.end(html);
  }

  function redirect(res, location, cookie = '') {
    const headers = { Location: location, 'Cache-Control': 'no-store' };
    if (cookie) headers['Set-Cookie'] = cookie;
    res.writeHead(302, headers);
    return res.end();
  }

  function hasSession(req) {
    const token = (req.headers.cookie || '').split(';').map(part => part.trim())
      .find(part => part.startsWith(`${process.env.NODE_ENV === 'production' ? '__Host-gt_admin' : 'gt_admin'}=`));
    if (!token) return false;
    const value = token.split('=')[1];
    const session = sessions.get(value);
    if (!session || session.expiresAt < Date.now()) {
      sessions.delete(value);
      return false;
    }
    return { token: value, ...session };
  }

  function newCookie(token) {
    const name = process.env.NODE_ENV === 'production' ? '__Host-gt_admin' : 'gt_admin';
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return `${name}=${token}; Path=/; HttpOnly${secure}; SameSite=Strict; Max-Age=${SESSION_TTL_MS / 1000}`;
  }

  function clearCookie() {
    const name = process.env.NODE_ENV === 'production' ? '__Host-gt_admin' : 'gt_admin';
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return `${name}=; Path=/; HttpOnly${secure}; SameSite=Strict; Max-Age=0`;
  }

  function verifyPassword(password) {
    if (!passwordHash) return false;
    try {
      const [scheme, n, r, p, salt, expectedHex] = passwordHash.split('$');
      if (scheme !== 'scrypt' || !salt || !expectedHex) return false;
      const expected = Buffer.from(expectedHex, 'hex');
      const actual = crypto.scryptSync(password, salt, expected.length, {
        N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024
      });
      return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    } catch {
      return false;
    }
  }

  function tooManyAttempts(req) {
    const now = Date.now();
    const ip = clientIp(req);
    const attempts = (loginAttempts.get(ip) || []).filter(timestamp => now - timestamp < LOGIN_WINDOW_MS);
    loginAttempts.set(ip, attempts);
    return attempts.length >= MAX_LOGIN_ATTEMPTS;
  }

  function recordFailure(req) {
    const ip = clientIp(req);
    const attempts = (loginAttempts.get(ip) || []).filter(timestamp => Date.now() - timestamp < LOGIN_WINDOW_MS);
    attempts.push(Date.now());
    loginAttempts.set(ip, attempts);
  }

  async function readForm(req) {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_FORM_BYTES) throw new Error('Form too large');
    }
    return new URLSearchParams(body);
  }

  function handle(req, res, url, getResponses) {
    if (!['/admin', '/admin/login', '/admin/logout', '/admin/email'].includes(url.pathname)) return false;
    const session = hasSession(req);

    if (url.pathname === '/admin/logout') {
      if (req.method !== 'POST') return sendHtml(res, 405, loginPage('Please use the logout button.'));
      const form = readForm(req);
      return form.then(parameters => {
        if (!session || parameters.get('csrf') !== session.csrf) {
          return sendHtml(res, 403, loginPage('Your session expired. Please sign in again.'));
        }
        sessions.delete(session.token);
        redirect(res, '/admin/login', clearCookie());
      }).catch(() => sendHtml(res, 400, loginPage('The request could not be processed.')));
    }

    if (url.pathname === '/admin/login' && req.method === 'GET') {
      if (session) return redirect(res, '/admin');
      return sendHtml(res, 200, loginPage());
    }

    if (url.pathname === '/admin/login' && req.method === 'POST') {
      if (tooManyAttempts(req)) return sendHtml(res, 429, loginPage('Too many failed attempts. Please wait 15 minutes and try again.'));
      return readForm(req).then(parameters => {
        const suppliedUsername = String(parameters.get('username') || '');
        const suppliedPassword = String(parameters.get('password') || '');
        if (suppliedUsername !== username || !verifyPassword(suppliedPassword)) {
          recordFailure(req);
          return sendHtml(res, 401, loginPage('The username or password is incorrect.'));
        }
        loginAttempts.delete(clientIp(req));
        const token = crypto.randomBytes(32).toString('base64url');
        sessions.set(token, {
          username,
          csrf: crypto.randomBytes(24).toString('base64url'),
          expiresAt: Date.now() + SESSION_TTL_MS
        });
        redirect(res, '/admin', newCookie(token));
      }).catch(() => sendHtml(res, 400, loginPage('The request could not be processed.')));
    }

    if (url.pathname === '/admin/email') {
      if (!session) return redirect(res, '/admin/login');
      if (req.method !== 'POST') return sendHtml(res, 405, dashboard(getResponses(), session.csrf, 'Please use the email form to send messages.'));
      const now = Date.now();
      const attempts = (emailBatches.get(clientIp(req)) || []).filter(timestamp => now - timestamp < 60 * 60 * 1000);
      if (attempts.length >= 10) return sendHtml(res, 429, dashboard(getResponses(), session.csrf, 'Email batch limit reached. Please wait an hour before sending more.'));
      return readForm(req).then(async parameters => {
        if (parameters.get('csrf') !== session.csrf) {
          return sendHtml(res, 403, dashboard(getResponses(), session.csrf, 'Your session expired. Please sign in again.'));
        }
        const subject = String(parameters.get('subject') || '').replace(/[\r\n]+/g, ' ').trim();
        const message = String(parameters.get('message') || '').trim();
        const template = parameters.get('template') === 'itinerary' ? 'itinerary' : 'custom';
        const recipientMode = ['attending', 'all', 'selected'].includes(parameters.get('recipientMode'))
          ? parameters.get('recipientMode') : 'attending';
        if (!subject || subject.length > 200 || !message || message.length > 10000) {
          return sendHtml(res, 400, dashboard(getResponses(), session.csrf, 'Please provide a subject of up to 200 characters and a message of up to 10,000 characters.'));
        }
        attempts.push(now);
        emailBatches.set(clientIp(req), attempts);
        const result = await emailService.sendGuestEmails({
          responses: getResponses(),
          mode: recipientMode,
          recipientIds: parameters.getAll('recipientIds'),
          subject,
          message,
          template
        });
        if (result.error) {
          return sendHtml(res, result.configured ? 400 : 503, dashboard(getResponses(), session.csrf, result.error));
        }
        const status = `Email delivery complete: ${result.sent} sent, ${result.failed} failed.`;
        return sendHtml(res, 200, dashboard(getResponses(), session.csrf, status));
      }).catch(() => sendHtml(res, 400, dashboard(getResponses(), session.csrf, 'The email request could not be processed. Please try again.')));
    }

    if (url.pathname === '/admin') {
      if (req.method !== 'GET') return sendHtml(res, 405, loginPage('Method not allowed.'));
      if (!session) return redirect(res, '/admin/login');
      return sendHtml(res, 200, dashboard(getResponses(), session.csrf));
    }
    return true;
  }

  return { handle, hasSession };
}

module.exports = { createAdminSite };
