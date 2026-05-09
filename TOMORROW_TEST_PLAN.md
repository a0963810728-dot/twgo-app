# TOMORROW_TEST_PLAN.md

明天（2026-05-10）你開始時的執行順序與測試案例。

---

## 你今天早上第一件要做的事

**讀這份文件 + 看一下 GOOGLE_ANDROID_SETUP_STEPS.md**。今晚已準備好的所有檔案都列在最末段「今晚 Phase 7.C 已交付物」。

---

## 全局執行順序（高層次）

```
A. Backend 上線（深度 ~1 hr）
   1. git push server 改動到 Render（或 manual deploy）
   2. 先 deploy code，env 還沒設，仍同舊行為
   3. 跑 4 條 curl 驗證沒退步

B. Google Cloud Console（深度 ~30 min）
   4. 跑 eas login + eas init + eas credentials 拿 Android SHA-1
   5. 進 Google Cloud Console 建 Android OAuth client
      （SOP 在 GOOGLE_ANDROID_SETUP_STEPS.md）
   6. 拿到 Android client id

C. Backend 啟用 multi-audience（深度 ~5 min）
   7. Render Environment 加 GOOGLE_AUDIENCES=<WEB>,<ANDROID>
   8. 等重啟，重跑 curl

D. EAS Android dev build（深度 ~30-60 min，含等待）
   9. eas build --profile development --platform android
   10. 等 build success（雲端跑）
   11. APK 下載安裝到手機
   12. 開 dev build APK，掃 Metro QR

E. LoginScreen 接 native helper（深度 ~30 min）
   13. 照 NATIVE_GOOGLE_LOGIN_WIRING_PLAN.md §1-3 改 LoginScreen
   14. 跑 npx tsc --noEmit、Expo Go 仍可用測試
   15. eas.json 加 EXPO_PUBLIC_GOOGLE_LOGIN_MODE=native（development env）
   16. 重 build dev APK

F. 真機測試（深度 ~30 min）
   17. 安裝新 APK
   18. 測 customer 帳密 / driver 帳密 → 仍可登入（規則）
   19. 測 native Google sign-in 全流程
   20. 測 Expo Go 退回（mode 沒設時仍走原路）
```

每階段做完都先確認「**customer/customer123 與 driver/driver123 仍可登入**」，這是規則底線。

---

## 測試案例

### Case T1 — Backend 重 deploy 後 W1-D 不退步（A 階段做完後）

```powershell
# Health
curl.exe https://twgo-api.onrender.com/api/health
# 預期: {"ok":true,"time":"..."}

# Customer login
curl.exe -X POST https://twgo-api.onrender.com/api/auth/login `
  -H "Content-Type: application/json" `
  -d '{\"username\":\"customer\",\"password\":\"customer123\"}'
# 預期: 200 + token + customer-001

# Driver login
curl.exe -X POST https://twgo-api.onrender.com/api/auth/login `
  -H "Content-Type: application/json" `
  -d '{\"username\":\"driver\",\"password\":\"driver123\"}'
# 預期: 200 + token + driver-001

# 假 Google token，必須不 crash（401 而非 500）
curl.exe -X POST https://twgo-api.onrender.com/api/auth/google `
  -H "Content-Type: application/json" `
  -d '{\"idToken\":\"not-a-real-token\"}'
# 預期: 401, {"error":"invalid Google id token"}
```

| 通過條件 | 4 條全綠 |
|---|---|
| 不通過 | rollback 該 deploy（Render Dashboard → Deploys → Rollback） |

### Case T2 — `GOOGLE_AUDIENCES` 設好後仍能驗（C 階段做完後）

重跑 T1 的 4 條 curl，預期結果**完全相同**。

> Verify：fake token 仍 401（陣列模式只是擴大 audience，不會把好的擋掉、壞的放進）。

### Case T3 — APK 安裝可開（D 階段做完後）

| 步驟 | 預期 |
|---|---|
| 開 dev build APK | 顯示「Development Mode」要求 Metro URL 或 QR |
| 掃 PC Metro QR | App 載入完成、進 LoginScreen |
| Metro 視窗有 log | 看到 `[google][diag] redirectUri=...` 等 4 行 |

> 不要在 Case T3 階段就點「使用 Google 登入」 — 此時還沒接 native helper，按了會走 expo_proxy（在 dev build 環境可能不通）。

### Case T4 — Expo Go 仍正常（E 階段第 14 步）

LoginScreen 改完後，**先在 Expo Go 重啟測試**：

```powershell
cd uber-passenger-app
npx expo start -c
```

| 步驟 | 預期 |
|---|---|
| 手機 Expo Go 重掃 QR | App 不 crash（這是關鍵 — 動態 import 的考驗） |
| LoginScreen 載入 | 能看到登入畫面 |
| customer/customer123 登入 | 200 進 Welcome |
| driver/driver123 登入 | 200 進 Dispatch |
| 點「使用 Google 登入」按鈕 | 走 expo_proxy 路徑（既有行為） |

> 失敗條件：App crash on LoginScreen。原因 99% 是 import 順序錯了（native module 在 Expo Go 不存在）→ 改成動態 import。

### Case T5 — Native Google sign-in 全流程（F 階段）

| 步驟 | 預期 |
|---|---|
| 開新 dev build APK（含 mode=native） | 進 LoginScreen |
| 點「使用 Google 登入」 | **跳出原生 Google account chooser sheet**（不是 webview） |
| 選一個 Google 帳號（test users 內） | sheet 關閉，回 App |
| App 顯示 loading 後跳 Welcome | 後端驗 idToken success |
| Render server log（前往 dashboard 看） | 看到 `[google] verifyIdToken` 沒 fail，新 user 寫 DB |

### Case T6 — Native cancel 不當錯誤

| 步驟 | 預期 |
|---|---|
| 點「使用 Google 登入」 → 跳 sheet | OK |
| Android 按 system back 鍵 | sheet 關閉，回 App |
| LoginScreen 沒紅字 error | 因為 cancel 不算錯誤 |
| googleLoading 狀態恢復 | 按鈕重新可按 |

### Case T7 — Native 失敗時顯示友善錯誤

模擬：把 `eas.json` 的 mode 設 `native` 但故意拿掉 Render 的 `GOOGLE_AUDIENCES` env：

| 步驟 | 預期 |
|---|---|
| Native sign-in 取得 idToken | OK |
| App 送到 backend | backend 401 audience mismatch |
| App 顯示紅字 | "invalid Google id token" 之類 |
| 帳密登入仍可用 | 規則底線 |

---

## 關鍵驗證點（哪一步壞了就停下來）

| Phase | 你看到 | 行動 |
|---|---|---|
| Backend deploy 後 customer login fail | 嚴重 — Render 服務壞 | 立即 Rollback Deploy |
| Backend deploy 後 fake token 回 500 | 嚴重 — 後端有 crash bug | Rollback Deploy + 看 server log |
| Build 卡 5+ 分鐘無 progress | EAS 雲端塞車 | 等就好；不要 cancel 重 build |
| APK 裝不上手機 | 來源不明應用程式未開 | 設定 → 安全性 → 開啟 |
| APK 開了 Metro QR scanner 找不到 PC | 同 LAN 問題 | 確認手機與 PC 在同 WiFi |
| Native sheet 點下去顯示 DEVELOPER_ERROR | SHA-1 / package 不對 | 看 GOOGLE_ANDROID_SETUP_STEPS.md 排錯 |
| Expo Go 不能開 LoginScreen（crash） | 動態 import 沒做好 | 看 NATIVE_GOOGLE_LOGIN_WIRING_PLAN.md「Expo Go fallback」 |

---

## 你叫 Claude 接 LoginScreen UI 時要說什麼

當 D 階段（APK 裝好可開、能掃 QR、能正常進 LoginScreen）完成後：

> 「Phase 7.B 接 LoginScreen UI，照 NATIVE_GOOGLE_LOGIN_WIRING_PLAN.md。」

我會：
1. 改 LoginScreen.tsx（加 import + handleGoogleLogin + 換 onPress）
2. 跑 TS strict
3. 確認 Expo Go fallback 不 crash（讀 fallback 邏輯）
4. 等你 build 新 APK 測試
5. 根據測試結果調整

**今晚我絕不接線**。今晚只是準備。

---

## 全綠後你還會做什麼

- F 階段全綠 → Phase 7 完整收尾
- 後續（不急）：iOS dev build、production OAuth client、bcrypt 密碼、Render 永續 disk 確認、上架前 backlog 清理
