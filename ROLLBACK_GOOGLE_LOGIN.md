# ROLLBACK_GOOGLE_LOGIN.md

緊急時的回退 SOP。把今晚 Phase 7（2026-05-09）做的所有改動退到「一般登入仍可用、Google 登入維持當前 Expo Go workaround 狀態」。

---

## 設計前提

今晚做的改動**全部都是 additive**（沒刪、沒改業務邏輯），所以：

- ✅ 一般登入（`customer/customer123`、`driver/driver123`）**永遠可用**，本份文件 100% 不動到那段
- ✅ Render API 已部署的版本沒被觸碰，今晚改的 server code 還在本機沒上 Render
- ✅ Expo Go + LAN / Render 外網的測試流程仍可用
- ✅ `expo-auth-session` 沒卸載，舊 Google flow code 完整保留

---

## 全範圍改動清單（今晚 Phase 7）

| # | 檔案 | 改動類型 | 影響 |
|---|---|---|---|
| 1 | `uber-passenger-app/app.json` | 加 `ios.bundleIdentifier` + `android.package`；plugins 加 `@react-native-google-signin/google-signin` | runtime 不讀 bundleId/package；plugin 條目要 dev/prod build 才生效 |
| 2 | `uber-passenger-app/eas.json` | 新檔 | EAS CLI 沒裝時 idle |
| 3 | `uber-passenger-app/package.json` | 加 `@react-native-google-signin/google-signin@^16.1.2` | 只要沒 import 不會載入 |
| 4 | `uber-passenger-app/src/services/googleNativeAuth.ts` | 新檔（96 行 helper） | 沒人 import → runtime 死碼 |
| 5 | `server/src/index.js` | `verifyIdToken` 改吃 `GOOGLE_AUDIENCES` env，無設則 fallback 至原本的 `[GOOGLE_WEB_CLIENT_ID]` | 與舊行為等同（fallback 路徑） |

新增文件（與 rollback 無關）：
- `GOOGLE_LOGIN_MIGRATION_PLAN.md`
- `GOOGLE_CLOUD_SETUP.md`
- `EAS_BUILD_SETUP.md`
- `APP_IDENTIFIERS.md`
- `GOOGLE_ANDROID_SETUP_STEPS.md`
- `ROLLBACK_GOOGLE_LOGIN.md`（本檔）

---

## 場景 A：完全 rollback 到 Phase 7 之前（最保守）

如果你想徹底退回，照下列順序執行。每步後跑 `npx tsc --noEmit` 確認無誤。

### A-1. 還原 `app.json`

打開 `uber-passenger-app/app.json`：

1. 從 `"ios"` 區塊**移除** `"bundleIdentifier": "com.twgo.app"`
2. 從 `"android"` 區塊**移除** `"package": "com.twgo.app"`
3. 從 `"plugins"` 陣列**移除** `"@react-native-google-signin/google-signin"`

完成後 `app.json` 應該與 Phase 7 之前一致（保留 owner=`a0963810728-dot`、scheme=`twgo`、其他不動）。

### A-2. 還原 `package.json` 與重 install

```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
npm uninstall @react-native-google-signin/google-signin
```

確認 `expo-auth-session` 仍在 `package.json`（**不要動它**）。

### A-3. 刪除新建檔案

```powershell
cd C:\Users\DCT\Desktop\app
Remove-Item .\uber-passenger-app\eas.json
Remove-Item .\uber-passenger-app\src\services\googleNativeAuth.ts
```

### A-4. 還原 `server/src/index.js`

打開 `server/src/index.js` line 22-39 區段，把：
```js
const GOOGLE_AUDIENCES = (() => {
  const raw = process.env.GOOGLE_AUDIENCES?.trim();
  if (raw) return raw.split(',').map((s) => s.trim()).filter(Boolean);
  return [GOOGLE_WEB_CLIENT_ID];
})();

// ...
async function verifyGoogleIdToken(idToken) {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: GOOGLE_AUDIENCES,
  });
```

改回：
```js
async function verifyGoogleIdToken(idToken) {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: [GOOGLE_WEB_CLIENT_ID],
  });
```

### A-5. 重啟 server（如果在跑）

```powershell
# server 視窗 Ctrl+C
cd C:\Users\DCT\Desktop\app\server
npm start
```

### A-6. 驗收

```powershell
curl.exe http://localhost:4000/api/health
# 應回 {"ok":true,...}
```

App 端：Expo Go 仍正常開、`customer/customer123` 仍可登入。

---

## 場景 B：只想停用 native Google Sign-In（保留所有檔案）

如果改了一半發現 native build 有問題，但不想退回所有 code，只想讓**目前的 Expo Go workaround 流程繼續可用**：

1. **不必動任何檔案** — 因為今晚 LoginScreen.tsx 完全沒被改，仍走 `expo-auth-session` 路徑
2. `googleNativeAuth.ts` 沒人 import，runtime 不會載入
3. EAS 沒 build 過 → APK 不存在 → 沒有「裝了 native 版」的問題
4. 結論：場景 B = **什麼都不做**，就是 Phase 7 後置狀態，與當前 Expo Go workaround 流程**完全相容**

唯一例外：如果你**已經 deploy 新 server code 到 Render** 且設了 `GOOGLE_AUDIENCES` env：
- 把 Render 的 `GOOGLE_AUDIENCES` env 砍掉 → 立即回到單 audience 行為
- 不必 redeploy code（fallback 路徑會在 import 時偵測 env，無設值就用單 audience）

> **重要**：這個 fallback 是「沒設 env」就走老路，所以「砍 env」=「rollback」。最快、最安全。

---

## 場景 C：明天 build 失敗，緊急退回到今晚的 sane 狀態

如果明天你跑 `eas build` 失敗，又改了一些 plugin 設定 / SHA-1 / Google Console，想退回今晚剛準備好的乾淨狀態：

1. 確認今晚這幾個檔案維持原樣：
   ```
   uber-passenger-app/app.json
   uber-passenger-app/eas.json
   uber-passenger-app/package.json
   uber-passenger-app/src/services/googleNativeAuth.ts
   server/src/index.js
   ```
2. 如果你動過 `GoogleService-Info.plist` 或 `google-services.json`，**這兩個檔案不在 git 裡**（或 .gitignore），把它們刪掉即可：
   ```powershell
   Remove-Item .\uber-passenger-app\GoogleService-Info.plist -ErrorAction SilentlyContinue
   Remove-Item .\uber-passenger-app\google-services.json -ErrorAction SilentlyContinue
   ```
3. EAS 端：
   ```powershell
   eas build:list                # 看有哪些 in-progress build
   eas build:cancel <build-id>   # 取消還沒完成的
   ```
   credentials 不必動 — 留著下次 build 用。

---

## 「我絕不該動」清單（任何 rollback 都不要碰）

| 不要動 | 為何 |
|---|---|
| `customer/customer123` 帳號 / DB row | 規則保留 |
| `driver/driver123` 帳號 / DB row | 規則保留 |
| `server/src/initDb.js` | seed 用，動了下一次 deploy 會 re-seed |
| `LoginScreen.tsx` 的帳密登入區塊（`handleSubmit`） | 規則「不破壞一般登入」 |
| `services/api.ts` 的 `login()` 與 `loginWithPassword()` | 同上 |
| `AuthContext.tsx` 的 `loginWithPassword()` | 同上 |
| `.env.local`（指向 Render） | 改了會讓 App 找不到 backend |
| Render 上的 `JWT_SECRET` env | 改了所有 JWT 失效，全帳號要重登 |

---

## Rollback 後的驗收清單

不論做了哪個場景，rollback 後跑：

1. **TS strict** — `cd uber-passenger-app && npx tsc --noEmit`，要 0 errors
2. **server 啟動** — `cd server && npm start` 看到 `[tw-go-backend] listening`
3. **health** — `curl http://localhost:4000/api/health` 200
4. **customer 登入** — `curl -X POST http://localhost:4000/api/auth/login -d ...` 200
5. **driver 登入** — 同上 200
6. **Expo Go 端** — 重啟 Metro `npx expo start -c`，手機可正常打開、可帳密登入

只要 1-6 全 PASS，rollback 完成。
