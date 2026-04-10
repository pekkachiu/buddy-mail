# buddy-mail

> 讓開發者透過自己的 Claude Code 寵物（Buddy），用 GitHub Issues 作為信箱，跨使用者傳遞訊息的 MCP Plugin。

---

## 專案定位

- **代號系統**：收件人 = GitHub username，任何人只要知道對方帳號就能寄信
- **零基礎設施**：不需要自架 server，完全依賴 GitHub API
- **寵物風格**：送信／收信時有 ASCII 動畫，信差角色就是你的 Buddy
- **好友機制**：雙方必須互為好友才能傳訊息，防止垃圾信
- **開源**：MIT License，任何人可 fork、自行擴充

---

## 核心使用流程

```
# 初始化（第一次使用）
/buddy-mail:init
  → 在你的 GitHub 建立 <username>/buddy-mailbox repo（若不存在）
  → 建立 friends.json（好友清單）
  → 將 GitHub Token 安全存入系統 Keychain
  → ⚠️ 顯示隱私警告：所有訊息公開於 GitHub，請勿傳送機密資訊

# 好友管理
/buddy-mail:add-friend <github_username>
  → 檢查對方是否有 buddy-mailbox repo（確認已安裝插件）
  → 在對方 repo 開 friend-request Issue 通知對方
  → 在自己的 friends.json 加入對方（狀態：pending）

/buddy-mail:friend-requests
  → 列出收到的好友邀請（friend-request label 的 Issues）

/buddy-mail:accept-friend <github_username>
  → 將對方加入自己的 friends.json（狀態：accepted）
  → 在對方的 friend-request Issue 留言確認
  → 關閉該 Issue

/buddy-mail:reject-friend <github_username>
  → 關閉該 friend-request Issue 並加上 rejected label

/buddy-mail:friends
  → 列出所有好友及狀態（pending / accepted / blocked）

/buddy-mail:block <github_username>
  → 將對方加入黑名單，拒絕所有來信

# 寄信（需雙方互為好友）
/buddy-mail:send <github_username> <訊息內容>
  → 驗證：雙方都在彼此的 friends.json 且狀態為 accepted
  → Buddy 動畫：「🐧 Rune 帶著信出發了！」
  → 呼叫 GitHub API，在對方的 buddy-mailbox repo 開一個 Issue

# 查看信箱
/buddy-mail:inbox
  → 列出未讀 Issues（預設最近 20 封，支援分頁）
  → 自動過濾黑名單及非好友的信件
  → 顯示序號、寄件人、時間、訊息預覽

# 閱讀信件
/buddy-mail:read <序號 | issue_id | --latest>
  → 顯示完整信件內容
  → 自動標記已讀（加上 read label）

# 回信
/buddy-mail:reply <序號 | issue_id> <訊息內容>
  → 在原 Issue 加一則 comment（保留對話串）
```

---

## 好友系統設計

### 好友狀態流程

```
A 執行 add-friend B
  → A 的 friends.json: { "B": "pending" }
  → B 的 repo 收到 friend-request Issue

B 執行 accept-friend A
  → B 的 friends.json: { "A": "accepted" }
  → A 的 friend-request Issue 收到 accepted 留言

A 下次操作時（send / inbox / 定期同步）
  → 檢查到 B 已接受，更新 A 的 friends.json: { "B": "accepted" }

雙方都是 accepted → 可以互相傳訊息
```

### 互為好友驗證（send 時）

```
1. 讀取自己的 friends.json → 確認對方狀態為 accepted
2. 讀取對方的 friends.json（public repo 可讀）→ 確認自己狀態為 accepted
3. 兩者皆通過 → 允許寄信
4. 任一不通過 → 拒絕並顯示原因
```

### friends.json 格式

```json
{
  "version": 1,
  "friends": {
    "alice": { "status": "accepted", "since": "2026-04-10T14:00:00Z" },
    "bob": { "status": "pending", "requestedAt": "2026-04-10T15:00:00Z" },
    "spammer": { "status": "blocked", "blockedAt": "2026-04-10T16:00:00Z" }
  }
}
```

### Friend Request Issue 格式

```
Title: [buddy-mail:friend-request] from pekka-dev

Body:
---
🐧 Rune (penguin・rare) 想和你成為 Buddy 好友！

接受請執行：/buddy-mail:accept-friend pekka-dev
拒絕請執行：/buddy-mail:reject-friend pekka-dev

---
<!-- buddy-mail-meta
{"version":1,"type":"friend-request","sender":"pekka-dev","timestamp":"2026-04-10T14:32:00Z"}
-->

Labels: buddy-mail, friend-request
```

---

## 技術架構

```
buddy-mail/
├── CLAUDE.md                  ← 本文件（給 Claude Code 讀的專案說明）
├── README.md                  ← 給人類讀的安裝說明
├── package.json
├── tsconfig.json
│
├── skills/
│   └── buddy-mail.md          ← Skill + 指令觸發定義（合併 commands/）
│
└── src/
    ├── index.ts               ← MCP Server 入口
    ├── types.ts               ← 共用型別定義
    ├── errors.ts              ← 錯誤類型定義
    │
    ├── github/
    │   ├── client.ts          ← IGitHubClient 介面 + Octokit 實作
    │   ├── mailbox.ts         ← 建立／查詢 buddy-mailbox repo
    │   ├── issues.ts          ← 寄信／收信／標記已讀邏輯
    │   └── friends.ts         ← 好友系統（friends.json CRUD、friend-request）
    │
    ├── config/
    │   └── index.ts           ← 讀寫設定（Token 透過 Keychain 存取）
    │
    ├── animation/
    │   └── buddy.ts           ← ASCII 動畫（送信、收信、等待）
    │
    └── tools/                 ← MCP tools（對應每個指令）
        ├── init.ts
        ├── send.ts
        ├── inbox.ts
        ├── read.ts
        ├── reply.ts
        ├── add-friend.ts
        ├── accept-friend.ts
        ├── reject-friend.ts
        ├── friend-requests.ts
        ├── friends.ts
        └── block.ts
```

### 架構變更說明

- **移除 `commands/` 目錄**：指令描述合併至 `skills/buddy-mail.md`，避免與 `tools/` 職責重疊
- **移除 `.claude-plugin/`**：改用 MCP SDK 標準註冊方式
- **新增 `types.ts`**：集中型別定義
- **新增 `errors.ts`**：統一錯誤處理
- **`api.ts` → `client.ts`**：定義 `IGitHubClient` 介面，支援測試 mock 和依賴注入
- **新增 `friends.ts`**：好友系統核心邏輯

---

## 資料格式

### 本地設定

Token 透過系統 Keychain 存取，不落地為明文檔案。
本地設定檔 `~/.claude-buddy-mail/config.json` 只存非敏感資訊：

```json
{
  "username": "pekka-dev",
  "buddyName": "Rune",
  "buddySpecies": "penguin",
  "buddyRarity": "rare"
}
```

Token 取得優先順序：
1. 環境變數 `BUDDY_MAIL_GITHUB_TOKEN`
2. 系統 Keychain（macOS Keychain / Linux libsecret / Windows Credential Manager）

### Issue 格式（信件）

```
Title: [buddy-mail] from pekka-dev

Body:
---
🐧 Rune (penguin・rare) 帶來了一封信

**訊息：**
嘿！你的 PR 我看了，有個 bug 在第 42 行

---
_sent via buddy-mail v1 • 2026-04-10T14:32:00Z_
_reply with: /buddy-mail:reply <issue_id> <訊息>_

<!-- buddy-mail-meta
{
  "version": 1,
  "type": "message",
  "sender": "pekka-dev",
  "buddyName": "Rune",
  "buddySpecies": "penguin",
  "timestamp": "2026-04-10T14:32:00Z",
  "attachments": []
}
-->
```

### Labels

- `buddy-mail`：所有 buddy-mail 信件（自動建立）
- `friend-request`：好友邀請
- `read`：已讀標記
- `replied`：已回覆標記
- `rejected`：被拒絕的好友邀請

---

## MCP Tools 定義

| Tool 名稱 | 對應指令 | 說明 |
|-----------|----------|------|
| `buddy_mail_init` | `/buddy-mail:init` | 初始化 mailbox repo + 安全存 token |
| `buddy_mail_send` | `/buddy-mail:send` | 寄信（需互為好友） |
| `buddy_mail_inbox` | `/buddy-mail:inbox` | 列出未讀信件（支援分頁、過濾） |
| `buddy_mail_read` | `/buddy-mail:read` | 讀信 + 標記已讀（支援序號 / ID / --latest）|
| `buddy_mail_reply` | `/buddy-mail:reply` | 回信（在 Issue 留 comment）|
| `buddy_mail_add_friend` | `/buddy-mail:add-friend` | 發送好友邀請 |
| `buddy_mail_accept_friend` | `/buddy-mail:accept-friend` | 接受好友邀請 |
| `buddy_mail_reject_friend` | `/buddy-mail:reject-friend` | 拒絕好友邀請 |
| `buddy_mail_friend_requests` | `/buddy-mail:friend-requests` | 查看好友邀請 |
| `buddy_mail_friends` | `/buddy-mail:friends` | 列出好友清單 |
| `buddy_mail_block` | `/buddy-mail:block` | 封鎖使用者 |

---

## 錯誤處理策略

### 錯誤類型（src/errors.ts）

| 錯誤類型 | 觸發時機 | 使用者訊息範例 |
|----------|----------|---------------|
| `TokenNotFoundError` | 未設定 Token | 「Rune 找不到通行證...請先執行 /buddy-mail:init」 |
| `TokenExpiredError` | GitHub 回傳 401 | 「通行證過期了，請重新執行 /buddy-mail:init」 |
| `RecipientNotFoundError` | 對方無 mailbox repo | 「對方還沒開通 buddy-mail，Rune 帶著信回來了」 |
| `NotMutualFriendError` | 非互為好友 | 「你和對方還不是好友，請先 /buddy-mail:add-friend」 |
| `RateLimitError` | GitHub API 429 | 「GitHub 說太頻繁了，Rune 休息一下，{retryAfter} 秒後再試」 |
| `IssuesDisabledError` | 對方 repo 停用 Issues | 「對方的信箱關閉了，無法投遞」 |
| `BlockedError` | 被對方封鎖 | 「對方不接受你的信件」 |

### 錯誤處理原則

- 所有 GitHub API 呼叫包裝在 try-catch 中，轉換為上述自訂錯誤類型
- 暫時性錯誤（Rate Limit、網路逾時）自動重試，最多 3 次，搭配 exponential backoff
- 永久性錯誤（401、404）直接回傳使用者友善訊息
- 追蹤 `X-RateLimit-Remaining` header，低於 100 時顯示警告

---

## GitHub API 最佳實踐

### Token 權限

使用 **Fine-Grained Personal Access Token**（非 Classic Token）：
- Repository access：僅選擇 `buddy-mailbox`（以及需要寄信的對方 repo）
- Permissions：Issues (Read & Write)、Contents (Read & Write，用於 friends.json)
- 不需要完整 `repo` scope

### Rate Limit 管理

- 每次 API 回應後記錄 `X-RateLimit-Remaining`
- 使用 Conditional Requests（`If-None-Match` / ETag）減少不必要消耗
- `inbox` 使用 `since` 參數只查詢新信件
- 本地快取已讀信件，避免重複拉取

### 效能優化

- `inbox` 預設 `per_page=20`，支援翻頁
- 使用 `state=open` + `labels=buddy-mail` 過濾，減少回傳量
- 批次操作時使用 Promise.all 平行發送請求

---

## 依賴套件

```json
{
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.x",
    "@octokit/rest": "^21.x",
    "zod": "^3.x",
    "keytar": "^7.x"
  },
  "devDependencies": {
    "typescript": "^5.x",
    "@types/node": "^20.x",
    "vitest": "^3.x"
  }
}
```

### 依賴說明

- **keytar**：跨平台系統 Keychain 存取（macOS Keychain / Linux libsecret / Windows Credential Manager）
- **vitest**：測試框架（取代未指定的測試方案）
- **移除 bun-types**：改用標準 Node.js 環境，降低入門門檻

---

## 開發順序（Build Order）

### Phase 1 — 骨架 + 設定

- [ ] `package.json` + `tsconfig.json`
- [ ] MCP Server 入口（`src/index.ts`）能被 Claude Code 載入
- [ ] `src/types.ts`：定義所有共用型別
- [ ] `src/errors.ts`：定義錯誤類型
- [ ] `src/config/index.ts`：Keychain 整合 + 環境變數 fallback
- [ ] `src/github/client.ts`：`IGitHubClient` 介面 + Octokit 實作 + Rate Limit 追蹤

### Phase 2 — 初始化 + 好友系統

- [ ] `src/github/mailbox.ts`：建立 buddy-mailbox repo + friends.json
- [ ] `src/github/friends.ts`：好友 CRUD、friend-request Issue 管理
- [ ] `src/tools/init.ts`：初始化流程（含隱私警告）
- [ ] `src/tools/add-friend.ts`
- [ ] `src/tools/accept-friend.ts` + `reject-friend.ts`
- [ ] `src/tools/friend-requests.ts` + `friends.ts` + `block.ts`

### Phase 3 — 寄信收信

- [ ] `src/github/issues.ts`：Issue CRUD + metadata 解析
- [ ] `src/tools/send.ts`：含互為好友驗證
- [ ] `src/tools/inbox.ts`：含分頁 + 過濾 + 序號
- [ ] `src/tools/read.ts`：支援序號 / ID / --latest
- [ ] `src/tools/reply.ts`

### Phase 4 — 體驗層 + 文件

- [ ] `src/animation/buddy.ts`：ASCII 動畫
- [ ] `skills/buddy-mail.md`：Skill 定義（合併原 commands/）
- [ ] `README.md`：安裝與使用說明

---

## 設計原則

- **無外部依賴**：只用 GitHub API + 系統 Keychain，不需要帳號以外的任何服務
- **安全優先**：Token 不以明文存放；使用 Fine-Grained Token 最小權限原則
- **信任邊界**：好友機制確保雙方知情同意，防止垃圾信和騷擾
- **隱私透明**：初始化時明確警告訊息公開性質
- **抗更新**：透過 MCP 標準介面整合，不 patch Claude Code binary
- **向前相容**：所有資料格式內含版本號，確保升級不破壞舊資料
- **可擴充**：metadata 預留 attachments 欄位，之後可加入附件（Gist link）、Buddy 進化等功能

---

## 已知限制

- buddy-mailbox repo 必須是 public（GitHub Issues API 限制），所有訊息公開可見
- 需要 GitHub Fine-Grained Token（Issues + Contents 權限）
- 收信依賴 GitHub notification，沒有即時推播
- Buddy 外觀資訊從本地 config 讀取，非強制驗證（信任寄件人自報）
- 雙方必須都安裝 buddy-mail 並互加好友才能通訊
- Public repo Issues 會被 GitHub Search 索引
