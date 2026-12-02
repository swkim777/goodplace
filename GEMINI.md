# GoodPlace 프로젝트 에이전트 가이드라인 (GEMINI.md)

이 문서는 **GoodPlace(순수 HTML/CSS/JS 여행 추천 웹 블로그)** 프로젝트에서 코드 수정, 기능 확장, 디자인 개선을 수행할 때 반드시 준수해야 하는 프로젝트 규칙을 정의합니다.

---

## 1. 기술 스택 및 아키텍처 제약
- **순수 웹 표준 전용**: 프레임워크(React, Vue, Tailwind CDN 등)나 번들러(Webpack, Vite)를 도입하지 않고 순수 **HTML5, CSS3, Vanilla JavaScript**만 사용한다.
- **제로 API 키 · 무료 공개 API 원칙**:
  - 유료 API나 사용자 API 키 입력을 요구하지 않는다.
  - 브라우저에서 직접 호출 가능한 CORS 허용 공개 API(`ko.wikipedia.org`, `en.wikipedia.org`, `commons.wikimedia.org`, `nominatim.openstreetmap.org`)만 사용한다.
- **로컬 직접 실행(`file://`) 호환성 유지**:
  - `<script defer>`와 단일 전역 네임스페이스(`window.GoodPlace`)를 사용하여 별도 빌드나 서버 없이도 `index.html` 단독 실행이 가능해야 한다.

## 2. 모듈 책임 분리
| 파일 | 핵심 책임 |
| :--- | :--- |
| `js/config.js` | 추천 인기 여행지 칩, 관광 명소 판별/제외 키워드, 시간대별 에세이 메타 설정 |
| `js/searchService.js` | 여행지 좌표 조회, 다중 위키 검색(`geosearch` + 키워드 검색), 조회수(`pageviews`) 기반 대중 인기도 스코어링, 이미지 보충 |
| `js/blogComposer.js` | 선별된 명소 5곳의 동선·시간대 배정 및 1인칭 여행기 에세이 문단 생성 |
| `js/renderer.js` | 검색 로딩 상태, 에러 안내, 매거진 에디토리얼 블로그 DOM 렌더링 (XSS 방지 준수) |
| `js/app.js` | 사용자 입력, 추천 칩 클릭, URL 해시(`#q=`) 동기화 및 전체 흐름 제어 |

## 3. 보안 및 품질 규칙
- **XSS 방지**: 외부 API에서 수신한 텍스트(장소명, 설명, 캡션 등)는 절대 `innerHTML`로 raw 삽입하지 않고 `textContent` 또는 DOM API(`createElement`)로 안전하게 렌더링한다.
- **외부 링크 보안**: 새 탭으로 열리는 모든 외부 링크(`target="_blank"`)에는 `rel="noopener noreferrer"`를 부여한다.
- **실패 복구**: 특정 공개 API 요청이 실패하거나 이미지가 누락되더라도 전체 블로그 생성이 중단되지 않도록 폴백(영어 위키 확장 검색, Wikimedia Commons 이미지 조회, 감각적인 SVG/CSS 대체 커버)을 제공한다.

## 4. 워크스페이스 스킬 활용
프로젝트 작업 전 관련 스킬을 확인하고 절차를 따른다.
- `.agents/skills/travel-web-search/SKILL.md`: 명소 검색 정확도 및 대중 인기도 랭킹 개선 시
- `.agents/skills/travel-blog-writer/SKILL.md`: 1인칭 여행기 문체 및 에세이 구성 개선 시
- `.agents/skills/editorial-ui-guide/SKILL.md`: 매거진 에디토리얼 스타일 및 반응형 레이아웃 개선 시
