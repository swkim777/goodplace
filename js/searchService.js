/**
 * GoodPlace 실시간 무료 공개 웹 검색 엔진
 * - OpenStreetMap Nominatim (여행지 중심 좌표 및 대표 위키 연결)
 * - Wikipedia MediaWiki API (ko/en: geosearch + 관광 키워드 검색 + 최근 60일 pageviews 인기도)
 * - Wikimedia Commons API (누락 이미지 실시간 보충)
 */
(function (global) {
  'use strict';

  const GoodPlace = (global.GoodPlace = global.GoodPlace || {});
  const {
    ENDPOINTS,
    TOURISM_KEYWORDS,
    PLACE_TYPE_PATTERN,
    EXCLUDE_TITLE_PATTERNS,
    EXCLUDE_CATEGORY_PATTERNS
  } = GoodPlace.CONFIG;

  /**
   * 타임아웃이 포함된 JSON fetch 유틸리티
   * @param {string} url 요청 URL
   * @param {number} timeoutMs 제한 시간(ms)
   * @returns {Promise<any>}
   */
  async function fetchJson(url, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * MediaWiki API GET 요청 헬퍼 (origin=* CORS 허용)
   * @param {string} endpoint API 베이스 URL
   * @param {Record<string, string|number>} params 쿼리 파라미터
   */
  async function fetchWiki(endpoint, params) {
    const query = new URLSearchParams({
      format: 'json',
      origin: '*',
      ...params
    });
    return fetchJson(`${endpoint}?${query.toString()}`);
  }

  /**
   * 두 위경도 좌표 사이의 거리(km)를 하버사인 공식으로 계산한다.
   */
  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * 1단계: OpenStreetMap Nominatim으로 여행지 위치 및 대표 위키 연결 정보 조회
   * @param {string} rawQuery 사용자 입력 여행지명
   */
  async function lookupDestinationGeo(rawQuery) {
    const url =
      `${ENDPOINTS.NOMINATIM}?format=jsonv2&limit=5&addressdetails=1&extratags=1&namedetails=1` +
      `&accept-language=ko,en&q=${encodeURIComponent(rawQuery)}`;
    try {
      const list = await fetchJson(url, 10000);
      if (!Array.isArray(list) || list.length === 0) {
        return null;
      }

      // 행정구역/도시/섬/관광지 타입 우선 선택
      const preferred =
        list.find((item) =>
          ['administrative', 'city', 'town', 'island', 'region', 'state', 'tourism'].includes(
            item.addresstype || item.type
          )
        ) || list[0];

      const lat = parseFloat(preferred.lat);
      const lon = parseFloat(preferred.lon);
      const bbox = preferred.boundingbox
        ? preferred.boundingbox.map((v) => parseFloat(v))
        : null;

      // 여행지 반경 추정 (제주도 같은 광역/섬 지역도 인접 타국·타지역이 섞이지 않도록 최대 80km로 제한)
      let regionSpanKm = 25;
      if (bbox && bbox.length === 4) {
        const span = haversineKm(bbox[0], bbox[2], bbox[1], bbox[3]);
        regionSpanKm = Math.max(15, Math.min(80, span * 0.65));
      }

      const wikiTag = preferred.extratags && preferred.extratags.wikipedia
        ? preferred.extratags.wikipedia
        : '';
      const koName =
        (preferred.namedetails && preferred.namedetails['name:ko']) ||
        preferred.name ||
        rawQuery;
      const enName =
        (preferred.namedetails && preferred.namedetails['name:en']) ||
        preferred.name ||
        '';

      return {
        lat,
        lon,
        displayName: preferred.display_name || rawQuery,
        country: (preferred.address && preferred.address.country) || '',
        countryCode: (preferred.address && preferred.address.country_code) || '',
        koName,
        enName,
        wikiTag,
        regionSpanKm
      };
    } catch (_err) {
      return null;
    }
  }

  /**
   * Nominatim의 wikipedia 태그(예: en:Paris, ko:제주특별자치도)를 통해
   * 한국어 위키백과 대표 문서를 정확히 식별해 동음이의어('파리'=곤충 등)를 방지한다.
   */
  async function lookupDestinationOverview(rawQuery, geoInfo) {
    let koTitle = '';
    let enTitle = geoInfo ? geoInfo.enName : '';

    if (geoInfo && geoInfo.wikiTag) {
      const [lang, ...rest] = geoInfo.wikiTag.split(':');
      const taggedTitle = rest.join(':').trim();
      if (lang === 'ko' && taggedTitle) {
        koTitle = taggedTitle;
      } else if (lang === 'en' && taggedTitle) {
        enTitle = taggedTitle;
        // 영어 위키 문서에서 한국어 위키 연결 제목(langlinks) 조회
        try {
          const llData = await fetchWiki(ENDPOINTS.EN_WIKI, {
            action: 'query',
            titles: taggedTitle,
            prop: 'langlinks',
            lllang: 'ko',
            redirects: 1
          });
          const pages = llData.query && llData.query.pages ? Object.values(llData.query.pages) : [];
          if (pages[0] && pages[0].langlinks && pages[0].langlinks[0]) {
            koTitle = pages[0].langlinks[0]['*'];
          }
        } catch (_e) {
          // 무시하고 폴백 진행
        }
      }
    }

    // koTitle이 아직 없으면 한국어 위키에서 여행지/도시 검색
    if (!koTitle) {
      try {
        const searchRes = await fetchWiki(ENDPOINTS.KO_WIKI, {
          action: 'query',
          list: 'search',
          srsearch: `${rawQuery} 관광 OR 도시 OR 지역`,
          srlimit: 5
        });
        const hits = (searchRes.query && searchRes.query.search) || [];
        const exactHit = hits.find(
          (h) => h.title === rawQuery || h.title.startsWith(`${rawQuery} (`) || h.title.includes(rawQuery)
        );
        koTitle = exactHit ? exactHit.title : hits[0] ? hits[0].title : rawQuery;
      } catch (_e) {
        koTitle = rawQuery;
      }
    }

    // 여행지 대표 문서 상세(요약 + 커버 이미지 + 좌표) 조회
    let overview = {
      title: koTitle || rawQuery,
      displayTitle: rawQuery,
      summary: '',
      coverImage: '',
      url: '',
      lat: geoInfo ? geoInfo.lat : null,
      lon: geoInfo ? geoInfo.lon : null,
      enTitle
    };

    try {
      const data = await fetchWiki(ENDPOINTS.KO_WIKI, {
        action: 'query',
        titles: koTitle,
        prop: 'extracts|pageimages|coordinates|info',
        exintro: 1,
        explaintext: 1,
        exchars: 360,
        piprop: 'thumbnail',
        pithumbsize: 1600,
        inprop: 'url',
        redirects: 1
      });
      const pages = data.query && data.query.pages ? Object.values(data.query.pages) : [];
      const page = pages[0];
      if (page && !page.missing) {
        overview.title = page.title;
        overview.summary = cleanWikiText(page.extract || '');
        overview.coverImage = page.thumbnail ? page.thumbnail.source : '';
        overview.url = page.fullurl || '';
        if (page.coordinates && page.coordinates[0] && overview.lat === null) {
          overview.lat = page.coordinates[0].lat;
          overview.lon = page.coordinates[0].lon;
        }
      }
    } catch (_e) {
      // 개요 실패해도 명소 탐색은 계속 진행
    }

    return overview;
  }

  /**
   * 2단계: 다중 소스(geosearch + 관광 키워드 검색)로 후보 문서 제목 수집
   */
  async function collectCandidateTitles(endpoint, queryTerms, lat, lon, spanKm) {
    const tasks = [];

    // 소스 A: 지리 좌표 반경 내 위키 등재 장소 검색
    if (typeof lat === 'number' && typeof lon === 'number' && !Number.isNaN(lat)) {
      const radius = Math.min(10000, Math.max(4000, Math.round(spanKm * 400)));
      tasks.push(
        fetchWiki(endpoint, {
          action: 'query',
          list: 'geosearch',
          gscoord: `${lat}|${lon}`,
          gsradius: radius,
          gslimit: 50
        }).catch(() => null)
      );
    }

    // 소스 B: 관광 키워드 결합 검색
    for (const term of queryTerms) {
      tasks.push(
        fetchWiki(endpoint, {
          action: 'query',
          list: 'search',
          srsearch: term,
          srnamespace: 0,
          srlimit: 20
        }).catch(() => null)
      );
    }

    const results = await Promise.all(tasks);
    const titleSet = new Set();

    results.forEach((res) => {
      if (!res || !res.query) return;
      if (Array.isArray(res.query.geosearch)) {
        res.query.geosearch.forEach((item) => {
          if (item.title) titleSet.add(item.title);
        });
      }
      if (Array.isArray(res.query.search)) {
        res.query.search.forEach((item) => {
          if (item.title) titleSet.add(item.title);
        });
      }
    });

    return Array.from(titleSet);
  }

  /**
   * 3단계: 후보 문서들의 요약·사진·최근 60일 조회수·카테고리·좌표를 배치 조회한다.
   */
  async function fetchCandidateDetails(endpoint, titles, lang) {
    const chunkSize = 10;
    const chunks = [];
    for (let i = 0; i < titles.length && i < 60; i += chunkSize) {
      chunks.push(titles.slice(i, i + chunkSize));
    }

    const responses = await Promise.all(
      chunks.map((chunk) =>
        fetchWiki(endpoint, {
          action: 'query',
          titles: chunk.join('|'),
          prop: 'extracts|pageimages|pageviews|coordinates|categories|info',
          exintro: 1,
          explaintext: 1,
          exchars: 650,
          piprop: 'thumbnail',
          pithumbsize: 1200,
          pvipdays: 60,
          colimit: 'max',
          cllimit: 15,
          inprop: 'url',
          redirects: 1
        }).catch(() => null)
      )
    );

    const details = [];
    const seenIds = new Set();

    responses.forEach((res) => {
      if (!res || !res.query || !res.query.pages) return;
      Object.values(res.query.pages).forEach((page) => {
        if (!page || page.missing || !page.pageid || seenIds.has(page.pageid)) return;
        seenIds.add(page.pageid);

        const viewMap = page.pageviews || {};
        const totalViews = Object.values(viewMap).reduce(
          (sum, val) => sum + (typeof val === 'number' ? val : 0),
          0
        );
        const categories = Array.isArray(page.categories)
          ? page.categories.map((c) => c.title.replace(/^(분류|Category):/i, ''))
          : [];
        const coord = Array.isArray(page.coordinates) && page.coordinates[0]
          ? { lat: page.coordinates[0].lat, lon: page.coordinates[0].lon }
          : null;

        const rawImageUrl = page.thumbnail ? page.thumbnail.source : '';
        const isDiagramOrMap =
          /(map|location|locator|flag|coat_of_arms|emblem|logo|icon|diagram|chart|_ko\.png|\.svg)/i.test(
            rawImageUrl
          );

        details.push({
          pageid: page.pageid,
          lang,
          title: page.title,
          summary: cleanWikiText(page.extract || ''),
          imageUrl: isDiagramOrMap ? '' : rawImageUrl,
          totalViews,
          categories,
          coord,
          url: page.fullurl || ''
        });
      });
    });

    return details;
  }

  /**
   * 문서가 여행지 명소로서 적합한지 판별하고 대중 인기도 점수를 계산한다.
   */
  function evaluateCandidate(candidate, context) {
    const title = candidate.title.trim();
    const normalizedDest = context.rawQuery.replace(/\s+/g, '');
    const normalizedTitle = title.replace(/\s+/g, '');

    // 여행지 본체 문서(행정구역 접미사 포함) 및 동음이의어 문서 제외
    const destVariants = [
      normalizedDest,
      `${normalizedDest}시`,
      `${normalizedDest}군`,
      `${normalizedDest}구`,
      `${normalizedDest}도`,
      `${normalizedDest}특별시`,
      `${normalizedDest}광역시`,
      `${normalizedDest}특별자치도`,
      context.overviewTitle.replace(/\s+/g, '')
    ];
    if (
      destVariants.includes(normalizedTitle) ||
      normalizedTitle.includes('(동음이의)') ||
      normalizedTitle.toLowerCase().includes('(disambiguation)')
    ) {
      return null;
    }

    // 요약문이 너무 짧은 빈 문서 제외
    if (!candidate.summary || candidate.summary.length < 45) {
      return null;
    }

    // 제목 기반 비관광 노이즈 필터링
    for (const pattern of EXCLUDE_TITLE_PATTERNS) {
      if (pattern.test(title)) {
        return null;
      }
    }

    // 한국어 일반 지하철/철도역 단독 문서 제외 (단, '정동진역' 등 명소성 있는 예외는 관광점수 높을 때만 통과하도록 역 접미사 기본적으로 제외)
    if (/(역|정류장|정거장)$/.test(title) && !/정동진역/.test(title)) {
      return null;
    }

    // 한국어 행정구역(시/군/구/읍/면/동/리) 단순 문서 제외 — 단 '인사동', '명동', '삼청동', '서촌' 같은 유명 거리·마을은 카테고리에 관광/거리 키워드가 있으면 허용
    const isAdminSuffix = /([가-힣]+)(시|군|구|읍|면|동|리|현|주)$/.test(title);
    const categoryText = candidate.categories.join(' ');
    const combinedText = `${title} ${candidate.summary} ${categoryText}`;

    // 카테고리 기반 비관광·비지명 노이즈 필터링 (인물, 선거구, 학교, 동식물·품종, 음식, 축제 등)
    for (const catPattern of EXCLUDE_CATEGORY_PATTERNS) {
      if (catPattern.test(categoryText)) {
        // 단, 실제 물리적 장소(거리/마을/해수욕장/국립공원 등) 카테고리가 명확히 함께 있는 경우만 예외 허용
        if (
          !/(관광지|명소|거리|마을|해수욕장|국립공원|landmark|tourist)/i.test(categoryText) ||
          !PLACE_TYPE_PATTERN.test(`${title} ${categoryText}`)
        ) {
          return null;
        }
      }
    }

    // 지명·물리적 장소 필수 검증: 좌표가 없는 후보는 제목이나 분류에 물리적 장소 유형이 명시되어야 함 (동물·음식·개념 등 비지명 제외)
    if (!candidate.coord && !PLACE_TYPE_PATTERN.test(`${title} ${categoryText}`)) {
      return null;
    }

    // 지리적 거리 검증: 좌표가 있는 후보가 여행지 중심에서 너무 멀면 제외
    let distanceKm = null;
    if (candidate.coord && context.lat !== null && context.lon !== null) {
      distanceKm = haversineKm(context.lat, context.lon, candidate.coord.lat, candidate.coord.lon);
      const maxAllowedKm = Math.max(45, context.regionSpanKm * 1.4);
      if (distanceKm > maxAllowedKm) {
        return null;
      }
    } else if (context.rawQuery.length >= 2) {
      // 좌표가 없는 문서는 본문 단순 언급(타 지역 비교 등)을 배제하기 위해 제목이나 분류에 여행지명이 포함되어야 인정
      const coreKeyword = context.rawQuery.replace(/(특별자치도|특별시|광역시|도|시|군)$/, '');
      const titleAndCats = `${title} ${categoryText}`;
      const hasMention =
        titleAndCats.includes(coreKeyword) ||
        (context.enName && titleAndCats.toLowerCase().includes(context.enName.toLowerCase()));
      if (!hasMention) {
        return null;
      }
    }

    // 관광 적합도 점수 및 대표 태그 산출
    let tourismScore = 0;
    let bestTag = '대표 명소';
    let bestTagWeight = 0;

    TOURISM_KEYWORDS.forEach((rule) => {
      if (rule.pattern.test(combinedText)) {
        tourismScore += rule.weight;
        if (rule.weight > bestTagWeight) {
          bestTagWeight = rule.weight;
          bestTag = rule.tag;
        }
      }
    });

    // 행정구역 접미사 문서는 강한 관광 적합성이 입증될 때만 통과
    if (isAdminSuffix && tourismScore < 32) {
      return null;
    }

    // 최소 관광지 관련성 미달 제외
    if (tourismScore < 16) {
      return null;
    }

    // 대중 인기도(최근 60일 위키 조회수 로그 스케일)
    const popularityScore = Math.log10(candidate.totalViews + 10) * 32;
    const imageBonus = candidate.imageUrl ? 24 : 0;
    const summaryBonus = candidate.summary.length >= 160 ? 10 : 4;
    const proximityBonus =
      distanceKm !== null ? Math.max(0, 14 - distanceKm * 0.25) : 4;

    const totalScore = popularityScore + tourismScore + imageBonus + summaryBonus + proximityBonus;

    return {
      ...candidate,
      categoryTag: bestTag,
      distanceKm,
      tourismScore,
      totalScore
    };
  }

  /**
   * 4단계: 대표 이미지가 없는 선정 명소에 대해 Wikimedia Commons에서 실제 사진을 보충한다.
   */
  async function enrichMissingImage(spot, destinationName) {
    if (spot.imageUrl) return spot;

    const queries = [spot.title, `${destinationName} ${spot.title}`];
    for (const q of queries) {
      try {
        const res = await fetchWiki(ENDPOINTS.COMMONS, {
          action: 'query',
          generator: 'search',
          gsrsearch: `${q} filetype:bitmap`,
          gsrnamespace: 6,
          gsrlimit: 5,
          prop: 'imageinfo',
          iiprop: 'url|mime',
          iiurlwidth: 1200
        });
        const pages = res.query && res.query.pages ? Object.values(res.query.pages) : [];
        const match = pages.find((p) => {
          const info = p.imageinfo && p.imageinfo[0];
          if (!info || !info.thumburl) return false;
          const mime = info.mime || '';
          const lowerTitle = (p.title || '').toLowerCase();
          return (
            (mime.includes('jpeg') || mime.includes('png') || mime.includes('webp')) &&
            !lowerTitle.includes('map') &&
            !lowerTitle.includes('logo') &&
            !lowerTitle.includes('flag') &&
            !lowerTitle.includes('icon')
          );
        });

        if (match && match.imageinfo[0].thumburl) {
          return { ...spot, imageUrl: match.imageinfo[0].thumburl };
        }
      } catch (_e) {
        // 무시하고 다음 쿼리 시도
      }
    }
    return spot;
  }

  /**
   * 위키백과 텍스트 내 발음기호·원어 괄호 주석·각주 기호 등을 에세이 가독성에 맞게 정리한다.
   */
  function cleanWikiText(text) {
    return text
      .replace(/\[\*\]|\[\d+\]/g, '')
      .replace(
        /\((?:[^()]*?(?:발음|어:|한자:|문화어:|영어:|프랑스어:|일본어:|중국어:|이탈리아어:|독일어:|스페인어:|라틴어:|IPA)[^()]*)\)/g,
        ''
      )
      .replace(/\s+/g, ' ')
      .replace(/\(\s*[,;·\s]*\)/g, '')
      .replace(/\s+([.,!?])/g, '$1')
      .trim();
  }

  /**
   * 이미 선정된 명소와 같은 장소의 하위 시설(이름 핵심어 중복 또는 150m 이내 초근접)인지 판별한다.
   */
  function isTooSimilarToSelected(candidate, selectedList) {
    const candFirstToken = candidate.title.split(/[\s(]/)[0];
    return selectedList.some((existing) => {
      const existFirstToken = existing.title.split(/[\s(]/)[0];
      if (
        candFirstToken.length >= 2 &&
        existFirstToken.length >= 2 &&
        (candFirstToken === existFirstToken ||
          candidate.title.includes(existing.title) ||
          existing.title.includes(candidate.title))
      ) {
        return true;
      }
      if (candidate.coord && existing.coord) {
        const distKm = haversineKm(
          candidate.coord.lat,
          candidate.coord.lon,
          existing.coord.lat,
          existing.coord.lon
        );
        if (distKm < 0.15) return true;
      }
      return false;
    });
  }

  /**
   * 랭킹 후보에서 중복/초근접 명소를 제외하고 다양한 대중 인기 명소 최대 5곳을 선택한다.
   */
  function pickDiverseTopSpots(rankedList, limit) {
    const picked = [];
    for (const candidate of rankedList) {
      if (picked.length >= limit) break;
      if (!isTooSimilarToSelected(candidate, picked)) {
        picked.push(candidate);
      }
    }
    // 다양성 필터 적용 후 5곳 미만이면 남은 상위 후보로 보충
    if (picked.length < limit) {
      for (const candidate of rankedList) {
        if (picked.length >= limit) break;
        if (!picked.includes(candidate)) {
          picked.push(candidate);
        }
      }
    }
    return picked;
  }

  /**
   * 메인 진입점: 입력된 여행지에서 대중 인기 명소 5곳과 대표 정보를 실시간 검색한다.
   * @param {string} rawQuery 사용자 입력 여행지
   * @param {(stepIndex: number, message: string) => void} onProgress 단계별 진행 콜백
   */
  async function searchDestination(rawQuery, onProgress) {
    const query = rawQuery.trim();
    if (!query) {
      throw new Error('여행지 이름을 입력해 주세요.');
    }

    const report = (step, msg) => {
      if (typeof onProgress === 'function') onProgress(step, msg);
    };

    // 1단계: 여행지 위치 및 개요 확보
    report(0, `'${query}'의 위치와 대표 정보를 실시간으로 확인하고 있습니다.`);
    const geoInfo = await lookupDestinationGeo(query);
    const overview = await lookupDestinationOverview(query, geoInfo);

    const centerLat = overview.lat !== null ? overview.lat : geoInfo ? geoInfo.lat : null;
    const centerLon = overview.lon !== null ? overview.lon : geoInfo ? geoInfo.lon : null;
    const regionSpanKm = geoInfo ? geoInfo.regionSpanKm : 35;

    // 2단계: 한국어 Wikipedia 후보 수집
    report(1, `'${query}' 일대의 대중 인기 명소 후보를 웹에서 탐색하고 있습니다.`);
    const koQueries = [
      `${query} 관광 명소`,
      `${query} 해수욕장 OR 공원 OR 사찰 OR 궁전 OR 타워 OR 박물관`,
      `${query} 유네스코 OR 전망대 OR 광장 OR 시장 OR 마을 OR 거리`
    ];
    const koTitles = await collectCandidateTitles(
      ENDPOINTS.KO_WIKI,
      koQueries,
      centerLat,
      centerLon,
      regionSpanKm
    );

    // 3단계: 후보 상세 조회 및 대중 인기도 스코어링
    report(2, '실제 대중 관심도(조회수)와 관광 적합도를 기준으로 상위 5곳을 추리고 있습니다.');
    const koDetails = await fetchCandidateDetails(ENDPOINTS.KO_WIKI, koTitles, 'ko');

    const evalContext = {
      rawQuery: query,
      overviewTitle: overview.title,
      enName: overview.enTitle || (geoInfo ? geoInfo.enName : ''),
      lat: centerLat,
      lon: centerLon,
      regionSpanKm
    };

    let ranked = koDetails
      .map((item) => evaluateCandidate(item, evalContext))
      .filter(Boolean)
      .sort((a, b) => b.totalScore - a.totalScore);

    // 한국어 위키 후보가 5곳 미만이면 영어 위키로 추가 보완 검색
    if (ranked.length < 5) {
      const enSearchName = evalContext.enName || query;
      const enTitles = await collectCandidateTitles(
        ENDPOINTS.EN_WIKI,
        [
          `${enSearchName} tourist attraction landmark`,
          `${enSearchName} park museum palace temple beach tower`
        ],
        centerLat,
        centerLon,
        regionSpanKm
      );
      const enDetails = await fetchCandidateDetails(ENDPOINTS.EN_WIKI, enTitles, 'en');
      const enRanked = enDetails
        .map((item) => evaluateCandidate(item, evalContext))
        .filter(Boolean)
        .sort((a, b) => b.totalScore - a.totalScore);

      const existingTitles = new Set(ranked.map((r) => r.title.toLowerCase()));
      for (const item of enRanked) {
        if (!existingTitles.has(item.title.toLowerCase())) {
          ranked.push(item);
          existingTitles.add(item.title.toLowerCase());
        }
      }
      ranked.sort((a, b) => b.totalScore - a.totalScore);
    }

    if (ranked.length === 0) {
      throw new Error(
        `'${query}'에 대한 관광 명소 정보를 충분히 찾지 못했습니다. 도시명이나 지역명(예: 제주도, 강릉, 교토, 파리)으로 다시 검색해 보세요.`
      );
    }

    // 상위 5곳 확정(중복/초근접 하위 시설 필터링 포함) 및 누락 이미지 보충
    const topFiveRaw = pickDiverseTopSpots(ranked, 5);
    const topFive = await Promise.all(
      topFiveRaw.map((spot) => enrichMissingImage(spot, query))
    );

    // 커버 이미지가 없으면 가장 인기 있는 명소 사진으로 대체
    const coverImage =
      overview.coverImage ||
      (topFive.find((s) => s.imageUrl) || {}).imageUrl ||
      '';

    report(3, `선별된 ${topFive.length}곳의 이야기를 1인칭 여행 매거진으로 엮고 있습니다.`);

    return {
      query,
      country: geoInfo ? geoInfo.country : '',
      overview: {
        ...overview,
        coverImage
      },
      spots: topFive,
      searchedAt: new Date()
    };
  }

  GoodPlace.searchService = {
    searchDestination
  };
})(window);
