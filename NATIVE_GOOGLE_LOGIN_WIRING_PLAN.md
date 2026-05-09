# NATIVE_GOOGLE_LOGIN_WIRING_PLAN.md

Phase 7.B 接線藍圖 — 把 `googleNativeAuth.ts` helper 接到 `LoginScreen.tsx` 的「使用 Google 登入」按鈕。

> 今晚（Phase 7.C）**只是規劃**，沒有改任何接線邏輯。明天確認 EAS build 通了之後才執行本文件。

---

## 前提清單（這份計畫假設這些已就緒）

- [x] `app.json`：`ios.bundleIdentifier=com.twgo.app`、`android.package=com.twgo.app`、`@react-native-google-signin/google-signin` 已在 plugins
- [x] `eas.json`：development profile 已存在
- [x] `@react-native-google-signin/google-signin@^16.1.2` 已 `npm install`
- [x] `src/services/googleNativeAuth.ts` helper 已建立（dead code）
- [x] `src/services/googleLoginMode.ts` flag helper 已建立（dead code）
- [x] `server/src/index.js` 支援 `GOOGLE_AUDIENCES` 多 audience
- [ ] **明天才做** — Google Cloud Console 建立 Android OAuth client + 拿 SHA-1
- [ ] **明天才做** — EAS Android dev build 完成、APK 裝到手機可開
- [ ] **明天才做** — Render 設好 `GOOGLE_AUDIENCES` env + deploy 新 server code

---

## 接線邏輯（明天要做的 LoginScreen 改動）

### 1. Imports 增補

`LoginScreen.tsx` 頂端 import 區補 2 條（**保留** `expo-auth-session` 的 import，作 fallback）：

```ts
import { nativeGoogleSignIn } from '../services/googleNativeAuth';
import { getGoogleLoginMode } from '../services/googleLoginMode';
```

### 2. button onPress 改為條件分支

目前 button onPress 是 `() => promptGoogle()`。改為呼叫一個新的 handler：

```ts
const handleGoogleLogin = async () => {
  const mode = getGoogleLoginMode();

  if (mode === 'disabled') {
    setError('Google 登入暫時停用，請使用帳號/密碼登入');
    return;
  }

  if (mode === 'native') {
    setError(undefined);
    setGoogleLoading(true);
    try {
      const result = await nativeGoogleSignIn();
      if (!result.ok) {
        if (result.reason === 'cancelled') {
          // 使用者按取消 — 不顯示 error
          setGoogleLoading(false);
          return;
        }
        if (result.reason === 'no_play_services') {
          setError('Google Play 服務不可用，請更新或改用帳密登入');
          setGoogleLoading(false);
          return;
        }
        if (result.reason === 'no_id_token') {
          setError('Google 未回傳 idToken — 請聯絡客服');
          setGoogleLoading(false);
          return;
        }
        setError(result.message ?? 'Google 登入失敗');
        setGoogleLoading(false);
        return;
      }
      // 成功路徑：把 idToken 送到 backend
      const user = await loginWithGoogle(result.idToken);
      navigateByRole(user.role);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Google 登入失敗');
    } finally {
      setGoogleLoading(false);
    }
    return;
  }

  // mode === 'expo_proxy'（fallback / Expo Go path）
  promptGoogle();
};
```

### 3. button JSX 修改

```tsx
<TouchableOpacity
  style={[styles.googleButton, ...]}
  onPress={handleGoogleLogin}   // ← 換掉 () => promptGoogle()
  disabled={!googleRequest || googleLoading || submitting}
  activeOpacity={0.88}
>
```

> 注意：`disabled` 條件還可以做更細 — 若 mode === 'native'，`googleRequest` 為何不影響它。但保留 `!googleRequest` 是因為 fallback 路徑還要它。**最小改動下保留現狀。**

### 4. **不要刪** 既有的兩個 useEffect（diag log + googleResponse handler）

因為 `mode === 'expo_proxy'` 時還是會走 `promptGoogle()` → `googleResponse` → 既有 useEffect 處理。

---

## 預期 diff 行數

| 檔案 | 改動行數 |
|---|---|
| `LoginScreen.tsx` | +30 行（import + handleGoogleLogin），onPress 換 1 處（=1 行修改） |
| 其他 | 0 |

**極小改動**。`expo-auth-session` 路徑完整保留，可隨時 rollback。

---

## 錯誤處理映射表

| `nativeGoogleSignIn()` 結果 | UI 顯示 | 後續 |
|---|---|---|
| `{ok: true}` | 無 | 成功，loginWithGoogle → navigate |
| `{ok: false, reason: 'cancelled'}` | 不顯示 error | 使用者主動取消，安靜 |
| `{ok: false, reason: 'no_play_services'}` | "Google Play 服務不可用..." | 提示用帳密 |
| `{ok: false, reason: 'no_id_token'}` | "Google 未回傳 idToken..." | 罕見，可能是 webClientId 設錯 |
| `{ok: false, reason: 'unknown', message}` | message 或 "Google 登入失敗" | 看訊息決定 |
| `loginWithGoogle()` throw | error.message | backend 拒接（audience mismatch / token expired 等） |

---

## Cancel 處理細節

`@react-native-google-signin` 16.x 的 cancel 行為：
- iOS：使用者點「Cancel」按鈕
- Android：使用者按 system back 鍵
- One Tap：cooldown 期間自動 cancel

helper `nativeGoogleSignIn()` 已把這些統一回傳 `reason: 'cancelled'` → UI 端只要不 setError 即可。

---

## Expo Go fallback 機制

| 場景 | 行為 |
|---|---|
| Expo Go + 未設 mode env | `getGoogleLoginMode()` 回 `expo_proxy` → 走原 `promptGoogle()` 路徑 |
| Expo Go + mode=native 誤設 | App 一打開不會 crash（helper import 是 lazy；但**按按鈕**會 crash 因為 native module 不存在） |
| EAS dev build + mode=native | ✅ 走 `nativeGoogleSignIn()` |
| EAS dev build + mode=expo_proxy | ⚠️ 走 promptGoogle()，但 dev build 的 redirect 機制不同，**可能不通**（這就是為何 dev build 要 mode=native） |

### 防爆機制建議（可選）

明天接線時可以加一道保險：用 `Constants.appOwnership === 'expo'` 偵測是否 Expo Go，避免 native 模式在 Expo Go 被誤觸發。

```ts
import Constants from 'expo-constants';

if (mode === 'native' && Constants.appOwnership === 'expo') {
  setError('此版本不支援 native Google 登入，請改用帳密');
  return;
}
```

但這要 `npm install expo-constants`。**明天再決定要不要加**。

---

## EAS dev build only 的限制

- `nativeGoogleSignIn()` 在 Expo Go 中**不能呼叫**（native module 不存在 → 會 crash）
- 必須 EAS dev build / preview / production 才有 native module
- 把 import 放在檔案頂部**安全嗎？**
  - import `googleNativeAuth.ts` 會 import `@react-native-google-signin/google-signin`
  - 這個套件 main entry 一打開就 import native module
  - **在 Expo Go 中只要有人 require 這個檔案就會 crash**
  - 解法：在 LoginScreen 的 import 寫成 dynamic import，或用 lazy require
  - **更簡單的解法**：`getGoogleLoginMode()` 為 `expo_proxy` 時不要走到 nativeGoogleSignIn

⚠️ **重要**：明天接線時第一件要驗的事 — Expo Go 開 LoginScreen 不 crash。

具體做法：把 `import { nativeGoogleSignIn }` 換成**動態 import**：

```ts
if (mode === 'native') {
  // dynamic import — only loaded when actually needed
  const { nativeGoogleSignIn } = await import('../services/googleNativeAuth');
  const result = await nativeGoogleSignIn();
  // ...
}
```

這樣 Expo Go（mode 預設 expo_proxy）永遠不會載入 native 模組。

---

## 接線順序（明天執行）

| 步驟 | 動作 | 驗收 |
|---|---|---|
| 1 | EAS Android dev build 通了、APK 安裝、開得起來 | 到 LoginScreen 看到登入畫面 |
| 2 | 修 `LoginScreen.tsx` 加 import + handleGoogleLogin（按本文 §2） | TS strict 0 |
| 3 | 換 button onPress | TS strict 0 |
| 4 | Expo Go 重啟測試（mode 未設 → expo_proxy）| 仍能用、不 crash |
| 5 | `eas.json` development profile env 加 `EXPO_PUBLIC_GOOGLE_LOGIN_MODE=native` | — |
| 6 | 重 build dev APK | EAS dashboard 顯示 success |
| 7 | 安裝新 APK，按「使用 Google 登入」 | 跳原生 sheet → 選帳號 → 進 App |
| 8 | 後端 Render 已 deploy + `GOOGLE_AUDIENCES` 含 Android client id | login 成功，回 JWT |

---

## Rollback

| 場景 | 動作 |
|---|---|
| 接線後 Expo Go crash | 把 LoginScreen 的 dynamic import 改回 promptGoogle，或 revert commit |
| Native 接通但有 bug | `eas.json` 移除 `EXPO_PUBLIC_GOOGLE_LOGIN_MODE` env → 重 build → 退回 expo_proxy 路徑 |
| 完全退回 Phase 7.C 狀態 | git revert + 刪除 LoginScreen 的 import 兩行 |
| 災難性 rollback | 見 `ROLLBACK_GOOGLE_LOGIN.md` 場景 A |

---

## 不要碰

- 帳密登入區塊（`handleSubmit`）
- demo `loginAs(role)` 三個按鈕
- `loginWithGoogle()`（context 端）
- 既有 [google][diag] 與 [google][diag2] log（保留作 fallback 路徑診斷）
- Render 上的測試帳號（customer / driver）
