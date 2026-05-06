# Jira Authentication Setup Guide

## Overview

MCP Jira Server supports multiple authentication methods for different Jira deployments:

| Jira Type | Auth Method | Credentials |
|-----------|-------------|-------------|
| **Jira Cloud** | API Token (Basic Auth) | Email + API Token |
| **Jira Server/DC 9.12+** | Personal Access Token (PAT) | PAT Token |
| **Jira Server/DC (legacy)** | Basic Auth | Username + Password |

Authentication is **auto-detected** from your `JIRA_HOST` URL, or you can explicitly specify it.

---

## Quick Start

### For Jira Cloud Users

```bash
JIRA_HOST=https://your-company.atlassian.net
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your-api-token-here
```

### For Jira Server/DC 9.12+ Users (Recommended)

```bash
JIRA_HOST=https://jira.your-company.com
JIRA_PAT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### For Jira Server/DC Legacy

```bash
JIRA_HOST=https://jira.your-company.com
JIRA_USERNAME=your-username
JIRA_PASSWORD=your-password
```

---

## Authentication Methods

### 1. Jira Cloud (API Token)

**When to use**: Your Jira instance is hosted on `atlassian.net`

**Required variables**:
- `JIRA_HOST` — Your Jira Cloud URL (must contain `atlassian.net`)
- `JIRA_EMAIL` — Your Atlassian account email
- `JIRA_API_TOKEN` — API token from Atlassian

**How to get API Token**:
1. Go to https://id.atlassian.com/manage-profile/security/api-tokens
2. Click "Create API token"
3. Give it a name (e.g., "MCP Server")
4. Copy the token immediately
5. Add to `.env` as `JIRA_API_TOKEN`

**Example**:
```env
JIRA_HOST=https://mycompany.atlassian.net
JIRA_EMAIL=john@company.com
JIRA_API_TOKEN=AbCdEf123456789XyZ
```

---

### 2. Jira Server/DC 9.12+ (Personal Access Token)

**When to use**: Self-hosted Jira Server or Data Center version 9.12 or newer

**Required variables**:
- `JIRA_HOST` — Your Jira Server URL
- `JIRA_PAT` — Personal Access Token

**Optional variables**:
- `JIRA_PAT_ID` — Token ID for tracking
- `JIRA_PAT_EXPIRES` — Expiration date (ISO format)

**How to create PAT**:
1. Log in to Jira Server/DC
2. Go to **Profile** → **Personal Access Tokens**
3. Click **Create token**
4. Set name and expiration (max 365 days)
5. **Copy token immediately** — it cannot be viewed again
6. Add to `.env` as `JIRA_PAT`

**Example**:
```env
JIRA_HOST=https://jira.company.com
JIRA_PAT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
JIRA_PAT_ID=abc-123-def
JIRA_PAT_EXPIRES=2027-05-06T10:00:00.000Z
```

**Token Expiration**:
- PAT tokens expire after the configured period (default max: 365 days)
- The server warns you 7 days before expiration
- When expired, create a new PAT and update `JIRA_PAT`

---

### 3. Jira Server/DC Legacy (Basic Auth)

**When to use**: Older Jira Server versions without PAT support

⚠️ **Warning**: Basic auth with passwords is less secure. Migrate to PAT when possible.

**Required variables**:
- `JIRA_HOST` — Your Jira Server URL
- `JIRA_USERNAME` — Your Jira username
- `JIRA_PASSWORD` — Your Jira password

**Example**:
```env
JIRA_HOST=https://jira.company.com
JIRA_USERNAME=john.doe
JIRA_PASSWORD=MySecurePassword123
```

---

## Explicit Authentication Method

By default, authentication is **auto-detected**:
- Hosts containing `atlassian.net` → Cloud auth
- Other hosts → PAT or Basic auth

To explicitly specify the method, use `JIRA_AUTH_METHOD`:

```env
# Force Cloud auth
JIRA_AUTH_METHOD=cloud
JIRA_HOST=https://mycompany.atlassian.net
JIRA_EMAIL=john@company.com
JIRA_API_TOKEN=abc123

# Force PAT auth
JIRA_AUTH_METHOD=pat
JIRA_HOST=https://jira.company.com
JIRA_PAT=eyJhbGciOiJIUzI1NiIs...

# Force Basic auth
JIRA_AUTH_METHOD=basic
JIRA_HOST=https://jira.company.com
JIRA_USERNAME=admin
JIRA_PASSWORD=secret
```

**Valid values**: `cloud`, `pat`, `basic`

---

## Auto-Detection Logic

```
┌─────────────────────────────────────────────────────────┐
│  AuthProviderFactory.create(config)                     │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │ JIRA_AUTH_METHOD set?  │
            └────────────────────────┘
                    │           │
                   Yes         No
                    │           │
                    ▼           ▼
         ┌─────────────────┐  ┌──────────────────────┐
         │ Use specified   │  │ Auto-detect:         │
         │ method          │  │ host.includes(       │
         └─────────────────┘  │ 'atlassian.net')?    │
                              └──────────────────────┘
                                      │           │
                                     Yes         No
                                      │           │
                                      ▼           ▼
                             ┌─────────────┐ ┌──────────────┐
                             │ Jira Cloud  │ │ Jira Server  │
                             │ Use API     │ │ Check for:   │
                             │ Token       │ │ 1. PAT       │
                             │             │ │ 2. Basic     │
                             └─────────────┘ └──────────────┘
```

---

## Complete Environment Variable Reference

### Required

| Variable | Description | Example |
|----------|-------------|---------|
| `JIRA_HOST` | Jira instance URL | `https://company.atlassian.net` |

### Cloud Authentication

| Variable | Description | Example |
|----------|-------------|---------|
| `JIRA_EMAIL` | Atlassian account email | `user@company.com` |
| `JIRA_API_TOKEN` | API token | `AbCdEf123...` |

### PAT Authentication (Server/DC 9.12+)

| Variable | Description | Example |
|----------|-------------|---------|
| `JIRA_PAT` | Personal Access Token | `eyJhbGciOiJIUzI1NiIs...` |
| `JIRA_PAT_ID` | Token ID (optional) | `abc-123` |
| `JIRA_PAT_EXPIRES` | Expiration ISO date | `2027-05-06T10:00:00.000Z` |

### Basic Authentication (Legacy Server)

| Variable | Description | Example |
|----------|-------------|---------|
| `JIRA_USERNAME` | Jira username | `admin` |
| `JIRA_PASSWORD` | Jira password | `secret` |

### Optional

| Variable | Description | Default |
|----------|-------------|---------|
| `JIRA_AUTH_METHOD` | Explicit auth method | Auto-detect |
| `JIRA_DEFAULT_PROJECT` | Default project key | - |
| `JIRA_FIELD_STORY_POINTS` | Story Points field ID | Auto-detect |
| `JIRA_FIELD_ACCEPTANCE_CRITERIA` | Acceptance Criteria field ID | Auto-detect |
| `JIRA_FIELD_EPIC_LINK` | Epic Link field ID | Auto-detect |
| `JIRA_FIELD_START_DATE` | Start Date field ID | Auto-detect |
| `AUTO_CREATE_TEST_TICKETS` | Auto-create test tickets | `false` |
| `DEFAULT_ASSIGNEE` | Default assignee email | - |
| `AUTO_DETECT_FIELDS` | Auto-detect custom fields | `true` |

---

## Troubleshooting

### "Jira Cloud detected but credentials missing"

**Cause**: Host contains `atlassian.net` but `JIRA_EMAIL` or `JIRA_API_TOKEN` not provided.

**Solution**: Add Cloud credentials:
```env
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your-token
```

### "No valid credentials found for Jira Server/Data Center"

**Cause**: Server/DC detected but no PAT or Basic auth credentials provided.

**Solution**: Add PAT (recommended) or Basic auth:
```env
# Recommended
JIRA_PAT=your-pat-token

# Or legacy
JIRA_USERNAME=admin
JIRA_PASSWORD=secret
```

### "PAT token expires soon"

**Cause**: PAT token expires within 7 days.

**Solution**:
1. Create new PAT in Jira Profile → Personal Access Tokens
2. Update `JIRA_PAT` in `.env`
3. Restart MCP server

### "Failed to connect to Jira"

**Possible causes**:
- Invalid credentials
- Expired PAT
- Network connectivity issues
- Insufficient permissions

**Solution**:
1. Check credentials match your auth method
2. Verify PAT not expired
3. Test connection: `curl -H "Authorization: Bearer $JIRA_PAT" https://your-jira/rest/api/3/myself`
4. Ensure user has required permissions

---

## Security Best Practices

1. **Never commit `.env` to git** — it's in `.gitignore` for a reason
2. **Use PAT over Basic auth** — tokens can be revoked, passwords cannot
3. **Rotate tokens regularly** — create new PAT every 90 days
4. **Use minimal permissions** — PAT should have only required scopes
5. **Monitor expiration** — check `JIRA_PAT_EXPIRES` warning logs

---

## Migration Guide

### From Basic Auth to PAT (Server/DC)

1. Create PAT in Jira Profile
2. Add to `.env`:
   ```env
   JIRA_PAT=your-new-pat
   ```
3. Remove Basic auth credentials:
   ```env
   # Remove these lines
   # JIRA_USERNAME=...
   # JIRA_PASSWORD=...
   ```
4. Restart MCP server
5. Verify connection works

### From Old Config to New Multi-Auth

**Old `.env`**:
```env
JIRA_HOST=https://company.atlassian.net
JIRA_EMAIL=user@company.com
JIRA_API_TOKEN=abc123
```

**New `.env`** (same for Cloud):
```env
JIRA_HOST=https://company.atlassian.net
JIRA_EMAIL=user@company.com
JIRA_API_TOKEN=abc123
# JIRA_AUTH_METHOD=cloud  # Optional - auto-detected
```

No changes needed for Cloud users!

---

## Support

- **Jira Cloud Docs**: https://developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/
- **Jira Server PAT**: https://confluence.atlassian.com/enterprise/using-personal-access-tokens-1026032365.html
- **GitHub Issues**: https://github.com/tom28881/JIRA_MCP/issues
