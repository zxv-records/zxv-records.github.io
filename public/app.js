const appEl = document.getElementById('app');
const headerEl = document.getElementById('header');
const footerEl = document.getElementById('footer');
const toastEl = document.getElementById('toast');

const state = {
  user: null,
  config: { discord_invite: 'https://discord.gg/5DrEKyrQg', year: new Date().getFullYear() },
  lastDone: null,
  ownerTab: 'overview',
  ownerChannelId: null,
  ownerData: null,
  ownerSettings: null,
  ownerAnnouncements: null,
};

// ---------- small helpers ----------

const esc = (value = '') =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const svg = (inner) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const ICON = {
  google:
    '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.3 35.1 26.8 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.6 5.1C9.6 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z"/></svg>',
  discord:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>',
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  upload: svg('<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 20h16"/>'),
  download: svg('<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>'),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  x: svg('<path d="M6 6l12 12"/><path d="M18 6 6 18"/>'),
  check: svg('<path d="m5 12 5 5L20 7"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>'),
  users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  shield: svg('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
};

const fmtDate = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const fmtDateTime = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtSize = (bytes) => {
  const b = Number(bytes) || 0;
  if (b >= 1048576) return `${(b / 1048576).toFixed(1)} MB`;
  if (b >= 1024) return `${Math.round(b / 1024)} KB`;
  return `${b} B`;
};

function toast(message, kind = 'ok') {
  toastEl.textContent = message;
  toastEl.className = `toast show ${kind}`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toastEl.className = 'toast';
  }, 3400);
}

async function api(path, options = {}) {
  const res = await fetch(path, { credentials: 'same-origin', ...options });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // not JSON
  }
  if (!res.ok) throw new Error(data?.error || 'Something went wrong. Try again.');
  return data;
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function scrollToSection(id) {
  const tryScroll = () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if ((location.hash || '#/') === '#/') {
    requestAnimationFrame(() => setTimeout(tryScroll, 40));
  } else {
    location.hash = '#/';
    setTimeout(tryScroll, 160);
  }
}

// ---------- header / footer ----------

function renderHeader() {
  const u = state.user;
  const invite = state.config.discord_invite || 'https://discord.gg/5DrEKyrQg';
  let authArea;
  if (u) {
    const initial = (u.name || 'A').trim().charAt(0).toUpperCase();
    const primary =
      u.role === 'owner'
        ? '<a class="btn btn-primary btn-sm" href="#/owner">Owner dashboard</a>'
        : '<a class="btn btn-ghost btn-sm" href="#/releases">Artist dashboard</a><a class="btn btn-primary btn-sm" href="#/submit">Submit a release</a>';
    authArea = `${primary}<button class="btn btn-quiet btn-sm" id="logoutBtn" type="button" title="Log out"><span class="avatar">${esc(initial)}</span><span class="hide-sm">Log out</span></button>`;
  } else {
    authArea = '<a class="btn btn-ghost btn-sm" href="#/login">Log in</a><a class="btn btn-primary btn-sm" href="#/signup">Get started</a>';
  }
  headerEl.innerHTML = `
    <header class="site-header">
      <div class="container header-inner">
        <a class="brand" href="#/" aria-label="ZXV Records home">
          <img class="brand-logo" src="/logo.webp" alt="" width="36" height="36">
          <span class="brand-text">ZXV <em>RECORDS</em></span>
        </a>
        <nav class="main-nav" aria-label="Main">
          <button type="button" class="nav-link" data-scroll="how">How it works</button>
          <button type="button" class="nav-link" data-scroll="why">Why ZXV</button>
          <button type="button" class="nav-link" data-scroll="faq">FAQ</button>
        </nav>
        <div class="header-actions">
          <a class="btn btn-connect" href="${esc(invite)}" target="_blank" rel="noopener">${ICON.discord}<span>Connect</span></a>
          ${authArea}
        </div>
      </div>
    </header>`;
  headerEl.querySelectorAll('[data-scroll]').forEach((btn) => btn.addEventListener('click', () => scrollToSection(btn.dataset.scroll)));
  const logoutBtn = headerEl.querySelector('#logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await api('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore
      }
      state.user = null;
      state.ownerData = null;
      state.ownerSettings = null;
      state.ownerAnnouncements = null;
      state.lastDone = null;
      toast('Logged out.');
      go('#/');
    });
  }
}

function renderFooter() {
  const invite = state.config.discord_invite || 'https://discord.gg/5DrEKyrQg';
  const year = state.config.year || new Date().getFullYear();
  footerEl.innerHTML = `
    <footer class="site-footer">
      <div class="container footer-inner">
        <div class="footer-brand">
          <a class="brand" href="#/"><img class="brand-logo" src="/logo.webp" alt="" width="36" height="36"><span class="brand-text">ZXV <em>RECORDS</em></span></a>
          <p class="muted">Independent label. Professional releases. Real talent. Built for the Sound.</p>
        </div>
        <div class="footer-col">
          <h4>Label</h4>
          <a href="#/submit">Submit a release</a>
          <button type="button" class="link-btn" data-scroll="how">How it works</button>
          <button type="button" class="link-btn" data-scroll="faq">FAQ</button>
        </div>
        <div class="footer-col">
          <h4>Community</h4>
          <a href="${esc(invite)}" target="_blank" rel="noopener">Join us on Discord</a>
          <a href="#/releases">My releases</a>
          <a href="#/login">Log in</a>
        </div>
      </div>
      <div class="container footer-bottom">
        <span>© ${year} ZXV Records. All rights reserved.</span>
        <span class="footer-cp">℗ &amp; © ${year} ZXV RECORDS. All rights reserved.</span>
      </div>
    </footer>`;
  footerEl.querySelectorAll('[data-scroll]').forEach((btn) => btn.addEventListener('click', () => scrollToSection(btn.dataset.scroll)));
}

// ---------- home ----------

function homeView() {
  const year = state.config.year || new Date().getFullYear();
  const invite = state.config.discord_invite || 'https://discord.gg/5DrEKyrQg';

  const steps = [
    ['Create your artist account', 'Sign in with Google in one click. It takes a few seconds. ZXV Records accepts artist submissions only.'],
    ['Upload your release', 'Add your song in any audio format and your cover art in any image format. No format rules, no conversions.'],
    ['Add your real details', 'Enter your real name and the real name of every collaborator. We need these for release paperwork.'],
    ['We review and release', 'Our team checks your track and sends it to every major store. You keep 80% of what it earns.'],
  ];

  const features = [
    [ICON.music, '80 / 20 split', 'Artists keep 80% of royalties. We take 20%. No setup fee. No yearly fee.'],
    [ICON.shield, 'Your rights stay yours', 'You own your master and your work. ZXV Records only distributes it.'],
    [ICON.upload, 'Any format accepted', 'WAV, MP3, FLAC, AIFF, OGG, M4A, ZIP or anything else. Cover art in JPG, PNG, WEBP, GIF or any image format.'],
    [ICON.discord, 'Real support', 'Talk to the label directly on Discord. Real people, real answers.'],
  ];

  const faqs = [
    ['What audio formats can I upload?', 'Any format. WAV, MP3, FLAC, AIFF, OGG, M4A or a ZIP file. There are no format requirements.'],
    ['What about cover art?', 'Any image format is fine. JPG, PNG, WEBP, GIF, BMP or anything else. Just make sure the image is clear.'],
    ['Why do you need my real name?', 'Stores and royalty agencies need the legal names of the artist and every collaborator. Add your real name on the form and a real name for each collaborator.'],
    ['Can I change the ℗ & © line?', `No. The line "℗ & © ${year} ZXV RECORDS. All rights reserved." is set by the label and locked on the form.`],
    ['How much does it cost?', 'Nothing up front. ZXV Records takes 20% of royalties. You keep 80%.'],
    ['Do you accept labels or distributors?', 'No. ZXV Records accepts artist submissions only.'],
  ];

  return `
  <section class="hero">
    <div class="hero-glow" aria-hidden="true"></div>
    <div class="container hero-inner">
      <div class="hero-copy">
        <p class="eyebrow">Independent music label · Worldwide distribution</p>
        <h1>Release your music.<br><span class="accent">Keep 80%</span> of your royalties.</h1>
        <p class="lead">ZXV Records is an independent label for real talent. Send us your track in any format. We review it, release it to Spotify, Apple Music, TikTok and 180+ stores, and you keep 80% of what it earns.</p>
        <div class="hero-cta">
          <a class="btn btn-primary btn-lg" href="#/submit">Submit your song</a>
          <a class="btn btn-ghost btn-lg" href="${esc(invite)}" target="_blank" rel="noopener">${ICON.discord} Join our Discord</a>
        </div>
        <p class="hero-note">Free to submit. No hidden fees. You stay the owner of your music.</p>
      </div>
      <div class="hero-visual" aria-hidden="true">
        <div class="release-mock">
          <div class="mock-top">
            <span class="mock-badge">NOW ACCEPTING DEMOS</span>
            <span class="mock-live"><i></i>LIVE</span>
          </div>
          <div class="mock-cover"><img src="/hero-cover.jpg" alt=""></div>
          <div class="mock-info">
            <div><strong>Your next single</strong><span>You · ZXV Records</span></div>
            <div class="mock-play">▶</div>
          </div>
          <div class="mock-bar"><span></span></div>
          <div class="mock-cp">℗ &amp; © ${year} ZXV RECORDS. All rights reserved.</div>
        </div>
      </div>
    </div>
  </section>

  <section class="stats-band">
    <div class="container stats-grid">
      <div class="stat"><strong>80%</strong><span>Royalties you keep</span></div>
      <div class="stat"><strong>20%</strong><span>Label share. Nothing more.</span></div>
      <div class="stat"><strong>180+</strong><span>Stores and platforms</span></div>
      <div class="stat"><strong>Any</strong><span>Audio and image format</span></div>
    </div>
  </section>

  <section class="section" id="how">
    <div class="container">
      <p class="eyebrow">How it works</p>
      <h2 class="section-title">From your demo to every platform in four steps.</h2>
      <div class="steps-grid">
        ${steps
          .map(
            ([title, text], i) => `
          <div class="step-card">
            <span class="step-num">0${i + 1}</span>
            <h3>${esc(title)}</h3>
            <p class="muted">${esc(text)}</p>
          </div>`,
          )
          .join('')}
      </div>
    </div>
  </section>

  <section class="section section-alt" id="why">
    <div class="container">
      <p class="eyebrow">Why ZXV Records</p>
      <h2 class="section-title">Built for artists. Built for the sound.</h2>
      <div class="features-grid">
        ${features
          .map(
            ([icon, title, text]) => `
          <div class="feature-card">
            <span class="feature-icon">${icon}</span>
            <h3>${esc(title)}</h3>
            <p class="muted">${esc(text)}</p>
          </div>`,
          )
          .join('')}
      </div>
      <div class="cp-banner">
        <div>
          <p class="eyebrow">Rights line</p>
          <h2>One fixed label line. No surprises.</h2>
          <p class="muted">Every ZXV Records release carries the same rights line. It is locked by the label and cannot be changed on the upload form.</p>
        </div>
        <div class="cp-lock-demo">${ICON.lock}<span>℗ &amp; © ${year} ZXV RECORDS. All rights reserved.</span><em>Locked</em></div>
      </div>
    </div>
  </section>

  <section class="section" id="faq">
    <div class="container narrow">
      <p class="eyebrow">FAQ</p>
      <h2 class="section-title">Questions, answered.</h2>
      <div class="faq-list">
        ${faqs
          .map(
            ([q, a]) => `
          <details class="faq-item">
            <summary>${esc(q)}</summary>
            <p class="muted">${esc(a)}</p>
          </details>`,
          )
          .join('')}
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <div class="cta-band">
        <div>
          <h2>Got a song ready?</h2>
          <p class="muted">Send it to ZXV Records today. It takes about two minutes.</p>
        </div>
        <div class="hero-cta">
          <a class="btn btn-primary btn-lg" href="#/submit">Submit your song</a>
          <a class="btn btn-ghost btn-lg" href="${esc(invite)}" target="_blank" rel="noopener">${ICON.discord} Connect on Discord</a>
        </div>
      </div>
    </div>
  </section>`;
}

// ---------- auth ----------

function authView(mode) {
  if (state.user) {
    go(state.user.role === 'owner' ? '#/owner' : '#/submit');
    return null;
  }
  const isLogin = mode === 'login';
  const googleEnabled = Boolean(state.config.google_login);
  const googleBlock = googleEnabled
    ? `<a class="btn btn-google btn-lg btn-block" href="/api/auth/google">${ICON.google}<span>Continue with Google</span></a>
       <div class="auth-divider"><span>or use email and password</span></div>`
    : '<div class="alert info auth-google-note">Google login is not set up on this server yet. Use email and password for now.</div>';
  return `
  <section class="auth-page">
    <div class="container narrow">
      <div class="auth-card card">
        <p class="eyebrow">${isLogin ? 'Welcome back' : 'Artist account'}</p>
        <h1>${isLogin ? 'Log in to your account.' : 'Create your artist account.'}</h1>
        <p class="muted">${isLogin ? 'Use your Google account, or the email and password of your ZXV Records account.' : 'Artists only. Labels and distributors are not accepted.'}</p>
        ${googleBlock}
        <form id="authForm" class="form-stack" novalidate>
          ${isLogin ? '' : '<label class="field"><span>Name <em>*</em></span><input name="name" autocomplete="name" placeholder="Your name" required></label>'}
          <label class="field"><span>Email <em>*</em></span><input name="email" type="email" autocomplete="email" placeholder="you@email.com" required></label>
          <label class="field"><span>Password <em>*</em></span><input name="password" type="password" autocomplete="${isLogin ? 'current-password' : 'new-password'}" placeholder="${isLogin ? 'Your password' : 'At least 8 characters'}" required minlength="8"></label>
          <div id="authError" class="alert error" hidden></div>
          <button class="btn btn-primary btn-lg btn-block" type="submit" id="authBtn">${isLogin ? 'Log in' : 'Create account'}</button>
        </form>
        <p class="auth-switch">${isLogin ? 'New to ZXV Records? <a href="#/signup">Create an account</a>' : 'Already have an account? <a href="#/login">Log in</a>'}</p>
      </div>
    </div>
  </section>`;
}

function wireAuth(mode) {
  const form = document.getElementById('authForm');
  if (!form) return;
  const isLogin = mode === 'login';
  const errorEl = document.getElementById('authError');
  const btn = document.getElementById('authBtn');
  const googleError = new URLSearchParams(location.hash.split('?')[1] || '').get('error');
  if (googleError) {
    const messages = {
      google_not_configured: 'Google login is not set up on the server yet.',
      google_denied: 'Google login was cancelled.',
      google_state: 'Google login expired. Try again.',
      google_email: 'Google did not share a verified email address.',
      google_failed: 'Google login failed. Try again.',
    };
    errorEl.textContent = messages[googleError] || messages.google_failed;
    errorEl.hidden = false;
    history.replaceState(null, '', location.pathname + '#/' + (isLogin ? 'login' : 'signup'));
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(form).entries());
    errorEl.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Please wait…';
    try {
      const data = await api(isLogin ? '/api/auth/login' : '/api/auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      state.user = data.user;
      toast(data.user.role === 'owner' ? 'Welcome to the owner dashboard.' : isLogin ? `Welcome back, ${data.user.name.split(' ')[0]}!` : 'Account created. Welcome to ZXV Records!');
      go(data.user.role === 'owner' ? '#/owner' : '#/submit');
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
      btn.disabled = false;
      btn.textContent = isLogin ? 'Log in' : 'Create account';
    }
  });
}

// ---------- submit release ----------

const GENRES = ['Phonk', 'Hip-Hop / Rap', 'Trap', 'Drill', 'Electronic / EDM', 'House', 'Techno', 'Pop', 'R&B', 'Rock', 'Indie', 'Lo-Fi', 'Afrobeat', 'Dancehall', 'Reggae', 'Country', 'Metal', 'Jazz', 'Classical', 'Other'];
const LANGUAGES = ['English', 'Hindi', 'Spanish', 'Portuguese', 'French', 'German', 'Arabic', 'Punjabi', 'Urdu', 'Indonesian', 'Korean', 'Japanese', 'Russian', 'Other'];
const COLLAB_ROLES = ['Featured artist', 'Producer', 'Songwriter', 'Composer', 'Mixing engineer', 'Mastering engineer', 'Vocalist', 'Other'];

function selectOptions(list, placeholder) {
  return `<option value="">${esc(placeholder)}</option>` + list.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
}

function collabRowHtml() {
  return `
  <div class="collab-row">
    <label class="field"><span>Artist / stage name <em>*</em></span><input class="c-name" placeholder="e.g. DJ ZXV"></label>
    <label class="field"><span>Real name <em>*</em></span><input class="c-real" placeholder="Legal name"></label>
    <label class="field"><span>Role</span><select class="c-role">${selectOptions(COLLAB_ROLES, 'Choose a role')}</select></label>
    <label class="field"><span>Email <small>(optional)</small></span><input class="c-email" type="email" placeholder="name@email.com"></label>
    <button type="button" class="icon-btn remove-collab" aria-label="Remove collaborator" title="Remove">${ICON.x}</button>
  </div>`;
}

function submitView() {
  if (!state.user) {
    go('#/login');
    return null;
  }
  const year = state.config.year || new Date().getFullYear();
  return `
  <section class="page-section">
    <div class="container form-container">
      <div class="page-head">
        <p class="eyebrow">Artist dashboard · Release submission</p>
        <h1>Send your song to ZXV Records.</h1>
        <p class="lead">Fill in the artist details, upload your audio and cover art, and add every collaborator. Any audio and image format is accepted.</p>
      </div>
      <form id="submitForm" class="form-grid" novalidate>
        <section class="card">
          <div class="card-head">
            <span class="step-dot">1</span>
            <div><h2>Artist details</h2><p class="muted">Who is releasing this song.</p></div>
          </div>
          <div class="row-2">
            <label class="field"><span>Artist / stage name <em>*</em></span><input name="artist_name" required placeholder="e.g. DJ ZXV"></label>
            <label class="field"><span>Real name <em>*</em></span><input name="real_name" required placeholder="Your legal name" autocomplete="name"><small>Required. We use it for distribution paperwork.</small></label>
          </div>
          <label class="field"><span>Contact email <em>*</em></span><input type="email" name="contact_email" required value="${esc(state.user.email)}"></label>
        </section>

        <section class="card">
          <div class="card-head">
            <span class="step-dot">2</span>
            <div><h2>Release details</h2><p class="muted">Info about the song.</p></div>
          </div>
          <label class="field"><span>Song title <em>*</em></span><input name="song_title" required placeholder="e.g. Midnight Drive"></label>
          <div class="row-3">
            <label class="field"><span>Genre</span><select name="genre">${selectOptions(GENRES, 'Choose a genre')}</select></label>
            <label class="field"><span>Language</span><select name="language">${selectOptions(LANGUAGES, 'Choose a language')}</select></label>
            <label class="field"><span>Release date <small>(optional)</small></span><input type="date" name="release_date"></label>
          </div>
          <div class="field">
            <span>Explicit lyrics?</span>
            <div class="radio-row">
              <label class="radio-chip"><input type="radio" name="explicit" value="no" checked><span>No</span></label>
              <label class="radio-chip"><input type="radio" name="explicit" value="yes"><span>Yes</span></label>
            </div>
          </div>
          <label class="field"><span>Notes for the label <small>(optional)</small></span><textarea name="notes" rows="3" placeholder="Anything we should know about this release?"></textarea></label>
        </section>

        <section class="card">
          <div class="card-head">
            <span class="step-dot">3</span>
            <div><h2>Audio files</h2><p class="muted">Add one or more audio files. Any format is accepted.</p></div>
          </div>
          <div class="dropzone" id="audioDrop">
            <input type="file" id="audioInput" multiple hidden>
            <span class="drop-icon">${ICON.upload}</span>
            <strong>Drop your audio files here or click to browse</strong>
            <span class="muted">Any format: WAV, MP3, FLAC, AIFF, OGG, M4A, ZIP and more. Up to ${12} files, 500 MB each.</span>
          </div>
          <ul class="file-list" id="audioList"></ul>
        </section>

        <section class="card">
          <div class="card-head">
            <span class="step-dot">4</span>
            <div><h2>Cover art</h2><p class="muted">Add your cover image. Any image format is accepted.</p></div>
          </div>
          <div class="dropzone dropzone-cover" id="coverDrop">
            <input type="file" id="coverInput" hidden>
            <span class="drop-icon">${ICON.image}</span>
            <strong>Drop your cover art here or click to browse</strong>
            <span class="muted">Any image format: JPG, PNG, WEBP, GIF, BMP and more.</span>
          </div>
          <ul class="file-list" id="coverList"></ul>
        </section>

        <section class="card">
          <div class="card-head">
            <span class="step-dot">5</span>
            <div><h2>Collaborators</h2><p class="muted">Everyone who worked on the song. Each collaborator needs an artist name and a real name.</p></div>
          </div>
          <div id="collabRows" class="collab-rows"></div>
          <button type="button" class="btn btn-ghost" id="addCollab">${ICON.plus} Add collaborator</button>
          <p class="hint">No collaborators? Leave this empty.</p>
        </section>

        <section class="card">
          <div class="card-head">
            <span class="step-dot">6</span>
            <div><h2>Rights line</h2><p class="muted">Fixed by the label.</p></div>
          </div>
          <div class="field">
            <span>℗ &amp; © line</span>
            <div class="cp-locked">
              <input value="℗ &amp; © ${year} ZXV RECORDS. All rights reserved." readonly disabled aria-label="Rights line (locked)">
              <span class="lock-tag">${ICON.lock} Locked</span>
            </div>
            <small>This line is set by ZXV Records and cannot be changed.</small>
          </div>
        </section>

        <div class="form-actions">
          <div id="formError" class="alert error" hidden></div>
          <p class="hint">By submitting you confirm the details are correct and you have the rights to release this song.</p>
          <button type="submit" class="btn btn-primary btn-lg" id="submitBtn">Submit release</button>
        </div>
      </form>
    </div>
  </section>`;
}

function wireDrop(zone, input, listEl, multiple) {
  const show = () => {
    const files = [...input.files];
    listEl.innerHTML = files
      .map((f) => `<li class="file-pill">${ICON.file}<span class="file-name">${esc(f.name)}</span><span class="file-size">${fmtSize(f.size)}</span></li>`)
      .join('');
    zone.classList.toggle('has-files', files.length > 0);
  };
  zone.addEventListener('click', (e) => {
    if (e.target === input) return;
    input.click();
  });
  input.addEventListener('change', show);
  ['dragenter', 'dragover'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.add('dragging');
    }),
  );
  ['dragleave', 'drop'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.remove('dragging');
    }),
  );
  zone.addEventListener('drop', (e) => {
    const dropped = [...(e.dataTransfer?.files || [])];
    if (!dropped.length) return;
    const dt = new DataTransfer();
    if (multiple) {
      for (const f of [...input.files, ...dropped]) dt.items.add(f);
    } else {
      dt.items.add(dropped[0]);
    }
    input.files = dt.files;
    show();
  });
  show();
}

function mountSubmit() {
  const form = document.getElementById('submitForm');
  if (!form) return;
  const audioInput = document.getElementById('audioInput');
  const coverInput = document.getElementById('coverInput');
  const audioList = document.getElementById('audioList');
  const coverList = document.getElementById('coverList');
  wireDrop(document.getElementById('audioDrop'), audioInput, audioList, true);
  wireDrop(document.getElementById('coverDrop'), coverInput, coverList, false);

  const collabRows = document.getElementById('collabRows');
  document.getElementById('addCollab').addEventListener('click', () => {
    collabRows.insertAdjacentHTML('beforeend', collabRowHtml());
  });
  collabRows.addEventListener('click', (e) => {
    const btn = e.target.closest('.remove-collab');
    if (btn) btn.closest('.collab-row').remove();
  });

  const errorEl = document.getElementById('formError');
  const submitBtn = document.getElementById('submitBtn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEl.hidden = true;

    const fd = new FormData(form);
    const collaborators = [...collabRows.querySelectorAll('.collab-row')]
      .map((row) => ({
        name: row.querySelector('.c-name').value.trim(),
        real_name: row.querySelector('.c-real').value.trim(),
        role: row.querySelector('.c-role').value,
        email: row.querySelector('.c-email').value.trim(),
      }))
      .filter((c) => c.name || c.real_name || c.role || c.email);

    const data = new FormData();
    data.append('artist_name', fd.get('artist_name') || '');
    data.append('real_name', fd.get('real_name') || '');
    data.append('contact_email', fd.get('contact_email') || '');
    data.append('song_title', fd.get('song_title') || '');
    data.append('genre', fd.get('genre') || '');
    data.append('language', fd.get('language') || '');
    data.append('release_date', fd.get('release_date') || '');
    data.append('explicit', fd.get('explicit') || 'no');
    data.append('notes', fd.get('notes') || '');
    data.append('collaborators', JSON.stringify(collaborators));
    for (const f of audioInput.files) data.append('audio', f);
    if (coverInput.files[0]) data.append('cover', coverInput.files[0]);

    submitBtn.disabled = true;
    submitBtn.textContent = 'Uploading…';
    try {
      const result = await api('/api/submissions', { method: 'POST', body: data });
      state.lastDone = result;
      state.ownerData = null;
      toast('Release submitted.');
      go(`#/done/${result.id}`);
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.hidden = false;
      errorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit release';
    }
  });
}

function doneView(id) {
  const done = state.lastDone && String(state.lastDone.id) === String(id) ? state.lastDone : null;
  const cpLine = done?.cp_line || `℗ & © ${state.config.year || new Date().getFullYear()} ZXV RECORDS. All rights reserved.`;
  return `
  <section class="page-section">
    <div class="container narrow">
      <div class="card success-card">
        <span class="success-icon">${ICON.check}</span>
        <p class="eyebrow">Release received</p>
        <h1>Your song is with ZXV Records.</h1>
        <p class="muted">Release reference <strong>#${esc(id)}</strong>. Our team will review your song and contact you at your email. You can track it in My releases.</p>
        <div class="cp-readonly">${ICON.lock}<span>${esc(cpLine)}</span></div>
        <div class="hero-cta">
          <a class="btn btn-primary" href="#/releases">View my releases</a>
          <a class="btn btn-ghost" href="#/submit">Submit another release</a>
        </div>
      </div>
    </div>
  </section>`;
}

// ---------- my releases ----------

async function releasesView() {
  if (!state.user) {
    go('#/login');
    return null;
  }
  const { submissions } = await api('/api/submissions/my');
  if (!submissions.length) {
    return `
    <section class="page-section">
      <div class="container narrow">
        <div class="card center-card">
          <span class="success-icon">${ICON.music}</span>
          <h1>No releases yet.</h1>
          <p class="muted">Submit your first song to ZXV Records. It takes about two minutes.</p>
          <a class="btn btn-primary btn-lg" href="#/submit">Submit a release</a>
        </div>
      </div>
    </section>`;
  }
  return `
  <section class="page-section">
    <div class="container form-container">
      <div class="page-head page-head-row">
        <div>
          <p class="eyebrow">Artist dashboard · My releases</p>
          <h1>Your songs at ZXV Records.</h1>
        </div>
        <a class="btn btn-primary" href="#/submit">Submit a release</a>
      </div>
      <div class="release-list">
        ${submissions
          .map(
            (s) => `
          <article class="card release-card">
            <div class="release-top">
              <div>
                <span class="sub-ref">#${s.id}</span>
                <h2>${esc(s.song_title)}</h2>
                <p class="muted">${esc(s.artist_name)} · ${esc(s.real_name)}</p>
              </div>
              <span class="pill">${esc(fmtDate(s.created_at))}</span>
            </div>
            <div class="info-grid">
              <div><span>Genre</span><strong>${esc(s.genre || '-')}</strong></div>
              <div><span>Language</span><strong>${esc(s.language || '-')}</strong></div>
              <div><span>Release date</span><strong>${esc(s.release_date || 'Not set')}</strong></div>
              <div><span>Explicit</span><strong>${s.explicit ? 'Yes' : 'No'}</strong></div>
            </div>
            <div class="release-files">
              ${s.files
                .map(
                  (f) => `<span class="file-pill">${f.kind === 'cover' ? ICON.image : ICON.file}<span class="file-name">${esc(f.original_name)}</span><span class="file-size">${fmtSize(f.size)}</span></span>`,
                )
                .join('')}
            </div>
            ${
              s.collaborators.length
                ? `<div class="collab-list"><h4>Collaborators</h4>${s.collaborators
                    .map((c) => `<div class="collab-item"><strong>${esc(c.name)}</strong><span class="muted">${esc(c.real_name)}${c.role ? ` · ${esc(c.role)}` : ''}</span></div>`)
                    .join('')}</div>`
                : ''
            }
            <div class="cp-readonly">${ICON.lock}<span>${esc(s.cp_line)}</span></div>
          </article>`,
          )
          .join('')}
      </div>
    </div>
  </section>`;
}

// ---------- owner dashboard ----------

async function ownerView() {
  const u = state.user;
  if (!u) {
    go('#/login');
    return null;
  }
  if (u.role !== 'owner') {
    return `
    <section class="page-section">
      <div class="container narrow">
        <div class="card center-card">
          <h1>Owner access only.</h1>
          <p class="muted">This dashboard belongs to the ZXV Records owner account. Log in with the owner email to open it.</p>
          <a class="btn btn-primary" href="#/submit">Submit a release instead</a>
        </div>
      </div>
    </section>`;
  }

  appEl.innerHTML = `
    <section class="page-section owner-page">
      <div class="container">
        <div class="page-head">
          <p class="eyebrow">Owner dashboard</p>
          <h1>ZXV Records control room.</h1>
          <p class="lead">See every song sent to the label, download files, and send announcements to your Discord server.</p>
        </div>
        <div class="tabs" role="tablist">
          <button type="button" class="tab-btn" data-tab="overview">Overview</button>
          <button type="button" class="tab-btn" data-tab="submissions">Submissions</button>
          <button type="button" class="tab-btn" data-tab="announcements">Announcements</button>
        </div>
        <div id="ownerBody"><div class="card loading-card">Loading dashboard…</div></div>
      </div>
    </section>`;
  appEl.querySelectorAll('.tab-btn').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.ownerTab = btn.dataset.tab;
      renderOwnerTabs();
      renderOwnerBody();
    }),
  );
  renderOwnerTabs();

  try {
    if (!state.ownerData) {
      const [data, settings, anns] = await Promise.all([
        api('/api/owner/submissions'),
        api('/api/owner/settings'),
        api('/api/owner/announcements'),
      ]);
      state.ownerData = data;
      state.ownerSettings = settings;
      state.ownerAnnouncements = anns.announcements;
    }
  } catch (err) {
    const body = document.getElementById('ownerBody');
    if (body) body.innerHTML = `<div class="alert error">${esc(err.message)}</div>`;
    return null;
  }
  renderOwnerBody();
  return null;
}

function renderOwnerTabs() {
  appEl.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.ownerTab);
    btn.setAttribute('aria-selected', btn.dataset.tab === state.ownerTab ? 'true' : 'false');
  });
}

function infoCell(label, value) {
  return `<div><span>${esc(label)}</span><strong>${esc(value ?? '-')}</strong></div>`;
}

function ownerSubCard(s) {
  return `
  <details class="sub-card">
    <summary>
      <div class="sub-summary-main">
        <span class="sub-ref">#${s.id}</span>
        <div>
          <strong>${esc(s.song_title)}</strong>
          <span class="muted"> · ${esc(s.artist_name)} · ${esc(s.real_name)}</span>
        </div>
      </div>
      <div class="sub-summary-meta">
        <span class="pill">${s.files.length} file${s.files.length === 1 ? '' : 's'}</span>
        <span class="pill">${s.collaborators.length} collab${s.collaborators.length === 1 ? '' : 's'}</span>
        <span class="muted">${esc(fmtDate(s.created_at))}</span>
      </div>
    </summary>
    <div class="sub-body">
      <div class="sub-actions">
        <a class="btn btn-primary btn-sm" href="${s.zip_url}">${ICON.download} Download release ZIP</a>
        ${s.files
          .map(
            (f) => `<a class="btn btn-ghost btn-sm" href="${f.url}">${ICON.download} ${f.kind === 'cover' ? 'Cover' : 'Audio'}: ${esc(f.original_name)}</a>`,
          )
          .join('')}
      </div>
      <div class="info-grid">
        ${infoCell('Artist name', s.artist_name)}
        ${infoCell('Real name', s.real_name)}
        ${infoCell('Contact email', s.contact_email)}
        ${infoCell('Account email', s.user_email)}
        ${infoCell('Genre', s.genre || '-')}
        ${infoCell('Language', s.language || '-')}
        ${infoCell('Release date', s.release_date || 'Not set')}
        ${infoCell('Explicit', s.explicit ? 'Yes' : 'No')}
        ${infoCell('Submitted', fmtDateTime(s.created_at))}
      </div>
      <div class="cp-readonly sub-cp">${ICON.lock}<span>${esc(s.cp_line)}</span></div>
      ${
        s.collaborators.length
          ? `<div class="collab-list"><h4>Collaborators</h4>${s.collaborators
              .map(
                (c) => `<div class="collab-item"><strong>${esc(c.name)}</strong><span class="muted">Real name: ${esc(c.real_name)}${c.role ? ` · ${esc(c.role)}` : ''}${c.email ? ` · ${esc(c.email)}` : ''}</span></div>`,
              )
              .join('')}</div>`
          : '<p class="muted small">No collaborators listed.</p>'
      }
      ${
        s.notes
          ? `<div class="notes-box"><h4>Notes for the label</h4><p>${esc(s.notes)}</p></div>`
          : ''
      }
      <div class="owner-files">
        <h4>Files</h4>
        ${s.files
          .map(
            (f) => `<div class="owner-file-row"><span class="pill">${esc(f.kind)}</span><span class="file-name">${esc(f.original_name)}</span><span class="file-size">${fmtSize(f.size)}</span><a class="btn btn-quiet btn-sm" href="${f.url}">Download</a></div>`,
          )
          .join('')}
      </div>
    </div>
  </details>`;
}

function renderOwnerBody() {
  const body = document.getElementById('ownerBody');
  if (!body || !state.ownerData) return;
  const { stats, submissions } = state.ownerData;

  if (state.ownerTab === 'overview') {
    const recent = submissions.slice(0, 5);
    body.innerHTML = `
      <div class="stats-grid owner-stats">
        <div class="stat stat-card"><strong>${stats.submissions}</strong><span>Total song submissions</span></div>
        <div class="stat stat-card"><strong>${stats.artists}</strong><span>Registered artists</span></div>
        <div class="stat stat-card"><strong>${stats.submitted_artists || 0}</strong><span>Artists who submitted</span></div>
        <div class="stat stat-card"><strong>${stats.this_month}</strong><span>This month</span></div>
        <div class="stat stat-card"><strong>${stats.audio_files}</strong><span>Audio files</span></div>
        <div class="stat stat-card"><strong>${stats.cover_files}</strong><span>Cover art files</span></div>
      </div>
      <section class="card">
        <div class="card-row">
          <h2>Latest submissions</h2>
          <a class="btn btn-ghost btn-sm" href="/api/owner/submissions.csv">${ICON.download} Download all (CSV)</a>
        </div>
        ${
          recent.length
            ? `<div class="recent-list">${recent
                .map(
                  (s) => `
              <div class="recent-row">
                <div><span class="sub-ref">#${s.id}</span><strong>${esc(s.song_title)}</strong><span class="muted"> · ${esc(s.artist_name)} · ${esc(s.real_name)}</span></div>
                <div class="recent-meta"><span class="muted">${esc(fmtDate(s.created_at))}</span><a class="btn btn-ghost btn-sm" href="${s.zip_url}">${ICON.download} ZIP</a></div>
              </div>`,
                )
                .join('')}</div>`
            : '<p class="muted">No submissions yet. Share your submission link with artists.</p>'
        }
      </section>`;
    return;
  }

  if (state.ownerTab === 'submissions') {
    body.innerHTML = `
      <div class="card-row toolbar">
        <p class="muted">${submissions.length} release${submissions.length === 1 ? '' : 's'} · newest first</p>
        <div class="inline-actions">
          <a class="btn btn-ghost btn-sm" href="/api/owner/submissions.csv">${ICON.download} Download all (CSV)</a>
          <button class="btn btn-ghost btn-sm" id="refreshOwner" type="button">Refresh</button>
        </div>
      </div>
      ${
        submissions.length
          ? `<div class="sub-list">${submissions.map(ownerSubCard).join('')}</div>`
          : '<div class="card"><p class="muted">No submissions yet.</p></div>'
      }`;
    document.getElementById('refreshOwner')?.addEventListener('click', async () => {
      state.ownerData = null;
      await ownerView();
    });
    return;
  }

  // announcements
  const settings = state.ownerSettings || { bot_configured: false, channel_id: '', channel_name: '', channel_source: null, webhook_configured: false, webhook_source: null };
  const anns = state.ownerAnnouncements || [];
  const annHistoryHtml = (list) =>
    list.length
      ? `<div class="ann-list">${list
          .map(
            (a) => `
          <div class="ann-item">
            <div class="ann-head">
              <strong>${esc(a.title || 'Announcement')}</strong>
              <span class="pill ${a.ok ? 'ok' : 'bad'}">${a.ok ? 'Sent' : 'Failed'}</span>
              <span class="muted">${esc(fmtDateTime(a.created_at))}</span>
            </div>
            <p class="ann-msg">${esc(a.message)}</p>
            ${!a.ok && a.error ? `<p class="ann-err">${esc(a.error)}</p>` : ''}
          </div>`,
          )
          .join('')}</div>`
      : '<p class="muted" id="annEmpty">No announcements sent yet.</p>';
  const botReady = Boolean(settings.bot_configured && settings.channel_id);
  const statusPill = botReady
    ? `<span class="pill ok">● Bot connected${settings.channel_name ? ` · #${esc(settings.channel_name)}` : ''}${settings.channel_source === 'env' ? ' (server setting)' : ''}</span>`
    : settings.webhook_configured
      ? `<span class="pill ok">● Webhook connected${settings.webhook_source === 'env' ? ' (server setting)' : ''}</span>`
      : !settings.bot_configured
        ? '<span class="pill bad">● Bot token missing on server</span>'
        : '<span class="pill warn">● Channel not set</span>';
  body.innerHTML = `
    <div class="two-col">
      <section class="card">
        <h2>Send an announcement</h2>
        <p class="muted">Your ZXV Records bot posts this in your Discord announcement channel.</p>
        <label class="field"><span>Title <small>(optional)</small></span><input id="annTitle" placeholder="e.g. New release this Friday" maxlength="200"></label>
        <label class="field"><span>Message <em>*</em></span><textarea id="annMessage" rows="5" placeholder="Write your announcement…" maxlength="1800"></textarea></label>
        <div id="annError" class="alert error" hidden></div>
        <button class="btn btn-primary" id="annSendBtn" type="button">${ICON.discord} Send to Discord</button>
      </section>
      <section class="card">
        <div class="card-row"><h2>Discord bot</h2>${statusPill}</div>
        <p class="muted">Paste the ID of your announcement channel. The bot posts there. The bot must be in your server and have permission to send messages in that channel.</p>
        <label class="field"><span>Announcement channel ID</span><input id="channelIdInput" value="${esc(settings.channel_id || '')}" placeholder="e.g. 1234567890123456789" inputmode="numeric" autocomplete="off"></label>
        <div class="inline-actions">
          <button class="btn btn-primary" id="channelSaveBtn" type="button">Save channel</button>
          <button class="btn btn-ghost" id="channelClearBtn" type="button">Remove</button>
        </div>
        <details class="how-webhook">
          <summary>How do I find my channel ID?</summary>
          <ol>
            <li>In Discord, open Settings → Advanced and turn on Developer Mode.</li>
            <li>Right-click your announcement channel and click Copy Channel ID.</li>
            <li>Paste the number here and click Save channel.</li>
          </ol>
        </details>
        <details class="how-webhook">
          <summary>Use a webhook instead (optional)</summary>
          <p class="muted small">If the bot is not ready yet, announcements can go through a channel webhook. The bot is used first when both are set.</p>
          <label class="field"><span>Webhook URL</span><input id="webhookInput" type="url" placeholder="https://discord.com/api/webhooks/…" autocomplete="off"></label>
          <div class="inline-actions">
            <button class="btn btn-ghost btn-sm" id="webhookSaveBtn" type="button">Save webhook</button>
            <button class="btn btn-ghost btn-sm" id="webhookClearBtn" type="button">Remove webhook</button>
          </div>
        </details>
      </section>
    </div>
    <section class="card">
      <h2>Recent announcements</h2>
      <div id="annHistory">${annHistoryHtml(anns)}</div>
    </section>`;

  const saveSettings = async (payload, okMessage) => {
    try {
      state.ownerSettings = await api('/api/owner/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      toast(okMessage);
      renderOwnerBody();
    } catch (err) {
      toast(err.message, 'bad');
    }
  };
  const channelIdInput = document.getElementById('channelIdInput');
  document.getElementById('channelSaveBtn').addEventListener('click', () => saveSettings({ channel_id: channelIdInput.value.trim() }, 'Channel saved.'));
  document.getElementById('channelClearBtn').addEventListener('click', () => saveSettings({ channel_id: '' }, 'Channel removed.'));
  const webhookInput = document.getElementById('webhookInput');
  document.getElementById('webhookSaveBtn').addEventListener('click', () => saveSettings({ webhook_url: webhookInput.value.trim() }, 'Webhook saved.'));
  document.getElementById('webhookClearBtn').addEventListener('click', () => saveSettings({ webhook_url: '' }, 'Webhook removed.'));

  const sendBtn = document.getElementById('annSendBtn');
  const annError = document.getElementById('annError');
  sendBtn.addEventListener('click', async () => {
    const title = document.getElementById('annTitle').value.trim();
    const message = document.getElementById('annMessage').value.trim();
    annError.hidden = true;
    if (!message) {
      annError.textContent = 'Write an announcement first.';
      annError.hidden = false;
      return;
    }
    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending…';
    try {
      await api('/api/owner/announce', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, message }),
      });
      toast('Announcement sent to Discord.');
      state.ownerTab = 'announcements';
      const annsResp = await api('/api/owner/announcements');
      state.ownerAnnouncements = annsResp.announcements;
      renderOwnerBody();
    } catch (err) {
      annError.textContent = err.message;
      annError.hidden = false;
      sendBtn.disabled = false;
      sendBtn.textContent = 'Send to Discord';
      try {
        const annsResp = await api('/api/owner/announcements');
        state.ownerAnnouncements = annsResp.announcements;
        const history = document.getElementById('annHistory');
        if (history) history.innerHTML = annHistoryHtml(state.ownerAnnouncements);
      } catch {
        // ignore
      }
    }
  });
}

// ---------- router ----------

function notFoundView() {
  return `
  <section class="page-section">
    <div class="container narrow">
      <div class="card center-card">
        <h1>Page not found.</h1>
        <p class="muted">That page does not exist.</p>
        <a class="btn btn-primary" href="#/">Back to home</a>
      </div>
    </div>
  </section>`;
}

async function render() {
  const raw = (location.hash || '#/').replace(/^#/, '') || '/';
  const path = raw.split('?')[0] || '/';

  renderHeader();
  renderFooter();

  let html;
  try {
    if (path === '/') html = homeView();
    else if (path === '/login') html = authView('login');
    else if (path === '/signup') html = authView('signup');
    else if (path === '/submit') html = submitView();
    else if (path.startsWith('/done/')) html = doneView(path.split('/')[2]);
    else if (path === '/releases') html = await releasesView();
    else if (path === '/owner') {
      await ownerView();
      return;
    } else html = notFoundView();
  } catch (err) {
    html = `
    <section class="page-section">
      <div class="container narrow">
        <div class="card center-card">
          <h1>Something went wrong.</h1>
          <p class="muted">${esc(err.message || 'Try again.')}</p>
          <a class="btn btn-primary" href="#/">Back to home</a>
        </div>
      </div>
    </section>`;
  }

  if (html != null) appEl.innerHTML = html;
  if (path === '/login') wireAuth('login');
  else if (path === '/signup') wireAuth('signup');
  else if (path === '/submit') mountSubmit();
  window.scrollTo({ top: 0 });
}

async function boot() {
  try {
    const [config, me] = await Promise.all([
      api('/api/config'),
      fetch('/api/me', { credentials: 'same-origin' }).then((r) => r.json()),
    ]);
    state.config = { ...state.config, ...config };
    state.user = me.user || null;
  } catch {
    // use defaults when offline
  }
  window.addEventListener('hashchange', render);
  await render();
}

boot();
