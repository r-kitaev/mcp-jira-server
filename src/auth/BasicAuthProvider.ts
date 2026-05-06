import type { JiraClient } from '../utils/jira-client.js';
import { createLogger } from '../utils/logger.js';
import type { JiraAuthProvider, AuthMethodType, TokenInfo } from './JiraAuthProvider.js';

const logger = createLogger('BasicAuthProvider');

/**
 * Jira Server/Data Center Legacy Authentication Provider
 * 
 * Uses username:password with Basic Authentication.
 * Format: Authorization: Basic base64(username:password)
 * 
 * @deprecated Use PATAuthProvider for better security. Basic auth with
 * passwords is less secure and may be disabled in future Jira versions.
 */
export class BasicAuthProvider implements JiraAuthProvider {
  private readonly encodedAuth: string;
  private readonly _username: string;
  private readonly _password: string;

  constructor(
    username: string,
    password: string
  ) {
    this._username = username;
    this._password = password;
    // Pre-compute base64 encoded credentials
    this.encodedAuth = Buffer.from(`${username}:${password}`).toString('base64');
    
    logger.warn('BasicAuthProvider initialized - consider using PAT for better security', {
      username: username.substring(0, 3) + '***'
    });
  }

  getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Basic ${this.encodedAuth}`
    };
  }

  async authenticate(client: JiraClient): Promise<boolean> {
    logger.info('Testing Basic authentication');
    
    try {
      const result = await client.getCurrentUser();
      
      if (result.success && result.data) {
        logger.info('Basic authentication successful', {
          user: result.data.displayName
        });
        return true;
      }
      
      logger.warn('Basic authentication failed', { error: result.error });
      return false;
    } catch (error) {
      logger.error('Basic authentication error', error);
      return false;
    }
  }

  getType(): AuthMethodType {
    return 'basic';
  }

  getTokenInfo(): TokenInfo | null {
    // Basic auth doesn't use tokens
    return null;
  }
}
