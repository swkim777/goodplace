/**
 * GoodPlace 애플리케이션 컨트롤러
 * - 랜딩 검색 폼, 인기 여행지 빠른 선택 칩, URL 해시 상태, 실시간 검색 흐름을 통합 관리한다.
 */
(function (global) {
  'use strict';

  const GoodPlace = (global.GoodPlace = global.GoodPlace || {});

  let activeSearchToken = 0;

  function getElements() {
    return {
      brandLink: document.getElementById('brand-home-link'),
      resetBtn: document.getElementById('reset-search-btn'),
      landingSection: document.getElementById('landing-section'),
      searchForm: document.getElementById('destination-form'),
      searchInput: document.getElementById('destination-input'),
      submitBtn: document.getElementById('destination-submit'),
      quickPicksList: document.getElementById('quick-picks-list'),
      statusSection: document.getElementById('status-section'),
      statusTitle: document.getElementById('status-title'),
      statusMessage: document.getElementById('status-message'),
      statusSteps: document.getElementById('status-steps'),
      errorSection: document.getElementById('error-section'),
      errorBody: document.getElementById('error-body'),
      errorBtn: document.getElementById('error-home-btn'),
      blogSection: document.getElementById('blog-section')
    };
  }

  /**
   * URL 해시에서 여행지 쿼리(#q=...)를 추출한다.
   */
  function readDestinationFromHash() {
    const hash = global.location.hash || '';
    if (!hash.startsWith('#q=')) return '';
    try {
      return decodeURIComponent(hash.slice(3)).trim();
    } catch (_e) {
      return '';
    }
  }

  /**
   * URL 해시를 현재 검색 여행지로 업데이트한다.
   */
  function updateHash(destination) {
    const nextHash = destination ? `#q=${encodeURIComponent(destination)}` : '';
    if (global.location.hash !== nextHash) {
      if (nextHash) {
        global.history.pushState(null, '', nextHash);
      } else {
        global.history.pushState(null, '', global.location.pathname + global.location.search);
      }
    }
  }

  function init() {
    const elements = getElements();
    const { CONFIG, searchService, blogComposer, renderer } = GoodPlace;

    function goHome(pushHash = true) {
      activeSearchToken += 1;
      document.title = 'GoodPlace — 여행지 추천 매거진 블로그';
      renderer.setViewState(elements, 'landing');
      elements.submitBtn.disabled = false;
      if (pushHash) updateHash('');
      elements.searchInput.focus();
      global.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function runDestinationSearch(rawQuery, pushHash = true) {
      const destination = rawQuery.trim();
      if (!destination) {
        elements.searchInput.focus();
        return;
      }

      const token = ++activeSearchToken;
      elements.searchInput.value = destination;
      elements.submitBtn.disabled = true;
      if (pushHash) updateHash(destination);

      renderer.renderLoading(
        elements,
        destination,
        0,
        `'${destination}'의 위치와 대표 정보를 실시간으로 확인하고 있습니다.`
      );

      try {
        const searchResult = await searchService.searchDestination(
          destination,
          (stepIndex, message) => {
            if (token !== activeSearchToken) return;
            renderer.renderLoading(elements, destination, stepIndex, message);
          }
        );

        if (token !== activeSearchToken) return;

        const blogPost = blogComposer.composeBlogPost(searchResult);
        document.title = `${blogPost.destination} 여행기 — GoodPlace`;
        renderer.renderBlogPost(elements, blogPost, (nextDest) => {
          runDestinationSearch(nextDest, true);
        });
      } catch (err) {
        if (token !== activeSearchToken) return;
        const message =
          err && err.message
            ? err.message
            : '여행지 정보를 불러오는 중 네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
        renderer.renderError(elements, message, () => goHome(true));
      } finally {
        if (token === activeSearchToken) {
          elements.submitBtn.disabled = false;
        }
      }
    }

    // 인기 추천 여행지 칩 렌더링
    renderer.renderQuickPicks(
      elements.quickPicksList,
      CONFIG.POPULAR_DESTINATIONS,
      (name) => runDestinationSearch(name, true)
    );

    // 검색 폼 제출 이벤트
    elements.searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      runDestinationSearch(elements.searchInput.value, true);
    });

    // 홈으로 돌아가기(새 여행지 검색)
    elements.brandLink.addEventListener('click', (event) => {
      event.preventDefault();
      goHome(true);
    });
    elements.resetBtn.addEventListener('click', () => goHome(true));

    // 브라우저 뒤로가기/앞으로가기 지원
    global.addEventListener('popstate', () => {
      const fromHash = readDestinationFromHash();
      if (fromHash) {
        runDestinationSearch(fromHash, false);
      } else {
        goHome(false);
      }
    });

    // 초기 진입 시 해시에 여행지가 지정되어 있으면 자동 실행
    const initialQuery = readDestinationFromHash();
    if (initialQuery) {
      runDestinationSearch(initialQuery, false);
    } else {
      renderer.setViewState(elements, 'landing');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
