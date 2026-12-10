# 플레이어 계정과 저장 서버

GitHub Pages의 게임은 Supabase Auth의 이메일·비밀번호 로그인을 사용한다. 가입 메일 확인 후 한 계정에 여러 캐릭터를 만들고 다른 기기에서 같은 기록을 불러온다. 상단 **내 계정**에서 캐릭터 선택·생성·기존 기기 기록 가져오기·로그아웃을 한다. 기존 IndexedDB 저장은 가져온 뒤에도 남는다.

## 서버 준비

1. Supabase 프로젝트의 SQL Editor 또는 migration CLI에서 `supabase/migrations/202612110001_player_characters.sql`을 한 번 적용한다. 기존 `auth.users`를 사용하며 플레이어 테이블 두 개와 소유자 확인 RPC를 만든다.
2. Data API를 켜고 이메일 가입 및 이메일 확인을 활성화한다. Auth의 Site URL을 `https://tommotomo.github.io/NPSC-New-Tower-Game/`로 설정한다. 다른 호스트를 배포할 경우 정확한 주소만 Redirect URLs에 추가한다.
3. **Authentication → Emails → SMTP Settings**에서 실제 발신 계정을 연결한다. 기본 SMTP는 조직 구성원에게만 발송하므로 일반 플레이어 가입용으로 사용할 수 없다.
4. `dist/game/account-config.js`에 프로젝트 URL과 **publishable key**만 넣는다. 빌드 환경의 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`를 함께 지정해 덮어쓸 수도 있다. 비밀 키·service_role·SMTP 비밀번호는 소스나 Pages 변수에 넣지 않는다. 잘못된 호스트, 비밀 키, 반쪽 설정은 빌드가 거부한다.
5. 빌드 후 가입 확인 메일, 로그인, 비밀번호 재설정 메일, 두 계정의 저장 분리와 두 기기의 같은 캐릭터 불러오기를 확인한다. 가입 메일 발송이 준비된 다음 로그인 필수 화면을 공개한다.

### 게임용 Gmail

Google 계정의 2단계 인증을 켜고 `NPSC 가입 메일` 같은 이름의 앱 비밀번호를 만든다. Supabase SMTP에 다음 값을 직접 입력한다. Gmail 일반 로그인 비밀번호를 사용하지 않는다.

| 항목 | 값 |
| --- | --- |
| Sender email | 게임용 Gmail 전체 주소 |
| Sender name | NPSC 탑 등반 |
| Host | smtp.gmail.com |
| Port | 465 |
| Username | 같은 Gmail 전체 주소 |
| Password | Google에서 만든 앱 비밀번호 |
| Minimum interval per user | 60초 이상 |

앱 비밀번호는 Supabase 설정에만 저장하고 채팅·커밋·배포 로그에 남기지 않는다. Gmail의 발송 한도에 도달하면 가입·재설정 메일이 지연될 수 있다. 이용자가 늘면 전용 트랜잭션 메일 서비스로 SMTP를 바꿀 수 있으며 게임 코드는 그대로 쓴다.

- [Google 앱 비밀번호 안내](https://support.google.com/accounts/answer/185833?hl=ko)
- [Google SMTP 연결 설정](https://developers.google.com/workspace/gmail/imap/imap-smtp)
- [Supabase SMTP 안내](https://supabase.com/docs/guides/auth/auth-smtp)

## 저장과 복구

게임 변경은 서버 저장 성공 후 화면 상태에 적용된다. 네트워크가 필요하며 오프라인 변경을 자동 병합하지 않는다. 오래된 기기가 새 기록을 덮어쓰려 하면 거절하고, 저장에 실패한 상태는 JSON 복구 백업으로 보관할 수 있다. **내 계정 → 최신 기록 확인 → 이어서 플레이**로 서버 기록을 다시 연다.

캐릭터 상태와 전체 일지는 동일한 트랜잭션으로 저장된다. 일지는 48개씩 나누고 일반 저장은 변경된 끝부분만 전송한다. UI 설정 저장은 일지를 다시 보내지 않는다. 삭제한 캐릭터는 tombstone으로 남겨 오래된 기기가 다시 만들지 못하게 한다. AI 장면 요청은 4분 동안 한 기기에만 허용하며, 만료된 요청의 결과는 새 기록을 덮어쓰지 못한다.

모든 플레이어 테이블에 RLS가 적용된다. 읽기는 `auth.uid()`가 소유자인 행만 허용하며, 직접 쓰기 권한은 없다. 저장 RPC가 인증된 소유자·revision·장면 요청 잠금을 확인한다. 브라우저에서 전달한 사용자 ID를 소유자로 사용하지 않는다. 공개 키만으로 기록에 접근할 수 없다.

기존 기기 기록 가져오기는 원래 캐릭터 ID와 세계 생성 seed를 보존한다. JSON 백업 가져오기는 기존 기능처럼 새 캐릭터 ID를 부여한다. API 키, 모델 요청 기록, 장면 응답 캐시와 작성 중인 임시 데이터는 기기 안에서 계정별로 분리하고 클라우드에 키를 업로드하지 않는다. 이전 비로그인 모드의 API 키는 각 계정 설정에 다시 입력한다.

## 빌드와 검증

`npm run build` 후 `node scripts/build-release.mjs dist/client <새 출력 폴더> "NPSC 탑 등반" /NPSC-New-Tower-Game/`로 Pages 출력을 만든다. 계정 설정이 있으면 공유 비밀번호 암호화 없이 로그인 앱을 배포한다. 기존 access worker는 저장 DB나 열린 게임을 건드리지 않고 해당 사이트의 암호화 캐시만 정리한 뒤 등록 해제된다. 이미 열려 있던 예전 버전은 저장 후 새로고침한다.

두 계정 설정 값을 모두 빈 문자열로 두면 기존 기기 저장과 공유 비밀번호 빌드로 돌아간다. 이 모드는 계정 저장을 내려받거나 변환하지 않는다. 기존 계정 이용자가 생긴 이후에는 운영 중인 계정 설정을 유지한다.

`node --test tests/account-auth.mjs tests/cloud-accounts.mjs tests/account-release.mjs`는 실제 PostgreSQL 엔진(PGlite)의 RLS·트랜잭션·revision 충돌·장면 잠금·이전·복구, 인증 호출, 계정별 로컬 데이터 분리와 배포 전환을 검증한다. 실제 메일 발송은 운영 SMTP 설정을 마친 뒤 별도로 확인한다.
