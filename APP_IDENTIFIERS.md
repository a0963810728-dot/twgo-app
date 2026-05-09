# APP_IDENTIFIERS.md

App 識別符（bundle id / package name / SHA / URL scheme）規劃與取得方式。

決定這些**不能事後改**：bundle id / package name 一旦發布，**永久綁定**該 App。Google OAuth client、Apple App ID、Play Store 上架都靠這串字。

---

## 1. iOS Bundle Identifier

### 規則
- 反向網域格式：`com.<owner>.<app>`
- 全小寫 + 數字 + 點，可加 `-`
- **必須是你擁有的網域名**（Apple 不嚴格驗證但建議遵守）

### 候選

| 候選 | 適合場景 | 備註 |
|---|---|---|
| `com.twgo.app` | 個人/初期內測 | 短、好記。**推薦**內測用 |
| `com.twgo.passenger` | 區分 passenger/driver 多 App | 將來要拆乘客/司機 App 才需要 |
| `com.<yourdomain>.twgo` | 你有自家網域 | 例如 `com.yourcompany.twgo` |
| `com.a0963810728dot.twgo` | 用 Expo owner 衍生 | 不推薦 — 看起來像測試垃圾 ID |

### 我建議

**`com.twgo.app`**

理由：
- 短、好記
- 同時當 iOS bundle id 與 Android package name（一致最好管）
- 之後拆 App（passenger / driver）可改用 `com.twgo.passenger` / `com.twgo.driver`

> 一旦 build 出 production 版本上架，**永遠不能改**。內測 dev build 階段要試錯改可以，但越早定越好。

### 寫入位置

`uber-passenger-app/app.json`：
```jsonc
"ios": {
  "bundleIdentifier": "com.twgo.app"
}
```

---

## 2. Android Package Name

### 規則
- 同 iOS bundle id 格式
- 至少 2 段 + 1 個點
- **建議與 iOS bundle id 一致**（單一 codebase 跨平台慣例）

### 我建議

**`com.twgo.app`**（同 iOS）

### 寫入位置

`uber-passenger-app/app.json`：
```jsonc
"android": {
  "package": "com.twgo.app"
}
```

---

## 3. Android SHA-1 Fingerprint

EAS Build 會自動產生 keystore，每個 EAS profile 對應一把：
- `development` profile → 一把 dev keystore → 一組 SHA-1
- `preview` profile → 同 keystore（一般共用）
- `production` profile → **如果上 Play Store 用 Play App Signing，最終那把 SHA-1 是 Google 重簽的**

### 取得方式（在 EAS 已 build 過 1 次後）

```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
eas credentials --platform android
```

選 `Production` 或 `Development` → `Show keystore information` → 看到：
```
Keystore
  Type:           JKS
  Key Alias:      ...
  MD5 Fingerprint:  ...
  SHA1 Fingerprint: AB:CD:EF:...
  SHA256 Fingerprint: ...
```

複製 **SHA1** 那行，貼到 GOOGLE_CLOUD_SETUP.md Step 3.2 的「SHA-1 certificate fingerprint」欄位。

### Production / Play Store 上架後的 SHA-1

Google Play 預設啟用 **Play App Signing**：
1. 你 EAS build production APK / AAB
2. 上傳 Play Console
3. **Google 用自家的 keystore 重新簽** → 最終裝在使用者手機上的 App 是這個 SHA-1，**跟你 EAS 那把不同**

取得 Google 重簽的 SHA-1：
- Google Play Console → Setup → App integrity → App signing → **App signing key certificate** → 複製 SHA-1
- **再加進** Android OAuth client（每行一個 SHA-1，多 SHA-1 同時生效）

---

## 4. iOS URL Schemes（Reversed Client ID）

### 規則
- 從 Google iOS OAuth client 拿到的「reversed client id」
- 格式：`com.googleusercontent.apps.<digits>-<hash>`
- 寫到 `Info.plist` 的 `CFBundleURLSchemes` 陣列

### 取得方式

GOOGLE_CLOUD_SETUP.md Step 2.3 — 建立 iOS OAuth client 後 Google 給的「Reversed iOS client ID」。

### 寫入位置

不用手動寫 `Info.plist` — `@react-native-google-signin/google-signin` Expo plugin 會自動寫。

`app.json`：
```jsonc
"plugins": [
  // ...
  [
    "@react-native-google-signin/google-signin",
    { "iosUrlScheme": "com.googleusercontent.apps.380207229600-XXXXXXXX" }
  ]
]
```

---

## 5. Android Intent Filters

### 規則
- Android Google Sign-In 不需要 custom intent filter（SDK 自動處理）
- 但 deep linking（例如點外部連結開 App）會用到 scheme
- `app.json` 已有 `"scheme": "twgo"`（保留）→ 對應 deep link `twgo://`

### 寫入位置

不用手動寫 `AndroidManifest.xml` — Expo plugin 處理。

如要支援 universal links，未來在 `app.json` 加：
```jsonc
"android": {
  "intentFilters": [
    {
      "action": "VIEW",
      "autoVerify": true,
      "data": [{ "scheme": "https", "host": "twgo.example.com" }],
      "category": ["BROWSABLE", "DEFAULT"]
    }
  ]
}
```

本次內測**不必**做。

---

## 6. App Scheme（自家 deep link）

`app.json` 內已設：
```jsonc
"scheme": "twgo"
```

對應 URL：`twgo://`

**保留**，不用改。Google Sign-In 不依賴它（SDK 用自己的 reversed client id scheme）。

---

## 7. 完整對照表（**Phase 7 開始前你要 fill in**）

| 用途 | 值 | 來源 / 怎麼填 |
|---|---|---|
| iOS bundle id | `com.twgo.app`（建議） | 你決定，寫入 `app.json` |
| Android package | `com.twgo.app`（建議） | 同上 |
| iOS OAuth client ID | `<TBD>` | Google Cloud Console 建立 iOS client 後給 |
| iOS Reversed client ID | `com.googleusercontent.apps.<...>` | 同上 |
| Android OAuth client ID | `<TBD>` | Google Cloud Console 建立 Android client 後給 |
| Android SHA-1（EAS）| `<TBD>` | `eas credentials --platform android` |
| Android SHA-1（Play 重簽）| `<TBD>` | 上架後從 Play Console 拿 |
| Web OAuth client ID（沿用）| `380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com` | 已存在 |
| App scheme | `twgo` | 已在 `app.json` |

---

## 8. 不要做的事

| 反例 | 原因 |
|---|---|
| ❌ 用 `host.exp.exponent` 當 bundle id | 那是 Expo Go 的，你不能用 |
| ❌ 用大寫 / 底線 | Google / Apple 不接受 |
| ❌ 同個 bundle id 給 dev 跟 prod | 要分開：`com.twgo.app.dev` / `com.twgo.app` |
| ❌ commit `GoogleService-Info.plist` 到 git | 含敏感 client id，gitignore |
| ❌ 改了 bundle id 之後忘了更新 OAuth client | OAuth 會直接擋；改 id 要同步 Google Console |

---

## 9. dev / prod identifier 分流（可選但推薦）

對單一 App 建議 development 與 production 用不同 bundle id，這樣可以**同時裝兩個版本在同一支手機**：

| Profile | iOS bundle id | Android package | 對應 OAuth client |
|---|---|---|---|
| development | `com.twgo.app.dev` | `com.twgo.app.dev` | 另建 dev OAuth client |
| production | `com.twgo.app` | `com.twgo.app` | 上架用 prod OAuth client |

**本次內測簡化**：先只用 1 組 `com.twgo.app`，prod / dev 共用 OAuth client。等真要上架前再拆。

要實作 dev/prod 分流就要把 `app.json` 改成 `app.config.ts`，依 `EAS_BUILD_PROFILE` env 動態切 bundle id。本次**不做**，留到上架前。
