# mcp-jira-server: Архитектура и Руководство Разработчика

## 1. Обзор

**Что это**: MCP-сервер для интеграции Claude Code с Jira через Model Context Protocol.

**Основная функция**: Предоставляет Claude Code полный доступ к Jira API через стандартизированный интерфейс MCP, включая управление задачами, спринтами, комментариями, вложениями и пакетные операции.

**Ключевые возможности**:
- 21 MCP tool для операций с Jira (создание, обновление, поиск, переходы, линки)
- 5 prompts для генерации отчётов (standup, sprint planning, bug triage, release notes, epic status)
- 5 ресурсов для чтения данных (projects, issues, search, myself)
- Поддержка локализованных Jira (чешский, английский и др.)
- Авто-определение кастомных полей
- Парсинг относительных дат ("tomorrow", "+7d", "zítra")
- Конвертация Markdown ↔ Atlassian Document Format
- Retry-логика с exponential backoff
- Детальное логирование через DEBUG

---

## 2. Быстрый старт

### Требования
- **Node.js**: >=18.0.0
- **npm**: последней версии
- **Jira**: доступ к Atlassian Cloud (или self-hosted с API v3)
- **Jira API Token**: создать на https://id.atlassian.com/manage-profile/security/api-tokens

### Установка
```bash
# Клонирование репозитория
git clone https://github.com/tom28881/JIRA_MCP.git
cd JIRA_MCP

# Установка зависимостей
npm install

# Сборка проекта
npm run build

# Копирование примера окружения
cp .env.example .env
```

### Настройка
Отредактируйте `.env`:
```env
# Обязательно
JIRA_HOST=https://your-company.atlassian.net
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your-api-token
JIRA_DEFAULT_PROJECT=PROJ

# Опционально: кастомные поля (авто-определение включено по умолчанию)
JIRA_FIELD_STORY_POINTS=customfield_10001
JIRA_FIELD_ACCEPTANCE_CRITERIA=customfield_10002
JIRA_FIELD_EPIC_LINK=customfield_10003

# Опционально: авто-создание тест-тикетов для Stories
AUTO_CREATE_TEST_TICKETS=false
```

### Запуск
```bash
# Development mode (с hot-reload)
npm run dev

# Production mode
npm run start

# Через run.sh (удобно для Claude Code)
./run.sh
```

### Интеграция с Claude Code
**Вариант 1**: Через CLI
```bash
export JIRA_HOST="https://..."
export JIRA_EMAIL="..."
export JIRA_API_TOKEN="..."
claude --mcp "node /abs/path/to/mcp-jira-server/dist/index.js"
```

**Вариант 2**: Через settings.json (`~/.claude/settings.json`)
```json
{
  "mcpServers": [{
    "name": "jira",
    "command": "node",
    "args": ["/abs/path/to/mcp-jira-server/dist/index.js"],
    "env": {
      "JIRA_HOST": "https://...",
      "JIRA_EMAIL": "...",
      "JIRA_API_TOKEN": "..."
    }
  }]
}
```

---

## 3. Структура проекта

```
mcp-jira-server/
├── src/                          # Исходный код
│   ├── index.ts                  # Точка входа, регистрация MCP handlers
│   ├── tools/
│   │   └── issue-tools.ts        # 21 MCP tool (80KB, ~2100 строк)
│   ├── prompts/
│   │   └── jira-prompts.ts       # 5 MCP prompts
│   ├── resources/
│   │   └── jira-resources.ts     # 5 MCP ресурсов
│   ├── types/
│   │   └── jira.ts               # TypeScript интерфейсы для Jira API
│   └── utils/
│       ├── jira-client.ts        # HTTP-клиент для Jira API (478 строк)
│       ├── config.ts             # Загрузка и валидация конфига (Zod)
│       ├── logger.ts             # Логгер с поддержкой DEBUG
│       ├── retry.ts              # Retry с exponential backoff
│       ├── adf-converter.ts      # Конвертер Markdown ↔ ADF
│       ├── date-parser.ts        # Парсер дат (относительные, EU/US форматы)
│       ├── field-detector.ts     # Авто-определение кастомных полей
│       └── formatter.ts          # Форматирование вывода
├── docs/                         # Документация
├── examples/                     # Примеры использования
├── .env.example                  # Шаблон переменных окружения
├── package.json                  # Зависимости, скрипты
├── tsconfig.json                 # Конфигурация TypeScript
└── run.sh                        # Helper-скрипт для запуска
```

### Назначение ключевых файлов

| Файл | Строк | Описание |
|------|-------|----------|
| `src/index.ts` | 221 | Точка входа, создание MCP Server, регистрация handlers |
| `src/tools/issue-tools.ts` | 2131 | Все MCP tools (create, update, search, transition, link, comments, attachments, sprints) |
| `src/utils/jira-client.ts` | 478 | Обёртка над fetch для Jira API, retry, обработка ошибок |
| `src/utils/config.ts` | 106 | Валидация env через Zod, загрузка конфига |
| `src/prompts/jira-prompts.ts` | 193 | MCP prompts для генерации отчётов |
| `src/resources/jira-resources.ts` | 155 | MCP ресурсы для чтения данных |

---

## 4. Архитектура

### 4.1. Точка входа и поток данных

**Файл**: `src/index.ts`

```
┌─────────────────────────────────────────────────────────┐
│                     main()                              │
│  1. loadConfig() → валидация env переменных             │
│  2. new JiraClient() → инициализация HTTP-клиента       │
│  3. testConnection() → проверка доступа к Jira          │
│  4. createIssueTools() → регистрация 21 tools           │
│  5. createJiraPrompts() → регистрация 5 prompts         │
│  6. createJiraResources() → регистрация 5 resources     │
│  7. server.connect(transport) → запуск STDIO-сервера    │
└─────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│              MCP Server (SDK v1.7.0)                    │
│  - tools/list, tools/call                               │
│  - prompts/list, prompts/get                            │
│  - resources/list, resources/read                       │
└─────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│              JiraClient (HTTP Layer)                    │
│  - Basic Auth (email:token)                             │
│  - Retry (3 попытки, exponential backoff)               │
│  - Обработка ошибок, пустых ответов                     │
└─────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────┐
│              Jira REST API v3                           │
│  - https://host.atlassian.net/rest/api/3                │
│  - Agile API: /rest/agile/1.0                           │
└─────────────────────────────────────────────────────────┘
```

### 4.2. Компоненты

#### MCP Server
Создаётся через `@modelcontextprotocol/sdk/server`:
- **Transport**: `StdioServerTransport` (stdin/stdout)
- **Capabilities**: `tools`, `prompts`, `resources`
- **Версия SDK**: ^1.7.0

#### Issue Tools (21 tool)
Расположены в `src/tools/issue-tools.ts`, экспортируются через `createIssueTools()`:

| Tool | Описание |
|------|----------|
| `create-issue` | Создание задачи с поддержкой кастомных полей, дат, epic link |
| `update-issue` | Обновление задачи (summary, assignee, story points, dates) |
| `get-issue` | Получение детали задачи |
| `search-issues` | Поиск через JQL или упрощённые фильтры |
| `transition-issue` | Перевод задачи в другой статус |
| `link-issues` | Связывание задач (blocks, relates to, etc.) |
| `get-link-types` | Список доступных типов связей |
| `get-fields` | Доступные поля для проекта/типа задачи |
| `diagnose-fields` | Диагностика кастомных полей, поиск ID |
| `create-epic-with-subtasks` | Эпик + подзадачи одной операцией |
| `create-task-for-epic` | Создание задачи для эпика (оптимизировано для локализованных Jira) |
| `get-comments` | Комментарии задачи |
| `get-history` | История изменений задачи |
| `add-comment` | Добавление комментария (ADF) |
| `batch-comment` | Пакетное добавление комментария |
| `get-attachments` | Список вложений |
| `upload-attachment` | Загрузка файла (base64) |
| `get-boards` | Список agile-досок |
| `get-sprints` | Спринты доски |
| `create-sprint` | Создание спринта |
| `move-issue-to-sprint` | Перемещение задачи в спринт |

#### Prompts (5 prompts)
Расположены в `src/prompts/jira-prompts.ts`:

| Prompt | Назначение |
|--------|------------|
| `standup-report` | Генерация отчёта standup по активности пользователя |
| `sprint-planning` | Помощь в планировании спринта |
| `bug-triage` | Группировка и приоритизация багов |
| `release-notes` | Генерация release notes по завершённым задачам |
| `epic-status` | Детальный отчёт по эпику (прогресс, метрики, риски) |

#### Resources (5 ресурсов)
Расположены в `src/resources/jira-resources.ts`:

| URI | Описание |
|-----|----------|
| `jira://projects` | Список всех проектов |
| `jira://project/{key}` | Детали проекта |
| `jira://issue/{key}` | Детали задачи |
| `jira://myself` | Информация о текущем пользователе |
| `jira://search?jql={query}` | Результаты JQL-поиска |

#### JiraClient
**Файл**: `src/utils/jira-client.ts`

Класс для работы с Jira API:
- **Аутентификация**: Basic Auth (email:token → base64)
- **Base URL**: `{JIRA_HOST}/rest/api/3`
- **Методы**: 25+ методов для всех операций CRUD
- **Retry**: автоматические повторные попытки (3x, exponential backoff)
- **Обработка ошибок**: парсинг JSON-ошибок, text response, empty response

```typescript
// Пример использования
const client = new JiraClient(host, email, token);
const result = await client.createIssue({
  fields: {
    project: { key: 'PROJ' },
    issuetype: { name: 'Story' },
    summary: 'Task summary'
  }
});

if (result.success) {
  console.log(result.data.key); // PROJ-123
} else {
  console.error(result.error);
}
```

### 4.3. Зависимости между модулями

```
index.ts
  ├── config.ts (loadConfig)
  ├── logger.ts (createLogger)
  ├── jira-client.ts (JiraClient)
  │     ├── retry.ts (retry)
  │     └── logger.ts
  ├── issue-tools.ts (createIssueTools)
  │     ├── jira-client.ts
  │     ├── config.ts
  │     ├── formatter.ts
  │     ├── adf-converter.ts
  │     ├── date-parser.ts
  │     └── logger.ts
  ├── prompts.ts (createJiraPrompts)
  └── resources.ts (createJiraResources)
        └── jira-client.ts
```

---

## 5. Технологии

### Стек

| Технология | Версия | Назначение |
|------------|--------|------------|
| **TypeScript** | ^5.4.5 | Основной язык |
| **Node.js** | >=18.0.0 | Runtime |
| **@modelcontextprotocol/sdk** | ^1.7.0 | MCP Server SDK |
| **zod** | ^3.24.2 | Валидация схем (config, tool args) |
| **zod-to-json-schema** | ^3.24.2 | Конвертация Zod → JSON Schema для MCP |
| **node-fetch** | ^3.3.2 | HTTP-клиент для Jira API |
| **dotenv** | ^16.4.7 | Загрузка .env файлов |

### Инструменты разработки

| Инструмент | Версия | Команда |
|------------|--------|---------|
| **TypeScript Compiler** | ^5.4.5 | `npm run build`, `npm run typecheck` |
| **ESLint** | ^8.57.0 | `npm run lint` |
| **Jest** | ^29.7.0 | `npm run test` |
| **tsx** | ^4.15.0 | `npm run dev` (hot-reload) |

### Конфигурация TypeScript (`tsconfig.json`)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "node",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

---

## 6. Паттерны проектирования

### 6.1. Factory Pattern

**Использование**: создание tools, prompts, resources

```typescript
// src/tools/issue-tools.ts
export function createIssueTools(
  client: JiraClient,
  config: Config
): Record<string, ToolDefinition> {
  return {
    'create-issue': {
      description: '...',
      inputSchema: zodToJsonSchema(CreateIssueSchema),
      handler: async (args) => { /* ... */ }
    },
    // ...
  };
}
```

**Преимущества**:
- Инкапсуляция зависимостей (client, config)
- Единая точка создания
- Тестируемость (можно передать mock client)

### 6.2. Strategy Pattern

**Использование**: обработка разных форматов дат, локализованных имён типов задач

```typescript
// src/utils/date-parser.ts
export function parseDate(input: string): string {
  // Относительные даты
  if (trimmed === 'today' || trimmed === 'dnes') { ... }
  
  // EU формат
  const euroMatch = input.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (euroMatch) { ... }
  
  // US формат
  const usMatch = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usMatch) { ... }
}
```

### 6.3. Retry Pattern

**Использование**: `src/utils/retry.ts`

```typescript
export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const { maxAttempts = 3, delayMs = 1000, backoffMultiplier = 2 } = options;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      // Не retry'им 4xx ошибки
      if (error instanceof Error && error.message.includes('HTTP 4')) {
        throw error;
      }
      
      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, delay));
        delay = Math.min(delay * backoffMultiplier, maxDelayMs);
      }
    }
  }
}
```

**Параметры**:
- maxAttempts: 3
- delayMs: 1000ms
- backoffMultiplier: 2
- maxDelayMs: 10000ms

### 6.4. Adapter Pattern

**Использование**: конвертация между Markdown и Atlassian Document Format

```typescript
// src/utils/adf-converter.ts
export function textToADF(text: string): any {
  // Конвертация markdown → ADF
  return {
    type: 'doc',
    version: 1,
    content: [...]
  };
}

export function adfToText(adf: any): string {
  // Конвертация ADF → plain text
}
```

### 6.5. Repository Pattern (частично)

**Использование**: `JiraClient` инкапсулирует доступ к Jira API

```typescript
// src/utils/jira-client.ts
export class JiraClient {
  private baseUrl: string;
  private headers: Record<string, string>;
  
  async createIssue(payload: CreateIssuePayload): Promise<JiraApiResponse<JiraIssue>> {
    return this.request<JiraIssue>('POST', '/issue', payload);
  }
  
  async searchIssues(jql: string, maxResults: number = 50): Promise<JiraApiResponse<JiraSearchResult>> {
    return this.request<JiraSearchResult>('GET', `/search?jql=${encodeURIComponent(jql)}`);
  }
}
```

---

## 7. Обработка ошибок

### 7.1. Уровни обработки

**Уровень 1**: JiraClient.request()
```typescript
if (!res.ok) {
  let errorMessage = `HTTP ${res.status}: ${res.statusText}`;
  
  // Парсинг JSON-ошибки
  if (contentType?.includes('application/json')) {
    const errorDetails = await res.json();
    if (errorDetails.errorMessages) {
      errorMessage = errorDetails.errorMessages.join(', ');
    }
  }
  
  const error = new Error(errorMessage);
  (error as any).status = res.status;
  throw error;
}
```

**Уровень 2**: Tool handlers
```typescript
try {
  const result = await client.createIssue(payload);
  
  if (!result.success || !result.data) {
    return {
      content: [{
        type: 'text',
        text: `❌ Failed to create issue: ${result.error}`
      }]
    };
  }
  
  return { content: [...] };
} catch (error) {
  if (error instanceof z.ZodError) {
    // Валидация аргументов
    return { content: [{ text: `❌ Invalid parameters: ...` }] };
  }
  
  return { content: [{ text: `❌ Error: ${error.message}` }] };
}
```

**Уровень 3**: MCP Server
```typescript
// src/index.ts
server.setRequestHandler(ToolsCallRequestSchema, async (request) => {
  try {
    const result = await tool.handler(args);
    return result;
  } catch (error) {
    return {
      content: [{
        type: 'text',
        text: `❌ Error executing ${name}: ${error.message}`
      }]
    };
  }
});
```

### 7.2. Типы ошибок

| Тип | Обработка |
|-----|-----------|
| **4xx Client Error** | Не retry'им, сразу пробрасываем |
| **5xx Server Error** | Retry (3 попытки) |
| **Network Error** | Retry (3 попытки) |
| **Validation Error (Zod)** | Возвращаем пользователю список ошибок |
| **Empty Response** | Возвращаем `{ success: true, data: {} }` |

---

## 8. Логирование

### 8.1. Конфигурация

**Файл**: `src/utils/logger.ts`

```typescript
class Logger {
  constructor(context: string) {
    this.enabled = process.env.DEBUG === '*' || 
                   process.env.DEBUG?.includes('jira-mcp') ?? false;
  }
}
```

### 8.2. Уровни логирования

| Уровень | Когда используется |
|---------|-------------------|
| `debug` | Детали запросов, payload, response |
| `info` | Старт сервера, успешные операции |
| `warn` | Проблемы, которые не блокируют работу |
| `error` | Ошибки, stack traces |

### 8.3. Включение логирования

```bash
# Все логи
DEBUG=* claude --mcp "./run.sh"

# Только логи jira-mcp
DEBUG=jira-mcp claude --mcp "./run.sh"
```

### 8.4. Пример вывода

```
[2024-12-01T10:30:00.000Z] [INFO] [Main] Starting MCP Jira Server...
[2024-12-01T10:30:00.100Z] [INFO] [Config] Loading configuration...
[2024-12-01T10:30:00.200Z] [INFO] [JiraClient] JiraClient initialized { host: "...", email: "a***@example.com" }
[2024-12-01T10:30:00.300Z] [INFO] [Main] Testing Jira connection...
[2024-12-01T10:30:01.000Z] [INFO] [JiraClient] Connection test successful { user: "John Doe" }
[2024-12-01T10:30:01.100Z] [INFO] [Main] Jira connection successful
```

---

## 9. Тестирование

### 9.1. Типы тестов

**Ручное тестирование** (основной метод):
```bash
# Сборка
npm run build

# Запуск тестового скрипта
node test-server.js

# Тестирование через Claude Code
claude --mcp "node dist/index.js"
```

### 9.2. Сценарии тестирования

1. **Connection Test**
   - Проверка аутентификации
   - Проверка доступа к проектам

2. **Issue Operations**
   - Создание задачи с разными типами полей
   - Обновление задачи
   - Поиск задач через JQL
   - Перевод задачи в другой статус

3. **Date Parsing**
   - Относительные даты: "today", "tomorrow", "+7d"
   - EU формат: "31.12.2024"
   - US формат: "12/31/2024"

4. **Localization**
   - Создание задачи с чешским типом: "Úkol"
   - Поиск с локализованными статусами

5. **Error Handling**
   - Неверные credentials
   - Несуществующий проект
   - Недоступное поле

---

## 10. Стиль кода

### 10.1. Именование

| Сущность | Стиль | Пример |
|----------|-------|--------|
| Файлы | kebab-case | `issue-tools.ts`, `date-parser.ts` |
| Классы | PascalCase | `JiraClient`, `Logger` |
| Функции | camelCase | `createIssueTools`, `parseDate` |
| Константы | camelCase | `customFields`, `issueTypeMap` |
| Интерфейсы | PascalCase | `JiraIssue`, `CreateIssuePayload` |
| Переменные | camelCase | `issueKey`, `maxResults` |

### 10.2. Структура файлов

```typescript
// 1. Imports
import { z } from 'zod';
import { JiraClient } from '../utils/jira-client.js';

// 2. Схемы валидации
const CreateIssueSchema = z.object({ ... });

// 3. Helper-функции
function normalizeIssueType(localizedType: string): string { ... }

// 4. Factory-функция
export function createIssueTools(client: JiraClient, config: Config) {
  return {
    'tool-name': {
      description: '...',
      inputSchema: zodToJsonSchema(Schema) as any,
      handler: async (args) => { ... }
    }
  };
}
```

### 10.3. Обработка опциональных значений

```typescript
// ✅ Правильно: nullish coalescing
const projectKey = params.project || config.defaultProject;

// ✅ Правильно: optional chaining
const summary = result.data?.fields?.summary || params.summary;

// ❌ Неправильно: as any (избегать)
const value = something as any;
```

### 10.4. JSDoc

```typescript
/**
 * Convert plain text or markdown to Atlassian Document Format (ADF)
 * @param text - Input text in markdown or plain text format
 * @returns ADF document object compatible with Jira API
 */
export function textToADF(text: string): any { ... }
```

---

## 11. Расширение функциональности

### 11.1. Добавление нового tool

**Шаг 1**: Создать схему валидации
```typescript
// src/tools/issue-tools.ts
const MyNewToolSchema = z.object({
  issueKey: z.string().describe('Issue key (e.g., "PROJ-123")'),
  param2: z.number().optional()
});
```

**Шаг 2**: Добавить handler
```typescript
'my-new-tool': {
  description: 'Description of what this tool does',
  inputSchema: zodToJsonSchema(MyNewToolSchema) as any,
  handler: async (args: unknown) => {
    const params = MyNewToolSchema.parse(args);
    
    // Implementation
    const result = await client.someMethod(params.issueKey);
    
    return {
      content: [{
        type: 'text',
        text: `✅ Operation completed: ${result.data}`
      }]
    };
  }
}
```

**Шаг 3**: Обновить документацию в README.md

### 11.2. Добавление нового prompt

**Файл**: `src/prompts/jira-prompts.ts`

```typescript
const MyPromptSchema = z.object({
  project: z.string().describe('Project key')
});

export function createJiraPrompts() {
  return {
    // ... existing prompts
    'my-new-prompt': {
      description: 'Generate something useful',
      inputSchema: zodToJsonSchema(MyPromptSchema) as any,
      handler: async (args) => {
        const params = MyPromptSchema.parse(args);
        
        return {
          messages: [{
            role: 'user',
            content: {
              type: 'text',
              text: `Help me with ${params.project}...`
            }
          }]
        };
      }
    }
  };
}
```

### 11.3. Добавление нового ресурса

**Файл**: `src/resources/jira-resources.ts`

```typescript
export function createJiraResources(client: JiraClient, config: Config) {
  return {
    // ... existing resources
    'jira://new-resource': {
      description: 'Description',
      handler: async (params) => {
        const result = await client.someMethod();
        
        return {
          contents: [{
            uri: 'jira://new-resource',
            mimeType: 'application/json',
            text: JSON.stringify(result.data, null, 2)
          }]
        };
      }
    }
  };
}
```

---

## 12. Переменные окружения

### 12.1. Обязательные

| Переменная | Пример | Описание |
|------------|--------|----------|
| `JIRA_HOST` | `https://company.atlassian.net` | URL Jira instance (должен содержать `atlassian.net`) |
| `JIRA_EMAIL` | `user@company.com` | Email аккаунта Atlassian |
| `JIRA_API_TOKEN` | `AbCdEf123456` | API token (создать на id.atlassian.com) |

### 12.2. Опциональные

| Переменная | Пример | По умолчанию | Описание |
|------------|--------|--------------|----------|
| `JIRA_DEFAULT_PROJECT` | `PROJ` | `undefined` | Проект по умолчанию |
| `JIRA_FIELD_STORY_POINTS` | `customfield_10001` | Auto-detect | ID поля Story Points |
| `JIRA_FIELD_ACCEPTANCE_CRITERIA` | `customfield_10002` | Auto-detect | ID поля Acceptance Criteria |
| `JIRA_FIELD_EPIC_LINK` | `customfield_10003` | Auto-detect | ID поля Epic Link |
| `JIRA_FIELD_START_DATE` | `customfield_10015` | Auto-detect | ID поля Start Date |
| `AUTO_CREATE_TEST_TICKETS` | `true` | `false` | Авто-создание тест-тикетов для Stories |
| `DEFAULT_ASSIGNEE` | `user@company.com` | `undefined` | Назначать по умолчанию |
| `AUTO_DETECT_FIELDS` | `false` | `true` | Включить авто-определение полей |

### 12.3. Диагностика полей

Для поиска правильных ID кастомных полей используйте tool `diagnose-fields`:

```
diagnose-fields project:"PROJ" issueType:"Story"
```

Вывод покажет все доступные поля и их ID для указанного проекта и типа задачи.

---

## 13. Производительность

### 13.1. Оптимизации

- **Retry с backoff**: предотвращает перегрузку Jira API при временных ошибках
- **Ленивая загрузка**: tools/prompts/resources создаются только при старте
- **Кэширование**: JiraClient не кэширует, но можно добавить для `getProjects()`, `getLinkTypes()`

### 13.2. Ограничения Jira API

| Операция | Лимит |
|----------|-------|
| Запросов в секунду | Зависит от тарифа Atlassian |
| Max результатов поиска | 50 (настраивается в `search-issues`) |
| Max размер вложения | Зависит от конфигурации Jira |

### 13.3. Рекомендации

- Использовать `maxResults` в `search-issues` для ограничения выдачи
- Избегать частых запросов `getIssue` в цикле — использовать `search-issues` с нужными полями
- Для пакетных операций использовать `batch-comment` вместо цикла `add-comment`

---

## 14. Безопасность

### 14.1. Хранение credentials

**✅ Правильно**:
```bash
# .env файл (добавлен в .gitignore)
JIRA_API_TOKEN=secret_token
```

**❌ Неправильно**:
```typescript
// Хардкод в коде
const token = "secret_token";
```

### 14.2. Логирование

Чувствительные данные маскируются:
```typescript
// src/utils/config.ts
logger.debug('Raw configuration', {
  jiraApiToken: rawConfig.jiraApiToken ? '***' : undefined
});

// src/utils/jira-client.ts
logger.info('JiraClient initialized', { 
  host, 
  email: email.replace(/(.{3}).*(@.*)/, '$1***$2') 
});
```

### 14.3. Валидация входных данных

Все входные данные валидируются через Zod:
```typescript
const params = CreateIssueSchema.parse(args);
// При ошибке выбрасывается ZodError с детальным описанием
```

---

## 15. Changelog и версии

**Текущая версия**: 1.1.0

**Ключевые изменения**:
- v1.1.0: Добавлены batch operations, улучшена поддержка локализованных Jira
- v1.0.0: Initial release с базовыми CRUD операциями

Полная история изменений: `CHANGELOG.md`

---

## 16. Поддержка и контрибьюция

### 16.1. Репозиторий
- **GitHub**: https://github.com/tom28881/JIRA_MCP
- **Issues**: https://github.com/tom28881/JIRA_MCP/issues
- **License**: MIT

### 16.2. Как задать вопрос
1. Проверить существующие issues
2. Создать новый issue с тегом `question`
3. Использовать GitHub Discussions (если включено)

### 16.3. Как внести вклад
См. `CONTRIBUTING.md`:
1. Fork репозитория
2. Создать feature branch
3. Внести изменения
4. Запустить `npm run build`, `npm run lint`, `npm run typecheck`
5. Открыть Pull Request

---

## 17. FAQ

### Q: Как получить API token?
**A**: Перейти на https://id.atlassian.com/manage-profile/security/api-tokens → Create API token → скопировать и добавить в `.env`.

### Q: Почему не работает Epic Link?
**A**: ID поля Epic Link различается между Jira instances. Запустить `diagnose-fields project:"PROJ" issueType:"Story"` для поиска правильного ID.

### Q: Как работать с локализованной Jira (чешский, немецкий)?
**A**: Сервер автоматически поддерживает локализованные имена типов задач. Использовать точные названия из вашей Jira (например, "Úkol" вместо "Task").

### Q: Как включить debug логи?
**A**: Установить переменную окружения `DEBUG=*` или `DEBUG=jira-mcp` перед запуском.

### Q: Можно ли использовать с self-hosted Jira?
**A**: Да, если Jira поддерживает REST API v3. Указать `JIRA_HOST` без `.atlassian.net`.

---

## Приложения

### A. Список всех MCP tools

| Tool | Категория | Параметры |
|------|-----------|-----------|
| `create-issue` | Issue Management | project, summary, description, issueType, assignee, priority, labels, storyPoints, epicLink, dueDate, ... |
| `update-issue` | Issue Management | issueKey, summary, description, assignee, storyPoints, dueDate, ... |
| `get-issue` | Issue Management | issueKey, expand |
| `search-issues` | Issue Management | jql, project, issueType, assignee, status, labels, dueBefore, maxResults |
| `transition-issue` | Issue Management | issueKey, transitionName |
| `link-issues` | Issue Management | inwardIssue, outwardIssue, linkType |
| `get-link-types` | Issue Management | - |
| `get-fields` | Issue Management | project, issueType |
| `diagnose-fields` | Issue Management | project, issueType |
| `create-epic-with-subtasks` | Issue Management | project, epicSummary, epicDescription, subtasks[] |
| `create-task-for-epic` | Issue Management | project, epicKey, summary, description, issueType |
| `get-comments` | Comments | issueKey, maxResults, orderBy |
| `get-history` | History | issueKey, maxResults |
| `add-comment` | Comments | issueKey, comment |
| `batch-comment` | Comments | issueKeys[], comment, continueOnError |
| `get-attachments` | Attachments | issueKey |
| `upload-attachment` | Attachments | issueKey, fileName, content, mimeType |
| `get-boards` | Sprint | projectKey |
| `get-sprints` | Sprint | boardId |
| `create-sprint` | Sprint | boardId, name, startDate, endDate |
| `move-issue-to-sprint` | Sprint | issueKey, sprintId |

### B. Примеры использования

**Создание задачи**:
```
create-issue project="PROJ" summary="Fix login bug" issueType="Bug" priority="High" description="Users cannot login with SSO"
```

**Поиск задач**:
```
search-issues project="PROJ" status="Open" assignee="currentUser" maxResults=10
```

**Перевод задачи**:
```
transition-issue issueKey="PROJ-123" transitionName="In Progress"
```

**Генерация standup отчёта**:
```
standup-report assignee="john@company.com" days=1
```

### C. Полезные ссылки

- **MCP Documentation**: https://modelcontextprotocol.io/
- **Jira API Docs**: https://developer.atlassian.com/cloud/jira/platform/rest/v3/
- **Atlassian Document Format**: https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/
