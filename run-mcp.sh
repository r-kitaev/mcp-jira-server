#!/bin/bash
# Environment variables should be set externally or in .env file
# See .env.example for required variables
exec node "$(dirname "$0")/dist/index.js"
