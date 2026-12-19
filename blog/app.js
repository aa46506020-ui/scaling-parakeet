/* 멋진개철의 블로그 — 앱 스크립트
 * 주제별 탭 · 검색 · 글 읽기 창(글자 크기 조절, 링크 복사, 주소 공유) ·
 * 사진첩(photos.js) · 사진 크게 보기 창을 담당합니다.
 */
(function () {
  'use strict';

  var POSTS = window.BLOG_POSTS || [];
  var PHOTOS = (window.BLOG_PHOTOS || []).map(function (p) {
    if (typeof p === 'string') return { src: p, caption: '', date: '' };
    return { src: p.src || '', caption: p.caption || '', date: p.date || '' };
  }).filter(function (p) { return p.src; });

  var BASE_TITLE = document.title;
  var FONT_KEY = 'gaecheol-blog-font-size';
  var FONT_MIN = 15, FONT_MAX = 28, FONT_DEFAULT = 18;
  var PHOTOS_KEY = 'photos';

  var CATEGORIES = [
    { key: 'all', label: '전체' },
    { key: 'youtube', label: '유튜브' },
    { key: 'health', label: '건강·동의보감' },
    { key: 'culture', label: '문화·여행' },
    { key: 'story', label: '이야기' },
    { key: PHOTOS_KEY, label: '📸 사진첩' }
  ];

  var state = { category: 'all', query: '' };

  /* ── 유틸 ── */
  function $(id) { return document.getElementById(id); }

  function formatDate(iso) {
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return p[0] + '년 ' + Number(p[1]) + '월 ' + Number(p[2]) + '일';
  }

  var plainCache = {};
  function plainText(post) {
    if (!plainCache[post.id]) {
      var d = document.createElement('div');
      d.innerHTML = post.content;
      plainCache[post.id] = (d.textContent || '').replace(/\s+/g, ' ');
    }
    return plainCache[post.id];
  }

  function readingMinutes(post) {
    var len = plainText(post).length;
    return Math.max(2, Math.ceil(len / 480));
  }

  function normalize(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '');
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ── 토스트 ── */
  var toastEl = $('toast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  /* ── 링크 복사 ── */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
        return legacyCopy(text);
      });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }
  function baseUrl() {
    return location.href.split('#')[0];
  }
  function shareBlogUrl() {
    var url = baseUrl();
    copyText(url).then(function (ok) {
      toast(ok ? '블로그 주소를 복사했어요. 카카오톡에 붙여 넣어 보세요.'
               : '복사가 잘 되지 않았어요. 주소창의 주소를 길게 눌러 복사해 주세요.');
    });
  }
  function sharePostUrl(post) {
    var url = baseUrl() + '#post-' + post.id;
    copyText(url).then(function (ok) {
      toast(ok ? '글 링크를 복사했어요. 카카오톡에 붙여 넣어 보세요.'
               : '복사가 잘 되지 않았어요. 주소창의 주소를 길게 눌러 복사해 주세요.');
    });
  }

  /* ── 주제 탭 ── */
  var tabsEl = $('category-tabs');
  function countFor(key) {
    if (key === 'all') return POSTS.length;
    if (key === PHOTOS_KEY) return PHOTOS.length;
    return POSTS.filter(function (p) { return p.category === key; }).length;
  }
  function buildTabs() {
    tabsEl.innerHTML = '';
    CATEGORIES.forEach(function (cat) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (cat.key === PHOTOS_KEY ? ' tab-photos' : '');
      b.setAttribute('data-cat', cat.key);
      b.setAttribute('aria-pressed', cat.key === state.category ? 'true' : 'false');
      b.innerHTML = '<span>' + escapeHtml(cat.label) + '</span><span class="count">' + countFor(cat.key) + '</span>';
      b.addEventListener('click', function () { selectCategory(cat.key); });
      tabsEl.appendChild(b);
    });
  }
  function syncTabs() {
    Array.prototype.forEach.call(tabsEl.querySelectorAll('.tab'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-cat') === state.category ? 'true' : 'false');
    });
  }

  /* ── 글/사진 목록 공통 요소 ── */
  var gridEl = $('post-grid');
  var photoGridEl = $('photo-grid');
  var emptyEl = $('empty-state');
  var emptyEmojiEl = $('empty-emoji');
  var emptyTitleEl = $('empty-title');
  var countEl = $('result-count');
  var listTitleEl = $('list-title');
  var searchInput = $('search-input');
  var searchClear = $('search-clear');
  var PLACEHOLDER_POSTS = searchInput ? searchInput.getAttribute('placeholder') || '' : '';
  var PLACEHOLDER_PHOTOS = '사진 설명으로 찾기 (예: 노을, 창가)';

  function syncPlaceholder() {
    if (!searchInput) return;
    searchInput.placeholder = state.category === PHOTOS_KEY ? PLACEHOLDER_PHOTOS : PLACEHOLDER_POSTS;
  }

  function selectCategory(key) {
    var wasPhotos = state.category === PHOTOS_KEY;
    if (wasPhotos !== (key === PHOTOS_KEY)) {
      state.query = '';
      searchInput.value = '';
      syncClear();
    }
    state.category = key;
    syncTabs();
    syncPlaceholder();
    renderList();
    if (key !== PHOTOS_KEY && location.hash === '#photos') {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  /* ── 글 목록 ── */
  function cardHtml(post) {
    return (
      '<article class="post-card">' +
        '<a class="post-card-link" href="#post-' + post.id + '" data-cat="' + post.category + '">' +
          '<div class="post-thumb">' +
            '<img src="' + post.thumb + '" alt="' + escapeHtml(post.thumbAlt || '') + '" loading="lazy" width="960" height="540">' +
            '<span class="post-badge" data-cat="' + post.category + '">' + escapeHtml(post.categoryLabel) + '</span>' +
          '</div>' +
          '<div class="post-body">' +
            '<h3 class="post-title">' + escapeHtml(post.title) + '</h3>' +
            '<p class="post-excerpt">' + escapeHtml(post.excerpt) + '</p>' +
            '<p class="post-meta">' +
              '<span>' + formatDate(post.date) + '</span>' +
              '<span class="dot" aria-hidden="true"></span>' +
              '<span>약 ' + readingMinutes(post) + '분 읽기</span>' +
              '<span class="post-more">읽기 <span aria-hidden="true">→</span></span>' +
            '</p>' +
          '</div>' +
        '</a>' +
      '</article>'
    );
  }

  function filteredPosts() {
    var q = normalize(state.query);
    return POSTS.filter(function (p) {
      if (state.category !== 'all' && p.category !== state.category) return false;
      if (!q) return true;
      var hay = normalize(
        [p.title, p.excerpt, p.categoryLabel, (p.tags || []).join(' '), plainText(p)].join(' ')
      );
      return hay.indexOf(q) !== -1;
    });
  }

  /* ── 사진첩 ── */
  function photoCardHtml(p, i) {
    var cap = p.caption || '멋진개철의 사진';
    return (
      '<article class="photo-card">' +
        '<button type="button" class="photo-card-btn" data-photo-index="' + i + '" aria-label="사진 크게 보기: ' + escapeHtml(cap) + '">' +
          '<span class="photo-frame">' +
            '<img src="' + escapeHtml(p.src) + '" alt="' + escapeHtml(cap) + '" loading="lazy" width="900" height="675">' +
            '<span class="photo-zoom-badge" aria-hidden="true">⤢</span>' +
          '</span>' +
          '<span class="photo-info">' +
            '<span class="photo-caption">' + escapeHtml(cap) + '</span>' +
            (p.date ? '<span class="photo-date">' + formatDate(p.date) + '</span>' : '') +
            '<span class="photo-zoom-hint" aria-hidden="true">누르면 크게 볼 수 있어요</span>' +
          '</span>' +
        '</button>' +
      '</article>'
    );
  }

  function filteredPhotos() {
    var q = normalize(state.query);
    if (!q) return PHOTOS.slice();
    return PHOTOS.filter(function (p) {
      return normalize([p.caption, p.date].join(' ')).indexOf(q) !== -1;
    });
  }

  var renderedPhotos = [];
  var photoIndex = -1;

  function renderList() {
    var hasQuery = state.query.trim() !== '';
    if (state.category === PHOTOS_KEY) {
      renderedPhotos = filteredPhotos();
      photoGridEl.innerHTML = renderedPhotos.map(photoCardHtml).join('');
      photoGridEl.hidden = renderedPhotos.length === 0;
      gridEl.hidden = true;
      gridEl.innerHTML = '';

      if (hasQuery) {
        listTitleEl.textContent = '📸 사진첩 검색 결과';
        countEl.textContent = '‘' + state.query.trim() + '’ 검색 결과 ' + renderedPhotos.length + '장';
      } else {
        listTitleEl.textContent = '📸 사진첩';
        countEl.textContent = '사진 ' + renderedPhotos.length + '장 · 사진을 누르면 크게 볼 수 있어요';
      }
      emptyEmojiEl.textContent = '📷';
      emptyTitleEl.textContent = '찾으시는 사진이 없습니다.';
      emptyEl.hidden = renderedPhotos.length !== 0;
      return;
    }

    var list = filteredPosts();
    renderedPhotos = [];
    gridEl.innerHTML = list.map(cardHtml).join('');
    gridEl.hidden = list.length === 0;
    photoGridEl.hidden = true;
    photoGridEl.innerHTML = '';
    emptyEmojiEl.textContent = '🔎';
    emptyTitleEl.textContent = '찾으시는 글이 없습니다.';

    var catLabel = '';
    CATEGORIES.forEach(function (c) { if (c.key === state.category) catLabel = c.label; });

    if (hasQuery) {
      listTitleEl.textContent = '검색 결과';
      countEl.textContent = '‘' + state.query.trim() + '’ 검색 결과 ' + list.length + '편';
    } else if (state.category === 'all') {
      listTitleEl.textContent = '모든 글';
      countEl.textContent = '전체 ' + list.length + '편';
    } else {
      listTitleEl.textContent = catLabel;
      countEl.textContent = catLabel + ' 글 ' + list.length + '편';
    }

    emptyEl.hidden = list.length !== 0;
  }

  /* ── 검색 ── */
  function syncClear() {
    searchClear.hidden = searchInput.value === '';
  }
  searchInput.addEventListener('input', function () {
    state.query = searchInput.value;
    syncClear();
    renderList();
  });
  searchClear.addEventListener('click', function () {
    searchInput.value = '';
    state.query = '';
    syncClear();
    renderList();
    searchInput.focus();
  });
  $('empty-reset').addEventListener('click', function () {
    searchInput.value = '';
    state.query = '';
    state.category = 'all';
    syncClear();
    syncTabs();
    syncPlaceholder();
    renderList();
    if (location.hash === '#photos') {
      history.replaceState(null, '', location.pathname + location.search);
    }
  });

  /* ── 사진 크게 보기 창 ── */
  var photoViewer = $('photo-viewer');
  var photoViewerImg = $('photo-viewer-img');
  var photoViewerCaption = $('photo-viewer-caption');
  var photoViewerDate = $('photo-viewer-date');
  var photoViewerCount = $('photo-viewer-count');
  var photoPrev = $('photo-prev');
  var photoNext = $('photo-next');

  function showPhotoAt(i) {
    if (!renderedPhotos.length) return;
    photoIndex = (i + renderedPhotos.length) % renderedPhotos.length;
    var p = renderedPhotos[photoIndex];
    photoViewerImg.src = p.src;
    photoViewerImg.alt = p.caption || '멋진개철의 사진';
    photoViewerCaption.textContent = p.caption || '';
    photoViewerDate.textContent = p.date ? formatDate(p.date) : '';
    photoViewerCount.textContent = '전체 ' + renderedPhotos.length + '장 중 ' + (photoIndex + 1) + '번째';
    var multi = renderedPhotos.length > 1;
    photoPrev.hidden = !multi;
    photoNext.hidden = !multi;
  }
  function openPhoto(i) {
    if (!renderedPhotos.length) return;
    showPhotoAt(i);
    if (!photoViewer.open) {
      if (typeof photoViewer.showModal === 'function') photoViewer.showModal();
      else photoViewer.setAttribute('open', '');
    }
    $('photo-viewer-close').focus();
  }
  function closePhoto() {
    if (photoViewer.open) photoViewer.close();
  }
  function stepPhoto(delta) {
    if (!photoViewer.open || renderedPhotos.length < 2) return;
    showPhotoAt(photoIndex + delta);
  }

  $('photo-viewer-close').addEventListener('click', closePhoto);
  photoPrev.addEventListener('click', function () { stepPhoto(-1); });
  photoNext.addEventListener('click', function () { stepPhoto(1); });
  photoViewer.addEventListener('click', function (e) {
    if (e.target === photoViewer) closePhoto();
  });
  photoViewer.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepPhoto(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepPhoto(1); }
  });
  photoViewer.addEventListener('close', function () {
    photoViewerImg.removeAttribute('src');
    photoViewerImg.alt = '';
  });
  photoGridEl.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el !== photoGridEl) {
      if (el.classList && el.classList.contains('photo-card-btn')) {
        openPhoto(parseInt(el.getAttribute('data-photo-index'), 10) || 0);
        return;
      }
      el = el.parentElement;
    }
  });

  /* ── 글 읽기 창 ── */
  var dialog = $('reader');
  var readerScroll = $('reader-scroll');
  var readerCat = $('reader-cat');
  var readerTitle = $('reader-title');
  var readerMeta = $('reader-meta');
  var readerHero = $('reader-hero');
  var readerBody = $('reader-body');
  var relatedEl = $('related');
  var readerArticle = $('reader-article');
  var currentPost = null;

  function fontSize() {
    var saved = parseInt(localStorage.getItem(FONT_KEY) || '', 10);
    if (isNaN(saved)) return FONT_DEFAULT;
    return Math.min(FONT_MAX, Math.max(FONT_MIN, saved));
  }
  function applyFontSize(size) {
    readerArticle.style.setProperty('--reader-size', size + 'px');
    $('font-dec').disabled = size <= FONT_MIN;
    $('font-inc').disabled = size >= FONT_MAX;
  }
  function changeFontSize(delta) {
    var size = Math.min(FONT_MAX, Math.max(FONT_MIN, fontSize() + delta));
    try { localStorage.setItem(FONT_KEY, String(size)); } catch (e) {}
    applyFontSize(size);
    toast('글자 크기를 ' + size + '픽셀로 ' + (delta > 0 ? '키웠어요' : '줄였어요'));
  }
  $('font-inc').addEventListener('click', function () { changeFontSize(+1); });
  $('font-dec').addEventListener('click', function () { changeFontSize(-1); });

  function relatedPosts(post) {
    var others = POSTS.filter(function (p) { return p.id !== post.id; });
    var same = others.filter(function (p) { return p.category === post.category; });
    var rest = others.filter(function (p) { return p.category !== post.category; });
    return same.concat(rest).slice(0, 2);
  }

  function renderRelated(post) {
    var items = relatedPosts(post);
    relatedEl.innerHTML =
      '<h2 class="related-title">함께 읽으면 좋은 글</h2>' +
      '<div class="related-list">' +
      items.map(function (p) {
        return (
          '<a class="related-card" href="#post-' + p.id + '">' +
            '<img src="' + p.thumb + '" alt="" loading="lazy" width="168" height="112">' +
            '<span class="related-info">' +
              '<span class="related-cat">' + escapeHtml(p.categoryLabel) + '</span>' +
              '<strong>' + escapeHtml(p.title) + '</strong>' +
            '</span>' +
          '</a>'
        );
      }).join('') +
      '</div>';
  }

  function fillReader(post) {
    currentPost = post;
    readerCat.textContent = post.categoryLabel;
    readerCat.setAttribute('data-cat', post.category);
    readerTitle.textContent = post.title;
    readerMeta.textContent =
      formatDate(post.date) + ' · 약 ' + readingMinutes(post) + '분 읽기 · 위의 ‘가+ / 가−’로 글자 크기를 바꿀 수 있어요';
    readerHero.src = post.thumb;
    readerHero.alt = post.thumbAlt || '';
    readerHero.hidden = false;
    readerBody.innerHTML = post.content;
    renderRelated(post);
    applyFontSize(fontSize());
    readerScroll.scrollTop = 0;
    document.title = post.title + ' — 멋진개철의 블로그';
  }

  function openPost(id) {
    var post = null;
    for (var i = 0; i < POSTS.length; i++) {
      if (POSTS[i].id === id) { post = POSTS[i]; break; }
    }
    if (!post) return false;
    fillReader(post);
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
    $('reader-close').focus();
    return true;
  }

  function closeReader() {
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener('close', function () {
    document.title = BASE_TITLE;
    currentPost = null;
    if (location.hash.indexOf('#post-') === 0) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  });

  // 바깥 어두운 부분을 누르면 닫기
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog) closeReader();
  });

  $('reader-close').addEventListener('click', closeReader);
  $('reader-close-bottom').addEventListener('click', closeReader);
  $('reader-copy').addEventListener('click', function () { if (currentPost) sharePostUrl(currentPost); });
  $('reader-copy-bottom').addEventListener('click', function () { if (currentPost) sharePostUrl(currentPost); });

  /* ── 주소(#post-아이디, #photos)로 열기 ── */
  function scrollToControls() {
    var controlsEl = $('posts');
    if (!controlsEl) return;
    try { controlsEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    catch (e) { controlsEl.scrollIntoView(); }
  }

  function handleHash() {
    var hash = location.hash || '';
    if (hash.indexOf('#post-') === 0) {
      if (photoViewer.open) closePhoto();
      var id = decodeURIComponent(hash.slice(6));
      openPost(id);
    } else if (hash === '#photos') {
      if (dialog.open) dialog.close();
      if (photoViewer.open) closePhoto();
      document.title = BASE_TITLE;
      state.category = PHOTOS_KEY;
      state.query = '';
      searchInput.value = '';
      syncClear();
      syncTabs();
      syncPlaceholder();
      renderList();
      scrollToControls();
    } else {
      if (photoViewer.open) closePhoto();
      if (dialog.open) dialog.close();
    }
  }
  window.addEventListener('hashchange', handleHash);

  /* ── 블로그 주소 복사 버튼 ── */
  $('copy-blog-url').addEventListener('click', shareBlogUrl);
  $('copy-blog-url-footer').addEventListener('click', shareBlogUrl);

  /* ── 시작 ── */
  buildTabs();
  syncPlaceholder();
  renderList();
  applyFontSize(fontSize());
  handleHash();
})();
