/**
 * GoodPlace 매거진 에디토리얼 DOM 렌더러
 * - 외부 API 텍스트는 반드시 textContent로 삽입해 XSS를 방지한다.
 * - 검색 진행 상태, 오류 안내, 매거진 블로그 포스트 뷰 전환 및 목차 스크롤 연동을 담당한다.
 */
(function (global) {
  'use strict';

  const GoodPlace = (global.GoodPlace = global.GoodPlace || {});

  const PROGRESS_LABELS = [
    '여행지 위치와 대표 개요 확인',
    '주변 대중 인기 명소 후보 탐색',
    '조회수 및 관광 적합도 분석 (상위 5곳 선정)',
    '1인칭 매거진 여행기 편성'
  ];

  let activeObserver = null;

  /**
   * DOM 요소 생성 헬퍼
   */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /**
   * 화면 상태 전환 (landing | loading | error | blog)
   */
  function setViewState(elements, state) {
    elements.landingSection.hidden = state !== 'landing';
    elements.statusSection.hidden = state !== 'loading';
    elements.errorSection.hidden = state !== 'error';
    elements.blogSection.hidden = state !== 'blog';
    elements.resetBtn.hidden = state === 'landing';
  }

  /**
   * 추천 인기 여행지 칩 렌더링
   */
  function renderQuickPicks(container, destinations, onPick) {
    container.replaceChildren();
    destinations.forEach((name) => {
      const btn = el('button', 'pick-chip', name);
      btn.type = 'button';
      btn.addEventListener('click', () => onPick(name));
      container.appendChild(btn);
    });
  }

  /**
   * 실시간 웹 검색 진행 상태 렌더링
   */
  function renderLoading(elements, destination, stepIndex, message) {
    setViewState(elements, 'loading');
    elements.statusTitle.textContent = `${destination} 여행기를 준비하고 있습니다`;
    elements.statusMessage.textContent = message;

    elements.statusSteps.replaceChildren();
    PROGRESS_LABELS.forEach((label, idx) => {
      const li = el('li', 'status-steps__item');
      if (idx < stepIndex) li.classList.add('is-done');
      else if (idx === stepIndex) li.classList.add('is-active');

      const dot = el('span', 'status-steps__dot');
      dot.setAttribute('aria-hidden', 'true');
      const text = el('span', '', label);

      li.append(dot, text);
      elements.statusSteps.appendChild(li);
    });
  }

  /**
   * 오류 안내 렌더링
   */
  function renderError(elements, message, onRetryHome) {
    setViewState(elements, 'error');
    elements.errorBody.textContent = message;
    elements.errorBtn.onclick = onRetryHome;
  }

  /**
   * 사진 프레임 생성 (이미지 누락 또는 로드 실패 시 깔끔한 대체 커버 자동 표시)
   */
  function createSpotFigure(chapter, destination) {
    const figure = el('figure', 'spot-figure');
    const frame = el('div', 'spot-figure__frame');

    const renderFallback = () => {
      frame.replaceChildren();
      const fb = el('div', 'spot-figure__fallback');
      fb.append(
        el('div', 'spot-figure__fallback-name', chapter.title),
        el('div', 'spot-figure__fallback-sub', `${destination} · ${chapter.categoryTag}`)
      );
      frame.appendChild(fb);
    };

    if (chapter.imageUrl) {
      const img = el('img', 'spot-figure__img');
      img.src = chapter.imageUrl;
      img.alt = `${destination}의 대표 명소 ${chapter.title} 전경`;
      img.loading = chapter.index === 1 ? 'eager' : 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', renderFallback);
      frame.appendChild(img);
    } else {
      renderFallback();
    }

    const caption = el('figcaption', 'spot-figure__caption', chapter.imageCaption);
    figure.append(frame, caption);
    return figure;
  }

  /**
   * 명소 챕터 1개 DOM 생성
   */
  function createSpotChapter(chapter, destination) {
    const section = el('section', 'spot-chapter');
    section.id = chapter.anchorId;

    const header = el('header', 'spot-chapter__header');
    const sequence = el('div', 'spot-chapter__sequence');
    sequence.append(
      el('span', 'spot-chapter__num', String(chapter.index)),
      el('span', 'spot-chapter__time', `${chapter.timeLabel} · ${chapter.periodLabel}`),
      el('span', 'spot-chapter__tag', chapter.categoryTag)
    );

    const title = el('h2', 'spot-chapter__title', chapter.title);
    const subtitle = el('p', 'spot-chapter__subtitle', chapter.subtitle);
    header.append(sequence, title, subtitle);

    const figure = createSpotFigure(chapter, destination);

    const prose = el('div', 'spot-prose');
    chapter.paragraphs.forEach((paragraphText) => {
      prose.appendChild(el('p', '', paragraphText));
    });

    const note = el('div', 'field-note');
    note.append(
      el('p', 'field-note__title', '여행자 현장 메모'),
      el('p', 'field-note__text', chapter.fieldNote)
    );

    const links = el('div', 'field-note__links');
    if (chapter.mapUrl) {
      const mapLink = el('a', '', '지도에서 위치 확인하기');
      mapLink.href = chapter.mapUrl;
      mapLink.target = '_blank';
      mapLink.rel = 'noopener noreferrer';
      links.appendChild(mapLink);
    }
    if (chapter.wikiUrl) {
      const wikiLink = el('a', '', '위키백과 원문 보기');
      wikiLink.href = chapter.wikiUrl;
      wikiLink.target = '_blank';
      wikiLink.rel = 'noopener noreferrer';
      links.appendChild(wikiLink);
    }
    note.appendChild(links);

    section.append(header, figure, prose, note);
    return section;
  }

  /**
   * 우측 고정 여정 목차 생성 및 스크롤 스파이 연결
   */
  function createItineraryAside(post) {
    const aside = el('aside', 'itinerary-aside');
    aside.setAttribute('aria-label', '오늘의 5곳 여정 목차');

    const card = el('div', 'itinerary-card');
    card.appendChild(el('h2', 'itinerary-card__title', `${post.destination} 하루 여정`));

    const list = el('ol', 'itinerary-list');
    const linkMap = new Map();

    post.chapters.forEach((chapter, idx) => {
      const li = el('li');
      const link = el('a', 'itinerary-link');
      if (idx === 0) link.classList.add('is-active');
      link.href = `#${chapter.anchorId}`;

      const num = el('span', 'itinerary-link__num', String(chapter.index));
      const labelWrap = el('span');
      labelWrap.append(
        document.createTextNode(chapter.title),
        el('span', 'itinerary-link__time', chapter.timeLabel)
      );

      link.append(num, labelWrap);
      li.appendChild(link);
      list.appendChild(li);
      linkMap.set(chapter.anchorId, link);
    });

    const sourceNote = el(
      'p',
      'itinerary-card__source',
      '실시간 Wikipedia·Wikimedia Commons·OpenStreetMap 공개 데이터를 바탕으로 대중 인기 상위 5곳을 자동 구성했습니다.'
    );

    card.append(list, sourceNote);
    aside.appendChild(card);

    return { aside, linkMap };
  }

  /**
   * 챕터 스크롤 위치에 따라 목차 활성 항목을 업데이트한다.
   */
  function bindScrollSpy(chapters, linkMap) {
    if (activeObserver) {
      activeObserver.disconnect();
      activeObserver = null;
    }
    if (!('IntersectionObserver' in global)) return;

    activeObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          linkMap.forEach((link) => link.classList.remove('is-active'));
          const activeLink = linkMap.get(entry.target.id);
          if (activeLink) activeLink.classList.add('is-active');
        });
      },
      { rootMargin: '-22% 0px -62% 0px', threshold: 0.01 }
    );

    chapters.forEach((chapter) => {
      const target = document.getElementById(chapter.anchorId);
      if (target) activeObserver.observe(target);
    });
  }

  /**
   * 완성된 매거진 여행 블로그 포스트 렌더링
   */
  function renderBlogPost(elements, post, onSelectDestination) {
    setViewState(elements, 'blog');
    elements.blogSection.replaceChildren();

    const article = el('article');

    // 1. 매거진 커버 히어로
    const cover = el('header', 'article-cover');
    if (post.coverImage) {
      const coverImg = el('img', 'article-cover__img');
      coverImg.src = post.coverImage;
      coverImg.alt = `${post.destination} 대표 풍경`;
      coverImg.referrerPolicy = 'no-referrer';
      coverImg.addEventListener('error', () => coverImg.remove());
      cover.appendChild(coverImg);
    }
    cover.appendChild(el('div', 'article-cover__scrim'));

    const coverContent = el('div', 'article-cover__content');
    const locationBadge = post.country ? `${post.destination} · ${post.country}` : post.destination;
    coverContent.append(
      el('span', 'article-cover__location', locationBadge),
      el('h1', 'article-cover__title', post.headline),
      el('p', 'article-cover__lead', post.lead)
    );

    const meta = el('div', 'article-cover__meta');
    meta.append(
      el('span', '', `발행일 ${post.publishedDate}`),
      el('span', '', `대중 인기 명소 ${post.chapters.length}선`),
      el('span', '', '실시간 웹 검색 기반 여행 에세이')
    );
    coverContent.appendChild(meta);
    cover.appendChild(coverContent);

    // 2. 본문 + 우측 여정 목차 2단 레이아웃
    const shell = el('div', 'article-shell');
    const body = el('div', 'article-body');

    // 프롤로그
    const prologue = el('section', 'prologue');
    prologue.appendChild(el('h2', 'prologue__heading', '여행을 시작하며'));
    post.prologueParagraphs.forEach((text) => {
      prologue.appendChild(el('p', '', text));
    });
    body.appendChild(prologue);

    // 명소 5개 챕터
    post.chapters.forEach((chapter) => {
      body.appendChild(createSpotChapter(chapter, post.destination));
    });

    // 에필로그 + 다음 여행지 추천 칩
    const epilogue = el('section', 'epilogue');
    epilogue.appendChild(el('h2', 'epilogue__heading', `${post.destination}의 하루를 마치며`));
    post.epilogueParagraphs.forEach((text) => {
      epilogue.appendChild(el('p', '', text));
    });

    const nextWrap = el('div', 'epilogue__next');
    nextWrap.appendChild(el('p', 'epilogue__next-label', '다음으로 떠나볼 인기 여행지'));
    const nextChips = el('div', 'epilogue__chips');
    post.nextSuggestions.forEach((destName) => {
      const chip = el('button', 'pick-chip', destName);
      chip.type = 'button';
      chip.addEventListener('click', () => onSelectDestination(destName));
      nextChips.appendChild(chip);
    });
    nextWrap.appendChild(nextChips);
    epilogue.appendChild(nextWrap);
    body.appendChild(epilogue);

    const { aside, linkMap } = createItineraryAside(post);
    shell.append(body, aside);

    article.append(cover, shell);
    elements.blogSection.appendChild(article);

    bindScrollSpy(post.chapters, linkMap);
    global.scrollTo({ top: 0, behavior: 'smooth' });
  }

  GoodPlace.renderer = {
    setViewState,
    renderQuickPicks,
    renderLoading,
    renderError,
    renderBlogPost
  };
})(window);
