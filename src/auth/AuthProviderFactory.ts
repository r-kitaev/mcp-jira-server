import { createLogger } from '../utils/logger.js';
import type { JiraAuthProvider } from './JiraAuthProvider.js';
import { CloudAuthProvider } from './CloudAuthProvider.js';
import { PATAuthProvider } from './PATAuthProvider.js';
import { BasicAuthProvider } from './BasicAuthProvider.js';

const logger = createLogger('AuthProviderFactory');

/**
 * Authentication configuration from environment variables
 */
export interface AuthConfig {
  /** Jira host URL */
  host: string;
  
  /** Explicit auth method (optional, auto-detected if omitted) */
  authMethod?: 'cloud' | 'pat' | 'basic';
  
  /** Cloud authentication */
  email?: string;
  apiToken?: string;
  
  /** PAT authentication */
  pat?: string;
  patId?: string;
  patExpires?: string;
  
  /** Basic authentication */
  username?: string;
  password?: string;
}

/**
 * Authentication Provider Factory
 * 
 * Creates appropriate auth provider based on configuration and auto-detection.
 * 
 * Priority:
 * 1. Explicit JIRA_AUTH_METHOD + corresponding credentials
 * 2. Auto-detect from host (atlassian.net → Cloud)
 * 3. Fallback to available credentials (PAT > Basic)
 */
export class AuthProviderFactory {
  /**
   * Create auth provider from configuration
   * 
   * @param config - Authentication configuration
   * @returns JiraAuthProvider instance
   * @throws Error if no valid credentials found
   */
  static create(config: AuthConfig): JiraAuthProvider {
    logger.debug('Creating auth provider', {
      host: config.host,
      authMethod: config.authMethod || 'auto-detect'
    });

    // 1. Explicit method selection
    if (config.authMethod) {
      logger.info('Using explicit auth method', { method: config.authMethod });
      return this.createFromMethod(config);
    }

    // 2. Auto-detect from host
    return this.autoDetect(config);
  }

  /**
   * Create provider from explicit method
   */
  private static createFromMethod(config: AuthConfig): JiraAuthProvider {
    switch (config.authMethod) {
      case 'cloud':
        return this.createCloudProvider(config);
      case 'pat':
        return this.createPATProvider(config);
      case 'basic':
        return this.createBasicProvider(config);
      default:
        throw new Error(`Unknown auth method: ${config.authMethod}`);
    }
  }

  /**
   * Auto-detect appropriate auth method
   */
  private static autoDetect(config: AuthConfig): JiraAuthProvider {
    // Cloud detection: host contains 'atlassian.net'
    const isCloud = config.host.includes('atlassian.net');
    
    if (isCloud) {
      logger.info('Auto-detected Jira Cloud');
      
      if (!config.email || !config.apiToken) {
        throw new Error(
          'Jira Cloud detected (host contains "atlassian.net") but credentials missing.\n' +
          'Required: JIRA_EMAIL and JIRA_API_TOKEN'
        );
      }
      
      return this.createCloudProvider(config);
    }

    // Server/DC detection
    logger.info('Auto-detected Jira Server/Data Center');
    
    // Try PAT first (recommended for Server/DC 9.12+)
    if (config.pat) {
      logger.info('Using PAT authentication for Server/DC');
      return this.createPATProvider(config);
    }
    
    // Fallback to Basic auth (legacy)
    if (config.username && config.password) {
      logger.warn('Using Basic authentication (legacy). Consider migrating to PAT.');
      return this.createBasicProvider(config);
    }
    
    // No valid credentials
    throw new Error(
      'No valid credentials found for Jira Server/Data Center.\n' +
      'Provide either:\n' +
      '  - JIRA_PAT (Personal Access Token, recommended)\n' +
      '  - JIRA_USERNAME and JIRA_PASSWORD (legacy Basic auth)'
    );
  }

  private static createCloudProvider(config: AuthConfig): CloudAuthProvider {
    if (!config.email || !config.apiToken) {
      throw new Error('Cloud auth requires JIRA_EMAIL and JIRA_API_TOKEN');
    }
    
    return new CloudAuthProvider(config.email, config.apiToken, config.host);
  }

  private static createPATProvider(config: AuthConfig): PATAuthProvider {
    if (!config.pat) {
      throw new Error('PAT auth requires JIRA_PAT');
    }
    
    return new PATAuthProvider(
      config.pat,
      config.host,
      config.patId,
      config.patExpires
    );
  }

  private static createBasicProvider(config: AuthConfig): BasicAuthProvider {
    if (!config.username || !config.password) {
      throw new Error('Basic auth requires JIRA_USERNAME and JIRA_PASSWORD');
    }
    
    return new BasicAuthProvider(config.username, config.password);
  }
}
