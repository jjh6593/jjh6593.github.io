# 연구·개발 노트

- [공개 블로그](https://jjh6593.github.io/)
- [편집 화면](https://jjh6593.github.io/edit/)
- [공개 글과 목차](https://github.com/jjh6593/jjh6593.github.io/blob/notes-data/notebook.json)

## 첫 글을 쓰려면

1. 편집 화면에서 **Agent 공부 → 혼자 해보는 실습 with GPT → 하위 페이지 추가**를 누르세요.
2. 제목을 입력하고 Enter를 누르면 본문으로 이동합니다. 빈 줄에서 `/`를 입력하면 제목, 체크리스트, 코드 블록, 이미지 등을 고를 수 있습니다.
3. 입력한 내용은 이 브라우저의 IndexedDB에 자동 저장됩니다. 비공개 글은 이 기기에서만 볼 수 있습니다. 사이트 데이터를 지우거나 시크릿 창을 닫으면 글을 잃을 수 있습니다. 왼쪽 **사용 방법 → 전체 글 내려받기**로 JSON 파일을 보관하세요. 공개 이미지는 주소로 기록됩니다.
4. 글을 공유하려면 아래 순서대로 GitHub에 연결한 뒤 **공유 → 웹에 공개 → 링크 복사**를 누르세요. 상위 페이지도 공개 상태여야 합니다. 이미 공개한 글의 수정 내용은 연결 상태에서 잠시 입력을 멈추면 자동으로 반영됩니다. Ctrl S 또는 ⌘ S로 즉시 저장할 수도 있습니다.
5. 페이지가 늘어나면 왼쪽에서 원하는 제목 위로 끌어 하위 글로 정리하세요. 위나 아래 가장자리로 끌면 순서가 바뀝니다. 휴대폰에서는 **⋯ → 다른 위치로 이동**을 선택하세요.

## GitHub에 연결하려면

1. 편집 화면에서 **GitHub 연결**을 눌러 GitHub의 토큰 생성 화면으로 이동하세요. 블로그 소유자 계정을 사용하세요.
2. **Only select repositories**에서 **jjh6593.github.io** 하나만 선택하세요. **Contents**에 **Read and write**를 주고 유효 기간을 선택하세요.
3. **Generate token**을 누르고 발급된 Fine-grained 토큰을 본인 블로그의 편집 화면에 직접 입력하세요. 주소 표시줄이 `https://jjh6593.github.io/edit/`로 시작하는지 확인하세요. 채팅, 글, 소스에 토큰을 적지 마세요.
4. 이미 공개된 글에 이 기기에서 변경한 내용이 있으면 연결할 때 함께 반영됩니다. 토큰은 이 탭의 메모리에서만 사용하며 새로고침하거나 창을 닫으면 연결이 해제됩니다.
5. 다른 컴퓨터에서 공개된 글을 고칠 때도 편집 화면에서 연결하세요. 동시 수정이 감지되면 작성본을 내려받은 뒤 최신 공개본을 확인하세요.

공개 저장소의 Git 기록에는 이미 공개했던 글과 이미지가 남습니다. 민감한 정보는 공개하지 마세요. 다른 사람이 편집 화면을 열어도 소유자 권한 없이는 해당 기기에서만 수정됩니다.

## 코드 구조

GitHub Pages에서 이 저장소의 첫 화면과 편집기를 제공합니다. 화면 구현은 master의 `_notebook-src`에, 공개한 글은 `notes-data` 브랜치의 `notebook.json`에, 공개 이미지는 같은 브랜치의 `media`에 있습니다. 글만 수정할 때는 웹사이트를 다시 빌드하지 않습니다.

| 변경 대상 | 파일 |
| --- | --- |
| 왼쪽 목차, 첫 화면과 주제별 폴더 | app/library.tsx |
| 새 글, 페이지 이동, 공유, 휴지통 | app/workspace.tsx |
| 편집 도구와 / 메뉴 | app/composer.tsx |
| 기기 저장과 동기화 | app/use-notebook.ts, lib/storage.ts |
| 저장소 주소, 공개 범위와 GitHub API | lib/github.ts |
| GitHub 연결 창 | app/connection.tsx |
| 화면 디자인 | app/globals.css, app/editor.css, app/github.css |
| 표지와 사이트 아이콘 | public/lake.webp, public/notebook.png |

Node.js 22에서 `npm ci`, `npm run check`, `npm run build`를 차례대로 실행하세요. `dist` 폴더를 웹 서버로 열면 확인할 수 있습니다. 배포할 때는 dist/index.html을 루트 index.html로, dist/edit/index.html을 _layouts/notes-edit.html로, dist/notebook-assets를 루트 notebook-assets로 복사하세요. 빌드 시 스크립트 무결성 해시도 함께 갱신됩니다.
