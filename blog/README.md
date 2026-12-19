# 멋진개철의 블로그

골프 · 건강 · 문화 이야기를 나누는 공간 — **멋진개철**의 개인 블로그입니다.

- 블로그 주소: https://aa46506020-ui.github.io/scaling-parakeet/blog/
- 유튜브 채널: https://www.youtube.com/@대리개철
- 이 블로그는 `scaling-parakeet` 저장소의 `blog/` 폴더에 들어 있습니다. (저장소 루트의 '청춘 두뇌 놀이터' 앱과는 별개입니다.)

## 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 대문(프로필), 검색·주제 탭, 글 목록, 📸 사진첩, 글 읽기 창, 사진 크게 보기 창 |
| `styles.css` | 한지색 바탕 + 숲초록·금빛 매거진 스타일 |
| `posts.js` | 글 데이터 (제목·요약·썸네일·본문) |
| `photos.js` | 📸 사진첩 데이터 (사진 경로·한 줄 설명·날짜) |
| `app.js` | 검색, 주제 필터, 글 읽기 창, 글자 크기 조절, 링크 복사, 사진첩·사진 확대 창 |
| `posts/<아이디>.html` | 글 하나만 따로 여는 페이지 — 검색엔진용 (`tools/build_site.py`가 만듦) |
| `sitemap.xml` · `feed.xml` | 검색엔진 사이트맵과 RSS 피드 (`tools/build_site.py`가 만듦) |
| `tools/build_site.py` | `posts.js`를 읽어 `posts/*.html`·`sitemap.xml`·`feed.xml`과 `index.html`의 JSON-LD·noscript 목록을 다시 만듦 |
| `assets/` | 프로필 사진, 사진첩 사진, 글 썸네일과 글 속 그림 |

## 새 글 추가하기

`posts.js`의 `window.BLOG_POSTS` 배열에 객체 하나를 더하면 목록과 검색에 자동으로 반영됩니다.

```js
{
  id: 'my-post',              // 주소에 쓰일 짧은 영문 이름 (#post-my-post)
  category: 'culture',        // youtube | health | culture | story
  categoryLabel: '문화·여행', // 카드에 보이는 이름
  title: '글 제목',
  excerpt: '목록에 보이는 두세 줄 요약',
  date: '2026-12-18',
  thumb: 'assets/thumb-xxx.jpg',
  thumbAlt: '그림 설명',
  tags: ['검색어', '태그'],
  content: `<p>본문 HTML</p>`
}
```

## 프로필 사진 바꾸기

- 대문 사진: `assets/profile.jpg` (가로 4:3 비율 권장)
- 머리글 동그란 사진: `assets/profile-avatar.jpg` (정사각형)

같은 이름으로 새 사진을 올리면 됩니다.

## 📸 사진첩에 사진 더하기

카카오톡으로 받은 사진을 `assets/` 폴더에 넣고(예: `assets/photo-2026-12-20.jpg`),
`photos.js`의 목록에 한 줄만 더하면 사진첩 탭에 바로 나옵니다.

```js
{ src: 'assets/photo-2026-12-20.jpg', caption: '사진에 대한 한 줄 설명', date: '2026-12-20' },
```

- 맨 위에 있는 사진이 사진첩 첫 번째 사진이 됩니다.
- `date`(날짜)는 생략해도 됩니다.
- 사진을 바꾸려면 같은 파일 이름으로 새 사진을 올리거나 `src` 이름만 바꿔 주세요.
- 사진첩 탭에서 사진을 누르면 크게 보기 창이 열리고, 화면 위 큰 **닫기** 버튼으로 닫습니다.

## 검색엔진에 잘 보이게 하기

- `index.html`에 설명·키워드·canonical·Open Graph·JSON-LD(WebSite·Blog·Person)를 넣었습니다.
- 글을 더하거나 고친 뒤에는 아래 명령을 한 번 돌리면 `posts/*.html`, `sitemap.xml`, `feed.xml`, `index.html`의 JSON-LD와 noscript 글 목록이 함께 갱신됩니다.

```bash
python3 blog/tools/build_site.py
```

- 저장소 루트의 `robots.txt`가 `blog/sitemap.xml`을 가리킵니다.
- 구글 서치 콘솔·네이버 서치어드바이저 등록(소유 확인)은 본인 계정으로 해야 합니다.

## 배포

`scaling-parakeet` 저장소의 `main` 브랜치를 GitHub Pages(`/`)로 배포하고 있어, `main`에 푸시하면 1~2분 안에 `blog/` 주소에 자동 반영됩니다.

- `app.js`·`styles.css`·`posts.js`·`photos.js`를 고쳤을 때는 `index.html` 끝부분(과 `tools/build_site.py`의 `styles.css`)의 `?v=20261219` 숫자를 새 날짜로 바꾸고 `build_site.py`를 돌리면, 휴대폰에 남아 있던 옛 파일 캐시를 바로 넘길 수 있습니다.
- 사진첩에 사진만 더할 때는 `photos.js`만 고치면 되고, `build_site.py`는 글을 더할 때만 돌리면 됩니다.
