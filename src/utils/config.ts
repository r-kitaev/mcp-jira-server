import { z } from 'zod';
import dotenv from 'dotenv';
import { createLogger } from './logger.js';

const logger = createLogger('Config');

dotenv.config();
logger.debug('Environment variables loaded');

const ConfigSchema = z.object({
  jiraHost: z.string().url(),
  jiraAuthMethod: z.enum(['cloud', 'pat', 'basic']).optional(),
  
  jiraEmail: z.string().email().optional(),
  jiraApiToken: z.string().optional(),
  
  jiraPat: z.string().optional(),
  jiraPatId: z.string().optional(),
  jiraPatExpires: z.string().optional(),
  
  jiraUsername: z.string().optional(),
  jiraPassword: z.string().optional(),
  
  defaultProject: z.string().optional(),
  fieldStoryPoints: z.string().optional(),
  fieldAcceptanceCriteria: z.string().optional(),
  fieldEpicLink: z.string().optional(),
  fieldStartDate: z.string().optional(),
  autoCreateTestTickets: z.boolean().optional().default(false),
  defaultAssignee: z.string().optional(),
  autoDetectFields: z.boolean().optional().default(true)
});

export type Config = z.infer<typeof ConfigSchema>;

export function loadConfig(): Config {
  logger.info('Loading configuration...');
  
  const rawConfig = {
    jiraHost: process.env.JIRA_HOST,
    jiraAuthMethod: process.env.JIRA_AUTH_METHOD as 'cloud' | 'pat' | 'basic' | undefined,
    
    jiraEmail: process.env.JIRA_EMAIL,
    jiraApiToken: process.env.JIRA_API_TOKEN,
    
    jiraPat: process.env.JIRA_PAT,
    jiraPatId: process.env.JIRA_PAT_ID,
    jiraPatExpires: process.env.JIRA_PAT_EXPIRES,
    
    jiraUsername: process.env.JIRA_USERNAME,
    jiraPassword: process.env.JIRA_PASSWORD,
    
    defaultProject: process.env.JIRA_DEFAULT_PROJECT,
    fieldStoryPoints: process.env.JIRA_FIELD_STORY_POINTS,
    fieldAcceptanceCriteria: process.env.JIRA_FIELD_ACCEPTANCE_CRITERIA,
    fieldEpicLink: process.env.JIRA_FIELD_EPIC_LINK,
    fieldStartDate: process.env.JIRA_FIELD_START_DATE,
    autoCreateTestTickets: process.env.AUTO_CREATE_TEST_TICKETS === 'true',
    defaultAssignee: process.env.DEFAULT_ASSIGNEE,
    autoDetectFields: process.env.AUTO_DETECT_FIELDS !== 'false'
  };

  logger.debug('Raw configuration', {
    jiraHost: rawConfig.jiraHost,
    jiraAuthMethod: rawConfig.jiraAuthMethod || 'auto-detect',
    jiraEmail: rawConfig.jiraEmail ? rawConfig.jiraEmail.replace(/(.{3}).*(@.*)/, '$1***$2') : undefined,
    jiraApiToken: rawConfig.jiraApiToken ? '***' : undefined,
    jiraPat: rawConfig.jiraPat ? '***' : undefined,
    jiraPatId: rawConfig.jiraPatId ? `${rawConfig.jiraPatId.substring(0, 3)}***` : undefined,
    jiraUsername: rawConfig.jiraUsername ? `${rawConfig.jiraUsername.substring(0, 3)}***` : undefined,
    defaultProject: rawConfig.defaultProject,
    customFields: {
      storyPoints: rawConfig.fieldStoryPoints,
      acceptanceCriteria: rawConfig.fieldAcceptanceCriteria,
      epicLink: rawConfig.fieldEpicLink
    }
  });

  try {
    const config = ConfigSchema.parse(rawConfig);
    
    if (!config.jiraHost) {
      throw new Error('Missing required environment variable: JIRA_HOST');
    }
    
    logger.info('Configuration loaded successfully', {
      host: config.jiraHost,
      authMethod: config.jiraAuthMethod || 'auto-detect'
    });
    
    return config;
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missingFields = error.errors
        .filter(e => e.code === 'invalid_type' && e.received === 'undefined')
        .map(e => {
          const field = e.path.join('.');
          switch (field) {
            case 'jiraHost': return 'JIRA_HOST';
            default: return field;
          }
        });
      
      const invalidFields = error.errors
        .filter(e => e.code !== 'invalid_type' || e.received !== 'undefined')
        .map(e => `${e.path.join('.')}: ${e.message}`);
      
      if (missingFields.length > 0) {
        logger.error('Missing required environment variables', { missingFields });
        throw new Error(
          `Missing required environment variables: ${missingFields.join(', ')}\n` +
          'Please check your .env file or environment configuration.\n' +
          'See .env.example for required variables.'
        );
      }
      
      if (invalidFields.length > 0) {
        logger.error('Invalid configuration values', { invalidFields });
        throw new Error(`Configuration validation failed:\n${invalidFields.join('\n')}`);
      }
      
      throw new Error(`Configuration validation failed: ${error.message}`);
    }
    throw error;
  }
}

export function getCustomFieldMapping(config: Config): Record<string, string | undefined> {
  return {
    storyPoints: config.fieldStoryPoints,
    acceptanceCriteria: config.fieldAcceptanceCriteria,
    epicLink: config.fieldEpicLink
  };
}
