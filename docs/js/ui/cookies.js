// Банерът за бисквитките на Google Analytics и самото му зареждане.
// Google Analytics се зарежда само след "Приемам" - преди избор и при отказ към Google не
// се праща нищо. Изборът се пита веднъж и се помни (localStorage nvo-cookies: yes / no);
// бутонът "Променете избора си" в За проекта ([data-cookies]) отваря банера отново.
const KEY = 'nvo-cookies';
const GA_ID = 'G-V0P6LBF76F';
const GA_OFF = 'ga-disable-' + GA_ID;
// Само на истинския адрес: локалният преглед и чуждите копия на сайта не влизат в статистиката.
const LIVE_HOST = 'ivandavidov.github.io';

let gaLoaded = false;
let banner = null;
let sizeObserver = null;

/** 'yes', 'no', null (още няма избор) или undefined, ако хранилището е забранено. */
function readChoice() {
  try {
    return localStorage.getItem(KEY);
  } catch (e) {
    return undefined;
  }
}

function saveChoice(choice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch (e) {
    // няма къде да се запомни - изборът важи само за тази страница
  }
}

function gtag() {
  window.dataLayer.push(arguments);
}

function startAnalytics() {
  if (window.location.hostname !== LIVE_HOST) {
    return;
  }
  window[GA_OFF] = false;
  if (gaLoaded) {
    return;
  }
  gaLoaded = true;
  window.dataLayer = window.dataLayer || [];
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  gtag('js', new Date());
  gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.append(script);
}

function stopAnalytics() {
  // Спира новите събития и бисквитки. Събитие отпреди отказа (например превъртане), което
  // скриптът на Google вече е приел, може да тръгне до няколко секунди след него.
  window[GA_OFF] = true;
  const host = window.location.hostname;
  ['_ga', '_ga_' + GA_ID.slice(2)].forEach((name) => {
    ['', ';domain=' + host].forEach((domain) => {
      document.cookie = name + '=;path=/;max-age=0' + domain;
    });
  });
}

function applyChoice(choice) {
  if (choice === 'yes') {
    startAnalytics();
  } else {
    stopAnalytics();
  }
}

function closeBanner() {
  if (!banner) {
    return;
  }
  sizeObserver.disconnect();
  banner.remove();
  banner = null;
  document.documentElement.style.removeProperty('--cookies-h');
}

/** opener - бутонът, който е отворил банера; след избора фокусът се връща на него. */
function openBanner(detailsUrl, opener) {
  if (!banner) {
    banner = document.createElement('section');
    banner.className = 'cookies no-print';
    banner.setAttribute('aria-labelledby', 'cookies-title');
    banner.innerHTML = `
      <div class="cookies__text">
        <p class="cookies__title" id="cookies-title" tabindex="-1">Ще опитате ли безглутенови бисквитки?</p>
        <p>С тях Google Analytics брои посещенията и показва кои страници се ползват. Не са за реклама и сайтът работи и без тях. <a href="${detailsUrl}">Подробности</a></p>
      </div>
      <div class="cookies__actions">
        <span class="cookies__hint" id="cookies-hint">Препоръка на готвача</span>
        <button type="button" class="btn" data-choice="no">Не, благодаря</button>
        <button type="button" class="btn btn--primary" data-choice="yes" aria-describedby="cookies-hint">Приемам</button>
      </div>`;
    // Преди заглавната част: с клавиатура банерът е веднага след "Към съдържанието".
    document.querySelector('.site-header').before(banner);
    // Мястото под банера: лентата с избраните училища и краят на страницата остават видими.
    const el = banner;
    sizeObserver = new ResizeObserver(() => {
      const height = window.innerHeight - el.getBoundingClientRect().top;
      document.documentElement.style.setProperty('--cookies-h', Math.ceil(height) + 'px');
    });
    sizeObserver.observe(banner);
  }
  banner.querySelectorAll('[data-choice]').forEach((button) => {
    button.onclick = () => {
      const choice = button.dataset.choice;
      saveChoice(choice);
      closeBanner();
      applyChoice(choice);
      if (opener) {
        opener.focus({ preventScroll: true });
      }
    };
  });
  if (opener) {
    banner.querySelector('.cookies__title').focus({ preventScroll: true });
  }
}

export function initCookies(detailsUrl) {
  const choice = readChoice();
  if (choice === 'yes') {
    startAnalytics();
  } else if (choice === null) {
    openBanner(detailsUrl);
  }
  document.querySelectorAll('[data-cookies]').forEach((button) => {
    button.addEventListener('click', () => openBanner(detailsUrl, button));
  });
  // Избор в друг раздел на браузъра важи и тук.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) {
      closeBanner();
      applyChoice(e.newValue);
    }
  });
}
