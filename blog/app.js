/* 멋진개철의 블로그 — 앱 스크립트
 * 주제별 탭 · 검색 · 글 읽기 창(글자 크기 조절, 링크 복사, 주소 공유)을 담당합니다.
 */
(function () {
  'use strict';

  var POSTS = window.BLOG_POSTS || [];
  var BASE_TITLE = document.title;
  var FONT_KEY = 'gaecheol-blog-font-size';
  var FONT_MIN = 15, FONT_MAX = 28, FONT_DEFAULT = 18;

  var CATEGORIES = [
    { key: 'all', label: '전체' },
    { key: 'youtube', label: '유튜브' },
    { key: 'health', label: '건강·동의보감' },
    { key: 'culture', label: '문화·여행' },
    { key: 'story', label: '이야기' }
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
    return POSTS.filter(function (p) { return p.category === key; }).length;
  }
  function buildTabs() {
    tabsEl.innerHTML = '';
    CATEGORIES.forEach(function (cat) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab';
      b.setAttribute('data-cat', cat.key);
      b.setAttribute('aria-pressed', cat.key === state.category ? 'true' : 'false');
      b.innerHTML = '<span>' + escapeHtml(cat.label) + '</span><span class="count">' + countFor(cat.key) + '</span>';
      b.addEventListener('click', function () {
        state.category = cat.key;
        syncTabs();
        renderList();
      });
      tabsEl.appendChild(b);
    });
  }
  function syncTabs() {
    Array.prototype.forEach.call(tabsEl.querySelectorAll('.tab'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-cat') === state.category ? 'true' : 'false');
    });
  }

  /* ── 글 목록 ── */
  var gridEl = $('post-grid');
  var emptyEl = $('empty-state');
  var countEl = $('result-count');
  var listTitleEl = $('list-title');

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

  function renderList() {
    var list = filteredPosts();
    gridEl.innerHTML = list.map(cardHtml).join('');
    var hasQuery = state.query.trim() !== '';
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
    gridEl.hidden = list.length === 0;
  }

  /* ── 검색 ── */
  var searchInput = $('search-input');
  var searchClear = $('search-clear');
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
    renderList();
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

  /* ── 주소(#post-아이디)로 글 열기 ── */
  function handleHash() {
    var hash = location.hash || '';
    if (hash.indexOf('#post-') === 0) {
      var id = decodeURIComponent(hash.slice(6));
      openPost(id);
    } else if (dialog.open) {
      dialog.close();
    }
  }
  window.addEventListener('hashchange', handleHash);

  /* ── 블로그 주소 복사 버튼 ── */
  $('copy-blog-url').addEventListener('click', shareBlogUrl);
  $('copy-blog-url-footer').addEventListener('click', shareBlogUrl);

  /* ── 시작 ── */
  buildTabs();
  renderList();
  applyFontSize(fontSize());
  handleHash();
})();
