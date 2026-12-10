# 플레이어 계정과 저장 서버

GitHub Pages의 게임은 **Google 계정으로 로그인**을 사용한다. 첫 로그인에서 플레이어 계정이 자동으로 생성되고, 한 계정에 여러 캐릭터를 만들거나 다른 기기에서 같은 기록을 불러온다. 로그인 및 새로고침 뒤에는 이 기기에서 마지막으로 선택한 캐릭터의 저장된 장면을 바로 연다. 선택 이력이 없거나 그 캐릭터가 삭제됐으면 가장 최근 저장된 캐릭터를 연다. 캐릭터가 없거나 불러오기에 실패했을 때만 계정 화면을 남긴다. **설정 → 기록 관리**에서 캐릭터 전환·생성·기존 기기 기록 가져오기·로그아웃을 한다. 기존 IndexedDB 저장과 Supabase 플레이어 데이터는 유지된다.

## 서버와 Google 로그인 설정

로그인 화면과 **설정 → 기록 관리 → 계정**의 **로그인 상태 유지**는 같은 브라우저 설정을 사용하며 기본값은 켜짐이다. 켜면 기존과 같은 localStorage 키에 로그인 세션을 유지하고, 끄면 현재 탭의 sessionStorage로 옮긴다. Google 로그인 왕복에 필요한 PKCE 정보도 함께 보관한다. 로그인 중에 바꿔도 현재 캐릭터와 로그인은 유지되며, 꺼진 상태에서는 새 탭으로 로그인 정보를 이어받지 않는다. 로그아웃은 두 저장소의 인증 정보를 지우고 게임 기록과 API 키는 건드리지 않는다. 일반 파일 캐시 삭제와 별개로, 이 사이트의 저장 데이터를 지우면 기억된 로그인도 사라진다.

1. Supabase SQL migration `supabase/migrations/202612110001_player_characters.sql`을 한 번 적용하고 Data API를 켠다. 이미 계정 저장을 설정한 프로젝트는 다시 적용하지 않는다.
2. Auth의 Site URL은 `https://tommotomo.github.io/NPSC-New-Tower-Game/`이다. 다른 호스트에서 운영할 때만 정확한 주소를 Redirect URLs에 추가한다.
3. Google Cloud 프로젝트의 **Google 인증 플랫폼**에서 앱 이름, 지원 이메일, 외부 사용자 대상을 설정한다. 데이터 액세스는 `openid`, `userinfo.email`, `userinfo.profile`만 사용한다. Google의 [기본 로그인 예외](https://support.google.com/cloud/answer/15549945?hl=en)에 따라 이 세 범위만 요청하는 로그인은 게시 상태가 Testing이어도 테스트 사용자 등록, 미검증 앱 경고와 7일 인증 만료가 적용되지 않는다. 다른 Google API 범위를 추가할 때는 해당 예외가 사라지므로 게시·검증 요건을 다시 확인한다.
4. **클라이언트 → 웹 애플리케이션**에 다음 주소를 등록한다.

| Google 항목 | 값 |
| --- | --- |
| 승인된 JavaScript 원본 | https://tommotomo.github.io |
| 승인된 리디렉션 URI | https://rxnkywsjiispkjtizpdk.supabase.co/auth/v1/callback |

5. 생성한 Client ID와 Client Secret을 **Supabase → Authentication → Sign In / Providers → Google**에 직접 입력하고 활성화한다. nonce 검사 생략과 이메일 없는 사용자 허용은 끈 상태로 둔다. Client Secret을 소스·채팅·Pages 환경 변수에 넣지 않는다.
6. 실제 GitHub 게임에서 Google 로그인 → 계정 선택 → 캐릭터 목록 복귀를 확인한다. 이후 Email 제공자를 끄면 예전 캐시의 이메일 가입 요청도 받지 않는다. Google 로그인에는 SMTP나 가입 확인 메일이 필요하지 않다.

프로젝트 공개 URL과 publishable key만 `dist/game/account-config.js`에 넣는다. 빌드 환경의 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`를 함께 지정해 덮어쓸 수도 있다. 비밀 키·service_role·Google Client Secret은 클라이언트에 포함하지 않는다.

로그인은 공식 Supabase SDK의 PKCE 흐름으로 처리한다. 인증 코드를 시작한 브라우저의 검증값과 교환하며, Google 계정 선택 화면을 항상 보여준다. 취소·만료 시 게임에 오류를 표시하고 실패한 콜백 주소를 정리해 다시 로그인할 수 있게 한다. Google 제공자가 아직 비활성 상태이면 게임에서 준비 중 안내를 표시한다.

기존 이메일 계정이 있으면 같은 이메일의 Google 계정으로 접속해 기존 계정에 연결되는지 확인한다. Google 전환을 위해 사용자나 캐릭터 행을 삭제하지 않는다.

- [Supabase Google 로그인 설정](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Google 로그인 버튼 가이드와 공식 자산](https://developers.google.com/identity/branding-guidelines)

## 저장과 복구

게임 변경은 서버 저장 성공 후 화면 상태에 적용된다. 네트워크가 필요하며 오프라인 변경을 자동 병합하지 않는다. 오래된 기기가 새 기록을 덮어쓰려 하면 거절하고, 저장에 실패한 상태는 JSON 복구 백업으로 보관할 수 있다. **내 계정 → 최신 기록 확인 → 이어서 플레이**로 서버 기록을 다시 연다.

캐릭터 상태와 전체 일지는 동일한 트랜잭션으로 저장된다. 일지는 48개씩 나누고 일반 저장은 변경된 끝부분만 전송한다. UI 설정 저장은 일지를 다시 보내지 않는다. 삭제한 캐릭터는 tombstone으로 남겨 오래된 기기가 다시 만들지 못하게 한다. AI 장면 요청은 4분 동안 한 기기에만 허용하며, 만료된 요청의 결과는 새 기록을 덮어쓰지 못한다.

긴 개인 플레이 기록에는 턴 되돌리기 데이터가 크게 쌓일 수 있다. `202612110002_large_player_records.sql`을 추가 적용하면 상태 본문 한도는 64 MiB이고 저장·불러오기 RPC에만 60초 처리 시간을 허용한다. 브라우저는 이 두 요청에 업로드·다운로드 시간을 포함해 2분을 허용하며, 로그인 등 나머지 요청은 기존 30초 제한을 유지한다. 전체 역할의 시간 제한이나 계정별 접근 권한은 바꾸지 않는다. 첫 가져오기와 전체 기록 불러오기는 용량에 따라 시간이 걸릴 수 있으며, 시간 초과도 원본 및 복구 백업을 보존한다.

모든 플레이어 테이블에 RLS가 적용된다. 읽기는 `auth.uid()`가 소유자인 행만 허용하며, 직접 쓰기 권한은 없다. 저장 RPC가 인증된 소유자·revision·장면 요청 잠금을 확인한다. 브라우저에서 전달한 사용자 ID를 소유자로 사용하지 않는다. 공개 키만으로 기록에 접근할 수 없다.

기존 기기 기록 가져오기는 원래 캐릭터 ID와 세계 생성 seed를 보존한다. JSON 백업 가져오기는 기존 기능처럼 새 캐릭터 ID를 부여한다. API 키, 모델 요청 기록, 장면 응답 캐시와 작성 중인 임시 데이터는 기기 안에서 계정별로 분리하고 클라우드에 키를 업로드하지 않는다. 이전 비로그인 모드의 API 키는 각 계정 설정에 다시 입력한다.

## 빌드와 검증

`npm run build` 후 `node scripts/build-release.mjs dist/client <새 출력 폴더> "NPSC 탑 등반" /NPSC-New-Tower-Game/`로 Pages 출력을 만든다. 계정 설정이 있으면 공유 비밀번호 암호화 없이 로그인 앱을 배포한다. 기존 access worker는 저장 DB나 열린 게임을 건드리지 않고 해당 사이트의 암호화 캐시만 정리한 뒤 등록 해제된다. 이미 열려 있던 예전 버전은 저장 후 새로고침한다.

두 계정 설정 값을 모두 빈 문자열로 두면 기존 기기 저장과 공유 비밀번호 빌드로 돌아간다. 이 모드는 계정 저장을 내려받거나 변환하지 않는다. 기존 계정 이용자가 생긴 이후에는 운영 중인 계정 설정을 유지한다.

`node --test tests/account-auth.mjs tests/cloud-accounts.mjs tests/account-release.mjs`는 실제 PostgreSQL 엔진(PGlite)의 RLS·트랜잭션·revision 충돌·장면 잠금·이전·복구, 인증 호출, 계정별 로컬 데이터 분리와 배포 전환을 검증한다. 실제 Google 왕복 로그인은 운영 제공자 설정을 마친 뒤 GitHub 게임 주소에서 별도로 확인한다.
