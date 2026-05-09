# GOOGLE_LOGIN_FLAGS.md

Feature flag 設計，用於在 Expo Go proxy / Native sign-in / 完全停用 三者之間切換 Google Login 行為。

---

## Env 變數

```
EXPO_PUBLIC_GOOGLE_LOGIN_MODE=<mode>
```

| Mode | 行為 | 何時用 |
|---|---|---|
| `expo_proxy`（**預設**） | 走 `expo-auth-session` + `auth.expo.io` proxy | Expo Go 內測階段 |
| `native` | 走 `@react-native-google-signin` 原生 SDK | EAS dev/prod build |
| `disabled` | 「使用 Google 登入」按鈕點下去什麼都不做（只 setError 提示）| 兩條路都壞掉時的 panic mode |

> **沒設 env** 等同 `expo_proxy`。當前 `.env.local` / `.env.production.example` 都沒設此變數 → 行為完全不變。

---

## Helper 已就緒

`uber-passenger-app/src/services/googleLoginMode.ts`

```ts
export function getGoogleLoginMode(): 'expo_proxy' | 'native' | 'disabled'
export function canUseNativeGoogleLogin(): boolean
```

**狀態**：dead code（沒人 import） → runtime 完全不受影響。Phase 7.B 接 UI 時才會被 LoginScreen 引用。

---

## 何時設定 `EXPO_PUBLIC_GOOGLE_LOGIN_MODE=native`

| Build 類型 | env 怎麼設 |
|---|---|
| Expo Go（你目前測試） | **不設**（自動走 expo_proxy） |
| EAS Android dev build | `eas.json` 的 `development.env` 加 `EXPO_PUBLIC_GOOGLE_LOGIN_MODE=native` |
| EAS production build | 同上，但 `production.env` |
| 緊急停用 Google 按鈕 | 把該 env 改 `disabled`，重 build / 重啟 Metro |

### 範例 — `eas.json` 加 native flag（明天 Phase 7.B 才動）

```jsonc
{
  "build": {
    "development": {
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://twgo-api.onrender.com",
        "EXPO_PUBLIC_GOOGLE_LOGIN_MODE": "native"
      }
    }
  }
}
```

> **今晚不要動 `eas.json`**。明天接 UI 後才把 native flag 加進 development profile。

### 範例 — 切回 expo_proxy（Expo Go 測試 fallback）

從 `eas.json` 的 dev env 移除 `EXPO_PUBLIC_GOOGLE_LOGIN_MODE` 那行，或設為 `expo_proxy`。

---

## App 端（將來）的判斷流程

```
LoginScreen「使用 Google 登入」按鈕 onPress
    │
    ▼
const mode = getGoogleLoginMode()
    │
    ├── 'native'      → import googleNativeAuth → nativeGoogleSignIn()
    │                   ↓
    │                   loginWithGoogle(idToken)
    │                   ↓
    │                   navigateByRole(...)
    │
    ├── 'expo_proxy'  → 既有的 promptGoogle() 流程（目前狀態）
    │                   ↓ (response 進到 useEffect)
    │                   loginWithGoogle(idToken)
    │
    └── 'disabled'    → setError('Google 登入暫時停用，請用帳號密碼登入')
```

---

## 為何用 EXPO_PUBLIC_ 前綴

Expo SDK 49+：`EXPO_PUBLIC_*` 開頭的 env 會在 build / Metro 啟動時 inline 進 client bundle。
其他 env（不含 `EXPO_PUBLIC_` 前綴）只在 server 端可見，App runtime 拿不到。

---

## Rollback

| 想退回 | 怎麼做 |
|---|---|
| 取消 native，回到 expo_proxy | `eas.json` 的 env 把 `EXPO_PUBLIC_GOOGLE_LOGIN_MODE` 砍掉，重 build dev APK |
| 完全卸載 helper | `Remove-Item src/services/googleLoginMode.ts` — 因為沒人 import，不影響任何流程 |

---

## 安全考量

- env 值是 mode 名稱，**不含 secret** → 可以直接寫進 `eas.json`、`.env.production`、git
- 不要把 client id / api key 跟這個 mode 混為一談（client id 仍由 helper 內常數或 env 管）
- mode 只是「**用哪條路**」的選擇，不是「**用誰的帳號**」
