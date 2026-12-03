/**
 * GoodPlace 전역 설정 및 필터·테마 상수
 * 순수 HTML/CSS/JS 로컬 직접 실행 호환을 위해 window.GoodPlace 네임스페이스를 사용한다.
 */
(function (global) {
  'use strict';

  const GoodPlace = (global.GoodPlace = global.GoodPlace || {});

  GoodPlace.CONFIG = {
    /** 랜딩 페이지 및 에필로그에 노출되는 대중 인기 추천 여행지 칩 */
    POPULAR_DESTINATIONS: [
      '제주도',
      '부산',
      '강릉',
      '경주',
      '여수',
      '전주',
      '교토',
      '도쿄',
      '파리',
      '로마'
    ],

    /** 무료 공개 API 엔드포인트 (모두 CORS 허용, API 키 불필요) */
    ENDPOINTS: {
      NOMINATIM: 'https://nominatim.openstreetmap.org/search',
      KO_WIKI: 'https://ko.wikipedia.org/w/api.php',
      EN_WIKI: 'https://en.wikipedia.org/w/api.php',
      COMMONS: 'https://commons.wikimedia.org/w/api.php'
    },

    /** 관광 명소 판별 긍정 키워드 및 가중치 (한글/영문 통합) */
    TOURISM_KEYWORDS: [
      { pattern: /유네스코|세계유산|세계문화유산|세계자연유산|world heritage/i, weight: 22, tag: '세계유산' },
      { pattern: /국립공원|도립공원|자연공원|수목원|식물원|정원|공원|national park|garden|park/i, weight: 16, tag: '자연·공원' },
      { pattern: /해수욕장|해변|해안|바다|항구|포구|등대|beach|coast|harbor|bay/i, weight: 18, tag: '바다·해안' },
      { pattern: /오름|화산|분화구|폭포|동굴|계곡|호수|저수지|산맥|봉우리|mountain|waterfall|lake|cave|island|섬\b/i, weight: 17, tag: '자연 풍경' },
      { pattern: /궁궐|고궁|궁전|왕궁|성곽|산성|읍성|요새|유적|고분|왕릉|palace|castle|fortress|ruins/i, weight: 19, tag: '역사·유적' },
      { pattern: /사찰|불교|대웅전|암자|성당|대성당|교회|신사|사원|모스크|temple|shrine|cathedral|basilica|church/i, weight: 18, tag: '사찰·성당' },
      { pattern: /박물관|미술관|기념관|전시관|과학관|아쿠아리움|수족관|museum|gallery|aquarium/i, weight: 16, tag: '문화·예술' },
      { pattern: /타워|전망대|스카이|케이블카|관람차|다리|대교|교량|tower|observatory|bridge|viewpoint/i, weight: 19, tag: '전망·랜드마크' },
      { pattern: /한옥|전통\s*마을|민속촌|벽화마을|시장|재래시장|거리|광장|명소|관광지|관광\s*명소|plaza|square|market|district|village|street/i, weight: 16, tag: '거리·마을' },
      { pattern: /랜드마크|대표\s*관광|명승|천연기념물|국보|보물|사적|landmark|tourist|attraction|monument/i, weight: 20, tag: '대표 명소' }
    ],

    /** 지명·물리적 장소 판별 필수 패턴 (좌표가 없는 후보의 비지명 오탐 방지용) */
    PLACE_TYPE_PATTERN:
      /(산|봉|오름|폭포|동굴|계곡|호수|저수지|강|천|해수욕장|해변|해안|바다|항|포구|등대|섬|제도|군도|곶|만|공원|수목원|식물원|정원|박물관|미술관|기념관|전시관|과학관|수족관|아쿠아리움|궁|궁전|왕궁|성|산성|읍성|요새|유적|고분|왕릉|릉|묘|사찰|절|암자|성당|대성당|교회|신사|사원|모스크|서원|향교|정자|타워|전망대|대교|교|다리|마을|거리|시장|광장|온천|유원지|테마파크|랜드|리조트|park|garden|museum|gallery|palace|castle|fortress|ruins|temple|shrine|cathedral|basilica|church|beach|coast|harbor|bay|tower|observatory|bridge|viewpoint|square|market|village|street|mountain|waterfall|cave|lake|island|valley)/i,

    /** 비관광·비지명 노이즈 문서 제외 패턴 (제목 기준) */
    EXCLUDE_TITLE_PATTERNS: [
      /(초등학교|중학교|고등학교|대학교|대학원|유치원|학원|캠퍼스)$/,
      /(특별시|광역시|특별자치시|특별자치도|자치도|자치구)$/,
      /(선거구|의회|시의회|군의회|구의회|경찰서|소방서|우체국|세무서|법원|검찰청|교도소|구청|시청|군청|도청|주민센터)$/,
      /(축구단|야구단|농구단|배구단|FC|SC|구단|선수단|리그)$/,
      /(고속도로|국도|지방도|대로|로\s*\d|IC|JC|나들목|분기점|터널|휴게소)$/,
      /(공항|국제공항|버스터미널|여객터미널|환승센터|차량사업소|신호장)$/,
      /(사건|사고|참사|전투|전쟁|항쟁|폭동|지진|태풍|화재|논란|살인)$/,
      /(방송|신문|일보|매거진|라디오|TV|텔레비전|주식회사|그룹|은행|병원|의료원|보건소)$/,
      /(흑우|흑돼지|조랑말|한우|진돗개|삽살개|품종|가축|물고기|어류|조류|포유류|식물|야생화|나무|꽃)$/,
      /(요리|음식|특산물|향토음식|전통주|국수|국밥|해장국|찌개|구이|조림|막걸리|소주|와인|맥주)$/,
      /(방언|사투리|언어|어휘|문자|전설|설화|신화|민요|축제|페스티벌|박람회|엑스포|올림픽|대회)$/,
      /(소설|시집|노래|가요|음반|영화|드라마|웹툰|게임|예능|다큐멘터리)$/,
      /(목록|분류:|틀:|위키백과:|List of|Category:|History of|Economy of|Geography of|Demographics of|Politics of|Transport in)/i,
      /^(대한민국의|한국의|일본의|프랑스의|이탈리아의|미국의|영국의)/
    ],

    /** 비관광·비지명 노이즈 카테고리 제외 패턴 */
    EXCLUDE_CATEGORY_PATTERNS: [
      /출생|사망|생존 인물|정치인|배우|가수|작가|화가|축구 선수|야구 선수|인물$/,
      /대한민국의 선거구|행정 구역|법정동|행정동|리의 목록/,
      /초등학교|중학교|고등학교|대학교|대학/,
      /기업|신문사|방송국|정당|군사|전투|범죄|재난|교통사고/,
      /포유류|조류|어류|파충류|양서류|곤충|식물|균류|가축|품종|생물|멸종위기|동물상|식물상|소 품종|말 품종|개 품종/,
      /요리|음식|향토음식|전통주|음료|특산물/,
      /방언|사투리|언어|축제|행사|무형문화재|무형유산|소설|영화|드라마|음반/,
      /Living people|births|deaths|Politicians|Actors|Singers|Footballers|Municipalities|Administrative divisions/i,
      /Fauna|Flora|Mammals|Birds|Fish|Cattle|Horse|Dog|Breeds|Species|Cuisine|Dishes|Festivals|Dialects|Languages|Intangible/i
    ],

    /** 하루 5단계 여행 타임라인 템플릿 */
    TIME_SLOTS: [
      {
        id: 'morning',
        timeLabel: '오전 09:30',
        periodLabel: '아침의 첫발',
        preferredTags: ['자연 풍경', '자연·공원', '사찰·성당', '세계유산', '역사·유적'],
        stayTime: '약 1시간 30분 ~ 2시간'
      },
      {
        id: 'noon',
        timeLabel: '정오 12:30',
        periodLabel: '한낮의 풍경',
        preferredTags: ['역사·유적', '세계유산', '거리·마을', '바다·해안', '대표 명소'],
        stayTime: '약 1시간 30분'
      },
      {
        id: 'afternoon',
        timeLabel: '오후 15:00',
        periodLabel: '오후의 깊이',
        preferredTags: ['문화·예술', '거리·마을', '자연·공원', '사찰·성당', '대표 명소'],
        stayTime: '약 1시간 30분 ~ 2시간'
      },
      {
        id: 'sunset',
        timeLabel: '해 질 녘 17:30',
        periodLabel: '노을이 머무는 시간',
        preferredTags: ['바다·해안', '전망·랜드마크', '자연 풍경', '대표 명소'],
        stayTime: '약 1시간 ~ 1시간 30분'
      },
      {
        id: 'night',
        timeLabel: '밤 20:00',
        periodLabel: '하루를 닫는 여운',
        preferredTags: ['전망·랜드마크', '거리·마을', '대표 명소', '바다·해안'],
        stayTime: '약 1시간'
      }
    ]
  };
})(window);
