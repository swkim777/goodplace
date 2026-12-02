# GoodPlace — 대중 인기 여행지 실시간 매거진 블로그

**GoodPlace**는 순수 **HTML, CSS, JavaScript**만으로 동작하는 클라이언트 전용 여행 추천 웹 블로그입니다.  
랜딩 페이지에서 원하는 여행지를 입력하면, 별도의 API 키나 백엔드 서버 없이 무료 공개 웹 API를 실시간으로 탐색해 대중적으로 가장 인기 있는 명소 5곳을 선별하고, 직접 다녀온 듯한 1인칭 여행 매거진 포스트를 화면에 생성합니다.

---

## 주요 특징

- **제로 백엔드 · 제로 API 키**: 순수 HTML/CSS/JS로 구성되어 `index.html`을 직접 열거나 정적 호스팅(GitHub Pages 등)에 올려 즉시 실행할 수 있습니다.
- **실시간 공개 웹 검색 파이프라인**:
  - **OpenStreetMap Nominatim API**: 입력한 여행지의 정확한 중심 좌표 및 지역 정보 조회
  - **Wikipedia MediaWiki API (`ko` / `en`)**: 좌표 기반 주변 랜드마크(`geosearch`), 관광 키워드 검색, 문서 요약(`extracts`), 고화질 대표 사진(`pageimages`), 최근 60일 조회수(`pageviews`) 기반 대중 인기도 랭킹
  - **Wikimedia Commons API**: 대표 사진이 누락된 명소의 실제 현장 이미지 실시간 보충
- **1인칭 매거진 여행기 편성**: 선별된 인기 명소 5곳을 장소 성격에 맞춰 `오전 → 정오 → 오후 → 해 질 녘 → 밤`의 여정 순서로 재배치하고, 실제 검색 정보를 녹여낸 에세이 형식의 블로그 글로 출력합니다.
- **매거진 에디토리얼 UI**: 화이트 지면과 딥오션 블루 포인트 컬러, 가독성 높은 타이포그래피, 반응형 여정 목차 및 인기 여행지 빠른 선택 칩을 제공합니다.

---

## 프로젝트 구조

```text
goodplace/
├── README.md                                # 프로젝트 소개 및 실행 가이드
├── GEMINI.md                                # 프로젝트 전용 에이전트 작업 규칙
├── docs/
│   ├── architecture.md                      # 실시간 검색 파이프라인 및 모듈 아키텍처
│   └── design-system.md                     # 매거진 에디토리얼 디자인 토큰 명세
├── .agents/
│   └── skills/
│       ├── travel-web-search/
│       │   └── SKILL.md                     # 공개 웹 API 명소 5곳 탐색·랭킹 스킬
│       ├── travel-blog-writer/
│       │   └── SKILL.md                     # 1인칭 여행기 에세이 스토리텔링 스킬
│       └── editorial-ui-guide/
│           └── SKILL.md                     # 매거진 에디토리얼 UI/UX 구현 스킬
├── index.html                               # 랜딩 페이지 및 동적 블로그 출력 화면
├── css/
│   ├── tokens.css                           # 색상·타이포그래피·간격 디자인 토큰
│   ├── base.css                             # 기본 리셋 및 접근성 스타일
│   └── layout.css                           # 히어로·검색창·블로그 에세이 레이아웃
└── js/
    ├── config.js                            # 인기 여행지 칩, 필터 규칙, 시간대 테마 설정
    ├── searchService.js                     # 무료 공개 웹 API 실시간 검색·스코어링 엔진
    ├── blogComposer.js                      # 명소 5곳을 1인칭 여행기 포스트로 편성
    ├── renderer.js                          # 안전한 DOM 렌더링 및 화면 상태 전환
    └── app.js                               # 앱 초기화, 검색/칩 이벤트, URL 해시 동기화
```

---

## 실행 방법

### 방법 1: 브라우저에서 직접 열기
`index.html` 파일을 Chrome, Edge, Safari 등 최신 브라우저에서 바로 열어 사용할 수 있습니다. (ES Module 대신 호환성 높은 네임스페이스 스크립트 구조를 사용하여 `file://` 프로토콜에서도 동작합니다.)

### 방법 2: 로컬 개발 서버로 실행
```bash
# Python 내장 서버 사용 시
python -m http.server 8080
```
브라우저에서 `http://localhost:8080`으로 접속한 뒤, 검색창에 `제주도`, `강릉`, `경주`, `교토`, `파리` 등 원하는 여행지를 입력해 보세요.

---

## 데이터 출처 및 라이선스 안내
- 여행지 및 명소 정보와 사진은 **Wikipedia**, **Wikimedia Commons**, **OpenStreetMap**의 공개 API를 통해 실시간 조회됩니다.
- 출력된 각 명소 섹션 하단에서 위키백과 원문 및 지도 위치 링크를 직접 확인할 수 있습니다.
