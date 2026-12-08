const measurementId = 'G-0BHF3SME04';
const host = 'paycheck.kairodevlab.com';
const preferenceKey = 'calculator-analytics';
const disableKey = 'ga-disable-' + measurementId;
const panel = document.getElementById('analytics-choice');
const settings = document.getElementById('analytics-settings');
let enabled = false;
let initialized = false;
let reportedEstimate = false;

function tag() {
  window.dataLayer.push(arguments);
}

function enable() {
  enabled = true;
  window[disableKey] = false;
  if (initialized) {
    tag('consent', 'update', {analytics_storage: 'granted'});
    return;
  }
  initialized = true;
  window.dataLayer = window.dataLayer || [];
  tag('consent', 'default', {
    analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  });
  tag('js', new Date());
  tag('config', measurementId, {
    page_location: document.querySelector('link[rel="canonical"]').href,
    page_referrer: document.referrer ? new URL(document.referrer).origin : '',
    cookie_domain: 'none',
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
  document.head.append(script);
}

function disable() {
  enabled = false;
  window[disableKey] = true;
  if (initialized) tag('consent', 'update', {analytics_storage: 'denied'});
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.trim().split('=')[0];
    if (name === '_ga' || name === '_ga_' + measurementId.slice(2)) {
      document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
    }
  }
}

export function recordEstimate() {
  if (enabled && !reportedEstimate) {
    reportedEstimate = true;
    tag('event', 'estimate_updated');
  }
}

if (location.origin === 'https://' + host) {
  settings.hidden = false;
  let preference;
  try { preference = localStorage.getItem(preferenceKey); } catch {}
  if (preference === 'yes') enable();
  else panel.hidden = preference === 'no';
  settings.addEventListener('click', () => {
    panel.hidden = false;
    panel.querySelector('button').focus();
  });
  panel.addEventListener('click', event => {
    const choice = event.target.closest('[data-analytics]')?.dataset.analytics;
    if (!choice) return;
    try { localStorage.setItem(preferenceKey, choice); } catch {}
    if (choice === 'yes') enable();
    else disable();
    panel.hidden = true;
    (document.querySelector('[data-mode][aria-pressed="true"]') || document.querySelector('.topbar a')).focus({preventScroll:true});
  });
}
