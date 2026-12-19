#!/usr/bin/env python3
"""멋진개철의 블로그 — 검색엔진용 페이지를 posts.js 에서 자동으로 만듭니다.

    python3 blog/tools/build_site.py

만들어지는 것
  · blog/posts/<id>.html   글 하나만 따로 여는 페이지 (검색엔진이 글 내용을 읽을 수 있게)
  · blog/sitemap.xml       검색엔진에 알리는 주소 목록
  · blog/feed.xml          RSS 피드
  · blog/index.html 안의 JSON-LD 와 <noscript> 글 목록 갱신

새 글을 posts.js 에 더한 뒤 이 스크립트를 한 번 돌리면 됩니다.
"""
from __future__ import annotations

import html
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path

SITE = "https://aa46506020-ui.github.io/scaling-parakeet/blog/"
ROOT = Path(__file__).resolve().parent.parent  # blog/
KST = timezone(timedelta(hours=9))

BLOG_DESC = (
    "멋진개철의 블로그입니다. 골프와 건강·전통 양생, 우리 술과 음식, 마음을 울리는 글귀, "
    "전국 여행 이야기를 큰 글씨로 편하게 읽는 공간입니다."
)
YOUTUBE = "https://www.youtube.com/@대리개철"


# ───────────────────────── posts.js 읽기 ─────────────────────────
def _js_unescape(s: str) -> str:
    def repl(m: re.Match) -> str:
        c = m.group(1)
        return {"n": "\n", "t": "\t", "r": "\r"}.get(c, c)

    return re.sub(r"\\(.)", repl, s)


def _str_field(chunk: str, name: str) -> str:
    m = re.search(
        r"\n    " + re.escape(name) + r":\s*\n?\s*(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\")",
        chunk,
    )
    if not m:
        return ""
    val = m.group(1) if m.group(1) is not None else m.group(2)
    return _js_unescape(val)


def parse_posts(js_text: str) -> list[dict]:
    body = js_text[js_text.index("window.BLOG_POSTS"):]
    starts = [m.start() for m in re.finditer(r"\n  \{\n    id: '", body)]
    posts: list[dict] = []
    for i, s in enumerate(starts):
        e = starts[i + 1] if i + 1 < len(starts) else len(body)
        chunk = body[s:e]
        post = {
            "id": _str_field(chunk, "id"),
            "category": _str_field(chunk, "category"),
            "categoryLabel": _str_field(chunk, "categoryLabel"),
            "title": _str_field(chunk, "title"),
            "excerpt": _str_field(chunk, "excerpt"),
            "date": _str_field(chunk, "date"),
            "thumb": _str_field(chunk, "thumb"),
            "thumbAlt": _str_field(chunk, "thumbAlt"),
        }
        mt = re.search(r"\n    tags:\s*\[(.*?)\]", chunk, re.S)
        if mt:
            post["tags"] = [
                _js_unescape(a if a is not None else b)
                for a, b in re.findall(r"'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"", mt.group(1))
            ]
        else:
            post["tags"] = []
        mc = re.search(r"\n    content: `", chunk)
        if not mc:
            raise ValueError(f"content 를 찾지 못했습니다: {post['id']}")
        cs = mc.end()
        ce = chunk.index("`", cs)
        post["content"] = chunk[cs:ce]
        posts.append(post)
    return posts


def parse_photos(js_text: str) -> list[dict]:
    out = []
    for line in js_text.splitlines():
        line = line.strip()
        if not line.startswith("{") or "src:" not in line:
            continue
        m = re.search(r"src:\s*'([^']+)'", line)
        if not m:
            continue
        c = re.search(r"caption:\s*'((?:[^'\\]|\\.)*)'", line)
        d = re.search(r"date:\s*'([^']*)'", line)
        out.append({
            "src": m.group(1),
            "caption": _js_unescape(c.group(1)) if c else "",
            "date": d.group(1) if d else "",
        })
    return out


# ───────────────────────── 도우미 ─────────────────────────
def plain_len(content_html: str) -> int:
    txt = re.sub(r"<[^>]+>", " ", content_html)
    txt = html.unescape(txt)
    return len(re.sub(r"\s+", " ", txt).strip())


def reading_minutes(post: dict) -> int:
    import math

    return max(2, math.ceil(plain_len(post["content"]) / 480))


def fmt_date(iso: str) -> str:
    p = iso.split("-")
    if len(p) != 3:
        return iso
    return f"{p[0]}년 {int(p[1])}월 {int(p[2])}일"


def post_url(post: dict) -> str:
    return f"{SITE}posts/{post['id']}.html"


def abs_asset(rel: str) -> str:
    return SITE + rel.lstrip("/")


def esc(s: str) -> str:
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;"))


def related_posts(posts: list[dict], post: dict, limit: int = 3) -> list[dict]:
    others = [p for p in posts if p["id"] != post["id"]]
    same = [p for p in others if p["category"] == post["category"]]
    rest = [p for p in others if p["category"] != post["category"]]
    return (same + rest)[:limit]


def rfc822(date_iso: str) -> str:
    y, m, d = (int(x) for x in date_iso.split("-"))
    return format_datetime(datetime(y, m, d, 9, 0, tzinfo=KST))


# ───────────────────────── 글 하나 따로 보는 페이지 ─────────────────────────
POST_PAGE = """<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title} — 멋진개철의 블로그</title>
  <meta name="description" content="{desc}">
  <meta name="keywords" content="{keywords}">
  <meta name="author" content="멋진개철">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta name="theme-color" content="#1E4D3B">
  <link rel="canonical" href="{url}">
  <link rel="sitemap" type="application/xml" title="멋진개철의 블로그 사이트맵" href="{sitemap}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="멋진개철의 블로그">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{image}">
  <meta property="og:image:alt" content="{image_alt}">
  <meta property="og:locale" content="ko_KR">
  <meta property="article:published_time" content="{date}">
  <meta property="article:section" content="{section}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{title}">
  <meta name="twitter:description" content="{desc}">
  <meta name="twitter:image" content="{image}">
  <link rel="icon" type="image/svg+xml" href="../assets/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@500;700;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../styles.css?v=20261219">
  <script type="application/ld+json">
{jsonld}
  </script>
</head>
<body>
  <a class="skip-link" href="#article">본문으로 바로 가기</a>

  <header class="site-header" id="top">
    <div class="wrap header-inner">
      <a class="brand" href="../" aria-label="멋진개철의 블로그로 돌아가기">
        <img class="brand-avatar" src="../assets/profile-avatar.jpg" alt="" width="44" height="44"
             onerror="this.onerror=null;this.src='../assets/profile.svg';">
        <span class="brand-text">
          <strong>멋진개철의 블로그</strong>
          <small>골프 · 건강 · 문화 이야기</small>
        </span>
      </a>
      <a class="btn btn-outline btn-sm" href="../#post-{id}">블로그에서 크게 보기</a>
    </div>
  </header>

  <main class="wrap single-main">
    <nav class="crumbs" aria-label="위치">
      <a href="../">멋진개철의 블로그</a>
      <span aria-hidden="true">›</span>
      <span>{section}</span>
    </nav>

    <article class="reader-article single-article" id="article">
      <p class="reader-cat" data-cat="{category}">{section}</p>
      <h1 class="reader-title">{title}</h1>
      <p class="reader-meta">{date_text} · 약 {minutes}분 읽기</p>
      <img class="reader-hero" src="../{thumb}" alt="{image_alt}">
      <div class="reader-body">
{content}
      </div>

      <div class="reader-end">
        <div class="reader-actions single-back">
          <a class="btn btn-primary" href="../#post-{id}">멋진개철의 블로그에서 이어 보기</a>
          <a class="btn btn-ghost" href="../#posts">글 목록 전체 보기</a>
        </div>
        <section class="related" aria-label="함께 읽으면 좋은 글">
          <h2 class="related-title">함께 읽으면 좋은 글</h2>
          <div class="related-list">
{related}
          </div>
        </section>
      </div>
    </article>
  </main>

  <footer class="site-footer">
    <div class="wrap footer-inner">
      <div class="footer-brand">
        <strong>멋진개철의 블로그</strong>
        <p>골프 · 건강 · 문화 이야기를 나누는 공간</p>
      </div>
      <div class="footer-links">
        <a class="footer-link" href="https://www.youtube.com/@대리개철" target="_blank" rel="noopener">유튜브 @대리개철</a>
        <a class="footer-link" href="../#photos">📸 사진첩</a>
        <a class="footer-link" href="../">블로그 홈</a>
        <a class="footer-link" href="#top">↑ 맨 위로</a>
      </div>
      <p class="footer-copy">© 2026 멋진개철. 이 블로그의 글과 그림은 멋진개철이 직접 정리한 것입니다.</p>
    </div>
  </footer>
</body>
</html>
"""


def build_post_page(post: dict, posts: list[dict]) -> str:
    url = post_url(post)
    image = abs_asset(post["thumb"])
    content = post["content"]
    # static 페이지는 blog/posts/ 안에 있으므로 상대 경로를 한 단계 올린다
    content = content.replace('src="assets/', 'src="../assets/').replace('href="assets/', 'href="../assets/')
    if content.startswith("\n"):
        content = content[1:]
    content = content.rstrip()
    if not content.endswith("\n"):
        content += "\n"

    related = "\n".join(
        f'            <a class="related-card" href="{p["id"]}.html">\n'
        f'              <img src="../{p["thumb"]}" alt="" loading="lazy" width="168" height="112">\n'
        f'              <span class="related-info">\n'
        f'                <span class="related-cat">{esc(p["categoryLabel"])}</span>\n'
        f'                <strong>{esc(p["title"])}</strong>\n'
        f'              </span>\n'
        f'            </a>'
        for p in related_posts(posts, post)
    )

    jsonld_obj = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BlogPosting",
                "@id": url + "#article",
                "mainEntityOfPage": {"@type": "WebPage", "@id": url},
                "url": url,
                "headline": post["title"],
                "description": post["excerpt"],
                "image": [image],
                "datePublished": post["date"],
                "dateModified": post["date"],
                "inLanguage": "ko-KR",
                "articleSection": post["categoryLabel"],
                "keywords": ", ".join(post["tags"]),
                "author": {"@type": "Person", "name": "멋진개철", "url": SITE, "sameAs": [YOUTUBE]},
                "publisher": {
                    "@type": "Person",
                    "name": "멋진개철",
                    "url": SITE,
                    "image": {"@type": "ImageObject", "url": SITE + "assets/profile-avatar.jpg"},
                },
                "isPartOf": {"@type": "Blog", "@id": SITE + "#blog", "name": "멋진개철의 블로그", "url": SITE},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "멋진개철의 블로그", "item": SITE},
                    {"@type": "ListItem", "position": 2, "name": post["categoryLabel"], "item": SITE + "#posts"},
                    {"@type": "ListItem", "position": 3, "name": post["title"], "item": url},
                ],
            },
        ],
    }
    keywords_list: list[str] = []
    for kw in ["멋진개철", "멋진개철의 블로그"] + post["tags"]:
        if kw and kw not in keywords_list:
            keywords_list.append(kw)
    return POST_PAGE.format(
        title=esc(post["title"]),
        desc=esc(post["excerpt"]),
        keywords=esc(", ".join(keywords_list)),
        url=url,
        sitemap=SITE + "sitemap.xml",
        image=image,
        image_alt=esc(post["thumbAlt"]),
        date=post["date"],
        section=esc(post["categoryLabel"]),
        id=post["id"],
        category=post["category"],
        date_text=fmt_date(post["date"]),
        minutes=reading_minutes(post),
        thumb=post["thumb"],
        content=content,
        related=related,
        jsonld=json.dumps(jsonld_obj, ensure_ascii=False, indent=2),
    )


# ───────────────────────── index.html 갱신 ─────────────────────────
def build_index_jsonld(posts: list[dict]) -> str:
    blog_posts = [
        {
            "@type": "BlogPosting",
            "@id": post_url(p) + "#article",
            "url": post_url(p),
            "headline": p["title"],
            "description": p["excerpt"],
            "datePublished": p["date"],
            "image": abs_asset(p["thumb"]),
            "articleSection": p["categoryLabel"],
        }
        for p in posts
    ]
    graph = [
        {
            "@type": "WebSite",
            "@id": SITE + "#website",
            "url": SITE,
            "name": "멋진개철의 블로그",
            "alternateName": ["멋진개철 블로그", "멋진개철"],
            "description": BLOG_DESC,
            "inLanguage": "ko-KR",
            "publisher": {"@id": SITE + "#person"},
        },
        {
            "@type": "Blog",
            "@id": SITE + "#blog",
            "url": SITE,
            "name": "멋진개철의 블로그",
            "description": BLOG_DESC,
            "inLanguage": "ko-KR",
            "author": {"@id": SITE + "#person"},
            "publisher": {"@id": SITE + "#person"},
            "blogPost": blog_posts,
        },
        {
            "@type": "Person",
            "@id": SITE + "#person",
            "name": "멋진개철",
            "alternateName": ["대리개철"],
            "url": SITE,
            "image": SITE + "assets/profile.jpg",
            "description": "골프를 사랑하고 브루(Vrew)로 이야기를 나누는 유튜브 채널 '멋진개철(@대리개철)'의 운영자",
            "sameAs": [YOUTUBE],
        },
        {
            "@type": "ItemList",
            "@id": SITE + "#posts-list",
            "name": "멋진개철의 블로그 글 목록",
            "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "url": post_url(p), "name": p["title"]}
                for i, p in enumerate(posts)
            ],
        },
    ]
    obj = {"@context": "https://schema.org", "@graph": graph}
    return (
        '<script type="application/ld+json" id="blog-jsonld">\n'
        + json.dumps(obj, ensure_ascii=False, indent=2)
        + "\n  </script>"
    )


def update_index(posts: list[dict]) -> bool:
    path = ROOT / "index.html"
    text = path.read_text(encoding="utf-8")
    orig = text

    jsonld_block = (
        "<!-- JSON-LD:START (blog/tools/build_site.py 가 posts.js 를 읽어 자동으로 다시 만듭니다) -->\n  "
        + build_index_jsonld(posts)
        + "\n  <!-- JSON-LD:END -->"
    )
    text, n1 = re.subn(
        r"<!-- JSON-LD:START.*?-->.*?<!-- JSON-LD:END -->",
        lambda m: jsonld_block,
        text,
        count=1,
        flags=re.S,
    )

    items = "\n".join(
        f'            <li><a href="posts/{p["id"]}.html">{esc(p["title"])}</a></li>' for p in posts
    )
    noscript_block = (
        "<!-- NOSCRIPT-POSTS:START (blog/tools/build_site.py 가 자동으로 다시 만듭니다) -->\n"
        f'          <ul class="noscript-list">\n{items}\n          </ul>\n'
        "          <!-- NOSCRIPT-POSTS:END -->"
    )
    text, n2 = re.subn(
        r"<!-- NOSCRIPT-POSTS:START.*?-->.*?<!-- NOSCRIPT-POSTS:END -->",
        lambda m: noscript_block,
        text,
        count=1,
        flags=re.S,
    )
    if n1 != 1 or n2 != 1:
        raise RuntimeError(f"index.html 표시자를 찾지 못했습니다. jsonld={n1}, noscript={n2}")
    if text != orig:
        path.write_text(text, encoding="utf-8")
        return True
    return False


# ───────────────────────── sitemap · feed ─────────────────────────
def build_sitemap(posts: list[dict], photos: list[dict]) -> str:
    latest = max([p["date"] for p in posts] + [datetime.now(KST).strftime("%Y-%m-%d")])
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
        '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
        "  <url>",
        f"    <loc>{SITE}</loc>",
        f"    <lastmod>{latest}</lastmod>",
        "    <changefreq>weekly</changefreq>",
        "    <priority>1.0</priority>",
        "    <image:image>",
        f"      <image:loc>{SITE}assets/og-cover.jpg</image:loc>",
        "      <image:title>멋진개철의 블로그</image:title>",
        "    </image:image>",
    ]
    for ph in photos:
        lines += [
            "    <image:image>",
            f"      <image:loc>{abs_asset(ph['src'])}</image:loc>",
            f"      <image:title>{esc(ph['caption'] or '멋진개철의 사진')}</image:title>",
            "    </image:image>",
        ]
    lines.append("  </url>")
    for p in posts:
        lines += [
            "  <url>",
            f"    <loc>{post_url(p)}</loc>",
            f"    <lastmod>{p['date']}</lastmod>",
            "    <changefreq>monthly</changefreq>",
            "    <priority>0.8</priority>",
            "    <image:image>",
            f"      <image:loc>{abs_asset(p['thumb'])}</image:loc>",
            f"      <image:title>{esc(p['thumbAlt'] or p['title'])}</image:title>",
            "    </image:image>",
            "  </url>",
        ]
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def build_feed(posts: list[dict]) -> str:
    ordered = sorted(posts, key=lambda p: p["date"], reverse=True)
    items = []
    for p in ordered:
        items.append(
            "\n".join([
                "    <item>",
                f"      <title>{esc(p['title'])}</title>",
                f"      <link>{post_url(p)}</link>",
                f'      <guid isPermaLink="true">{post_url(p)}</guid>',
                f"      <pubDate>{rfc822(p['date'])}</pubDate>",
                f"      <category>{esc(p['categoryLabel'])}</category>",
                f"      <description>{esc(p['excerpt'])}</description>",
                "    </item>",
            ])
        )
    latest = rfc822(ordered[0]["date"]) if ordered else rfc822(datetime.now(KST).strftime("%Y-%m-%d"))
    return "\n".join([
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
        "  <channel>",
        "    <title>멋진개철의 블로그</title>",
        f"    <link>{SITE}</link>",
        f'    <atom:link href="{SITE}feed.xml" rel="self" type="application/rss+xml"/>',
        f"    <description>{esc(BLOG_DESC)}</description>",
        "    <language>ko</language>",
        f"    <lastBuildDate>{latest}</lastBuildDate>",
        *items,
        "  </channel>",
        "</rss>",
    ]) + "\n"


# ───────────────────────── main ─────────────────────────
def main() -> int:
    posts_js = (ROOT / "posts.js").read_text(encoding="utf-8")
    photos_js = (ROOT / "photos.js").read_text(encoding="utf-8") if (ROOT / "photos.js").exists() else ""

    posts = parse_posts(posts_js)
    photos = parse_photos(photos_js)
    if not posts:
        print("posts.js 에서 글을 찾지 못했습니다.", file=sys.stderr)
        return 1

    ids = [p["id"] for p in posts]
    if len(set(ids)) != len(ids):
        print("posts.js 에 같은 id 가 두 번 있습니다:", ids, file=sys.stderr)
        return 1

    out_dir = ROOT / "posts"
    out_dir.mkdir(exist_ok=True)
    keep = set()
    for p in posts:
        page = build_post_page(p, posts)
        fname = f"{p['id']}.html"
        keep.add(fname)
        (out_dir / fname).write_text(page, encoding="utf-8")
        print(f"  posts/{fname}  ({len(page):,} 자)")
    # posts.js 에서 빠진 옛 페이지가 있으면 알린다 (지우지는 않는다)
    for old in sorted(out_dir.glob("*.html")):
        if old.name not in keep:
            print(f"  ! posts.js 에 없는 옛 페이지: posts/{old.name}")

    (ROOT / "sitemap.xml").write_text(build_sitemap(posts, photos), encoding="utf-8")
    (ROOT / "feed.xml").write_text(build_feed(posts), encoding="utf-8")
    changed = update_index(posts)
    print(f"  sitemap.xml · feed.xml 갱신, index.html {'갱신됨' if changed else '변경 없음'}")
    print(f"글 {len(posts)}편, 사진 {len(photos)}장")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
