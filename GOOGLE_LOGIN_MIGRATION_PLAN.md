# GOOGLE_LOGIN_MIGRATION_PLAN.md

從 Expo Go OAuth workaround → 正式 EAS dev/prod build 的 Google Login。

最終目標：iOS / Android dev build 可穩定 Google 登入；Render backend 驗證 idToken；不再依賴 Expo Go proxy；可進入正式上架流程。

---

## Phase 1 — 現況盤點

### 1.1 程式碼狀態

| 區域 | 現況 |
|---|---|
| `LoginScreen.tsx` | `Google.useIdTokenAuthRequest({clientId, scopes, redirectUri})` from `expo-auth-session/providers/google` 7.0.11 |
| `redirectUri` | 硬寫 `https://auth.expo.io/@a0963810728-dot/uber-passenger-app`（Expo proxy） |
| `responseType`（runtime 觀察） | `code` — library 內部強制使用 Code+PKCE flow |
| 後端 `/api/auth/google` | 接 `{idToken}`、`audience: [WEB_CLIENT_ID]` 單值 |
| 一般登入（customer/driver） | 完全不受影響 — 走 `/api/auth/login` |

### 1.2 Identifier 與 build 設定缺口

| 缺口 | 影響 |
|---|---|
| 沒設 `ios.bundleIdentifier` | EAS iOS build 會 fail（必填）|
| 沒設 `android.package` | EAS Android build 會 fail（必填）|
| 沒 `eas.json` | EAS CLI 找不到 build profile |
| 沒 `google-services.json` / `GoogleService-Info.plist` | Google 原生 SDK 無法初始化 |
| 沒 iOS URL scheme（reversed client id） | iOS Google sign-in callback 收不回來 |
| 沒 Android intent filter | Android 同上 |

### 1.3 OAuth client 狀態

| Client 類型 | 已建立 | 用途 | 備註 |
|---|---|---|---|
| Web | ✅ `380207229600-...` | 原本給 Expo Go proxy 用 | 後端 audience 仍會用到 |
| iOS | ❌ | 真機 iOS 登入要用 | 需要 bundle id |
| Android | ❌ | 真機 Android 登入要用 | 需要 SHA-1 + package name |

---

## Phase 2 — 為何 Expo Go 不適合正式 Google OAuth

不是「不行用」，是「不能上架」：

| 問題 | 說明 |
|---|---|
| Expo Go bundle id 不可控 | 它叫 `host.exp.exponent`，是 Expo 公司擁有的 ID，**你沒辦法在 Google Console 註冊它** |
| Proxy 機制（`auth.expo.io`）已棄用 | Expo 文件已標 deprecated；只在某些舊 flow 半通；多次重定向中斷率高 |
| 動態 `exp://` redirect | 像 `exp://5ydk2dk-anonymous-8082.exp.direct` 每次 LAN/tunnel 重啟可能變 → 無法靜態白名單 |
| 沒辦法塞 native Google SDK | Expo Go runtime 不含 `@react-native-google-signin`，原生 sign-in sheet 不可用 |
| App Store 審核 | OAuth via WebView 在某些審核員眼中違反 4.5 規則；原生 sign-in sheet 最安全 |

結論：Expo Go 適合**寫 code + 改畫面 + 一般 API 串接**；正式 native OAuth **必須用 dev build / prod build**。

---

## Phase 2 — 正式 OAuth 方案比較與選擇

### Option A：`expo-auth-session` 7.x + native dev build

走 `useIdTokenAuthRequest` 同 API，但設定 `iosClientId` / `androidClientId` 而非 web，並在 dev build 啟動時讓 native scheme 接 callback。

| 維度 | 評分 |
|---|---|
| 維護成本 | 中（同 dep 無新增，但要管 native config） |
| iOS / Android 相容 | OK |
| Expo SDK 54 相容 | ✅ |
| EAS Build 相容 | ✅ 但要設 URL scheme / intent filter |
| App Store 上架風險 | 中（仍會跳 SafariViewController / Custom Tab，部份審核員會質疑） |
| UX | 跳到瀏覽器再回 App |
| `signInSilently` / `revoke` | 自己 wire（沒內建） |

### Option B：`@react-native-google-signin/google-signin`（**推薦**）

Google 官方在用的 native SDK，有官方 Expo plugin。

| 維度 | 評分 |
|---|---|
| 維護成本 | 中（多 1 個 dep，但 plugin 處理 native 90%）|
| iOS / Android 相容 | ✅ 一級支援，廠商長期維護 |
| Expo SDK 54 相容 | ✅ 透過 `@react-native-google-signin/google-signin` 自帶 expo plugin |
| EAS Build 相容 | ✅ plugin 會自動寫 URL scheme + intent filter |
| App Store 上架風險 | **低**（原生 sign-in sheet，最符合 4.5 規範） |
| UX | **原生 Google account chooser sheet**（用戶熟悉的 Uber/食物外送類 App 的同一畫面） |
| `signInSilently` / `revoke` | ✅ SDK 內建 |

### 決策：**Option B**

理由：
1. 你目標是「可進入正式上架流程」 → 原生 sheet 是 App Store / Play Store 預期 UX
2. SDK 抽象掉 cancel / network 邊界錯誤，不用自己處理 PKCE 細節
3. Expo plugin 自動產生 native config — 對 EAS Build 友善
4. 後端只要驗 idToken，前端換 SDK 不會影響後端流程

---

## 最終正式架構（文字圖）

```
┌──────────────────────────────────┐
│  iOS / Android dev or prod APK   │
│  (EAS Build, NOT Expo Go)        │
│                                  │
│  LoginScreen.tsx                 │
│   ├── 帳密 (一般登入) ───────────────┐
│   └── 使用 Google 登入 (按鈕)        │
│         │                            │
│         ▼                            │
│   GoogleSignin.signIn()              │
│   from @react-native-google-signin   │
│         │                            │
│         ▼                            │
│   返回 { idToken, user }             │
└─────────┬────────────────────────────┘
          │  POST /api/auth/google
          │  { idToken }
          ▼
┌─────────────────────────────────────┐
│  Render Backend (Express)           │
│  https://twgo-api.onrender.com      │
│                                     │
│  /api/auth/google                   │
│    googleClient.verifyIdToken({     │
│      idToken,                       │
│      audience: [                    │
│        WEB_CLIENT_ID,    ← Web     │
│        IOS_CLIENT_ID,    ← 新增    │
│        ANDROID_CLIENT_ID ← 新增    │
│      ]                              │
│    })                               │
│         │                           │
│         ▼                           │
│  簽發 JWT + 寫入 users 表           │
└──────────┬──────────────────────────┘
           │  { token, user }
           ▼
   App AsyncStorage 存 token
```

OAuth client 對應：
- iOS App 用 **iOS client** 拿 idToken（audience = iOS client id）
- Android App 用 **Android client** 拿 idToken（audience = Android client id）
- Web（Expo Web 在 PC 跑時）仍用 **Web client**（保留原 audience）
- 後端 `audience` 改為**陣列**接受三者其一

---

## Phase 5 — Backend 驗證最小變動

只動 1 處：`server/src/index.js:22-29`。

**改動範圍**：
- `GOOGLE_WEB_CLIENT_ID` → 改為 `GOOGLE_AUDIENCES`（陣列）
- 從 env `GOOGLE_AUDIENCES`（逗號分隔）讀取，無設則 fallback 到原硬編 web client
- `verifyIdToken` 的 `audience` 直接傳陣列（google-auth-library 支援陣列）

**完全不動**：
- 其他 endpoint
- DB schema
- JWT 簽發邏輯
- Google 用戶 seed 流程（`INSERT OR IGNORE` 那段）
- 一般登入

**Render 端 env 設定**（之後 Phase 7 才動）：
```
GOOGLE_AUDIENCES=380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com,<IOS_CLIENT_ID>,<ANDROID_CLIENT_ID>
```

---

## Phase 6 — 安全與正式化清單

| 項目 | 現況 | 上架前必做 |
|---|---|---|
| `JWT_SECRET` env 必填（prod） | ✅ 已做（W1-E #2） | — |
| CORS allowlist | ✅ env 驅動（W1-E #3） | 在 Render 設 `CORS_ORIGINS` |
| Rate limit `/api/auth/*` | ✅ 已做（W1-E #4） | — |
| Token TTL | 12h | 加 refresh token endpoint（後續） |
| revoke sign-in | ❌ 沒實作 | SDK `revokeAccess()` + 後端 `/api/auth/logout`（後續） |
| logout | App 端有 `logout()` 清 AsyncStorage | OK，但 Google session 沒 revoke（後續） |
| session persistence | `AsyncStorage` 存 JWT + user | OK |
| 密碼雜湊 | sha256 ❌ | 上架前換 bcrypt/argon2（不在本次範圍） |
| Google Console redirect URIs | 已加 Expo proxy | 上架前移除、改加 native iOS/Android client（不要 Web 留 expo proxy） |
| Production secrets 分層 | dev `.env`、Render 環境變數、native build 用 plugin | OK |
| google-services config 是否 commit | **不要 commit `GoogleService-Info.plist` 或 `google-services.json`**（含敏感 ID） | 加 .gitignore；CI 用 EAS secret |

---

## Rollback 策略（每個 Phase 7 步驟都要可回退）

| 改動 | Rollback 方式 |
|---|---|
| `app.json` 加 ios.bundleIdentifier / android.package | git revert 該 commit |
| 新增 `eas.json` | 直接刪除檔案 |
| 安裝 `@react-native-google-signin` | `npm uninstall` + 改回 LoginScreen.tsx |
| LoginScreen 從 expo-auth-session 切到 google-signin | **保留 `expo-auth-session` 不卸載**，先切 import；要回退只要改 import 與 button onPress |
| Render backend `audience` 陣列化 | 環境變數降回單值即等同舊行為（hardcoded fallback 仍是原 web client） |
| `google-services.json` / `GoogleService-Info.plist` | 不要 commit，本機刪除即恢復 dev 狀態 |

關鍵：**任何時候都不刪 `customer/customer123` 與 `driver/driver123` 帳密登入路徑**。一般登入是 fallback 與 demo 入口。

---

## Phase 7 實作順序（**等你批准才開始**）

每步先說明、跑 TS strict、有 rollback：

| Step | 動作 | 風險 |
|---|---|---|
| 7.1 | 在 `app.json` 加 `ios.bundleIdentifier` 與 `android.package` | 低 — 純 metadata，沒裝 dev build 不影響 |
| 7.2 | 建立 `eas.json` 與 EAS 帳號（你自己跑 `eas init`）| 低 — 不影響 Expo Go |
| 7.3 | 你在 Google Cloud Console 建 iOS / Android OAuth client（依 GOOGLE_CLOUD_SETUP.md） | 純後台操作，零代碼 |
| 7.4 | 安裝 `@react-native-google-signin/google-signin` + 在 `app.json` plugins 加它 | 中 — 新 dep；保留 expo-auth-session 不卸 |
| 7.5 | 跑 `eas build --profile development --platform android`（先 Android 較快）| 中 — 第一次 build 約 20-40 分 |
| 7.6 | 在 dev build 上測：把 LoginScreen 的 Google 按鈕 onPress 切到 `GoogleSignin.signIn()` 並 send idToken 到 Render | 中 — `expo-auth-session` 路徑保留作 fallback |
| 7.7 | Render backend `audience` 改吃 env 陣列 + 在 Render 設 `GOOGLE_AUDIENCES` | 中 — fallback 仍 web client |
| 7.8 | 通了之後再做 iOS dev build + 重複測 | 中 — 同 7.5/7.6 |
| 7.9 | 把 expo-auth-session 的 Google 按鈕邏輯下架（**只下 Google，不下帳密**）| 低 — 拆 import |

---

## 看完後請你決定

1. **OK Option B（@react-native-google-signin）？** 還是想堅持 Option A？
2. **bundle id / package name** 你打算用什麼？（建議在 `APP_IDENTIFIERS.md` 看候選）
3. **要先 Android 還是 iOS 先做 dev build？**（建議 Android，build 較快、不用 Mac）

確認後我才動 Phase 7。
