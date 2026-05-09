# GOOGLE_CLOUD_SETUP.md

Google Cloud Console 的 OAuth client 設定 SOP，用於 Phase 7 native Google Login 上線。

> 規則：先看 [APP_IDENTIFIERS.md](./APP_IDENTIFIERS.md) 決定 bundle id / package name 再回來建 client。

---

## 全貌

最後你會在 Google Cloud Console 同一個 OAuth project 下有 3 個 OAuth 2.0 Client：

| # | Type | 用途 | 已存在？ |
|---|---|---|---|
| 1 | **Web application** | Render backend 驗 idToken 用、Expo Web debug 用 | ✅ 已存在（`380207229600-...`），**沿用** |
| 2 | **iOS** | iOS native App Google Sign-In | ❌ 要新建 |
| 3 | **Android** | Android native App Google Sign-In | ❌ 要新建 |

> Apple 沒有 client，Google Sign-In 在 iOS 不用 SHA — 只要 bundle id。

---

## 前置：登入 Google Cloud Console

1. https://console.cloud.google.com/
2. 上方選擇你的 project（看 client `380207229600-...` 在哪個 project，從 client id 開頭數字判斷）
3. 左側選單 → **APIs & Services** → **Credentials**

---

## Client #1 — Web application（沿用）

`380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com`

**目前用途**：
- Expo Go proxy redirect（之後要清掉）
- Render backend 驗 token 的 audience（要保留）

**Phase 7 完成後的清理**：

到該 Web client 的 **Authorized redirect URIs**，把這條移除（因為不再用 Expo Go）：
```
https://auth.expo.io/@a0963810728-dot/uber-passenger-app
```

留下：
- 如果有 Web 介面（例如未來 admin 後台 SPA）的 URL
- 如果只用作 backend audience，可以**全空**（backend 不依賴 redirect URI，只比對 audience）

> 暫時不刪也無礙，但上架前清掉減少攻擊面。

---

## Client #2 — iOS（新建）

### Step 2.1 — 點選「+ CREATE CREDENTIALS」 → 「OAuth client ID」

- **Application type**: `iOS`

### Step 2.2 — 填寫表單

| 欄位 | 值 | 說明 |
|---|---|---|
| Name | `tw-go-ios` | 給你自己看的 |
| Bundle ID | `com.twgo.app`（依 APP_IDENTIFIERS.md 決定） | **必須與 `app.json` 的 `ios.bundleIdentifier` 完全一致** |
| App Store ID | 留空 | 上架後才填 |
| Team ID | 你的 Apple Developer Team ID | 想要 Apple universal links 才需要；可空 |

### Step 2.3 — Save 後 Google 給你的東西

- iOS client ID（格式：`<num>-<hash>.apps.googleusercontent.com`）
- **Reversed client ID / iOS URL scheme**（格式：`com.googleusercontent.apps.<num>-<hash>`） — 這個會放進 iOS URL Schemes
- `GoogleService-Info.plist` **下載連結** → 下載

### Step 2.4 — 你要記下來填到 EAS / app config 的東西

| 名稱 | 哪裡用到 |
|---|---|
| iOS client ID | EAS env / `app.config.ts` plugin 設定 |
| Reversed client ID | iOS URL Schemes（plugin 自動寫入 `Info.plist`） |
| `GoogleService-Info.plist` | 放專案根目錄，**不要 commit**，加 .gitignore |

---

## Client #3 — Android（新建）

### Step 3.1 — 「+ CREATE CREDENTIALS」 → 「OAuth client ID」

- **Application type**: `Android`

### Step 3.2 — 填寫表單

| 欄位 | 值 | 說明 |
|---|---|---|
| Name | `tw-go-android` | 給你自己看的 |
| Package name | `com.twgo.app`（依 APP_IDENTIFIERS.md） | **必須與 `app.json` 的 `android.package` 完全一致** |
| SHA-1 certificate fingerprint | （見 Step 3.3）| **EAS Build 用 EAS-managed keystore**，SHA-1 要從 EAS 抓 |

### Step 3.3 — 取得 SHA-1（EAS managed）

EAS Build 第一次 build Android 會自動產生 keystore。要拿到對應 SHA-1：

```powershell
# 你 EAS 登入後執行
eas credentials --platform android
# 互動式選 Production / Preview / Development → Show keystore info
# 會印出 SHA-1（也有 SHA-256 和 MD5）
```

或在 Google Play Console 拿到上架後的 App signing SHA-1（**不同 SHA**，是 Play 替你重簽的那把）：
- Google Play Console → Setup → App integrity → App signing → 複製 SHA-1
- 內測（dev / preview build）這個 SHA 還拿不到，先用 EAS 那把

> ⚠️ Production 上架後 Google Play 會用自己的 keystore 重簽 → 那把 SHA-1 也要加進 OAuth client。可以多個 SHA-1（每行一個）。

### Step 3.4 — Save 後 Google 給你的東西

- Android client ID
- `google-services.json` **下載連結** → 下載

### Step 3.5 — 你要記下來填到 EAS / app config 的東西

| 名稱 | 哪裡用到 |
|---|---|
| Android client ID | EAS env / 後端 audience |
| `google-services.json` | 放專案根目錄，**不要 commit**，加 .gitignore |

> Android 不需要 reversed client ID — `@react-native-google-signin` Expo plugin 會處理 intent filter。

---

## OAuth Consent Screen（首次必做）

在建任何 client 之前，Google 會要求你先設 OAuth consent screen：

1. **APIs & Services** → **OAuth consent screen**
2. User Type：
   - 內測 1~3 司機 → 選 `External` + `Testing` 模式（限 100 測試帳號）
   - 上架公開 → 選 `External` + `Production`（要 Google 審核網域 / privacy policy）
3. App information：
   - App name：`TW-GO`
   - User support email：你的
   - Developer contact email：你的
4. Scopes：加入 `openid`, `email`, `profile`
5. **Test users**（Testing mode）：把測試司機 Gmail 加進來。**沒加進來的人會看到「App not verified」並無法登入**

> 上架前要走 Production 模式，需驗證網域（privacy policy URL 等）。內測 Testing mode 即可。

---

## 完成後的快速 checklist

- [ ] OAuth consent screen 設好，至少 1 個 test user
- [ ] Web client（沿用）audience 確認可用
- [ ] iOS client 建好，bundle id 與 app.json 一致
- [ ] Android client 建好，package name + SHA-1 與 EAS keystore 一致
- [ ] 三個 client ID 都記下來
- [ ] `GoogleService-Info.plist` 與 `google-services.json` 已下載並備份
- [ ] **沒有 commit** 任何 `*.plist` 與 `google-services.json` 到 git

---

## 後端 audience 設定

Phase 7 步驟 7.7 會在 Render 環境變數設：

```
GOOGLE_AUDIENCES=<WEB>,<IOS>,<ANDROID>
```

範例（佔位）：
```
GOOGLE_AUDIENCES=380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com,123456789-abc.apps.googleusercontent.com,123456789-def.apps.googleusercontent.com
```

> 建議**全填**而不是只填 native client — 萬一未來啟用 Web flow 也能即時通。
