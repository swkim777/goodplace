/**
 * GoodPlace 1인칭 여행기 에세이 편성 모듈
 * - 선정된 명소 5곳을 장소 성격에 맞는 하루 여정(오전 → 정오 → 오후 → 해 질 녘 → 밤)으로 재배치
 * - 실제 웹 검색 요약문(Fact)을 자연스러운 1인칭 매거진 에세이 문단으로 편성
 */
(function (global) {
  'use strict';

  const GoodPlace = (global.GoodPlace = global.GoodPlace || {});
  const { TIME_SLOTS, POPULAR_DESTINATIONS } = GoodPlace.CONFIG;

  /**
   * 한국어 단어의 마지막 글자 받침 유무에 따라 올바른 조사를 결합한다.
   * @param {string} word 대상 단어
   * @param {'은/는'|'이/가'|'을/를'|'으로/로'|'과/와'} pair 조사 쌍
   */
  function withParticle(word, pair) {
    if (!word) return '';
    const trimmed = word.trim();
    const lastChar = trimmed.charCodeAt(trimmed.length - 1);
    const isHangul = lastChar >= 0xac00 && lastChar <= 0xd7a3;
    const jongseong = isHangul ? (lastChar - 0xac00) % 28 : 0;
    const hasBatchim = jongseong !== 0;

    switch (pair) {
      case '은/는':
        return trimmed + (hasBatchim ? '은' : '는');
      case '이/가':
        return trimmed + (hasBatchim ? '이' : '가');
      case '을/를':
        return trimmed + (hasBatchim ? '을' : '를');
      case '과/와':
        return trimmed + (hasBatchim ? '과' : '와');
      case '으로/로':
        // ㄹ 받침(jongseong === 8)은 '로'를 사용
        return trimmed + (hasBatchim && jongseong !== 8 ? '으로' : '로');
      default:
        return trimmed;
    }
  }

  /**
   * 요약 텍스트를 문장 단위로 깔끔하게 분리한다.
   */
  function splitSentences(text) {
    if (!text) return [];
    const normalized = text
      .replace(/\s+/g, ' ')
      .trim();

    // 소수점(1.8%), 약어 등 숫자·단어 중간의 마침표를 문장 끝으로 오인하지 않도록 공백/문자열 끝 기준으로 분리
    const raw = normalized.match(/(?:[^.!?]|[.!?](?!\s|$))+[.!?]*(?=\s|$)/g) || [normalized];
    return raw
      .map((s) => s.trim())
      .filter((s) => s.length >= 18);
  }

  /**
   * 선정된 명소들을 각 시간대(오전~밤)의 성격에 가장 어울리게 매칭한다.
   */
  function arrangeByDayItinerary(spots) {
    const remaining = spots.map((s, idx) => ({ ...s, originalRank: idx + 1 }));
    const arranged = [];

    TIME_SLOTS.slice(0, remaining.length).forEach((slot) => {
      if (remaining.length === 0) return;

      let bestIdx = 0;
      let bestMatchScore = -1;

      remaining.forEach((spot, idx) => {
        const prefIndex = slot.preferredTags.indexOf(spot.categoryTag);
        const tagScore = prefIndex >= 0 ? 10 - prefIndex * 2 : 1;
        // 대중 인기도가 높은 대표 명소일수록 앞이나 핵심 노을 시간대에 잘 어울리도록 미세 보정
        const rankScore = (6 - spot.originalRank) * 0.4;
        const score = tagScore + rankScore;
        if (score > bestMatchScore) {
          bestMatchScore = score;
          bestIdx = idx;
        }
      });

      const [picked] = remaining.splice(bestIdx, 1);
      arranged.push({
        ...picked,
        slot
      });
    });

    return arranged;
  }

  /**
   * 시간대와 명소 태그에 어울리는 1인칭 오프닝 감상 문장을 생성한다.
   */
  function buildOpeningParagraph(destination, spot, orderIndex) {
    const name = spot.title;
    const slotId = spot.slot.id;
    const tag = spot.categoryTag;

    if (orderIndex === 0) {
      return `${destination} 여정의 첫 발걸음을 ${withParticle(name, '으로/로')} 옮겼습니다. 이른 시간대라 공기가 한결 맑았고, 본격적인 여행이 시작된다는 설렘이 발끝까지 전해졌습니다. ${tag}의 매력을 가장 온전히 마주할 수 있는 시간이라 서두르지 않고 천천히 주변 풍경부터 눈에 담았습니다.`;
    }
    if (slotId === 'noon') {
      return `해가 중천에 오를 무렵, 다음 목적지인 ${withParticle(name, '으로/로')} 향했습니다. 한낮의 또렷한 빛 아래 드러난 풍경은 사진으로 미리 보던 것보다 훨씬 입체적이었습니다. 현지인과 여행객들의 활기가 어우러져 ${destination}만의 리듬을 가까이에서 느낄 수 있었습니다.`;
    }
    if (slotId === 'afternoon') {
      return `오후가 되면서 햇살이 한결 부드러워졌고, 발길은 자연스럽게 ${withParticle(name, '으로/로')} 이어졌습니다. 잠시 걸음을 늦추고 공간이 품고 있는 이야기에 귀 기울이기 좋은 시간이었습니다. 시선을 돌리는 곳마다 이곳만의 결이 고스란히 남아 있어 오래 머물고 싶어졌습니다.`;
    }
    if (slotId === 'sunset') {
      return `하늘빛이 서서히 낮아지는 해 질 녘, ${withParticle(name, '을/를')} 찾았습니다. 하루 중 색감이 가장 깊어지는 순간에 마주한 풍경은 이번 ${destination} 여행에서 단연 잊기 어려운 장면이 되었습니다. 바람결마저 차분해지면서 분주하던 마음이 자연스레 가라앉더군요.`;
    }
    return `어느덧 하루를 갈무리할 밤 시간, 마지막 여정으로 ${withParticle(name, '을/를')} 걸었습니다. 낮 동안 지나온 장면들이 하나둘 겹쳐지며 ${destination}의 밤이 지닌 고요하고 깊은 매력이 선명하게 다가왔습니다. 여행의 끝자락에 이곳을 남겨 두길 참 잘했다는 생각이 들었습니다.`;
  }

  /**
   * 실제 웹 검색 요약문을 1인칭 여행기 톤에 자연스럽게 녹여 두 번째 문단으로 구성한다.
   */
  function buildFactNarrativeParagraph(spot) {
    const sentences = splitSentences(spot.summary);
    if (sentences.length === 0) {
      return `현장에서 직접 둘러보니 ${withParticle(spot.title, '이/가')} 왜 많은 여행자들의 발길을 붙잡는지 단번에 알 수 있었습니다.`;
    }

    const coreFact = sentences.slice(0, 3).join(' ');
    if (spot.lang === 'en') {
      return `현장 안내와 여행 자료를 함께 살펴보니 이곳이 왜 오랜 시간 대중에게 사랑받아 왔는지 고개가 끄덕여졌습니다. 원문 기록에는 다음과 같이 소개되어 있습니다. "${coreFact}"`;
    }

    return `발걸음을 옮기며 마주한 풍경 뒤에는 흥미로운 이야기가 숨어 있었습니다. ${coreFact}`;
  }

  /**
   * 각 명소의 세 번째 문단(여행자 감상 및 다음 이동 여운)을 구성한다.
   */
  function buildClosingParagraph(spot, orderIndex, totalCount) {
    const name = spot.title;
    const isLast = orderIndex === totalCount - 1;

    if (isLast) {
      return `벤치에 잠시 기대어 주변을 한 번 더 바라보며 오늘의 기록을 갈무리했습니다. ${withParticle(name, '은/는')} 단순히 스쳐 지나가는 관광지가 아니라, 이번 여행의 온도를 오래도록 기억하게 해 주는 마지막 쉼표 같은 곳이었습니다.`;
    }

    const middleClosings = [
      `셔터를 몇 번이고 누르게 되는 장면이 많았지만, 잠시 카메라를 내려놓고 두 눈으로만 풍경을 담아 둔 순간이 가장 오래 남았습니다. 충분히 호흡을 고른 뒤 다음 여정을 향해 천천히 발걸음을 옮겼습니다.`,
      `${withParticle(name, '을/를')} 빠져나오며 뒤를 한 번 더 돌아보았습니다. 유명한 명소에는 그만한 이유가 있다는 말을 새삼 실감하게 된 시간이었습니다.`,
      `시간이 허락한다면 조금 더 머물고 싶을 만큼 여운이 짙었습니다. 가벼운 발걸음으로 다음 목적지를 향해 이동하며 길 위의 풍경까지 놓치지 않고 눈에 담았습니다.`,
      `풍경과 소리가 어우러져 잠시 일상을 잊게 해 주던 공간이었습니다. 남은 여정이 더욱 기대되는 마음으로 다음 장소로 향했습니다.`
    ];
    return middleClosings[orderIndex % middleClosings.length];
  }

  /**
   * 여행지 챕터별 짧은 소제목 생성
   */
  function buildSpotSubtitle(spot) {
    const byTag = {
      '세계유산': '시간이 증명한 가치와 압도적인 현장감',
      '자연·공원': '도심의 속도를 잠시 늦추는 초록빛 쉼표',
      '바다·해안': '수평선과 바람이 열어 주는 탁 트인 시야',
      '자연 풍경': '대자연이 빚어낸 선명한 윤곽을 마주하다',
      '역사·유적': '오래된 돌담과 공간에 스민 세월의 결',
      '사찰·성당': '고요한 울림 속에서 마음이 차분해지는 순간',
      '문화·예술': '지역의 시선과 취향을 가장 가까이에서 읽다',
      '전망·랜드마크': '도시의 실루엣을 한눈에 품는 상징적인 장면',
      '거리·마을': '사람들의 온기와 골목의 표정이 살아 있는 곳',
      '대표 명소': '이곳에 왔다면 꼭 한 번 발걸음을 멈춰야 할 풍경'
    };
    return byTag[spot.categoryTag] || '발길 닿는 곳마다 이야기가 펼쳐지는 공간';
  }

  /**
   * 조회수 기반 대중 인기 안내 문구 생성
   */
  function formatPopularityNote(spot) {
    const views = spot.totalViews || 0;
    const stay = spot.slot.stayTime;
    if (views >= 10000) {
      return `최근 두 달간 위키백과에서 ${views.toLocaleString('ko-KR')}회 이상 조회될 만큼 대중적 관심이 높은 대표 명소입니다. 여유롭게 둘러보려면 ${stay} 정도 일정을 잡는 것을 권합니다.`;
    }
    if (views >= 1000) {
      return `최근 두 달간 ${views.toLocaleString('ko-KR')}회 이상 찾아본 인기 여행지입니다. 핵심 포인트를 차분히 감상하기에 ${stay} 안팎이 적당합니다.`;
    }
    return `실시간 웹 검색에서 여행지 대표 코스로 손꼽힌 곳입니다. 주변 산책까지 포함해 ${stay} 정도 여유를 두고 방문해 보세요.`;
  }

  /**
   * 날짜를 매거진 발행일 형식(YYYY년 M월 D일)으로 포맷한다.
   */
  function formatDateKo(date) {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    return `${y}년 ${m}월 ${d}일`;
  }

  /**
   * 메인 편성 함수: 검색 결과를 매거진 블로그 포스트 데이터 객체로 변환한다.
   */
  function composeBlogPost(searchResult) {
    const destination = searchResult.query;
    const arrangedSpots = arrangeByDayItinerary(searchResult.spots);
    const spotNames = arrangedSpots.map((s) => s.title);

    const headline = `${destination}에서 보낸 하루, 발길 닿는 곳마다 풍경이 되다`;
    const lead = `실시간 웹 검색으로 선정한 ${destination}의 대중 인기 명소 ${arrangedSpots.length}곳을 따라 걸었습니다. 아침의 첫 풍경부터 밤의 여운까지, 직접 여행을 다녀온 시선으로 기록한 하루의 에세이입니다.`;

    const overviewSentences = splitSentences(searchResult.overview.summary).slice(0, 2).join(' ');
    const prologueParagraphs = [
      `지도 위에서 몇 번이나 이름을 되뇌던 ${withParticle(destination, '으로/로')} 마침내 떠났습니다. 낯선 공기를 처음 마주하는 순간의 설렘은 언제나 여행의 가장 좋은 시작점이 됩니다.`,
      overviewSentences
        ? `${overviewSentences} 이 다채로운 매력을 하루 안에 온전히 느껴 보고 싶어, 대중에게 가장 오래 사랑받아 온 대표 장소 ${arrangedSpots.length}곳(${spotNames.join(', ')})을 중심으로 여정을 짰습니다.`
        : `수많은 볼거리 중에서도 여행자들이 가장 자주 찾고 사랑하는 대표 명소 ${arrangedSpots.length}곳(${spotNames.join(', ')})을 추려, 이른 오전부터 밤까지 천천히 걸어 보았습니다.`
    ];

    const chapters = arrangedSpots.map((spot, index) => {
      const mapUrl = spot.coord
        ? `https://www.openstreetmap.org/?mlat=${spot.coord.lat}&mlon=${spot.coord.lon}#map=15/${spot.coord.lat}/${spot.coord.lon}`
        : `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${destination} ${spot.title}`)}`;

      return {
        index: index + 1,
        anchorId: `spot-${index + 1}`,
        title: spot.title,
        subtitle: buildSpotSubtitle(spot),
        timeLabel: spot.slot.timeLabel,
        periodLabel: spot.slot.periodLabel,
        categoryTag: spot.categoryTag,
        imageUrl: spot.imageUrl,
        imageCaption: `${destination} 여정 ${index + 1}번째 장소 — ${spot.title} (출처: Wikimedia / Wikipedia)`,
        paragraphs: [
          buildOpeningParagraph(destination, spot, index),
          buildFactNarrativeParagraph(spot),
          buildClosingParagraph(spot, index, arrangedSpots.length)
        ],
        fieldNote: formatPopularityNote(spot),
        wikiUrl: spot.url,
        mapUrl
      };
    });

    const epilogueParagraphs = [
      `${spotNames[0]}에서 시작해 ${withParticle(spotNames[spotNames.length - 1], '으로/로')} 이어진 ${destination}의 하루는 생각보다 빠르게, 그리고 아주 밀도 있게 흘러갔습니다.`,
      `사진첩에 남은 장면들을 넘겨 보니 풍경보다 먼저 그날의 바람과 빛, 걷던 속도가 떠오릅니다. 다음 여행을 계획하고 계신다면, 오늘 기록한 다섯 곳을 나만의 속도에 맞춰 천천히 이어 걸어 보시길 추천합니다.`
    ];

    // 현재 여행지를 제외한 다음 추천 여행지 칩 6개
    const nextSuggestions = POPULAR_DESTINATIONS.filter(
      (name) => name !== destination
    ).slice(0, 6);

    return {
      destination,
      country: searchResult.country,
      publishedDate: formatDateKo(searchResult.searchedAt || new Date()),
      coverImage: searchResult.overview.coverImage,
      headline,
      lead,
      prologueParagraphs,
      chapters,
      epilogueParagraphs,
      nextSuggestions
    };
  }

  GoodPlace.blogComposer = {
    composeBlogPost
  };
})(window);
