# PROJECT_HANDOVER.md

## 2026-05-08 W1-D Ownership E2E 驗收結果

結果：全部 PASS

驗收點：
* Customer 不能 GET 別人的訂單：預期 403，實際 403
* Customer 不能 cancel 別人的訂單：預期 403，實際 403
* Customer 可以 GET 自己的訂單：預期 200，實際 200
* Customer 可以 cancel 自己的訂單：預期 200，實際 200

服務檢查：
* GET http://localhost:4000/api/health：200
* GET http://localhost:8081/：200

測試資料：
* TEST_OWNERSHIP_ADMIN_ORDER：admin 建立，customer_id=null，狀態 OPEN
* TEST_OWNERSHIP_CUSTOMER_ORDER：customer 建立，狀態 CANCELLED

備註：
* 未動 SQLite
* 未動程式碼
* 未刪資料
* 未 cleanup
* 未動 customer/customer123
* ownership 權限由 server/src/index.js 的 ensureOrderAccess() 驗證生效

<!-- Placeholder: awaiting full handover content from user. -->
<!-- Created: 2026-05-08 -->
