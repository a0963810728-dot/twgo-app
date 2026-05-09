# GOOGLE_ANDROID_SETUP_STEPS.md

明天你要手動執行的步驟 SOP — 給 Android dev build + Google Sign-In 用。

> 今晚 Phase 7 已完成的程式碼端準備：`app.json` 補 bundleId/package、`eas.json` 建立、`@react-native-google-signin/google-signin` 安裝、Phase 7.5 helper、Phase 7.6 後端 audience 多 client 支援、ROLLBACK 文件。
>
> **明天你要做的就只是**：1) Google Cloud Console 建 Android OAuth client、2) EAS CLI 登入並第一次 build。

---

## 步驟 1：先取得 SHA-1（**順序很重要**：要先有 EAS keystore，才能拿到 SHA-1，再去 Google Console 建 client）

### 1-1. 安裝 / 確認 EAS CLI

```powershell
npm install -g eas-cli
eas --version             # 確認 ≥ 14
```

### 1-2. EAS 登入

```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
eas login
```
互動：輸入你的 Expo 帳號（`a0963810728-dot`）與密碼。

### 1-3. EAS 專案初始化（若 owner / slug 沒對應 EAS 後台）

```powershell
eas init
```
互動：可能問是否 link 到既有 project，選 `Yes` 用 owner=`a0963810728-dot` + slug=`uber-passenger-app`。

> 此步如果 fail，看錯誤訊息：通常是 `owner` 設了但你 EAS 沒登過該帳號 → 確認用同一個 Expo 帳號登入。

### 1-4. 建立 Android keystore（**EAS 替你管**）

```powershell
eas credentials --platform android
```
互動選單：
1. `Production` → `Build credentials` → `Set up a new keystore`
2. 等 EAS 自動產生 keystore（約 30 秒）
3. 選單回到 `Build credentials` → `Show keystore information`
4. **看到 SHA1 那行 — 複製下來**（格式如 `AB:CD:EF:12:34:56:78:90:...`，共 20 組）

> EAS 的 keystore 自動加密存在 EAS 後台，本機看不到 .jks 檔；只能透過 `eas credentials` 看 SHA。

### 1-5. （備案）若 EAS 還沒 build 過，可先觸發一次假 build 拿 SHA

如果 1-4 卡住，可改成：
```powershell
eas build --profile development --platform android --non-interactive --no-wait
```
會在雲端產生 keystore（不必等 build 完即可 cancel），然後回到 1-4 看 SHA-1。

---

## 步驟 2：Google Cloud Console 建 Android OAuth Client

### 2-1. 進入 Console

https://console.cloud.google.com/

確認左上角 project = 你 Web client（`380207229600-...`）所在的 project。

### 2-2. APIs & Services → Credentials → 「+ CREATE CREDENTIALS」 → 「OAuth client ID」

| 欄位 | 填值 |
|---|---|
| Application type | `Android` |
| Name | `tw-go-android-dev` |
| Package name | **`com.twgo.app`**（與 app.json 一致） |
| SHA-1 certificate fingerprint | 步驟 1-4 拿到的 SHA-1 |

### 2-3. 點 Create

Google 給你：
- Android **OAuth client ID**：`<digits>-<hash>.apps.googleusercontent.com` ← 記下來
- 沒有重簽 SHA / Reversed client ID（Android 不用）
- **沒有** `google-services.json` 下載按鈕（Android OAuth client 不附這檔，那是 Firebase 才有）

### 2-4. （可選）啟用 People API

有些情況需要：
- APIs & Services → Library → 搜「People API」 → Enable

不啟用通常也能取得 idToken / email / profile，**先跳過**。

---

## 步驟 3：OAuth Consent Screen（首次必做）

### 3-1. APIs & Services → OAuth consent screen

如果首次設定：
| 欄位 | 填值 |
|---|---|
| User Type | `External` |
| Publishing status | 暫時 `Testing` |
| App name | `TW-GO` |
| User support email | 你的 |
| Developer contact email | 你的 |
| Scopes | `openid`, `email`, `profile`（點 Add or Remove Scopes 加上） |

### 3-2. Test users

加入測試用 Gmail（你自己 + 司機們）。**沒加進來的人會看到「This app is blocked」並無法登入**。

---

## 步驟 4：把 Android Client ID 提供給 backend

### 4-1. 把 Client ID 加到 Render 環境變數

Render Dashboard → 你的 service → **Environment** → Add Environment Variable：

```
KEY:   GOOGLE_AUDIENCES
VALUE: 380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com,<ANDROID_CLIENT_ID>
```

`<ANDROID_CLIENT_ID>` 是步驟 2-3 拿到的那串。**逗號分隔**，沒空格。

> 為何把 Web client 也保留：之後可能需要 Web flow 或舊 Expo Go fallback 仍能驗。

### 4-2. Save → Render 自動 redeploy（約 1-2 分鐘）

驗證：
```powershell
curl.exe https://twgo-api.onrender.com/api/health
```
應仍 200。

---

## 步驟 5：第一次 EAS Android dev build

### 5-1. 確認 `eas.json` 與 `app.json` 設定（今晚已準備）

```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
type eas.json                     # 確認 development profile 存在
type app.json                     # 確認 android.package = com.twgo.app
```

### 5-2. 跑 build

```powershell
eas build --profile development --platform android
```

互動：
- 如果問是否設新 keystore（沒做過 1-4 才會問）→ `Yes`
- 等 build（雲端，**15~30 分鐘**）
- 完成後 EAS dashboard 給你 `.apk` 下載連結

### 5-3. 安裝到手機

1. 手機 → 設定 → 安全性 → 允許「不明來源」/「允許來自 Chrome 的安裝」
2. 手機 Chrome 開 EAS 給的 `.apk` URL → 下載 → 安裝
3. 開 App（icon 名為「uber-passenger-app」）
4. dev build 第一次開會看到一個 **「Development Mode」畫面**，要求掃 Metro QR
5. 掃你 PC Metro 視窗的 QR
6. App 載入 bundle 完成 → 進入 LoginScreen

---

## 步驟 6：測試 Google Sign-In

> ⚠️ 今晚 **Phase 7.5 只做了 helper（src/services/googleNativeAuth.ts），沒接到 LoginScreen UI**。所以**步驟 6 在今晚的 build 裡不會自動跑通**。等明天測完上面 1~5，回報給我，我們再做 Phase 7.B（接 UI）。

---

## 你要記下來的東西

| 名稱 | 你會在哪一步拿到 | 用途 |
|---|---|---|
| Android keystore SHA-1 | 步驟 1-4 | 填到 Google Console 步驟 2-2 |
| Android OAuth client ID | 步驟 2-3 | 填到 Render env 步驟 4-1，未來填到 helper |
| EAS build URL | 步驟 5-2 完成 | 發給司機下載 APK |

---

## TODO（需要人工決策、今晚未做）

- [ ] 你的 Apple Developer 計畫（iOS dev build）
- [ ] iOS OAuth client 建立（依賴 Apple ID + Apple Developer 帳號）
- [ ] Production OAuth client 是否要分另一組（vs dev 共用）
- [ ] OAuth consent screen 從 Testing 升 Production（內測階段先不做）
- [ ] 你的 Expo 帳號 `a0963810728-dot` 是否確實能 `eas login`（萬一打錯字就改 `app.json` owner 與 EAS 帳號）

---

## 緊急排錯

### `eas build` 失敗：Project does not exist
- 跑 `eas init`
- 或檢查 `app.json` owner 是不是你登入的 Expo 帳號

### Build 完成但 Google Sign-In 仍 fail：DEVELOPER_ERROR
- 99% 是 SHA-1 沒填對 / package name 拼錯
- 檢查 Google Console Android client 的 SHA-1 與 EAS 那把是否同一把
- 如果上 Play Store 後 App Signing 重簽，要再加一條 SHA-1（不刪原本的）

### `eas credentials` 看不到 SHA-1
- 表示還沒 build 過 → 跑步驟 1-5 備案

### Render `GOOGLE_AUDIENCES` 設了但仍 audience mismatch
- 確認逗號間沒空格
- 確認 client ID 完整（含 `.apps.googleusercontent.com` 結尾）
- 看 Render logs：`fly logs` 或 Render dashboard → Logs
