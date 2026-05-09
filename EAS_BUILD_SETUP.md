# EAS_BUILD_SETUP.md

EAS Build 設定 SOP — 從零到 dev build 可裝在司機手機。

---

## 為什麼要 EAS Build

| 你想做的 | Expo Go 可以？ | EAS dev build 可以？ |
|---|---|---|
| 改 .tsx / 業務邏輯 / API base URL | ✅ | ✅ |
| 加 native plugin（如 `@react-native-google-signin`）| ❌ | ✅ |
| 自訂 bundle id / package name | ❌（永遠是 host.exp.exponent） | ✅ |
| Native Google Sign-In sheet | ❌ | ✅ |
| 上架 App Store / Play Store | ❌ | ✅（再加 prod profile） |

---

## 前置安裝

```powershell
npm install -g eas-cli
eas --version            # 確認 ≥ 14
eas login                # 用你的 Expo 帳號（@a0963810728-dot）
```

---

## Step 1 — 在 `app.json` 補 ios.bundleIdentifier 與 android.package

**程式碼改動**（最小）：

```jsonc
{
  "expo": {
    // ...其他維持原樣
    "ios": {
      "supportsTablet": true,
      "bundleIdentifier": "com.twgo.app"        // 新增
    },
    "android": {
      // ...
      "package": "com.twgo.app"                  // 新增
    }
  }
}
```

決定 bundle id 前先看 [APP_IDENTIFIERS.md](./APP_IDENTIFIERS.md)。

---

## Step 2 — 建立 `eas.json`

放在 `uber-passenger-app/eas.json`：

```json
{
  "cli": {
    "version": ">= 14.0.0",
    "appVersionSource": "remote"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      },
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://twgo-api.onrender.com"
      }
    },
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      },
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://twgo-api.onrender.com"
      }
    },
    "production": {
      "autoIncrement": true,
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://twgo-api.onrender.com"
      }
    }
  },
  "submit": {
    "production": {}
  }
}
```

3 個 profile 解釋：
- `development`：給開發用，**含 Expo dev menu**，可掃 Metro QR、可 Fast Refresh。**這是 Phase 7 主要要 build 的**
- `preview`：APK，可裝給司機測試的「半正式版」
- `production`：上架用，appVersion 自動遞增

---

## Step 3 — 安裝 Google Sign-In 並改 plugin

```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
npx expo install @react-native-google-signin/google-signin
```

`npx expo install` 會自動選對應 SDK 版本。

`app.json` `plugins` 加上 google-signin plugin：

```jsonc
"plugins": [
  "@react-native-community/datetimepicker",
  "expo-web-browser",
  [
    "@react-native-google-signin/google-signin",
    {
      "iosUrlScheme": "com.googleusercontent.apps.<IOS_REVERSED_CLIENT_ID>"
    }
  ]
]
```

`<IOS_REVERSED_CLIENT_ID>` 從 GOOGLE_CLOUD_SETUP.md Step 2.3 拿到。

> Plugin 會在 EAS Build 時自動：
> - 寫 iOS URL Scheme 到 `Info.plist`
> - 寫 Android intent filter 到 `AndroidManifest.xml`
> - 鏈結 `GoogleService-Info.plist` / `google-services.json`

---

## Step 4 — 放 Google Services 設定檔

兩個檔案放在 `uber-passenger-app/` 根目錄：
- `GoogleService-Info.plist`（從 GOOGLE_CLOUD_SETUP.md Step 2.3 下載）
- `google-services.json`（從 Step 3.4 下載）

`app.json` 加上 references：

```jsonc
"ios": {
  "supportsTablet": true,
  "bundleIdentifier": "com.twgo.app",
  "googleServicesFile": "./GoogleService-Info.plist"   // 新增
},
"android": {
  // ...
  "package": "com.twgo.app",
  "googleServicesFile": "./google-services.json"        // 新增
}
```

---

## Step 5 — gitignore 補 secret 檔

`uber-passenger-app/.gitignore` 末段加：

```
# Google Services configs (contain client IDs - do not commit)
GoogleService-Info.plist
google-services.json
```

> 真正要協作時可改用 EAS Secret Files：`eas secret:create --type file --name GoogleServiceInfoPlist`，build 時 EAS 注入。第一次內測階段先 gitignore 即可。

---

## Step 6 — 第一次 build（Android 先，較快、不用 Mac）

```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
eas build --profile development --platform android
```

互動：
- **Generate a new Android Keystore?** → `Yes`（EAS 替你管 keystore，記得在 Phase 3 SHA-1 那段去抓 fingerprint）
- 等 build（雲端跑）大約 15~30 分鐘
- 完成後 EAS dashboard 給你 `.apk` 下載連結

### 拿到 .apk 後

1. 司機手機允許「安裝來自外部的應用程式」
2. 用 Chrome 開 EAS 給的下載連結
3. 安裝完開 App
4. App 內 Metro QR scanner（dev build 才有）→ 掃你 PC Metro 的 QR
5. App 載入 bundle、開始可以測 Google Sign-In

> **不再需要** Expo Go。dev build APK 就是「你 App 的 Expo Go」。

---

## Step 7 — iOS dev build（要 Apple Developer 帳號 $99/年）

```powershell
eas build --profile development --platform ios
```

互動：
- 提示登入 Apple ID（用你的 Developer 帳號）
- 註冊真機 UDID（每年最多 100 個 device）
- EAS 自動產生 provisioning profile + cert

> iOS 有 Apple ID 才能裝 dev build；沒有的話，TestFlight（preview profile + submit）需要 99 美 / 年的 Apple Developer 會員。

---

## Step 8 — 平常 dev 流程（Build 完之後）

```powershell
# 1. 起 Metro（同你目前流程）
cd C:\Users\DCT\Desktop\app\uber-passenger-app
npx expo start -c

# 2. 司機手機
#   開 dev build APK（不是 Expo Go）
#   點裡面的 "Scan QR Code" 或在 dev menu 輸入 LAN URL
#   Metro 推 bundle 到 dev build → 開始用

# 3. 改 .tsx → Fast Refresh，跟 Expo Go 一模一樣
# 4. 改 native config（如 plugin、URL scheme）→ 必須重新 eas build
```

---

## 何時要重新 `eas build`

| 改動 | 要重 build？ |
|---|---|
| 改 `.tsx` / `.ts` 程式碼 | ❌ Fast Refresh 即可 |
| 改 `services/api.ts` 內邏輯 | ❌ Fast Refresh |
| 改 `.env.local` | ❌ 重啟 Metro 即可 |
| **改 `app.json` plugin 區塊** | ✅ 必須重 build |
| **改 `bundleIdentifier` / `package`** | ✅ 必須重 build |
| **改 `googleServicesFile` 路徑** | ✅ 必須重 build |
| 安裝新 native dep | ✅ 必須重 build |

---

## 緊急指令

```powershell
eas build:list                                # 看 build 歷史
eas build:view <build-id>                     # 看單一 build 詳情
eas build:cancel <build-id>                   # 取消 in-progress build
eas credentials --platform android            # 看 Android keystore（找 SHA-1）
eas credentials --platform ios                # 看 iOS provisioning profile
eas device:list                               # 看註冊的 iOS device
eas secret:list                               # 看 EAS-managed secrets
```

---

## 後續上架預備

- 走 `production` profile build → `eas submit --platform android --profile production` 自動上 Play Store internal track
- iOS 同 `eas submit --platform ios` → TestFlight → App Store Review
- 上架前要：
  - 真正的 app icon（不是 Expo 預設）
  - splash screen
  - privacy policy URL
  - OAuth consent screen 從 Testing 升 Production（要 Google 審核網域）
  - bcrypt/argon2 換掉 sha256 密碼雜湊（W1-E #2 後續）
