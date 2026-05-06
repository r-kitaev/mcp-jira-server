#!/bin/bash
# MCP Jira Server Runner - Environment variables must be set globally
# Configuration is loaded from environment variables (e.g., ~/.zshrc)
# Required: JIRA_HOST, JIRA_PAT (or JIRA_API_TOKEN), JIRA_EMAIL
exec node "$(dirname "$0")/dist/index.js"
