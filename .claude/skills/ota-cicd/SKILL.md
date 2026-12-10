---
name: ota-cicd
description: CI/CD trên GitHub Actions và cập nhật OTA cho JS của app host ElectroGo (CodePush, bản OTA lưu trên GitHub Releases). Dùng khi setup lại CI/CD và OTA, phát hoặc rollback một bản OTA, build app mới khi đổi phần native, hoặc OTA/CI báo lỗi.
---

# CI/CD và OTA cho app host

```
+------------------------+---------------------------------------------------------------------------------+
| TÓM TẮT                | ota-cicd                                                                        |
+========================+=================================================================================+
| Là gì                  | Quy trình CI/CD trên GitHub Actions và cập nhật OTA cho JS của app host         |
|                        | (CodePush, thư viện @bravemobile/react-native-code-push), bản OTA lưu trên      |
|                        | GitHub Releases                                                                 |
+------------------------+---------------------------------------------------------------------------------+
| Dùng khi               | Setup lại CI/CD và OTA từ đầu, phát một bản OTA, rollback bản OTA lỗi, build    |
|                        | app mới khi đổi phần native, hoặc OTA/CI báo lỗi                                |
+------------------------+---------------------------------------------------------------------------------+
| Lệnh nhanh             | Đứng ở nhánh release/v<phiên bản app>: pnpm code-push-live. Ghi lại dấu vân tay |
|                        | native sau khi build app mới: pnpm ota:fingerprint                              |
+------------------------+---------------------------------------------------------------------------------+
| Các mục                | Tổng quan, Các file, Nhánh và CI, Setup từ đầu, Phát một bản OTA, Khi đổi phần  |
|                        | native, Rollback, App nhận bản mới thế nào, Lỗi thường gặp                      |
+------------------------+---------------------------------------------------------------------------------+
| Skill liên quan        | release-deploy (mini app qua file tar, build apk/aab/ipa), electrogo-superapp   |
|                        | (kiến trúc), run-ios (chạy máy ảo)                                              |
+------------------------+---------------------------------------------------------------------------------+
| Chi tiết vì sao        | electrogo-superapp/giai-thich-chi-tiet.md, mục 13C                              |
+------------------------+---------------------------------------------------------------------------------+
| Khi sửa file này       | Đọc README.md, mục "Quy ước khi sửa tài liệu skill", và mục "Ghi chú cho người  |
|                        | sửa" ở cuối file này                                                            |
+------------------------+---------------------------------------------------------------------------------+
```

## Tổng quan

Có hai đường đưa bản mới tới người dùng, tách nhau:

- Mini app (work, sale): file .tar lên web phân phối, tích LIVE. Xem skill release-deploy.
- JS của app host (Home, màn loading, header, logic chung): OTA bằng CodePush, mô tả trong file này.

Phần native (thư viện native, quyền, icon, Bundle ID) không đi qua OTA được: phải build app mới và phát hành
lên store.

```
  develop  --merge-->  release/v1.0.0  --pnpm code-push-live-->  GitHub Releases (release ota-live)
                                                                   android-<hash>.zip, ios-<hash>.zip
                                                                   history-<nền tảng>-live-1.0.0.json
                                                                          |
  App 1.0 trên máy: mở app / quay lại app  ---- đọc history ------------+
                    có bản mới -> tải zip -> kiểm tra hash -> cài -> tự khởi động lại
```

## Các file

```
+------------------------------------+---------------------------------------------------------------------+
| File                               | Vai trò                                                             |
+====================================+=====================================================================+
| ota.config.json                    | Nguồn duy nhất: repo lưu bản OTA, identifier (live), binaryVersion  |
|                                    | (phiên bản app đang phát hành, ví dụ 1.0), nativeFingerprint (dấu   |
|                                    | vân tay native của bản app đó)                                      |
+------------------------------------+---------------------------------------------------------------------+
| src/app/ota.tsx                    | Phía app: withOta bọc component gốc, tự kiểm tra khi mở app và khi  |
|                                    | quay lại từ nền, tải xong tự cài và khởi động lại; useOtaState cho  |
|                                    | thanh cập nhật; useAppVersionText cho dòng phiên bản ở màn Hồ sơ;   |
|                                    | menu dev "Xem thử thanh cập nhật OTA"                               |
+------------------------------------+---------------------------------------------------------------------+
| src/app/OtaUpdateBanner.tsx        | Thanh nổi ở đáy Home: tiến trình tải, "Đang cập nhật", app tự khởi  |
|                                    | động lại                                                            |
+------------------------------------+---------------------------------------------------------------------+
| App.tsx                            | export default withOta(App)                                         |
+------------------------------------+---------------------------------------------------------------------+
| code-push.config.js                | Cấu hình CLI code-push: upload gói OTA và file lịch sử lên GitHub   |
|                                    | Releases (release ota-live) bằng GITHUB_TOKEN. File .js nên không   |
|                                    | cần tsx/ts-node                                                     |
+------------------------------------+---------------------------------------------------------------------+
| scripts/ota/release.mjs            | Lệnh pnpm code-push-live: kiểm tra nhánh, dấu vân tay,              |
|                                    | DEPLOY_STATIC_URL, token rồi chạy code-push release cho ios và      |
|                                    | android                                                             |
+------------------------------------+---------------------------------------------------------------------+
| scripts/ota/native-fingerprint.mjs | Tính dấu vân tay native (file git theo dõi trong ios/, android/ và  |
|                                    | dependencies trong package.json). pnpm ota:fingerprint ghi vào      |
|                                    | ota.config.json                                                     |
+------------------------------------+---------------------------------------------------------------------+
| .github/workflows/ci.yml           | CI: typecheck và test cho PR và push vào develop, release/**; cảnh  |
|                                    | báo khi PR đổi phần native                                          |
+------------------------------------+---------------------------------------------------------------------+
| .github/workflows/ota-release.yml  | Nút chạy tay trên GitHub (workflow_dispatch) để phát OTA không cần  |
|                                    | token ở máy. Không tự chạy khi push                                 |
+------------------------------------+---------------------------------------------------------------------+
| scripts/build.local.env            | Ở máy (gitignore): GITHUB_TOKEN, DEPLOY_STATIC_URL. Mẫu:            |
|                                    | scripts/build.local.env.example                                     |
+------------------------------------+---------------------------------------------------------------------+
| ios/ElectroGo/SceneDelegate.swift  | Bản Release nạp JS qua CodePush.bundleURL()                         |
+------------------------------------+---------------------------------------------------------------------+
| android/app/src/main/java/com/elec | jsBundleFilePath = CodePush.getJSBundleFile()                       |
| trogo/MainApplication.kt           |                                                                     |
+------------------------------------+---------------------------------------------------------------------+
```

## Nhánh và CI

```
+----------------------------+-----------------------------------------------------------------------------+
| Nhánh                      | Điều xảy ra                                                                 |
+============================+=============================================================================+
| feature/... -> develop     | Pull request vào develop: CI chạy typecheck, test. Không phát OTA           |
+----------------------------+-----------------------------------------------------------------------------+
| develop -> release/v1.0.0  | Merge (hoặc push) vào nhánh release: CI chạy typecheck, test. Vẫn không tự  |
|                            | phát OTA                                                                    |
+----------------------------+-----------------------------------------------------------------------------+
| Đứng ở release/v1.0.0      | Chạy pnpm code-push-live (hoặc bấm Run workflow trên GitHub) thì mới phát   |
|                            | OTA cho người dùng đang cài app 1.0                                         |
+----------------------------+-----------------------------------------------------------------------------+
| release/v<x.y.z>           | Tên nhánh mang phiên bản app. Phải khớp binaryVersion trong ota.config.json |
|                            | (1.0 = 1.0.0), lệch thì lệnh dừng                                           |
+----------------------------+-----------------------------------------------------------------------------+
```

CI (ci.yml) đỏ thì không nên merge. Bước cuối của CI so dấu vân tay native với ota.config.json và chỉ cảnh
báo (không làm đỏ): PR đó khi lên nhánh release sẽ không phát OTA được.

## Setup từ đầu

Đã làm xong cho ElectroGo ngày 27/11/2026. Ghi lại để dựng lại ở repo khác hoặc khi mất cấu hình.

1. Cài thư viện ở thư mục gốc host:
   ```bash
   pnpm add @bravemobile/react-native-code-push@13.6.0
   ```
   pnpm 12 dừng với ERR_PNPM_IGNORED_BUILDS vì @firebase/util, protobufjs: khai báo trong pnpm-workspace.yaml
   (mục allowBuilds, giá trị false). Xong khi: pnpm install --frozen-lockfile chạy qua.
2. iOS: ios/Podfile dùng platform :ios, '15.5' (CodePush cần 15.5), IPHONEOS_DEPLOYMENT_TARGET = 15.5 trong
   project. SceneDelegate.swift: import CodePush, nhánh Release của bundleURL() trả CodePush.bundleURL().
   Chạy cd ios && pod install. Xong khi: Podfile.lock có CodePush.
3. Android: MainApplication.kt truyền jsBundleFilePath = CodePush.getJSBundleFile() vào getDefaultReactHost,
   đặt sau packageList. android/build.gradle có khối subprojects ép ndkVersion của dự án cho mọi thư viện.
   Xong khi: Gradle không đòi tải NDK 28.
4. JS: src/app/ota.tsx, src/app/OtaUpdateBanner.tsx, App.tsx bọc withOta, RootNavigator gắn thanh cập nhật
   ở tab Home và truyền versionText cho ProfileScreen. Xong khi: pnpm typecheck, pnpm test qua.
5. Cấu hình phát hành: ota.config.json, code-push.config.js, scripts/ota/, ba lệnh trong package.json
   (typecheck, code-push-live, ota:fingerprint). jest.config.js có transformIgnorePatterns cho pnpm.
6. GitHub Actions: .github/workflows/ci.yml và ota-release.yml. Repo phải public để app tải được file trên
   Releases mà không cần đăng nhập.
7. Token cho máy (một lần):
   - https://github.com/settings/personal-access-tokens/new, Fine-grained.
   - Repository access: Only select repositories, chọn ElectroGo.
   - Permissions: Add permissions, gõ Contents, đặt Read and write (Metadata Read-only tự thêm).
   - Generate token, copy chuỗi github_pat_... ngay (chỉ hiện một lần; tên trùng thì đổi tên khác).
   - Thêm dòng GITHUB_TOKEN=<token> vào scripts/build.local.env. Không dán token vào chat hay commit.
   Xong khi: pnpm code-push-live không còn báo thiếu GITHUB_TOKEN.
8. Build bản app có CodePush và ghi dấu vân tay:
   ```bash
   ELECTROGO_VERSION_CODE=4 pnpm build:android   # versionName = binaryVersion (mặc định 1.0)
   pnpm ota:fingerprint                          # ghi nativeFingerprint vào ota.config.json, rồi commit
   ```
   Xong khi: file build/release/ElectroGo-1.0-<code>.apk có trong unzip -l dòng lib/arm64-v8a/libcodepush-binarypatch.so.
9. Phát bản OTA đầu tiên (mục dưới) rồi kiểm tra trên máy: màn Hồ sơ, dòng cuối ghi "Phiên bản 1.0(v1) · LIVE"
   (v1 = bundle OTA 1.0.1 trên app 1.0; chưa nhận OTA ghi v0; chế độ dev ghi "Phiên bản 1.0 · DEV" vì không có
   bundle). So số v với bản mới nhất trong history-<nền tảng>-live-<bản app>.json trên GitHub Releases.

## Phát một bản OTA

```bash
git switch develop && git pull
git switch release/v1.0.0 && git merge develop && git push   # CI kiểm tra, chưa phát gì
pnpm code-push-live                                           # đóng gói ios + android, upload, khoảng 1-2 phút
```

Kết quả đúng: dòng cuối "✓ Đã phát OTA 1.0.N (ios, android)". Số bản tự tăng: lớn nhất hiện có cộng 1.
Chỉ chạy một lần mỗi lúc (hai lần cùng lúc sẽ tạo hai số bản).

Không có token ở máy: GitHub, Actions, OTA release, Run workflow, chọn Branch release/v1.0.0 (không chọn
develop), Run workflow. Có thể chọn phát dần theo % hoặc một nền tảng.

```
+------------------------+---------------------------------------------------------------------------------+
| Biến                   | Ý nghĩa                                                                         |
+========================+=================================================================================+
| GITHUB_TOKEN           | Bắt buộc. Ở máy: đặt trong scripts/build.local.env. Trên GitHub Actions có sẵn  |
+------------------------+---------------------------------------------------------------------------------+
| DEPLOY_STATIC_URL      | Bắt buộc, https. Ở máy lấy từ scripts/build.local.env; workflow có mặc định     |
|                        | https://nganbaonguyen.github.io/electrogo-bundles. Bundle OTA nhúng địa chỉ này |
|                        | giống bản Release, thiếu thì app nạp mini app từ địa chỉ dev                    |
+------------------------+---------------------------------------------------------------------------------+
| OTA_ROLLOUT=20         | Chỉ phát cho 20% người dùng                                                     |
+------------------------+---------------------------------------------------------------------------------+
| OTA_PLATFORMS=ios      | Chỉ phát một nền tảng (mặc định ios,android)                                    |
+------------------------+---------------------------------------------------------------------------------+
| OTA_MANDATORY=true     | Đánh dấu bản bắt buộc. Hiện mọi bản đều áp dụng ngay nên gần như không khác     |
+------------------------+---------------------------------------------------------------------------------+
```

Thử nhanh không cần đẩy bản thật: chạy app dev, mở menu dev (Cmd+D), chọn "Xem thử thanh cập nhật OTA".

## Khi đổi phần native

Đổi ios/, android/, thư viện native, hoặc dependencies trong package.json thì lệnh OTA từ chối, vì JS mới cần
code native mà app đã cài không có. Làm theo thứ tự:

1. Tạo nhánh release/v1.0.1 từ develop.
2. Sửa binaryVersion trong ota.config.json thành 1.0.1.
3. Build app: ELECTROGO_VERSION_NAME=1.0.1 pnpm build:android (và build:ios), tăng ELECTROGO_VERSION_CODE.
4. pnpm ota:fingerprint, commit ota.config.json, push.
5. Phát hành app lên store. Từ đó pnpm code-push-live trên release/v1.0.1 chỉ nhắm người dùng app 1.0.1.

Người dùng còn ở app 1.0 không nhận bản OTA của 1.0.1. Muốn sửa lỗi cho họ thì phát từ nhánh release/v1.0.0
(nhưng ota.config.json ở nhánh đó vẫn phải là 1.0).

## Rollback

Tắt một bản OTA (máy đang chạy bản đó quay về bản bật gần nhất, hoặc bundle gốc):

```bash
set -a && . scripts/build.local.env && set +a      # nạp GITHUB_TOKEN
npx code-push update-history --config code-push.config.js --identifier live \
  --binary-version 1.0.0 --app-version 1.0.2 --platform android --enable false
```

Làm cho cả --platform ios. Xem lịch sử: npx code-push show-history --config code-push.config.js
--identifier live --binary-version 1.0.0 --platform android.

## App nhận bản mới thế nào

```
+------------------------------------+---------------------------------------------------------------------+
| Máy người dùng đang chạy           | Khi có bản OTA mới                                                  |
+====================================+=====================================================================+
| JS có logic tự cập nhật (OTA 1.0.2 | Mở app hoặc quay lại app: thanh "Đang tải bản cập nhật ... %", rồi  |
| trở đi, APK ElectroGo-1.0-4 trở    | "Đang cập nhật", app tự khởi động lại. Không có nút bấm             |
| đi)                                |                                                                     |
+------------------------------------+---------------------------------------------------------------------+
| JS cũ (APK ElectroGo-1.0-3, OTA    | Tải xong hiện nút "Cập nhật", phải bấm một lần. Sau lần đó máy đã   |
| 1.0.1)                             | có logic mới                                                        |
+------------------------------------+---------------------------------------------------------------------+
| Bản OTA làm app sập trước khi chạy | Lần mở sau CodePush tự quay về bản trước và bỏ qua bản lỗi          |
| xong                               |                                                                     |
+------------------------------------+---------------------------------------------------------------------+
| Chưa có bản OTA nào cho phiên bản  | Log báo HTTP 404 khi đọc lịch sử phát hành: bình thường, app chạy   |
| app                                | bundle gốc                                                          |
+------------------------------------+---------------------------------------------------------------------+
```

Logic cài bản mới chạy theo JS đang chạy trên máy lúc tải, không theo JS của bản mới. Vì vậy đổi cách cài
(ví dụ từ bấm nút sang tự khởi động lại) chỉ có tác dụng từ bản OTA sau bản mang thay đổi đó.

## Lỗi thường gặp

```
+--------------------------------+----------------------------------+--------------------------------------+
| Triệu chứng                    | Nguyên nhân                      | Cách sửa                             |
+================================+==================================+======================================+
| Thiếu GITHUB_TOKEN             | Chạy ở máy chưa có token         | Tạo token (bước 7 ở Setup từ đầu),   |
|                                |                                  | thêm vào scripts/build.local.env     |
+--------------------------------+----------------------------------+--------------------------------------+
| Thiếu DEPLOY_STATIC_URL        | Môi trường không có biến này     | Ở máy: thêm vào                      |
|                                |                                  | scripts/build.local.env. CI:         |
|                                |                                  | workflow đã có mặc định              |
+--------------------------------+----------------------------------+--------------------------------------+
| OTA chỉ phát từ nhánh          | Đang đứng ở develop hoặc nhánh   | git switch release/v1.0.0 rồi chạy   |
| release/v<phiên bản app>       | khác                             | lại                                  |
+--------------------------------+----------------------------------+--------------------------------------+
| Nhánh release/vX là app X      | Tạo nhánh release mới mà chưa    | Làm mục "Khi đổi phần native"        |
| nhưng ota.config.json có       | sửa binaryVersion                |                                      |
| binaryVersion Y                |                                  |                                      |
+--------------------------------+----------------------------------+--------------------------------------+
| Phần native đã đổi (dấu vân    | Commit đổi ios/, android/ hoặc   | Không phát OTA được: làm mục "Khi    |
| tay khác)                      | dependencies                     | đổi phần native"                     |
+--------------------------------+----------------------------------+--------------------------------------+
| code-push.config.ts not found  | Gọi CLI code-push trực tiếp mà   | Thêm --config code-push.config.js    |
|                                | thiếu --config                   |                                      |
+--------------------------------+----------------------------------+--------------------------------------+
| Failed to write file           | Hai lần chạy code-push-live cùng | Bản hiện tại mỗi lần chạy một thư    |
| build/codepush/... .hbc        | lúc (bản cũ dùng chung một thư   | mục riêng. Chạy lại                  |
|                                | mục)                             |                                      |
+--------------------------------+----------------------------------+--------------------------------------+
| App Release sập ngay khi mở:   | require(...).default của thư     | ota.tsx dùng mod.default ?? mod (đã  |
| Cannot read property           | viện CommonJS là undefined       | sửa)                                 |
| CheckFrequency of undefined    |                                  |                                      |
+--------------------------------+----------------------------------+--------------------------------------+
| Mất thư mục build/release      | CLI xóa sạch thư mục output      | release.mjs dùng                     |
| (apk, ipa)                     | trước khi đóng gói; mặc định là  | build/codepush/<pid>-<nền tảng>. Gọi |
|                                | build/                           | tay thì luôn thêm --output-path      |
+--------------------------------+----------------------------------+--------------------------------------+
| Gradle đứng ở "Install NDK     | Thư viện code-push có C++ mà     | android/build.gradle ép mọi thư viện |
| 28.2"                          | không ghi ndkVersion             | dùng ndkVersion của dự án            |
+--------------------------------+----------------------------------+--------------------------------------+
| pod install: CodePush required | CodePush cần iOS 15.5            | ios/Podfile: platform :ios, 15.5 và  |
| a higher minimum deployment    |                                  | IPHONEOS_DEPLOYMENT_TARGET 15.5      |
| target                         |                                  |                                      |
+--------------------------------+----------------------------------+--------------------------------------+
| pnpm: ERR_PNPM_IGNORED_BUILDS  | pnpm 12 dừng khi có script cài   | allowBuilds trong                    |
|                                | đặt chưa duyệt                   | pnpm-workspace.yaml                  |
+--------------------------------+----------------------------------+--------------------------------------+
| jest: Cannot use import        | pnpm để file thật ở              | transformIgnorePatterns trong        |
| statement outside a module     | node_modules/.pnpm               | jest.config.js bỏ qua .pnpm          |
+--------------------------------+----------------------------------+--------------------------------------+
| Đã phát mà máy không nhận      | Máy cài APK chưa có CodePush     | Cài APK từ ElectroGo-1.0-3 trở đi,   |
|                                | (ElectroGo-1.0-1), hoặc chưa mở  | tắt hẳn app rồi mở lại               |
|                                | lại app                          |                                      |
+--------------------------------+----------------------------------+--------------------------------------+
```

## Ghi chú cho người sửa file này

Đọc trước README.md, mục "Quy ước khi sửa tài liệu skill". Riêng file này:

- Đối chiếu với ota.config.json, src/app/ota.tsx, src/app/OtaUpdateBanner.tsx, code-push.config.js,
  scripts/ota/*.mjs, .github/workflows/*.yml, package.json (scripts), ios/Podfile, SceneDelegate.swift,
  MainApplication.kt, android/build.gradle.
- Tên file trên Releases (history-<nền tảng>-<identifier>-<bản app>.json, <nền tảng>-<hash>.zip) phải khớp
  giữa code-push.config.js và ota.tsx. Đổi một bên thì sửa cả hai và sửa sơ đồ ở mục Tổng quan.
- Thư viện ghi hỗ trợ React Native 0.77 đến 0.86, dự án đang 0.88.1: đã chạy được trên máy ảo Android, iOS
  chưa thử trên máy thật. Nâng thư viện hoặc React Native thì kiểm tra lại và sửa mục 13C.
- Mini app phát hành bằng file tar chỉ ghi ở release-deploy. Lý do thiết kế chỉ ghi ở giai-thich-chi-tiet.md
  mục 13C, ở đây chỉ ghi cách làm và cách sửa lỗi.
- Các số APK (ElectroGo-1.0-1, 1.0-3, 1.0-4) và số bản OTA là của đợt setup 27/11/2026; khi đã lỗi thời thì
  bỏ khỏi bảng.
