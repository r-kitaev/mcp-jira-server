# Authentication Architecture Design

## Executive Summary

**CRITICAL FINDING**: Jira Server/Data Center 9.12.0+ does **NOT** support OAuth 2.0 (3-legged OAuth). This is a Cloud-only feature.

**Recommended Solution**: Implement flexible auth provider pattern supporting:
- **Jira Cloud**: API Token via Basic Auth
- **Jira Server/DC 9.12+**: Personal Access Token (PAT) via Bearer Token
- **Jira Server/DC (legacy)**: Basic Auth with username:password

---

## 1. Current Architecture

### 1.1 Current Auth Flow

```
┌─────────────────────────────────────────────────────────┐
│ .env file                                                │
│  JIRA_HOST=https://company.atlassian.net                │
│  JIRA_EMAIL=user@company.com                            │
│  JIRA_API_TOKEN=abc123...                               │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ src/utils/config.ts                                      │
│  loadConfig() → Zod validation                          │
│  Returns: { jiraHost, jiraEmail, jiraApiToken }         │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ src/index.ts                                             │
│  new JiraClient(config.jiraHost,                        │
│                   config.jiraEmail,                     │
│                   config.jiraApiToken)                  │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ src/utils/jira-client.ts                                 │
│  constructor(host, email, apiToken) {                   │
│    const auth = base64(`${email}:${apiToken}`)          │
│    this.headers = {                                     │
│      'Authorization': `Basic ${auth}`                   │
│    }                                                    │
│  }                                                      │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ Jira REST API v3                                         │
│  Authorization: Basic <base64>                          │
└─────────────────────────────────────────────────────────┘
```

### 1.2 Current Limitations

| Issue | Description |
|-------|-------------|
| **Hardcoded Basic Auth** | `jira-client.ts:19-27` constructs Basic header directly |
| **No auth method switching** | Cannot support different auth mechanisms |
| **Cloud-only design** | Assumes `email:token` format, doesn't work with PAT |
| **No token refresh** | No mechanism for token expiration handling |
| **No auto-detection** | Cannot detect Cloud vs Server automatically |

---

## 2. Proposed Architecture

### 2.1 Strategy Pattern with Dependency Injection

```
┌─────────────────────────────────────────────────────────┐
│                  AuthProvider Interface                  │
│  - getHeaders(): Record<string, string>                 │
│  - authenticate(): Promise<boolean>                     │
│  - refreshToken?(): Promise<void>                       │
│  - getType(): 'cloud' | 'pat' | 'basic'                 │
└─────────────────────────────────────────────────────────┘
                         ▲
                         │
        ┌────────────────┼────────────────┐
        │                │                │
        ▼                ▼                ▼
┌───────────────┐ ┌───────────────┐ ┌───────────────┐
│ CloudAuthProvider │ │  PATAuthProvider  │ │ BasicAuthProvider │
│ (email:token) │ │ (Bearer PAT)  │ │ (user:pass)   │
│ Basic Auth    │ │ Bearer Auth   │ │ Basic Auth    │
└───────────────┘ └───────────────┘ └───────────────┘
                         ▲
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│                  JiraClient                              │
│  constructor(authProvider: JiraAuthProvider)            │
│  private headers = authProvider.getHeaders()            │
└─────────────────────────────────────────────────────────┘
                         ▲
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│               AuthProviderFactory                        │
│  create(config): JiraAuthProvider                       │
│  - Auto-detect Cloud vs Server                          │
│  - Select appropriate provider                          │
└─────────────────────────────────────────────────────────┘
```

### 2.2 New Interfaces

#### `src/auth/JiraAuthProvider.ts`

```typescript
export interface JiraAuthProvider {
  /**
   * Get HTTP headers for API requests
   */
  getHeaders(): Record<string, string>;
  
  /**
   * Test authentication credentials
   */
  authenticate(client: JiraClient): Promise<boolean>;
  
  /**
   * Get auth method type
   */
  getType(): AuthMethodType;
  
  /**
   * Get optional token info (for PAT expiration tracking)
   */
  getTokenInfo?(): TokenInfo | null;
}

export type AuthMethodType = 'cloud' | 'pat' | 'basic';

export interface TokenInfo {
  expiresAt?: Date;
  tokenId?: string;
  isExpired: boolean;
}
```

### 2.3 New Classes

#### `src/auth/CloudAuthProvider.ts`

**Purpose**: Jira Cloud authentication via API Token (Basic Auth)

```typescript
export class CloudAuthProvider implements JiraAuthProvider {
  constructor(
    private email: string,
    private apiToken: string,
    private host: string
  ) {}
  
  getHeaders(): Record<string, string> {
    const auth = Buffer.from(`${this.email}:${this.apiToken}`).toString('base64');
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Basic ${auth}`
    };
  }
  
  async authenticate(client: JiraClient): Promise<boolean> {
    // Test via /myself endpoint
  }
  
  getType(): AuthMethodType {
    return 'cloud';
  }
}
```

#### `src/auth/PATAuthProvider.ts`

**Purpose**: Jira Server/DC 9.12+ authentication via Personal Access Token (Bearer)

```typescript
export class PATAuthProvider implements JiraAuthProvider {
  constructor(
    private pat: string,
    private host: string,
    private tokenId?: string,
    private expiresAt?: Date
  ) {}
  
  getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${this.pat}`
    };
  }
  
  async authenticate(client: JiraClient): Promise<boolean> {
    // Test via /myself endpoint
  }
  
  getType(): AuthMethodType {
    return 'pat';
  }
  
  getTokenInfo(): TokenInfo | null {
    return {
      tokenId: this.tokenId,
      expiresAt: this.expiresAt,
      isExpired: this.expiresAt ? this.expiresAt < new Date() : false
    };
  }
}
```

#### `src/auth/BasicAuthProvider.ts`

**Purpose**: Legacy Jira Server authentication via username:password

```typescript
export class BasicAuthProvider implements JiraAuthProvider {
  constructor(
    private username: string,
    private password: string
  ) {}
  
  getHeaders(): Record<string, string> {
    const auth = Buffer.from(`${this.username}:${this.password}`).toString('base64');
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Basic ${auth}`
    };
  }
  
  async authenticate(client: JiraClient): Promise<boolean> {
    // Test via /myself endpoint
  }
  
  getType(): AuthMethodType {
    return 'basic';
  }
}
```

### 2.4 Modified Classes

#### `src/utils/jira-client.ts`

**Changes**:
- Remove `email` and `apiToken` from constructor
- Add `authProvider: JiraAuthProvider` parameter
- Use `authProvider.getHeaders()` instead of hardcoded Basic

```typescript
export class JiraClient {
  private baseUrl: string;
  private headers: Record<string, string>;
  private authProvider: JiraAuthProvider;

  constructor(host: string, authProvider: JiraAuthProvider) {
    this.baseUrl = `${host}/rest/api/3`;
    this.authProvider = authProvider;
    this.headers = authProvider.getHeaders();
    
    logger.info('JiraClient initialized', { 
      host, 
      authType: authProvider.getType() 
    });
  }

  // ... rest of methods unchanged
}
```

#### `src/auth/AuthProviderFactory.ts`

**Purpose**: Create appropriate auth provider based on configuration and auto-detection

```typescript
export class AuthProviderFactory {
  static create(config: AuthConfig): JiraAuthProvider {
    // 1. Explicit method selection
    if (config.authMethod) {
      return this.createFromMethod(config);
    }
    
    // 2. Auto-detect from host
    return this.autoDetect(config);
  }
  
  private static createFromMethod(config: AuthConfig): JiraAuthProvider {
    switch (config.authMethod) {
      case 'cloud':
        return new CloudAuthProvider(config.email!, config.apiToken!, config.host);
      case 'pat':
        return new PATAuthProvider(config.pat!, config.host, config.patId, config.patExpires);
      case 'basic':
        return new BasicAuthProvider(config.username!, config.password!);
      default:
        throw new Error(`Unknown auth method: ${config.authMethod}`);
    }
  }
  
  private static autoDetect(config: AuthConfig): JiraAuthProvider {
    // Cloud detection
    if (config.host.includes('atlassian.net')) {
      if (config.apiToken) {
        logger.info('Auto-detected Jira Cloud, using API Token auth');
        return new CloudAuthProvider(config.email!, config.apiToken!, config.host);
      }
      throw new Error('Jira Cloud detected but JIRA_API_TOKEN not provided');
    }
    
    // Server/DC detection
    if (config.pat) {
      logger.info('Auto-detected Jira Server/DC, using PAT auth');
      return new PATAuthProvider(config.pat!, config.host, config.patId, config.patExpires);
    }
    
    if (config.username && config.password) {
      logger.warn('Using Basic Auth for Jira Server. Consider using PAT for better security.');
      return new BasicAuthProvider(config.username, config.password);
    }
    
    throw new Error(
      'No valid credentials found. For Jira Server/DC, provide JIRA_PAT or JIRA_USERNAME/JIRA_PASSWORD.'
    );
  }
}
```

### 2.5 Configuration

#### New Environment Variables

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `JIRA_AUTH_METHOD` | No | Explicit auth method (`cloud`, `pat`, `basic`). Auto-detected if omitted. | `pat` |
| `JIRA_HOST` | **Yes** | Jira instance URL | `https://company.atlassian.net` |
| **Cloud Auth** | | | |
| `JIRA_EMAIL` | Conditional | Email for Cloud auth | `user@company.com` |
| `JIRA_API_TOKEN` | Conditional | API Token for Cloud | `AbCdEf123...` |
| **PAT Auth (Server/DC 9.12+)** | | | |
| `JIRA_PAT` | Conditional | Personal Access Token | `eyJhbGciOiJIUzI1NiIs...` |
| `JIRA_PAT_ID` | No | PAT token ID (for management) | `abc-123` |
| `JIRA_PAT_EXPIRES` | No | PAT expiration ISO date | `2026-08-04T10:00:00.000Z` |
| **Basic Auth (Legacy Server)** | | | |
| `JIRA_USERNAME` | Conditional | Username for Basic auth | `admin` |
| `JIRA_PASSWORD` | Conditional | Password for Basic auth | `secret` |

#### Configuration Priority

```
1. Explicit JIRA_AUTH_METHOD + corresponding credentials
   ↓
2. Auto-detect from JIRA_HOST (atlassian.net → Cloud)
   ↓
3. Fallback to available credentials (PAT > Basic)
```

---

## 3. Implementation Plan

### Phase 1: Core Infrastructure
1. Create `src/auth/JiraAuthProvider.ts` - interface
2. Create `src/auth/CloudAuthProvider.ts` - Cloud implementation
3. Create `src/auth/PATAuthProvider.ts` - PAT implementation
4. Create `src/auth/BasicAuthProvider.ts` - Basic auth implementation
5. Create `src/auth/AuthProviderFactory.ts` - factory with auto-detect

### Phase 2: Integration
6. Modify `src/utils/jira-client.ts` - dependency injection
7. Update `src/utils/config.ts` - new env variables
8. Update `src/index.ts` - use factory

### Phase 3: Testing
9. Create `tests/auth/CloudAuthProvider.test.ts`
10. Create `tests/auth/PATAuthProvider.test.ts`
11. Create `tests/auth/BasicAuthProvider.test.ts`
12. Create `tests/auth/AuthProviderFactory.test.ts`

### Phase 4: Documentation
13. Create `docs/AUTH_SETUP.md` - setup guide
14. Update `README.md` - authentication methods section
15. Update `.env.example` - new variables

---

## 4. Auto-Detection Flow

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

## 5. Sequence Diagrams

### 5.1 Cloud Auth Flow

```
┌──────┐         ┌──────────┐         ┌────────────┐         ┌──────────┐
│ .env │         │  Config  │         │   Factory  │         │  Cloud   │
│      │         │          │         │            │         │ Provider │
└──┬───┘         └────┬─────┘         └─────┬──────┘         └────┬─────┘
   │                  │                     │                      │
   │ JIRA_HOST        │                     │                      │
   │ JIRA_EMAIL       │                     │                      │
   │ JIRA_API_TOKEN   │                     │                      │
   │─────────────────>│                     │                      │
   │                  │                     │                      │
   │                  │ create()            │                      │
   │                  │────────────────────>│                      │
   │                  │                     │                      │
   │                  │                     │ new CloudAuth(...)   │
   │                  │                     │─────────────────────>│
   │                  │                     │                      │
   │                  │                     │ return provider      │
   │                  │<────────────────────│                      │
   │                  │                     │                      │
   │ config           │                     │                      │
   │<─────────────────│                     │                      │
   │                  │                     │                      │
```

### 5.2 PAT Auth Flow with Auto-Detection

```
┌──────┐         ┌──────────┐         ┌────────────┐         ┌───────┐
│ .env │         │  Config  │         │   Factory  │         │  PAT  │
│      │         │          │         │            │         │Provider│
└──┬───┘         └────┬─────┘         └─────┬──────┘         └───┬───┘
   │                  │                     │                     │
   │ JIRA_HOST        │                     │                     │
   │ JIRA_PAT         │                     │                     │
   │ (no atlassian.net)                    │                     │
   │─────────────────>│                     │                     │
   │                  │                     │                     │
   │                  │ create()            │                     │
   │                  │────────────────────>│                     │
   │                  │                     │                     │
   │                  │ Auto-detect:        │                     │
   │                  │ Server/DC detected  │                     │
   │                  │                     │                     │
   │                  │                     │ new PAT(...)        │
   │                  │                     │────────────────────>│
   │                  │                     │                     │
   │                  │                     │ return provider     │
   │                  │<────────────────────│                     │
   │                  │                     │                     │
   │ config           │                     │                     │
   │<─────────────────│                     │                     │
   │                  │                     │                     │
```

### 5.3 JiraClient Request Flow

```
┌──────────┐         ┌────────────┐         ┌─────────────┐         ┌──────┐
│  Client  │         │  Provider  │         │ JiraClient  │         │ Jira │
│  Code    │         │            │         │             │         │ API  │
└────┬─────┘         └─────┬──────┘         └──────┬──────┘         └──┬───┘
     │                     │                       │                    │
     │ getHeaders()        │                       │                    │
     │────────────────────>│                       │                    │
     │                     │                       │                    │
     │ { Authorization:    │                       │                    │
     │   Bearer <PAT> }    │                       │                    │
     │<────────────────────│                       │                    │
     │                     │                       │                    │
     │ constructor(provider)                      │                    │
     │────────────────────────────────────────────>│                    │
     │                     │                       │                    │
     │                     │                       │ headers =          │
     │                     │                       │ provider.getHeaders()
     │                     │                       │                    │
     │                     │                       │ GET /issue/KEY-1   │
     │                     │                       │ Authorization:     │
     │                     │                       │ Bearer <PAT>       │
     │                     │                       │───────────────────>│
     │                     │                       │                    │
     │                     │                       │ Response           │
     │                     │                       │<───────────────────│
     │                     │                       │                    │
```

---

## 6. Risks and Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| **Breaking existing Cloud users** | High | Maintain backward compatibility - auto-detect preserves current behavior |
| **PAT expiration not handled** | Medium | Add warning logs when token nears expiration; document manual refresh |
| **Auto-detection false positives** | Medium | Allow explicit `JIRA_AUTH_METHOD` override |
| **Token leakage in logs** | High | Mask tokens in all log statements; never log full token |
| **TypeScript strict mode violations** | Medium | Proper type definitions; no `as any` |

---

## 7. Security Considerations

### 7.1 Token Storage

- **NEVER** commit tokens to `.env` in git
- Use environment variables or secure secret management
- PAT tokens should be stored encrypted at rest (future enhancement)

### 7.2 Logging

```typescript
// ✅ Correct: Masked
logger.info('Using PAT', { tokenId: 'abc***', expiresAt });

// ❌ Wrong: Full token exposed
logger.info('Using PAT', { token: pat });
```

### 7.3 Token Refresh Strategy

PAT tokens cannot be refreshed programmatically. Strategy:
1. Warn user 7 days before expiration
2. Provide manual refresh instructions in documentation
3. Future: Implement PAT creation API call (requires admin credentials)

---

## 8. Testing Strategy

### Unit Tests (Jest)

| Test File | Coverage Target |
|-----------|-----------------|
| `CloudAuthProvider.test.ts` | 90% |
| `PATAuthProvider.test.ts` | 90% |
| `BasicAuthProvider.test.ts` | 90% |
| `AuthProviderFactory.test.ts` | 95% |
| `jira-client.test.ts` | 80% |

### Integration Tests

- Real Jira Cloud connection (requires `TEST_JIRA_CLOUD=true`)
- Real Jira Server connection (requires `TEST_JIRA_SERVER=true`)
- Auto-detection accuracy

### Backward Compatibility Tests

- Existing Cloud users with `JIRA_EMAIL` + `JIRA_API_TOKEN` must work unchanged
- Error messages must be clear for missing credentials

---

## 9. Acceptance Criteria

- [ ] **Backward Compatibility**: Existing Cloud users experience zero breaking changes
- [ ] **PAT Support**: Full Bearer Token auth for Jira Server/DC 9.12+
- [ ] **Auto-Detection**: Correctly identifies Cloud vs Server from host
- [ ] **Explicit Override**: `JIRA_AUTH_METHOD` allows manual selection
- [ ] **Type Safety**: Zero TypeScript errors, strict mode compliant
- [ ] **Test Coverage**: >85% for new auth modules
- [ ] **Documentation**: Developer can configure any auth method in <15 minutes
- [ ] **Security**: No tokens logged in plaintext

---

## 10. Future Enhancements

1. **PAT Management API**: Create/revoke PAT tokens programmatically
2. **Token Caching**: Secure token storage with encryption
3. **OAuth 1.0a Support**: For legacy Server instances (if needed)
4. **Multi-Instance Support**: Switch between multiple Jira instances
5. **SSO Integration**: SAML/OIDC for enterprise deployments

---

## Appendix A: Environment Variable Examples

### Jira Cloud Configuration
```env
JIRA_HOST=https://company.atlassian.net
JIRA_EMAIL=user@company.com
JIRA_API_TOKEN=AbCdEf123456789
```

### Jira Server 9.12+ with PAT
```env
JIRA_HOST=https://jira.company.com
JIRA_PAT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
JIRA_PAT_ID=abc-123-def
JIRA_PAT_EXPIRES=2026-08-04T10:00:00.000Z
```

### Jira Server with Basic Auth (Legacy)
```env
JIRA_HOST=https://jira.company.com
JIRA_USERNAME=admin
JIRA_PASSWORD=secret
```

### Explicit Method Override
```env
JIRA_AUTH_METHOD=pat
JIRA_HOST=https://jira.company.com
JIRA_PAT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

---

## Appendix B: PAT Creation Guide

1. Log in to Jira Server/DC
2. Go to Profile → Personal Access Tokens
3. Click "Create token"
4. Set name and expiration (max 365 days)
5. Copy token immediately (cannot be viewed again)
6. Add to `.env` as `JIRA_PAT`

---

**Document Version**: 1.0  
**Last Updated**: 2026-05-06  
**Status**: Ready for Implementation
