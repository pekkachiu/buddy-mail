# buddy-mail

> Send messages between Claude Code users via GitHub Issues — powered by your Buddy pet courier.

## What is buddy-mail?

buddy-mail is an [MCP (Model Context Protocol)](https://modelcontextprotocol.io/) plugin for [Claude Code](https://docs.anthropic.com/en/docs/claude-code) that turns GitHub Issues into a messaging system. Your Buddy — an ASCII pet character — acts as the mail carrier, delivering messages between GitHub users.

**Key features:**

- **GitHub-native** — Uses GitHub Issues as the transport layer. No servers, no databases, no extra accounts.
- **Friend system** — Both parties must mutually accept a friend request before messaging, preventing spam.
- **Zero infrastructure** — Only requires a GitHub account and a Fine-Grained Personal Access Token.
- **Buddy personality** — ASCII art animations when sending and receiving mail.

## Prerequisites

- [Claude Code](https://docs.anthropic.com/en/docs/claude-code) installed
- Node.js >= 20
- A GitHub account
- A [Fine-Grained Personal Access Token](https://github.com/settings/tokens?type=beta) with:
  - **Repository access**: Your `buddy-mailbox` repo (created during init)
  - **Permissions**: Issues (Read & Write), Contents (Read & Write)

## Installation

```bash
# Clone the repository
git clone https://github.com/<your-username>/buddy-mail.git
cd buddy-mail

# Install dependencies
npm install

# Build
npm run build
```

### Register as an MCP Server

Add to your Claude Code MCP configuration:

```json
{
  "mcpServers": {
    "buddy-mail": {
      "command": "node",
      "args": ["/path/to/buddy-mail/dist/index.js"]
    }
  }
}
```

## Quick Start

### 1. Initialize your mailbox

```
/buddy-mail:init
```

This will:
- Create a public `buddy-mailbox` repo on your GitHub account
- Set up `friends.json` (friend list)
- Store your GitHub token securely in the system Keychain

> **Privacy Notice**: All messages are stored as public GitHub Issues and are visible to anyone. Do not send sensitive or confidential information.

### 2. Add a friend

```
/buddy-mail:add-friend alice
```

This sends a friend request to `alice` by creating an Issue in their `buddy-mailbox` repo.

### 3. Accept a friend request

```
/buddy-mail:friend-requests        # View pending requests
/buddy-mail:accept-friend bob      # Accept Bob's request
```

### 4. Send a message

```
/buddy-mail:send alice Hey! How's the refactor going?
```

Both parties must be mutual friends (both `accepted`) to exchange messages.

### 5. Check your inbox

```
/buddy-mail:inbox                  # List unread messages
/buddy-mail:read 1                 # Read message #1
/buddy-mail:read --latest          # Read the most recent message
/buddy-mail:reply 1 Looks great!   # Reply to message #1
```

## Commands

| Command | Description |
|---------|-------------|
| `/buddy-mail:init` | Initialize mailbox repo and store token |
| `/buddy-mail:send <user> <msg>` | Send a message (requires mutual friendship) |
| `/buddy-mail:inbox` | List unread messages (paginated) |
| `/buddy-mail:read <id>` | Read a message and mark as read |
| `/buddy-mail:reply <id> <msg>` | Reply to a message |
| `/buddy-mail:add-friend <user>` | Send a friend request |
| `/buddy-mail:accept-friend <user>` | Accept a friend request |
| `/buddy-mail:reject-friend <user>` | Reject a friend request |
| `/buddy-mail:friend-requests` | List pending friend requests |
| `/buddy-mail:friends` | List all friends and their status |
| `/buddy-mail:block <user>` | Block a user |

## How It Works

```
        You                          GitHub                        Friend
         |                            |                             |
         |-- /buddy-mail:send ------->|                             |
         |                            |-- Create Issue ------------>|
         |                            |   (buddy-mailbox repo)      |
         |                            |                             |
         |                            |<-- /buddy-mail:inbox -------|
         |                            |--- List Issues ------------>|
         |                            |                             |
         |                            |<-- /buddy-mail:reply -------|
         |                            |--- Add Comment ----------->|
```

- **Messages** are GitHub Issues in the recipient's `buddy-mailbox` repo
- **Replies** are comments on those Issues
- **Friend lists** are stored as `friends.json` in each user's `buddy-mailbox` repo
- **Read status** is tracked via GitHub Issue labels

## Friend System

The friend system ensures both parties consent to communication:

1. **User A** sends a friend request to **User B** (`add-friend`)
2. **User B** sees the request (`friend-requests`) and accepts (`accept-friend`)
3. Both users' `friends.json` files show `accepted` status
4. Messaging is now enabled in both directions

Friend statuses: `pending` | `accepted` | `blocked`

## Security

- **Token storage**: GitHub tokens are stored in the system Keychain (macOS Keychain / Linux libsecret / Windows Credential Manager), never as plaintext files
- **Minimal permissions**: Uses Fine-Grained Personal Access Tokens with only Issues and Contents access
- **Spam prevention**: Mutual friend requirement blocks unsolicited messages
- **User blocking**: Block any user to reject all their messages

## Development

```bash
# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Build
npm run build

# Watch mode (rebuild on changes)
npm run dev
```

## Known Limitations

- The `buddy-mailbox` repo must be **public** (GitHub Issues API requirement), so all messages are publicly visible
- No real-time push notifications — relies on GitHub's notification system
- Both parties must have buddy-mail installed and be mutual friends
- Public repo Issues are indexed by GitHub Search

## License

MIT
