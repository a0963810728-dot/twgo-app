# BACKEND_DEPLOY_PREP.md

把今晚 Phase 7.6 改的 `server/src/index.js`（多 audience 支援）部署到 Render 的 SOP。

> 今晚（Phase 7.C）**不執行此 SOP**。明天 Android client 建好、拿到 client id 後才動。

---

## 改了什麼（線上 vs 本機）

| 來源 | server/src/index.js verifyIdToken audience |
|---|---|
| Render 線上目前運行 | `[GOOGLE_WEB_CLIENT_ID]`（單一 audience）|
| 本機新版（Phase 7.6） | `GOOGLE_AUDIENCES` env 陣列；無設則 fallback 到 `[GOOGLE_WEB_CLIENT_ID]` |

**fallback 行為**：新 code 在沒設 `GOOGLE_AUDIENCES` env 時 → 跟舊行為**完全一致**。

→ 推論：**先 deploy code，再設 env，順序安全**。

---

## Deploy 流程（兩種，看你 Render 怎麼設）

### 路徑 A：Render Dashboard auto-deploy from Git

最常見設定：Render 監聽某個 GitHub repo 的 main branch push。

```powershell
cd C:\Users\DCT\Desktop\app\server
git status                       # 確認你的本地 server 改動已 commit
git log --oneline -5             # 確認改動有在 git 歷史
git push                         # 觸發 Render auto-deploy
```

進 Render Dashboard → 你的 service → Events / Deploys，看新 deploy 是否 build success。

### 路徑 B：Render Dashboard 手動 deploy from local

如果你的 Render service 是 manual deploy（少見）：

Render Dashboard → Service → Manual Deploy → Deploy latest commit。

### 路徑 C：當下沒 git 怎麼辦

如果 server/ 還沒設 git remote 到 Render，那 Render 上跑的 code 是用什麼方式 deploy 的？我**不清楚**你之前怎麼把 code 推上 Render 的。請手動確認：

1. 進 Render Dashboard → 你的 service → Settings
2. 看「Build & Deploy」區塊：
   - 「Auto-Deploy」是 Yes 還是 No
   - 「Repository」是哪個 GitHub repo（如果有）
3. 如果是 GitHub 連線，照路徑 A
4. 如果是「Deploy from Docker image」或別的方法，你可能需要 push image / 重 link repo

> ⚠️ 如果原來部署方式不確定，**先別 deploy**。明天我（Claude）可以協助查清你的部署 pipeline，再執行。

---

## Deploy 之後設 env

### 加 `GOOGLE_AUDIENCES`

Render Dashboard → 你的 service → **Environment** → **Add Environment Variable**:

```
KEY:   GOOGLE_AUDIENCES
VALUE: 380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com,<ANDROID_CLIENT_ID>
```

`<ANDROID_CLIENT_ID>` 來自明天 Google Cloud Console 建好的 Android OAuth client。

> 逗號分隔、**沒有空格**、整串貼進去。

### Save

Render 自動重啟 service（約 30~60 秒）。

---

## Deploy 後驗證 (curl)

```powershell
# 1. health 仍 200
curl.exe https://twgo-api.onrender.com/api/health

# 2. customer 仍可登入（W1-D 不能壞）
curl.exe -X POST https://twgo-api.onrender.com/api/auth/login -H "Content-Type: application/json" -d "{\"username\":\"customer\",\"password\":\"customer123\"}"

# 3. driver 仍可登入
curl.exe -X POST https://twgo-api.onrender.com/api/auth/login -H "Content-Type: application/json" -d "{\"username\":\"driver\",\"password\":\"driver123\"}"

# 4. 假 Google idToken 應 401（不是 500，不能 crash）
curl.exe -X POST https://twgo-api.onrender.com/api/auth/google -H "Content-Type: application/json" -d "{\"idToken\":\"not-real\"}"
```

| 預期 |
|---|
| 1: 200 `{"ok":true,...}` |
| 2: 200，customer-001 / CUSTOMER |
| 3: 200，driver-001 / DRIVER |
| 4: 401 `{"error":"invalid Google id token"}`（不是 5xx） |

---

## Render env 已設過的有哪些

不知道你目前 Render 上哪些 env 已設。請進 Render Dashboard 確認：

| env | 用途 | 是否已設 |
|---|---|---|
| `JWT_SECRET` | 簽 JWT | ✅ 應該已設（Phase 7 規劃時要求） |
| `NODE_ENV` | `production` | ✅ 應該已設 |
| `PORT` | 由 Render 注入 | ✅ Render 自動 |
| `TWGO_DB_PATH` | SQLite 檔位置 | ❓ Render disk mount 不確定 |
| `CORS_ORIGINS` | CORS allowlist | ❓ 可能未設（即 `*`，dev 友善） |
| `AUTH_RATE_LIMIT_MAX` | 登入速率上限 | ❓ 預設 100，不必設 |
| `GOOGLE_AUDIENCES` | **明天要加** | ❌ |
| `GOOGLE_WEB_CLIENT_ID` | 舊單值 audience 來源 | ❓ 可能未設（fallback 至 hardcoded） |

> 建議：明天先看一遍 Render env 列表，確認 `JWT_SECRET` 真的有設（沒設且 NODE_ENV=production，server 啟動會 exit 1，整個 service 死掉）。

---

## Render Disk / SQLite 永續性

| 假設 | 影響 |
|---|---|
| Render 是 free tier 的 web service | **沒永續 disk**，每次 deploy 後 SQLite 會被重新 init（seed 那 3 個帳號還會在，但實際訂單會掉） |
| Render 是 paid tier + 設 persistent disk | OK，重 deploy 不影響 DB |
| Render 把 SQLite 寫在容器內 / `/tmp` | 容器重啟掉檔 |

> 這次 deploy 風險：**如果 SQLite 沒永續，重 deploy 會清掉測試資料**（包括 `TEST_RENDER_RIDE_01` 這類）。但 seed 帳號 (admin / customer / driver) 會由 `initDb.js` 重 seed，不會掉。

明天 deploy 前**確認你 Render 的 disk 設定**：
- Render Dashboard → Service → Settings → Disks → 看是否有 mount

---

## Rollback Deploy

| 場景 | 怎麼做 |
|---|---|
| Deploy 後 server 不啟動 | Render Dashboard → Deploys → 上一個 deploy → 「Rollback to this deploy」 |
| Deploy OK 但 GOOGLE_AUDIENCES 設錯導致 audience mismatch | Environment 把 `GOOGLE_AUDIENCES` 改回單一 web client id 或直接刪掉那條 env |
| 想 100% 退回 Phase 7.6 之前 | 程式碼 git revert 該 commit + push → Render redeploy |

> Render 通常保留最近 N 個 deploy 可一鍵 rollback，這是最安全的退路。

---

## 不要在 Render 上做的事

- ❌ 改 `JWT_SECRET`（會讓所有 token 失效，全帳號要重登）
- ❌ 改 `NODE_ENV` 為非 `production`（CORS 會放寬、JWT 會吃 fallback dev secret）
- ❌ 把 `customer/customer123`、`driver/driver123` 從 DB 刪除
- ❌ 在 Render console SSH 進去手動 `sqlite3 ...` 改 schema
- ❌ 把 `GOOGLE_AUDIENCES` 設成只含 Android client id（會把 Web client 切掉，Expo Web fallback 不能用）

---

## 明天執行清單（最終 checklist）

```
[ ] 先確認 server/ 改動是否在 git，且 push 上來會觸發 Render redeploy
[ ] git push（或手動 deploy）
[ ] Render Dashboard 看 deploy success
[ ] curl /api/health → 200
[ ] curl /api/auth/login customer → 200
[ ] curl /api/auth/login driver → 200
[ ] curl /api/auth/google fake idToken → 401（不能是 500）
[ ] Google Cloud Console 建好 Android client，拿到 client id
[ ] Render Environment 加 GOOGLE_AUDIENCES=<WEB>,<ANDROID>
[ ] 等 Render 自動重啟（30~60 秒）
[ ] 再次 curl 上面 4 條，確認沒退步
```

完成這份清單之後，**才可以**做 EAS dev build + LoginScreen 接線（NATIVE_GOOGLE_LOGIN_WIRING_PLAN.md）。
