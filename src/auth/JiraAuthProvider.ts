import type { JiraClient } from '../utils/jira-client.js';

/**
 * Authentication method type
 */
export type AuthMethodType = 'cloud' | 'pat' | 'basic';

/**
 * Token information for expiration tracking
 */
export interface TokenInfo {
  /** Token identifier (for PAT management) */
  tokenId?: string;
  /** Token expiration date */
  expiresAt?: Date;
  /** Whether the token is currently expired */
  isExpired: boolean;
  /** Days until expiration (negative if expired) */
  daysUntilExpiration?: number;
}

/**
 * Jira Authentication Provider Interface
 * 
 * Strategy pattern for supporting multiple authentication methods:
 * - Cloud: API Token via Basic Auth
 * - Server/DC 9.12+: Personal Access Token via Bearer Auth
 * - Server/DC Legacy: username:password via Basic Auth
 */
export interface JiraAuthProvider {
  /**
   * Get HTTP headers for API requests
   * 
   * @returns Headers object including Authorization header
   */
  getHeaders(): Record<string, string>;

  /**
   * Test authentication credentials
   * 
   * @param client - JiraClient instance for making test request
   * @returns true if authentication successful
   */
  authenticate(client: JiraClient): Promise<boolean>;

  /**
   * Get authentication method type
   * 
   * @returns Auth method identifier
   */
  getType(): AuthMethodType;

  /**
   * Get token information (expiration, etc.)
   * 
   * @returns Token info or null if not applicable
   */
  getTokenInfo(): TokenInfo | null;
}
