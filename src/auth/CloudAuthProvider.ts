import type { JiraClient } from '../utils/jira-client.js';
import { createLogger } from '../utils/logger.js';
import type { JiraAuthProvider, AuthMethodType, TokenInfo } from './JiraAuthProvider.js';

const logger = createLogger('CloudAuthProvider');

/**
 * Jira Cloud Authentication Provider
 * 
 * Uses API Token with Basic Authentication.
 * Format: Authorization: Basic base64(email:api_token)
 */
export class CloudAuthProvider implements JiraAuthProvider {
  private readonly encodedAuth: string;
  private readonly _email: string;
  private readonly _apiToken: string;
  private readonly _host: string;

  constructor(
    email: string,
    apiToken: string,
    host: string
  ) {
    this._email = email;
    this._apiToken = apiToken;
    this._host = host;
    // Pre-compute base64 encoded credentials
    this.encodedAuth = Buffer.from(`${email}:${apiToken}`).toString('base64');
    
    logger.debug('CloudAuthProvider initialized', { 
      host, 
      email: email.replace(/(.{3}).*(@.*)/, '$1***$2') 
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
    logger.info('Testing Cloud authentication');
    
    try {
      const result = await client.getCurrentUser();
      
      if (result.success && result.data) {
        logger.info('Cloud authentication successful', {
          user: result.data.displayName,
          accountId: result.data.accountId
        });
        return true;
      }
      
      logger.warn('Cloud authentication failed', { error: result.error });
      return false;
    } catch (error) {
      logger.error('Cloud authentication error', error);
      return false;
    }
  }

  getType(): AuthMethodType {
    return 'cloud';
  }

  getTokenInfo(): TokenInfo | null {
    // Cloud API tokens don't expire automatically
    return {
      isExpired: false,
      daysUntilExpiration: undefined
    };
  }
}
