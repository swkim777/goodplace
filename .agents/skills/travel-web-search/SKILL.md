---
name: travel-web-search
description: >-
  무료 공개 웹 API(OpenStreetMap Nominatim, Wikipedia MediaWiki, Wikimedia Commons)를
  조합하여 사용자가 입력한 여행지에서 대중적으로 인기 있는 명소 5곳을 실시간 검색·필터링·랭킹하는 절차와 규칙을 정의합니다.
---

# Travel Web Search 스킬

## 목적
백엔드 서버나 유료 API 키 없이, 브라우저 클라이언트 JavaScript만으로 전 세계 어떤 여행지를 입력해도 **대중적으로 사랑받는 실제 명소 5곳**과 고화질 현장 이미지를 정확히 추출합니다.

---

## 실행 절차

### 1단계: 여행지 지리 정보 및 대표 개요 확보
- **Nominatim API** (`https://nominatim.openstreetmap.org/search`)를 호출하여 여행지의 중심 위도(`lat`), 경도(`lon`), 국가, 공식 표시명을 확보한다.
- **한국어 Wikipedia API** (`https://ko.wikipedia.org/w/api.php?origin=*`)에서 여행지 자체의 요약문과 대표 이미지를 조회해 블로그 프롤로그와 커버로 사용한다.

### 2단계: 다중 소스 후보 수집 (병렬 처리)
아래 경로를 동시에 호출해 후보 문서 제목/ID 풀을 확보한다.
1. **지리 기반 탐색 (`list=geosearch`)**: 여행지 좌표 기준 반경 10km 이내(결과 부족 시 20km 확장) 위키 등재 장소를 최대 50건 조회한다.
2. **관광 키워드 탐색 (`list=search`)**: `"<여행지> 관광 명소"`, `"<여행지> 해수욕장 공원 박물관 사찰 성 궁전 타워 거리"` 등 2~3개 쿼리로 대중 명소 후보를 추가 확보한다.
3. **해외 여행지 보강 (`en.wikipedia.org`)**: 한국어 위키 후보가 부족할 경우 영어 Wikipedia에서 동일하게 좌표/관광 검색을 수행한다.

### 3단계: 비관광 노이즈 필터링 및 대중 인기도 스코어링
후보 문서에 대해 `prop=extracts|pageimages|pageviews|coordinates|categories|info`를 배치 조회한다.
- **필수 제외 대상**:
  - 여행지 자기 자신(동명 문서)
  - 행정구역(`~동`, `~읍`, `~면`, `~구`, `~시`, `~군`), 선거구, 학교, 방송사/언론사, 스포츠 구단, 정치인/인물 전기, 사건·사고, 단순 도로/역사 문서
- **스코어링 가중치**:
  - 최근 60일 위키백과 조회수(`pageviews`) 로그 스케일 점수 (대중 인기도 핵심 지표)
  - 관광 키워드(명소, 관광, 국립공원, 유네스코, 해변, 산, 섬, 궁전, 사찰, 박물관, 미술관, 전망대, 타워, 광장, 시장, 한옥, 폭포, 호수, 동굴 등) 매칭 가산점
  - 고화질 대표 사진(`thumbnail`) 보유 가산점

### 4단계: 최종 5곳 확정 및 사진 보충
- 스코어 상위 5곳을 최종 선정한다.
- 대표 사진이 없는 명소는 **Wikimedia Commons API** (`gsrnamespace=6`)에서 실제 사진 파일(jpg/png/webp)을 조회해 보충한다.
- 모든 명소 객체는 `{ title, summary, imageUrl, lat, lon, pageviews, url, categoryTag, lang }` 스키마로 정규화해 `blogComposer.js`에 전달한다.
