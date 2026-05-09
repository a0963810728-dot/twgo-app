# DEPLOYMENT.md — TW-GO 外網測試版部署 SOP

目標：把 backend 部署到 Fly.io，App 改連 Fly URL，讓司機在外網（不同 WiFi、不同地點）也能測試完整乘客叫車與司機接單流程。

範圍：
- 維持 SQLite（不遷 Postgres）
- 不動 Google OAuth（按鈕保留但 MVP 不啟用）
- 保留 `customer/customer123` 與 `driver/driver123` 測試帳號
- 內網 LAN 測試流程（DRIVER_TESTING.md）仍可用，**沒有破壞**

---

## Phase 0 — 前置：確認 Stage 1~7 已完成（程式碼端）

本次 commit 已完成的硬化（不需要你動，只是讓你知道現在程式長什麼樣）：

| Stage | 改動 |
|---|---|
| 1 | `server/package.json`：+`dotenv`, +`express-rate-limit`；`src/index.js` 頂端載入 `dotenv/config` |
| 2 | `JWT_SECRET` 在 `NODE_ENV=production` 時必填，否則 `process.exit(1)` |
| 3 | CORS 改 env 驅動 allowlist（沒設 → 維持 `*`，dev 不破壞） |
| 4 | `/api/auth/*` 套 `express-rate-limit`（預設 100 req / 15 min / IP，可由 `AUTH_RATE_LIMIT_MAX` 調） |
| 5 | `server/.env.example` 列所有 env |
| 6 | `server/Dockerfile`、`server/.dockerignore`、`server/fly.toml` |
| 7 | `uber-passenger-app/.env.staging.example` 範本 |

不影響本機現有流程：你正在跑的 server 是舊 process，重啟後才會吃到。重啟後 dev 行為**完全一致**（CORS `*`、JWT 用 dev secret fallback、rate-limit 100 次足夠測試）。

---

## Phase 1 — Fly.io 帳號與 CLI 安裝

### 1-1 註冊 + 驗證信用卡

1. 開 https://fly.io/sign-up 註冊
2. 信用卡綁定（必要 — Fly 雖然有免費額度，但不綁卡無法 deploy）
3. 免費額度：3 台 256MB shared VM、3GB 永久 volume、160GB 出站流量／月 — 對 1~3 司機測試**綽綽有餘**

### 1-2 安裝 flyctl

PowerShell（管理員不必）：
```powershell
iwr https://fly.io/install.ps1 -useb | iex
```
裝完關掉 PowerShell 視窗再開新的，然後驗證：
```powershell
fly version
fly auth login
```
`fly auth login` 會開瀏覽器登入。

---

## Phase 2 — 第一次部署 backend 到 Fly

### 2-1 在 server 目錄初始化 Fly app

```powershell
cd C:\Users\DCT\Desktop\app\server
fly launch --no-deploy
```

**重要**：`fly launch` 會問幾個問題：
- App name：建議自訂（例如 `tw-go-backend-yourname`）。Fly 會把你輸入的寫進 `fly.toml` 的 `app = ...`。
- Region：選 `nrt`（東京，最近台灣）。`fly.toml` 已預填 `nrt`。
- Postgres / Redis：**全部選「No」**（我們用 SQLite）。
- 部署：選 **No**（`--no-deploy` 已指示）。

### 2-2 建立 SQLite 用的持久化磁碟

```powershell
fly volumes create twgo_data --region nrt --size 1
```
`size 1` = 1GB，免費額度內。1~3 司機測一年都用不到 100MB。

### 2-3 設定密鑰（不會出現在 fly.toml）

```powershell
# 隨機產生強 secret（PowerShell）
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$jwt = [System.Convert]::ToHexString($bytes)
fly secrets set JWT_SECRET=$jwt
```

> 上面的 `JWT_SECRET` 一旦設定後就**不能掉**，否則所有人都要重登入。記在你的密碼管理工具。

CORS allowlist 第一次部署可以**先暫不設**（fly.toml 的 NODE_ENV=production 會啟動嚴格模式，但因為 CORS_ORIGINS 沒設，預設仍是 `*`）：
```powershell
# 先不設 — 等拿到 Fly URL 後回頭設
# fly secrets set CORS_ORIGINS="https://your-app-host"
```

### 2-4 Deploy

```powershell
fly deploy
```

第一次會跑 5~10 分鐘（要從 Docker registry 拉 base image + 編 `better-sqlite3` 原生 binding）。看到 `Visit your newly deployed app at https://<app-name>.fly.dev` 就是成功。

### 2-5 驗證部署活著

```powershell
# 假設你的 app 名是 tw-go-backend-yourname
curl.exe https://tw-go-backend-yourname.fly.dev/api/health
```
應該回 `{"ok":true,"time":"..."}`。

如果失敗：
```powershell
fly logs   # 看 server stderr/stdout
fly status # 看 machine state
```

### 2-6 驗證 W1-D ownership 仍正確

```powershell
$URL = "https://tw-go-backend-yourname.fly.dev"
# Login customer
$r = curl.exe -s -X POST "$URL/api/auth/login" -H "Content-Type: application/json" -d '{\"username\":\"customer\",\"password\":\"customer123\"}'
# 解析 token (PowerShell 處理 JSON)
$token = ($r | ConvertFrom-Json).token
# Health
curl.exe "$URL/api/health"
# 自己的訂單清單
curl.exe -H "Authorization: Bearer $token" "$URL/api/orders"
```

第一次部署後 DB 是空的（initDb 會 seed `admin/driver/customer` 三個帳號 + schema）。`/api/orders` 應該回 `[]`。

---

## Phase 3 — 把 App 切到外網模式

### 3-1 取得 Fly app URL

從 Phase 2-4 看到的 URL，或執行：
```powershell
fly status
```

### 3-2 建立 staging env

```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
copy .env.staging.example .env.staging
```

編輯 `.env.staging`，把 URL 換成你實際的 Fly URL：
```
EXPO_PUBLIC_API_BASE_URL=https://tw-go-backend-yourname.fly.dev
```

### 3-3 切換到 staging 模式

由於 Expo 只自動讀 `.env.local`，採用「複製覆寫」切換：
```powershell
# 切到外網
copy .env.staging .env.local

# 切回內網
copy .env.local.example .env.local
```

> ⚠️ **每次切換完都要重啟 Metro**（Expo 載一次 env 就 cache）：
> ```powershell
> npx expo start -c
> ```

### 3-4 真機測試

手機 Expo Go 重掃 QR。登入 `customer/customer123` 測叫車流程；登入 `driver/driver123` 測接單流程。

---

## Phase 4 — 把 CORS 收緊（Phase 2-4 之後再做）

第一次能跑後，**再**把 CORS 從 `*` 收成 allowlist。

### 4-1 整理你信任的 origin

| 來源 | Origin 字串 |
|---|---|
| Expo Go 真機 | （Expo Go 內 `fetch` 通常無 Origin header → 不受 CORS 影響）|
| Web 開發 | `http://localhost:8081` 或 `http://192.168.1.102:8081` |
| 未來自己架的 admin 後台 | `https://your-admin.example.com` |

### 4-2 設 secret

```powershell
fly secrets set CORS_ORIGINS="http://localhost:8081,http://192.168.1.102:8081"
```

設 secret 會自動觸發重啟。等 30 秒後再 curl /api/health 驗證。

### 4-3 驗證

從外網瀏覽器（隨便開啟一個 site，Console 跑 fetch）打 `https://your-app.fly.dev/api/health`，應該被 CORS 擋（瀏覽器 console 會印 `blocked by CORS`）。從 Expo Go 真機仍能正常運作（無 Origin header → 通）。

---

## Phase 5 — 平常的開發切換流程

| 情境 | 動作 |
|---|---|
| 內網 LAN 測試 | `copy .env.local.example .env.local` → `npx expo start -c` |
| 外網 Fly 測試 | `copy .env.staging .env.local` → `npx expo start -c` |
| 部署 backend 改動 | 改 `server/` 程式碼 → `fly deploy` |
| 看 server log | `fly logs --app <你的 app 名>` |
| 改 secret | `fly secrets set KEY=value`（自動 rolling restart） |
| SSH 到 server 看 DB | `fly ssh console` → `cd /data && ls` |

---

## 常見錯誤排查

### 1. `fly deploy` 卡在編譯 better-sqlite3
- 看 `fly logs`：缺 `python3` / `build-essential` → Dockerfile 已含，重試 `fly deploy --no-cache`
- Out of memory：把 `fly.toml` 的 `memory_mb = 256` 暫時改 `512` 編完再改回

### 2. App 啟動後打不到 API
- 手機瀏覽器先測 `https://<app>.fly.dev/api/health` 通不通
- 通了 → 是 App `.env.local` 沒切，重做 Phase 3-3
- 不通 → `fly logs` 看是不是 server 沒起來，`fly machines list` 看有沒有 machine

### 3. CORS 設了之後 App 連不到
- 從 Expo Go 真機：通常**不會**遇到（無 Origin header）
- 從 Web：origin 沒列入 allowlist → 重做 Phase 4-2，加進去

### 4. JWT_SECRET 改了，所有 token 失效
- 預期行為，每個帳號重新登入一次即可

### 5. 想保留資料但重新部署
- SQLite 在 `/data/twgo.db`（mounted volume）→ 即使 `fly deploy` 也不會掉
- 想清資料：`fly ssh console` → `rm /data/twgo.db /data/twgo.db-*` → 重啟（`fly machines restart <id>`）。會重新跑 initDb seed。

---

## 切回內網 / 拆掉 staging 環境

不會掉 staging 資料，只是 App 不再連它。

```powershell
# App 端
cd C:\Users\DCT\Desktop\app\uber-passenger-app
copy .env.local.example .env.local
npx expo start -c

# Fly 端可以保持 idle（auto_stop_machines=stop 已設，不用時不計費）
# 想徹底刪除：
# fly apps destroy <app-name>
```

---

## 多司機帳號（外網測試前考慮）

目前 seed 只有一個 `driver/driver123`。要 1~3 司機差異化，**不要直接改 SQLite**，建議任一：

A. 先共用 → 接受 `accepted_at` / `driver_id` 紀錄都歸到 `driver-001` 一人。最低成本。

B. 在 `server/src/initDb.js:32-36` 的 `seedUsers` 陣列加 `driver2/driver123`、`driver3/driver123` → 重 deploy（`fly deploy`）→ Fly 上 initDb 會 `INSERT OR IGNORE` 自動補。**程式碼改動 4 行**。

C. 寫 admin endpoint `POST /api/users` 給後台建。**約 30 行 endpoint**，下一輪做。

---

## 已知尚未做（外網上線後 backlog）

| 項目 | 風險 | 預計時機 |
|---|---|---|
| **W1-E #5**：`markOrderPayment` / `addAdminOrderNote` 改走 API | 中（admin 功能尚未連線）| MVP 內測之後 |
| **多司機帳號** | 中（資料歸屬）| 視測試人數 |
| **Postgres 遷移** | 大 | 等 SQLite 容量達到 ~100MB 或併發超過 5 人/秒再評估 |
| **EAS Build APK 給司機側載** | 中（簽章設定） | 期望司機免裝 Expo Go 時 |
| **Sentry / 結構化 log** | 中 | 出第一次 prod incident 後 |
| **DB 自動備份**（Litestream） | 中 | 進入正式 production 前必做 |
| **bcrypt/argon2 密碼雜湊**（目前 sha256） | 高（密碼洩漏風險）| **正式上線前必做** |

---

## 緊急時你需要的指令一覽

```powershell
fly status                              # 看 app 健康
fly logs                                # 即時日誌
fly secrets list                        # 看設了哪些 secret（值不顯示）
fly secrets set KEY=value               # 設 / 改 secret
fly secrets unset KEY                   # 刪 secret
fly machines list                       # 看 VM 狀態
fly machines restart <id>               # 重啟單一 VM
fly ssh console                         # SSH 進 VM 看內部
fly volumes list                        # 看 SQLite volume
fly deploy                              # 部署本地程式碼
fly deploy --no-cache                   # 強制重編 Docker image
fly apps destroy <app>                  # **慎用** 連 volume 一併刪
```
