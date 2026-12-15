# 연구·개발 노트

- [공개 블로그](https://jjh6593.github.io/)
- [편집 화면](https://jjh6593.github.io/edit/)
- [공개 글과 목차](https://github.com/jjh6593/jjh6593.github.io/blob/notes-data/notebook.json)

## 첫 글을 쓰려면

1. [작성자 로그인](https://jjh6593.github.io/edit/)을 마친 뒤 **Agent 공부 → 혼자 해보는 실습 with GPT → 하위 페이지 추가**를 누르세요.
2. 제목을 입력하고 Enter를 누르면 본문으로 이동합니다. 빈 줄에서 `/`를 입력하면 제목, 체크리스트, 코드 블록, 이미지 등을 고를 수 있습니다.
3. 입력한 내용은 이 브라우저의 IndexedDB에 자동 저장됩니다. 비공개 글은 이 기기에서만 볼 수 있습니다. 사이트 데이터를 지우거나 시크릿 창을 닫으면 글을 잃을 수 있습니다. 왼쪽 **사용 방법 → 전체 글 내려받기**로 JSON 파일을 보관하세요. 공개 이미지는 주소로 기록됩니다.
4. **공유 → 웹에 공개 → 링크 복사**를 누르세요. 상위 페이지도 공개 상태여야 합니다. 이미 공개한 글의 수정 내용은 잠시 입력을 멈추면 자동으로 반영됩니다. Ctrl S 또는 ⌘ S로 즉시 저장할 수도 있습니다.
5. 페이지가 늘어나면 왼쪽에서 원하는 제목 위로 끌어 하위 글로 정리하세요. 위나 아래 가장자리로 끌면 순서가 바뀝니다. 휴대폰에서는 **⋯ → 다른 위치로 이동**을 선택하세요.

## 처음 한 번 로그인하기

1. 이미 사용 중인 이 블로그 전용 토큰이 있으면 3단계로 가세요. 처음에는 로그인 화면의 **처음이라면 토큰 만들기**를 열어 GitHub에서 Fine-grained 토큰을 만드세요. [GitHub 발급 가이드](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)를 참고하세요.
2. **Only select repositories**에서 **jjh6593.github.io** 하나만 선택하세요. **Contents**에 **Read and write**를 주고 유효 기간을 선택하세요.
3. **Generate token**으로 발급한 토큰을 [편집 화면](https://jjh6593.github.io/edit/)에 직접 입력하세요. 주소 표시줄이 `https://jjh6593.github.io/edit/`로 시작하는지 확인하세요. 채팅, 글, 소스에 토큰을 적지 마세요.
4. 본인만 쓰는 기기라면 **이 브라우저에서 로그인 유지**를 선택하고 **로그인**을 누르세요. 다음부터는 편집 화면을 열 때마다 GitHub에서 소유자 계정과 저장소 권한을 확인한 뒤 자동으로 로그인합니다. 다른 컴퓨터나 브라우저에서는 처음 한 번 따로 로그인해야 합니다.
5. 로그인 기능 도입 전에 브라우저에 남은 공개 글 수정본이 있으면 내용을 검토한 다음 **GitHub에 반영**을 누르세요. **백업 후 최신본 열기**로 현재 작성본을 보관하고 GitHub의 공개본을 다시 열 수도 있습니다.

## 읽기와 편집 권한

- 블로그 홈은 누구나 공개 글을 읽고 검색하거나 링크를 복사할 수 있습니다. 글 작성, 이동, 수정, 삭제 및 비공개 초안 열기는 소유자 인증이 성공한 편집 화면에서만 가능합니다.
- 로그인 유지가 켜져 있으면 브라우저에 암호화된 토큰과 암호화 키를 글 데이터와 분리해 저장합니다. 같은 브라우저 프로필을 쓰는 사람도 편집할 수 있습니다. [브라우저 저장소 보안 주의 사항](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#indexed-databases)을 참고하세요. 공용 기기에서는 사용하지 마세요.
- **왼쪽 아래 jjh6593 → 연결 관리 → 로그아웃**으로 브라우저에 저장된 연결을 지울 수 있습니다. GitHub에서 토큰 자체를 폐기하려면 [토큰 관리](https://github.com/settings/personal-access-tokens)를 사용하세요. 유효 기간이 지나거나 토큰을 폐기하면 새 토큰으로 로그인하세요.
- 로그인 유지를 끄면 현재 탭을 새로고침하거나 닫았을 때 로그아웃됩니다. 사이트 데이터를 삭제하면 로그인 정보와 기기에만 있는 초안이 지워집니다.
- 공개 저장소의 Git 기록에는 이미 공개했던 글과 이미지가 남습니다. 민감한 정보는 공개하지 마세요.

## 코드 구조

GitHub Pages에서 이 저장소의 첫 화면과 편집기를 제공합니다. 화면 구현은 master의 `_notebook-src`에, 공개한 글은 `notes-data` 브랜치의 `notebook.json`에, 공개 이미지는 같은 브랜치의 `media`에 있습니다. 글만 수정할 때는 웹사이트를 다시 빌드하지 않습니다.

| 변경 대상 | 파일 |
| --- | --- |
| 왼쪽 목차, 첫 화면과 주제별 폴더 | app/library.tsx |
| 새 글, 페이지 이동, 공유, 휴지통 | app/workspace.tsx |
| 편집 도구와 / 메뉴 | app/composer.tsx |
| 기기 저장과 동기화 | app/use-notebook.ts, lib/storage.ts |
| 저장소 주소, 공개 범위와 GitHub API | lib/github.ts |
| 작성자 인증과 로그인 유지 | app/client.tsx, app/connection.tsx, lib/remember.ts |
| 화면 디자인 | app/globals.css, app/editor.css, app/github.css |
| 표지와 사이트 아이콘 | public/lake.webp, public/notebook.png |

Node.js 22에서 `npm ci`, `npm run check`, `npm run build`를 차례대로 실행하세요. `dist` 폴더를 웹 서버로 열면 확인할 수 있습니다. 배포할 때는 dist/index.html을 루트 index.html로, dist/edit/index.html을 _layouts/notes-edit.html로, dist/notebook-assets를 루트 notebook-assets로 복사하세요. 빌드 시 스크립트 무결성 해시도 함께 갱신됩니다.
