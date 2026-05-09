# DRIVER_TESTING.md — TW-GO 司機內測指南

本文件用於：1~3 位司機在 Android 手機（或 iPhone）以 Expo Go 連線到本機 PC 上的 TW-GO 後端做內測。
不適用於：正式上線、雲端部署、Production 環境。

LAN IP（首次設定時偵測）：`192.168.1.102`
API port：`4000`
Expo Web port：`8081`
DB：`server/data/twgo.db`（SQLite，1~3 人測試足夠）

---

## 1. 每天開機後一鍵啟動流程

開兩個 PowerShell 視窗：

**視窗 A — 後端 API**
```powershell
cd C:\Users\DCT\Desktop\app\server
npm start
```
看到下列訊息代表成功：
```
[tw-go-backend] listening on port 4000
  - local: http://localhost:4000
  - lan:   http://192.168.1.102:4000
```

**視窗 B — Expo Metro**
```powershell
cd C:\Users\DCT\Desktop\app\uber-passenger-app
npx expo start --lan
```
看到 QR code 即可。Web 瀏覽器同時開 `http://localhost:8081/` 自我確認。

> 兩個視窗保持開著。關掉視窗等於關服務。

---

## 2. 取得電腦 IP

PowerShell（不需管理員）：
```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.*' } | Select IPAddress, InterfaceAlias
```

或：
```powershell
ipconfig
```
找 `乙太網路` 或 `Wi-Fi` 區塊的 `IPv4 位址`（通常 `192.168.x.x`）。

> 忽略 `192.168.56.1`（VirtualBox 虛擬介面）、`169.254.x.x`（連線失敗 fallback）。

---

## 3. 若 IP 改變如何快速切換

LAN IP 可能因路由重啟、DHCP 重新分配而改變。發生時：

**Step 1**：用上節 PowerShell 重新查 IP（假設變成 `192.168.1.150`）。

**Step 2**：編輯 `C:\Users\DCT\Desktop\app\uber-passenger-app\.env.local`（首次測試前要先複製 `.env.local.example` 為 `.env.local`）：
```
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.150:4000
```

**Step 3**：重啟 Expo Metro（視窗 B 按 Ctrl+C 後再 `npx expo start --lan`）。
**Step 4**：手機 Expo Go 重掃 QR。

> 若每次都換 IP 很煩，可以在 router 設「保留 IP」（DHCP reservation），但本次內測不要求做這個。

---

## 4. 讓手機連線（同 WiFi 檢查清單）

照順序檢查：

1. **PC 與手機在同一個 WiFi SSID**（不是 PC 插網路線+手機 WiFi 跨子網）
2. 手機關掉「僅使用行動數據」與 VPN
3. **手機瀏覽器**開：`http://192.168.1.102:4000/api/health`
   - 看到 `{"ok":true,"time":"..."}` → API 通了 ✅
   - 看到「無法連線」或 timeout → 看 §7 Firewall 與 §6 排查
4. 通了才開 Expo Go 掃 QR

---

## 5. Expo 指令

| 指令 | 用途 |
|---|---|
| `npx expo start` | 預設 LAN mode，最常用 |
| `npx expo start --lan` | 強制 LAN（跨網段時 Expo 會降回 tunnel，這個指令禁止降級） |
| `npx expo start --clear` | 清 Metro cache，當改了 .env.local 仍讀到舊值時用 |
| `npx expo start --tunnel` | 司機在外網（不同 WiFi）時用，但 API 也要對外可達，**內測階段不建議** |

---

## 6. Android 安裝方式（首次給司機）

1. 司機手機到 Google Play 搜尋 **Expo Go**，安裝
2. 司機加入你家/公司 WiFi
3. 司機手機瀏覽器開 `http://192.168.1.102:4000/api/health` 測通
4. 通了之後：
   - **Android**：Expo Go App → 點「Scan QR Code」→ 掃 PC 視窗 B 的 QR
   - **iOS**：用相機 App 掃 QR → 跳出開啟 Expo Go 提示
5. App 載入後出現登入畫面 → 用 §9 司機帳號登入
6. **司機請選帳號密碼登入，不要按「使用 Google 登入」**（內測階段 Google OAuth 未配置 LAN redirect URI）

---

## 7. Firewall 設定（首次需要、之後不用再做）

Windows Defender 預設擋 inbound TCP 4000 / 8081。**以系統管理員身分**開 PowerShell：

```powershell
New-NetFirewallRule -DisplayName "TW-GO API 4000"   -Direction Inbound -LocalPort 4000 -Protocol TCP -Action Allow
New-NetFirewallRule -DisplayName "Expo Metro 8081"  -Direction Inbound -LocalPort 8081 -Protocol TCP -Action Allow
```

驗證已生效：
```powershell
Get-NetFirewallRule -DisplayName "TW-GO API 4000","Expo Metro 8081" | Select DisplayName, Enabled, Direction
```

> 若看不懂或沒權限，先繞道：暫時關閉「私人網路」防火牆（控制台→Windows Defender 防火牆→開啟或關閉），測完再開回來。**不是長期方案**。

---

## 8. JWT / OAuth 注意事項

- **JWT 與 IP 無關**：token 由 server 用 `JWT_SECRET` 簽，IP 換了不需重簽。司機已登入後即使 PC LAN IP 變動，已存的 token 仍有效（直到 12 小時過期）。
- **Token TTL 12 小時**（`server/src/index.js:11`）：超過要重登。
- **Google OAuth 內測不啟用**：原因是 Google Console 沒註冊 LAN IP / Expo proxy redirect。司機看到「使用 Google 登入」按鈕請忽略；點下去會失敗，但不會壞 App。
- **規則上未刪除 Google 按鈕** — 維持 OAuth 設定不變（W1-E #1 規則）。

---

## 9. 測試帳號

| Username | Password | Role | 用途 |
|---|---|---|---|
| `admin` | `admin123` | ADMIN | 後台管理、測 ownership 測試的對照組 |
| `driver` | `driver123` | DRIVER | **司機共用** — 目前只 seed 了一個 driver |
| `customer` | `customer123` | CUSTOMER | 乘客身分、W1-D ownership 驗收已過 |

> ⚠️ **多司機差異化未支援**：1~3 司機若都登 `driver` 同一帳號，server 會把所有「accept」操作都算同一位司機。看「未來正式部署前還缺哪些」§B。

> 規則：保留 `customer/customer123` 與 demo `loginAs(role)` 入口（純前端 demo 入口仍可用，不打 API）。

---

## 10. 如何驗證 API 是否活著

任何時候在 PC PowerShell：
```powershell
curl.exe http://localhost:4000/api/health
curl.exe http://192.168.1.102:4000/api/health
```
都要回 `{"ok":true,"time":"..."}`，`http_code` 為 200。

從手機驗證：手機瀏覽器（Chrome / Safari）開 `http://192.168.1.102:4000/api/health`。**手機看不到代表 firewall 或 WiFi 不同網**。

---

## 第一次給司機測試時的操作 SOP（你的部分）

開測前 30 分鐘：
1. 開兩個 PowerShell 視窗，照 §1 啟動 server + Metro
2. 確認視窗 A 的 LAN IP 列表中有 `192.168.1.102`
3. 自己用瀏覽器 `http://192.168.1.102:4000/api/health` 確認 200
4. 若 IP 跟去年/上次不同，照 §3 更新 `.env.local` 並重啟 Metro
5. 手機 Expo Go 自己先掃一次 QR，確認登入畫面跑得起來
6. 用 `customer/customer123` 自己登入一次，看到訂單列表畫面（即使是空列表）就 OK

司機到場：
1. 把家裡 WiFi 密碼給司機，請他連
2. 教他開瀏覽器測 §4 §10 的 health URL
3. 通了再請他裝 Expo Go + 掃 QR
4. 給他帳密 `driver / driver123`
5. **明確告訴司機：不要按 Google 登入按鈕**

測試結束：
- 不關 server / Metro → 隨時可重測
- 要關 → 兩個視窗 Ctrl+C
- DB 留著（`server/data/twgo.db`），下次開機資料還在

---

## 司機手機實際測試流程（給司機的單頁版）

可以複製給司機看：

```
1. 連 WiFi（向 PC 端負責人問 SSID/密碼）
2. 手機瀏覽器開：http://192.168.1.102:4000/api/health
   看到 {"ok":true} 才繼續
3. Play Store 安裝 Expo Go
4. 開 Expo Go → 掃 QR Code（PC 端負責人提供）
5. App 開起來 → 帳號 driver、密碼 driver123 登入
6. 不要點「使用 Google 登入」
7. 連線失敗時聯絡 PC 端負責人，不要自己重灌
```

---

## 未來正式部署前還缺哪些（這份內測之後的 backlog）

### A. 安全 / Production 必做（W1-E #2~#5 已列、本次未動）
- [ ] **JWT_SECRET 改 env 必填**（W1-E #2）— 目前 fallback `'tw-go-dev-secret-change-me'`
- [ ] **CORS allowlist**（W1-E #3）— 目前完全開放
- [ ] **express-rate-limit `/api/auth/*`**（W1-E #4）— 目前無速率限制
- [ ] **markOrderPayment / addAdminOrderNote 走 API**（W1-E #5）— 目前還是純前端 setState

### B. 多司機支援
- [ ] DB 增加多個 driver 帳號（建議透過 admin 端 endpoint 新增，**不要**直接改 SQLite）
- [ ] 目前只有 `driver-001` 一個 seed，多人共用同帳號會搞混 `accepted_at` / `driver_id` 紀錄

### C. OAuth / 帳號流
- [ ] Google OAuth 在 LAN / Expo Go 環境的 redirect URI 註冊（或改用 native OAuth scheme `twgo://`）
- [ ] 司機自助註冊或邀請碼

### D. 部署 infra
- [ ] 後端容器化或裝雲端（Docker / Render / Fly.io）
- [ ] DB 換成有 backup 的 host（SQLite → Postgres，或 Litestream 持續備份）
- [ ] HTTPS / domain（讓 Google OAuth web flow 可用）
- [ ] App 從 Expo Go 進到 dev build 或 store build（EAS Build）

### E. 觀測 / Ops
- [ ] 結構化 log（目前只有 console.log）
- [ ] 錯誤監控（Sentry 或類似）
- [ ] Health endpoint 補 DB 連線健康度

### F. 自動化
- [ ] W1-D / W1-E 的 e2e 測試固化成 script（目前是手動 curl）
- [ ] CI 跑 `tsc --noEmit` 與 server smoke test

---

## 附錄：本次 Phase C 改動位置（之後查得到）

| 檔案 | 改動 |
|---|---|
| `uber-passenger-app/src/services/api.ts` | L23 hardcode → 兩層 fallback (`EXPO_PUBLIC_API_BASE_URL` ➜ `http://localhost:4000`) |
| `uber-passenger-app/.env.local.example` | 新增（範本） |
| `server/src/index.js` | import `os`；啟動 log 印 local + lan IPs |

不變：
- SQLite schema、endpoint、CORS、JWT、OAuth 設定、demo `loginAs(role)`、`customer/customer123` 帳號
- W1-D 已通過的 ownership 測試資料（`TEST_OWNERSHIP_ADMIN_ORDER`、`TEST_OWNERSHIP_CUSTOMER_ORDER`）
