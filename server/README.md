# TW-Go Backend (Express + SQLite)

最小可運作的派單系統後端，對應 `uber-passenger-app/src/types/dispatch.ts` 的資料模型。

## 安裝
```powershell
cd server
npm install
npm run init-db   # 建立 SQLite schema 與示範帳號
npm start         # 監聽 http://localhost:4000
```

## 預設帳號（demo）
| 角色     | username | password    |
| -------- | -------- | ----------- |
| 管理員   | admin    | admin123    |
| 司機     | driver   | driver123   |
| 乘客     | customer | customer123 |

> 請於正式部署前替換密碼並改用 bcrypt/argon2 與安全的 `JWT_SECRET`。

## 環境變數
- `PORT`：API 埠號（預設 `4000`）
- `JWT_SECRET`：JWT 簽章密鑰（必設）
- `TWGO_DB_PATH`：SQLite 檔案位置（預設 `server/data/twgo.db`）

## REST 端點
所有 `/api/*` 端點除 `/api/auth/login` 與 `/api/health` 外皆需 `Authorization: Bearer <token>`。

| Method | Path                        | 角色            | 說明 |
| ------ | --------------------------- | --------------- | ---- |
| POST   | /api/auth/login             | -               | 取得 JWT |
| GET    | /api/auth/me                | 任一            | 取得目前帳號 |
| GET    | /api/orders                 | 任一            | 依角色回傳訂單（CUSTOMER/DRIVER/ADMIN） |
| GET    | /api/orders/:id             | 任一            | 訂單明細 |
| POST   | /api/orders                 | 任一            | 建立訂單，記錄 `ORDER_CREATED` |
| POST   | /api/orders/:id/accept      | DRIVER/ADMIN    | 接單，記錄 `ORDER_ACCEPTED` |
| POST   | /api/orders/:id/advance     | DRIVER/ADMIN    | 推進狀態，記錄 `STATUS_ADVANCED` |
| POST   | /api/orders/:id/cancel      | 任一            | 取消，記錄 `ORDER_CANCELLED` |
| POST   | /api/orders/:id/payment     | ADMIN           | 更新付款，記錄 `PAYMENT_UPDATED` |
| POST   | /api/orders/:id/notes       | ADMIN           | 新增後台紀錄 `ADMIN_NOTE` |
| GET    | /api/records                | ADMIN           | 操作紀錄查詢，可帶 `action`、`orderId`、`limit` |
| GET    | /api/health                 | -               | 健康檢查 |

## 前端串接
前端已提供 `uber-passenger-app/src/services/api.ts`：
```ts
import { configureApi, login, listOrders } from './services/api';
configureApi({ baseUrl: 'http://192.168.x.x:4000' });
const { token, user } = await login('admin', 'admin123');
const orders = await listOrders();
```
之後可逐步把 `DispatchContext` 的 AsyncStorage 讀寫改成呼叫 `api.ts` 中的對應函式。
