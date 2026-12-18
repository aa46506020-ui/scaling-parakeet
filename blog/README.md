# 멋진개철의 블로그

골프 · 건강 · 문화 이야기를 나누는 공간 — **멋진개철**의 개인 블로그입니다.

- 블로그 주소: https://aa46506020-ui.github.io/scaling-parakeet/blog/
- 유튜브 채널: https://www.youtube.com/@대리개철
- 이 블로그는 `scaling-parakeet` 저장소의 `blog/` 폴더에 들어 있습니다. (저장소 루트의 '청춘 두뇌 놀이터' 앱과는 별개입니다.)

## 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 대문(프로필), 검색·주제 탭, 글 목록, 글 읽기 창 |
| `styles.css` | 한지색 바탕 + 숲초록·금빛 매거진 스타일 |
| `posts.js` | 글 데이터 (제목·요약·썸네일·본문) |
| `app.js` | 검색, 주제 필터, 글 읽기 창, 글자 크기 조절, 링크 복사 |
| `assets/` | 프로필 사진, 글 썸네일과 글 속 그림 |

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

## 배포

`scaling-parakeet` 저장소의 `main` 브랜치를 GitHub Pages(`/`)로 배포하고 있어, `main`에 푸시하면 1~2분 안에 `blog/` 주소에 자동 반영됩니다.
