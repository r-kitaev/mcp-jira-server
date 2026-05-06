import type { JiraClient } from '../utils/jira-client.js';
import { createLogger } from '../utils/logger.js';
import type { JiraAuthProvider, AuthMethodType, TokenInfo } from './JiraAuthProvider.js';

const logger = createLogger('PATAuthProvider');

/**
 * Jira Server/Data Center 9.12+ Authentication Provider
 * 
 * Uses Personal Access Token (PAT) with Bearer Authentication.
 * Format: Authorization: Bearer <pat_token>
 * 
 * PAT tokens can expire and should be monitored.
 */
export class PATAuthProvider implements JiraAuthProvider {
  private readonly tokenInfo: TokenInfo;

  constructor(
    private readonly pat: string,
    _host: string,
    tokenId?: string,
    expiresAt?: Date | string
  ) {
    // Parse expiration date if provided as string
    let expirationDate: Date | undefined;
    if (typeof expiresAt === 'string') {
      expirationDate = new Date(expiresAt);
    } else {
      expirationDate = expiresAt;
    }

    // Calculate days until expiration
    let daysUntilExpiration: number | undefined;
    let isExpired = false;
    
    if (expirationDate) {
      const now = new Date();
      const diffMs = expirationDate.getTime() - now.getTime();
      daysUntilExpiration = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      isExpired = daysUntilExpiration < 0;
    }

    this.tokenInfo = {
      tokenId,
      expiresAt: expirationDate,
      isExpired,
      daysUntilExpiration
    };

    logger.debug('PATAuthProvider initialized', { 
      host: _host, 
      tokenId: tokenId ? `${tokenId.substring(0, 3)}***` : undefined,
      expiresAt: expirationDate?.toISOString(),
      daysUntilExpiration,
      isExpired
    });

    // Warn if token is near expiration or expired
    if (isExpired) {
      logger.error('PAT token is EXPIRED', { expiresAt: expirationDate });
    } else if (daysUntilExpiration !== undefined && daysUntilExpiration <= 7) {
      logger.warn('PAT token expires soon', { daysUntilExpiration, expiresAt: expirationDate });
    }
  }

  getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${this.pat}`
    };
  }

  async authenticate(client: JiraClient): Promise<boolean> {
    logger.info('Testing PAT authentication');
    
    try {
      const result = await client.getCurrentUser();
      
      if (result.success && result.data) {
        logger.info('PAT authentication successful', {
          user: result.data.displayName,
          tokenId: this.tokenInfo.tokenId
        });
        return true;
      }
      
      logger.warn('PAT authentication failed', { error: result.error });
      return false;
    } catch (error) {
      logger.error('PAT authentication error', error);
      return false;
    }
  }

  getType(): AuthMethodType {
    return 'pat';
  }

  getTokenInfo(): TokenInfo | null {
    return this.tokenInfo;
  }
}
