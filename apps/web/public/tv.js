/* ES5 on purpose. No React, modules, optional chaining, or third-party UI. */
(function () {
  'use strict';
  var video = document.getElementById('video');
  var player = document.getElementById('player');
  var status = document.getElementById('status');
  var source = document.getElementById('source');
  var episode = document.getElementById('episode');
  var load = document.getElementById('load');
  var sources = [], engine = null, loading = false, requestId = 0, retry = 0, resume = 0, watchdog = null;
  function message(text) { if (status) status.textContent = text; var other = document.getElementById('screen-status'); if (other) other.textContent = text; if (isExpanded()) showControls(); }
  var screen = document.getElementById('screen'), picker = document.getElementById('picker-dialog');
  var returnFocus = null, segments = [], recovery = 0, pendingResume = null, started = false;
  var controlsTimer = null, nativeScreen = false;
  var timeline = null, scrubbing = false;
  function accountToken() {
    try {
      var session = JSON.parse(localStorage.getItem('animeshadow.auth.v1') || 'null');
      return session && typeof session.token === 'string' ? session.token : null;
    } catch (_) { return null; }
  }
  var catalogOffer = document.getElementById('tv-catalog-guest');
  if (catalogOffer && !accountToken()) catalogOffer.hidden = false;
  function request(url, done) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url); xhr.timeout = 8000;
    xhr.onload = function () { if (xhr.status === 200) { try { done(JSON.parse(xhr.responseText)); } catch (_) {} } };
    xhr.send();
  }
  request('/api/site-season', function (data) {
    if (data.season === 'winter' || data.season === 'halloween') {
      document.body.className += ' season-' + data.season;
      document.getElementById('season-label').textContent = data.season === 'winter' ? 'С Новым годом!' : 'Halloween';
    }
  });
  function focusElement(el) { if (el) { el.focus(); try { el.scrollIntoView({block:'nearest'}); } catch (_) { el.scrollIntoView(false); } } }
  function selected() { return sources[Number(source.value)] || null; }
  function episodes(item) { return item ? (item.hlsEpisodes || item.mediaEpisodes || {}) : {}; }
  function safeUrl(url) { return typeof url === 'string' && (/^https:\/\//i.test(url) || /^\/api\//.test(url)); }
  function option(parent, value, label) { var el = document.createElement('option'); el.value = value; el.textContent = label; parent.appendChild(el); }
  function storageKey() { var item = selected(); return 'as:tv:' + player.getAttribute('data-anime') + ':' + (item ? item.id : '') + ':' + episode.value; }
  function populateEpisodes() {
    var previous = episode.value, keys = Object.keys(episodes(selected())).filter(function (key) { return /^\d+$/.test(key); }).sort(function (a, b) { return Number(a) - Number(b); });
    episode.textContent = '';
    keys.forEach(function (key) { option(episode, key, 'Серия ' + key); });
    if (keys.indexOf(previous) >= 0) episode.value = previous;
    updateChoices();
  }
  function updateChoices() {
    document.getElementById('choose-source').textContent = selected() ? selected().title : 'Выбрать озвучку';
    document.getElementById('choose-episode').textContent = episode.value ? 'Серия ' + episode.value : 'Выбрать серию';
  }
  function closePicker() {
    picker.hidden = true;
    showControls();
    if (returnFocus) focusElement(returnFocus);
  }
  function openPicker(select, title) {
    if (!select.options.length) { message('Сначала загрузите озвучки.'); return; }
    returnFocus = document.activeElement;
    var list = document.getElementById('picker-items'), first = null;
    list.textContent = '';
    document.getElementById('picker-title').textContent = title;
    Array.prototype.forEach.call(select.options, function (opt) {
      var button = document.createElement('button');
      button.type = 'button'; button.textContent = opt.textContent;
      if (opt.selected) { button.className = 'chosen'; first = button; }
      button.onclick = function () {
        var changed = select.value !== opt.value;
        select.value = opt.value;
        closePicker();
        if (changed) {
          if (select === source) { var oldEpisode = episode.value; populateEpisodes(); pendingResume = oldEpisode === episode.value && isFinite(video.currentTime) && started ? video.currentTime : null; }
          updateChoices(); start();
        }
      };
      list.appendChild(button);
    });
    picker.hidden = false; focusElement(first || list.firstChild);
  }
  function loadSegments(token) {
    segments = [];
    var item = selected(), meta = item && item.episodeMeta && item.episodeMeta[episode.value];
    if (meta && meta.opening) segments.push({kind:'op',start:meta.opening.start,stop:meta.opening.stop,length:meta.durationSeconds || 0});
    request('/api/anime/' + player.getAttribute('data-anime') + '/skip-times?episode=' + encodeURIComponent(episode.value), function (data) {
      if (token === requestId) segments = segments.concat(data.segments || []);
    });
  }
  function currentSegment() {
    if (!isFinite(video.duration)) return null;
    for (var i = 0; i < segments.length; i++) {
      var part = segments[i];
      if (part.length && Math.abs(part.length-video.duration)>30) continue;
      if (video.currentTime >= part.start && video.currentTime < part.stop && part.stop <= video.duration) return part;
    }
    return null;
  }
  function clock(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t/60) + ':' + ('0'+t%60).slice(-2); }
  function updateControls() {
    var part = currentSegment(), skip = document.getElementById('skip');
    if (!part && document.activeElement === skip) document.getElementById('toggle').focus();
    skip.hidden = !part;
    if (part) skip.textContent = part.kind === 'ed' ? 'Пропустить эндинг' : part.kind === 'recap' ? 'Пропустить повтор' : 'Пропустить опенинг';
    var duration = isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    timeline.disabled = !duration;
    timeline.max = duration || 1;
    if (!scrubbing) timeline.value = duration ? video.currentTime : 0;
    var time = Number(timeline.value);
    var timestamp = clock(time) + ' / ' + clock(duration);
    document.getElementById('clock').textContent = timestamp;
    timeline.setAttribute('aria-valuetext', timestamp);
    timeline.style.backgroundSize = (duration ? time / duration * 100 : 0) + '% 100%';
    document.getElementById('toggle').textContent = video.paused ? '▶ Смотреть' : 'Ⅱ Пауза';
  }
  function stop() { requestId++; window.clearTimeout(watchdog); if (engine) { engine.destroy(); engine = null; } video.pause(); video.removeAttribute('src'); video.load(); }
  function play() {
    var token = requestId, result = video.play();
    if (result && result.catch) result.catch(function (error) {
      if (token !== requestId || error.name === 'AbortError') return;
      message(error.name === 'NotAllowedError' ? 'Нажмите «Пауза / пуск» или OK на видео для запуска.' : 'Не удалось запустить видео. Попробуйте другую озвучку.');
    });
  }
  function attach(url, format, token) {
    if (token !== requestId) return;
    if (format !== 'hls' || video.canPlayType('application/vnd.apple.mpegurl')) { video.src = url; video.load(); play(); return; }
    if (!window.Hls || !window.Hls.isSupported()) {
      if (video.canPlayType('application/vnd.apple.mpegurl')) { video.src = url; video.load(); play(); }
      else message('Этот браузер не поддерживает данный поток. Попробуйте другую озвучку.');
      return;
    }
    engine = new window.Hls({ enableWorker: false, maxBufferLength: 15, maxMaxBufferLength: 30, startLevel: -1, capLevelToPlayerSize: true });
    engine.on(window.Hls.Events.ERROR, function (_, data) { if (token === requestId && data.fatal) { if (recovery++ < 2) { if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) { engine.startLoad(); return; } if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) { engine.recoverMediaError(); return; } } message('Не удалось открыть поток. Выберите другую озвучку или обычную версию.'); if (engine) { engine.destroy(); engine = null; } } });
    engine.on(window.Hls.Events.MANIFEST_PARSED, function () { if (token === requestId) play(); });
    engine.loadSource(url); engine.attachMedia(video);
  }
  function start() {
    var item = selected(), url = episodes(item)[episode.value];
    if (!safeUrl(url)) { message('Выберите доступную серию и озвучку.'); return; }
    if (!isExpanded()) setFullscreen(true);
    recovery = 0; stop(); var token = requestId; started = true; updateChoices(); loadSegments(token);
    resume = 0; try { resume = Number(localStorage.getItem(storageKey())) || 0; } catch (_) { /* Storage is optional. */ }
    if (pendingResume !== null) { resume = pendingResume; pendingResume = null; }
    message('Загружаем серию ' + episode.value + '…');
    watchdog = window.setTimeout(function () { if (token === requestId && video.readyState < 3) { stop(); message('Поток не отвечает. Выберите другую озвучку или повторите запуск.'); } }, 30000);
    if (item.format !== 'hls' || video.canPlayType('application/vnd.apple.mpegurl') || window.Hls) { attach(url, item.format, token); return; }
    message('Подключаем плеер…');
    var script = document.createElement('script'); script.src = '/tv-hls.js';
    script.onload = function () { attach(url, item.format, token); };
    script.onerror = function () { if (token === requestId) message('Плеер не загрузился. Повторите запуск.'); };
    document.head.appendChild(script);
  }
  function fetchSources() {
    if (loading) return;
    loading = true; load.disabled = true; message('Ищем доступные озвучки…');
    var xhr = new XMLHttpRequest(); xhr.open('GET', '/api/tv/sources/' + player.getAttribute('data-anime')); xhr.timeout = 35000;
    var token = accountToken();
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.onload = function () {
      if (xhr.status === 401 || xhr.status === 403) {
        loading = false; load.disabled = false;
        message('Зарегистрируйтесь или войдите, чтобы начать просмотр.');
        load.hidden = true;
        document.getElementById('tv-guest').hidden = false;
        return;
      }
      loading = false; load.disabled = false;
      if (xhr.status !== 200) { message('Не удалось загрузить озвучки. Нажмите «Загрузить озвучки» ещё раз.'); return; }
      load.hidden = false;
      document.getElementById('tv-guest').hidden = true;
      document.getElementById('tv-login').hidden = true;
      try {
        var data = JSON.parse(xhr.responseText);
        sources = (data.sources || []).filter(function (item) { return Object.keys(episodes(item)).length > 0; });
        source.textContent = '';
        sources.forEach(function (item, i) { option(source, String(i), item.title.replace(/\s*[·|—-]?\s*\[?(?:2160|1440|1080|720|480|360)p?\]?\s*/gi, ' ').trim()); });
        if (!sources.length && data.sourcesPending && retry++ < 3) { message('Источники ещё загружаются…'); window.setTimeout(fetchSources, 2500); return; }
        if (!sources.length) { message('Сейчас нет доступного прямого потока. Попробуйте другое аниме или повторите позже.'); return; }
        populateEpisodes(); screen.hidden = false; document.getElementById('choices').hidden = false; document.getElementById('tv-login').hidden = true; message('Выберите озвучку и серию, затем нажмите «Смотреть».');
      } catch (_) { message('Не удалось прочитать ответ сервера. Повторите загрузку.'); }
    };
    xhr.onerror = xhr.ontimeout = function () { loading = false; load.disabled = false; message('Нет ответа сервера. Проверьте соединение и повторите.'); };
    xhr.send();
  }
  function seekTo(time) {
    if (!isFinite(time) || !isFinite(video.duration) || video.duration <= 0) return;
    video.currentTime = Math.max(0, Math.min(video.duration, time));
    showControls();
    updateControls();
  }
  function seek(delta) { seekTo(video.currentTime + delta); }
  function toggle() { if (!video.currentSrc && !engine) { start(); return; } if (video.paused) play(); else video.pause(); }
  function next() { if (episode.selectedIndex < episode.options.length - 1) { episode.selectedIndex++; start(); } else message('Это последняя доступная серия в этой озвучке.'); }
  function isExpanded() { return screen && screen.classList.contains('expanded'); }
  function fullscreenElement() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function showControls() {
    window.clearTimeout(controlsTimer);
    screen.classList.remove('controls-idle');
    if (!isExpanded() || video.paused || !picker.hidden || scrubbing) return;
    controlsTimer = window.setTimeout(function () {
      if (video.paused || !picker.hidden || scrubbing) return;
      var controls = screen.querySelector('.tv-controls');
      if (controls.contains(document.activeElement)) {
        video.focus();
        window.clearTimeout(controlsTimer);
      }
      screen.classList.add('controls-idle');
    }, 4200);
  }
  function setFullscreen(expanded) {
    if (expanded) {
      screen.classList.add('expanded');
      document.body.classList.add('tv-playing');
      document.getElementById('fullscreen').textContent = 'Свернуть видео';
      video.focus();
      // Keep the viewport player available if the TV rejects the native request.
      var enter = screen.requestFullscreen || screen.webkitRequestFullscreen;
      try {
        var result = enter && enter.call(screen);
        if (result && result.catch) result.catch(function () {});
      } catch (_) {}
    } else {
      screen.classList.remove('expanded');
      document.body.classList.remove('tv-playing');
      document.getElementById('fullscreen').textContent = 'Полный экран';
      var exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (fullscreenElement() === screen && exit) {
        try {
          var promise = exit.call(document);
          if (promise && promise.catch) promise.catch(function () {});
        } catch (_) {}
      }
      focusElement(document.getElementById('fullscreen'));
    }
    showControls();
  }
  function fullscreen() { setFullscreen(!isExpanded()); }
  function onFullscreenChange() {
    if (fullscreenElement() === screen) nativeScreen = true;
    else if (nativeScreen) {
      nativeScreen = false;
      if (!picker.hidden) closePicker();
      if (isExpanded()) setFullscreen(false);
    }
  }
  if (video) {
    var progress = document.getElementById('progress');
    timeline = document.createElement('input');
    timeline.id = 'progress';
    timeline.type = 'range';
    timeline.min = '0';
    timeline.max = '1';
    timeline.step = 'any';
    timeline.value = '0';
    timeline.disabled = true;
    timeline.setAttribute('aria-label', 'Перемотка серии');
    progress.parentNode.replaceChild(timeline, progress);
    timeline.addEventListener('input', function () {
      scrubbing = true;
      showControls();
      updateControls();
    });
    timeline.addEventListener('change', function () {
      scrubbing = false;
      seekTo(Number(timeline.value));
    });
    timeline.addEventListener('blur', function () {
      if (!scrubbing) return;
      scrubbing = false;
      showControls();
      updateControls();
    });
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    video.addEventListener('playing', showControls);
    video.addEventListener('pause', showControls);
    screen.addEventListener('mousemove', showControls);
    screen.addEventListener('touchstart', showControls);
    screen.addEventListener('focusin', showControls);
    document.getElementById('tv-show-login').onclick = function () {
      var login = document.getElementById('tv-login');
      login.hidden = !login.hidden;
      this.setAttribute('aria-expanded', String(!login.hidden));
      if (!login.hidden) focusElement(document.getElementById('tv-email'));
    };
    document.getElementById('tv-login').onsubmit = function (event) {
      event.preventDefault();
      var form = this, button = form.querySelector('button'), xhr = new XMLHttpRequest();
      button.disabled = true; message('Входим…');
      xhr.open('POST','/api/auth/login'); xhr.timeout = 15000; xhr.setRequestHeader('Content-Type','application/json');
      xhr.onload = function () {
        button.disabled = false;
        if (xhr.status !== 200) { message('Вход не удался. Проверьте почту и пароль.'); return; }
        try {
          var auth = JSON.parse(xhr.responseText); localStorage.setItem('animeshadow.auth.v1', JSON.stringify({v:1,token:auth.token,user:auth.user}));
          form.reset(); form.hidden = true; fetchSources();
        } catch (_) { message('Не удалось сохранить вход. Проверьте настройки браузера.'); }
      };
      xhr.onerror = xhr.ontimeout = function () { button.disabled = false; message('Не удалось войти. Повторите попытку.'); };
      xhr.send(JSON.stringify({email:document.getElementById('tv-email').value,password:document.getElementById('tv-password').value}));
    };
    document.getElementById('choose-source').onclick = document.getElementById('screen-source').onclick = function () { openPicker(source, 'Выберите озвучку'); };
    document.getElementById('choose-episode').onclick = document.getElementById('screen-episode').onclick = function () { openPicker(episode, 'Выберите серию'); };
    document.getElementById('picker-close').onclick = closePicker;
    document.getElementById('previous').onclick = function () { if (episode.selectedIndex > 0) { episode.selectedIndex--; start(); } };
    document.getElementById('skip').onclick = function () { var part = currentSegment(); if (part) { video.currentTime = part.stop; updateControls(); } };
    video.onclick = toggle;
    video.addEventListener('play', updateControls);
    video.addEventListener('pause', updateControls);
    video.addEventListener('timeupdate', updateControls);
    video.addEventListener('loadedmetadata', updateControls);
    load.addEventListener('click', function () { retry = 0; fetchSources(); });
    source.addEventListener('change', function () { stop(); populateEpisodes(); message('Озвучка выбрана. Нажмите «Смотреть».'); });
    episode.addEventListener('change', function () { stop(); message('Серия выбрана. Нажмите «Смотреть».'); });
    document.getElementById('start').addEventListener('click', start);
    document.getElementById('toggle').addEventListener('click', toggle);
    document.getElementById('backward').addEventListener('click', function () { seek(-10); });
    document.getElementById('forward').addEventListener('click', function () { seek(10); });
    document.getElementById('next').addEventListener('click', next);
    document.getElementById('fullscreen').addEventListener('click', fullscreen);
    video.addEventListener('loadedmetadata', function () { if (resume > 0 && resume < video.duration - 15) video.currentTime = resume; resume = 0; });
    video.addEventListener('playing', function () { window.clearTimeout(watchdog); message('Серия ' + episode.value + ' · ' + selected().title); });
    video.addEventListener('error', function () { if (video.getAttribute('src')) message('Поток недоступен или кодек не поддерживается. Попробуйте другую озвучку.'); });
    var savedAt = 0;
    video.addEventListener('timeupdate', function () { if (Date.now() - savedAt < 5000) return; savedAt = Date.now(); try { localStorage.setItem(storageKey(), String(Math.floor(video.currentTime))); } catch (_) { /* Storage is optional. */ } });
    window.addEventListener('pagehide', function () { stop(); });
    fetchSources();
  }
  // Spatial navigation follows actual positions; it also works on the search form and player controls.
  document.addEventListener('keydown', function (event) {
    var key = event.keyCode, active = document.activeElement;
    var controlsWereHidden = isExpanded() && screen.classList.contains('controls-idle');
    if (isExpanded()) showControls();
    if (active === timeline && (key === 37 || key === 39)) {
      event.preventDefault();
      seek(key === 37 ? -10 : 10);
      return;
    }
    if (active && active !== timeline && active.tagName === 'INPUT' && key !== 10009 && key !== 27 && key !== 461) return;
    if (controlsWereHidden && active === video && key === 13) {
      event.preventDefault();
      return;
    }
    if (active && active.tagName === 'SELECT') {
      if (key === 38 || key === 40) return;
      if (key === 13) { event.preventDefault(); document.getElementById('start').focus(); return; }
    }
    if (video && (key === 415 || key === 19 || key === 10252 || key === 179)) { event.preventDefault(); if (key === 19) video.pause(); else if (key === 415 && video.currentSrc) play(); else toggle(); return; }
    if (video && (key === 412 || key === 417)) { event.preventDefault(); seek(key === 412 ? -30 : 30); return; }
    if (key === 10009 || key === 27 || key === 461 || key === 8 && active.tagName !== 'INPUT') { event.preventDefault(); if (picker && !picker.hidden) { closePicker(); return; } if (isExpanded()) { fullscreen(); return; } if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); else if (player) location.href = '/tv'; else history.back(); return; }
    if (video && active === video && (key === 13 || key === 37 || key === 39)) { event.preventDefault(); if (key === 13) toggle(); else seek(key === 37 ? -10 : 10); return; }
    if (key === 13 && active && (active.tagName === 'A' || active.tagName === 'BUTTON') && !active.disabled) {
      event.preventDefault();
      if (!event.repeat) active.click();
      return;
    }
    if (key < 37 || key > 40) return;
    var scope = picker && !picker.hidden ? picker : isExpanded() ? screen : document;
    var nodes = Array.prototype.slice.call(scope.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,video'));
    nodes = nodes.filter(function (el) { return el.getBoundingClientRect().width > 0 && (!el.closest || !el.closest('[hidden]')); });
    if (!active || nodes.indexOf(active) < 0) { if (nodes[0]) nodes[0].focus(); event.preventDefault(); return; }
    var from = active.getBoundingClientRect(), x = from.left + from.width / 2, y = from.top + from.height / 2, best = null, score = Infinity;
    nodes.forEach(function (el) {
      if (el === active) return;
      var box = el.getBoundingClientRect(), dx = box.left + box.width / 2 - x, dy = box.top + box.height / 2 - y;
      var forward = key === 37 ? -dx : key === 39 ? dx : key === 38 ? -dy : dy;
      var cross = key === 37 || key === 39 ? Math.abs(dy) : Math.abs(dx);
      if (forward <= 8) return;
      var value = forward + cross * 3;
      if (value < score) { best = el; score = value; }
    });
    if (best) { event.preventDefault(); focusElement(best); }
  });
  if (!player) { var search = document.getElementById('q'); if (search && location.hash === '#q') search.focus(); else { var card = document.querySelector('.card'); if (card) card.focus(); } }
  try { if (window.tizen && tizen.tvinputdevice) ['MediaPlay','MediaPause','MediaPlayPause','MediaRewind','MediaFastForward'].forEach(function (key) { try { tizen.tvinputdevice.registerKey(key); } catch (_) {} }); } catch (_) {}
}());
