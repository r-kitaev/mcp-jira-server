# Установка и настройка mcp-jira-server

## Требования

- **Node.js**: >=18.0.0
- **npm**: последней версии
- **Jira**: доступ к Jira Cloud или Server/Data Center 9.12+

---

## Быстрая установка

### 1. Клонирование и установка зависимостей

```bash
cd /path/to/mcp-jira-server
npm install
npm run build
```

### 2. Настройка аутентификации

Создайте файл `.env` в корне проекта:

```bash
cp .env.example .env
```

#### Для Jira Cloud (Atlassian Cloud)

```env
JIRA_HOST=https://your-company.atlassian.net
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your-api-token
JIRA_AUTH_METHOD=cloud
```

#### Для Jira Server/Data Center 9.12+ (PAT)

```env
JIRA_HOST=https://jira.company.com
JIRA_PAT=your-personal-access-token
JIRA_AUTH_METHOD=pat
```

#### Для Jira Server (Basic Auth, legacy)

```env
JIRA_HOST=https://jira.company.com
JIRA_USERNAME=your-username
JIRA_PASSWORD=your-password
JIRA_AUTH_METHOD=basic
```

### 3. Проверка работы

```bash
node dist/index.js
```

Ожидаемый вывод:
```
🎉 Jira MCP server started successfully
Connected to: https://jira.company.com
Tools: 21, Prompts: 5, Resources: 5
```

---

## Интеграция с OpenCode Desktop

OpenCode Desktop хранит MCP конфигурацию внутри приложения и **не читает** `~/.config/opencode/mcp.json`.

### Вариант 1: Через UI OpenCode (рекомендуется)

1. Открой OpenCode Desktop
2. Settings → MCP Servers
3. Add new server:
   - **Name**: `jira`
   - **Command**: `/absolute/path/to/mcp-jira-server/dist/index.js`
   - **Env vars**:
     - `JIRA_HOST=...`
     - `JIRA_PAT=...` (или `JIRA_API_TOKEN=...`)
     - `JIRA_AUTH_METHOD=pat`

### Вариант 2: Хардкод env в dist/index.js

Если UI не позволяет добавить env vars:

1. Создай обёртку `dist/index.env.js`:
```javascript
process.env.JIRA_HOST = "https://jira.company.com";
process.env.JIRA_PAT = "your-token";
process.env.JIRA_AUTH_METHOD = "pat";
import("./index.original.js");
```

2. Переименуй оригинальный файл:
```bash
mv dist/index.js dist/index.original.js
mv dist/index.env.js dist/index.js
```

### Вариант 3: Скрипт-обёртка

Создай `run-mcp.sh`:

```bash
#!/bin/bash
export JIRA_HOST="https://jira.company.com"
export JIRA_PAT="your-token"
export JIRA_AUTH_METHOD="pat"
exec node "$(dirname "$0")/dist/index.js"
```

Сделай исполняемым:
```bash
chmod +x run-mcp.sh
```

В OpenCode укажи путь к скрипту вместо `node dist/index.js`.

---

## Интеграция с Claude Code

### Через CLI

```bash
export JIRA_HOST="https://jira.company.com"
export JIRA_PAT="your-token"
export JIRA_AUTH_METHOD="pat"

claude --mcp "node /absolute/path/to/mcp-jira-server/dist/index.js"
```

### Через ~/.claude/settings.json

```json
{
  "mcpServers": [
    {
      "name": "jira",
      "command": "node",
      "args": ["/absolute/path/to/mcp-jira-server/dist/index.js"],
      "env": {
        "JIRA_HOST": "https://jira.company.com",
        "JIRA_PAT": "your-token",
        "JIRA_AUTH_METHOD": "pat"
      }
    }
  ]
}
```

---

## Нюансы сборки

### Проблемы и решения

#### 1. Ошибка: "Cannot find package '@modelcontextprotocol/sdk'"

**Причина**: Отсутствует `node_modules` в директории запуска.

**Решение**:
```bash
npm install
npm run build
```

#### 2. Ошибка: "Missing required environment variables: JIRA_HOST"

**Причина**: `.env` файл не найден или переменные не переданы.

**Решение**:
- Убедись что `.env` существует в корне проекта
- Проверь что переменные указаны правильно (без кавычек)
- Для OpenCode Desktop используй хардкод в `dist/index.js` или скрипт-обёртку

#### 3. Ошибка: "PAT auth requires JIRA_PAT"

**Причина**: `JIRA_AUTH_METHOD=pat` но `JIRA_PAT` не указан.

**Решение**:
- Для PAT метода используй `JIRA_PAT` вместо `JIRA_API_TOKEN`
- Проверь `.env` файл

#### 4. OpenCode не видит MCP сервер

**Причина**: OpenCode Desktop кэширует MCP серверы и не перечитывает конфигурацию.

**Решение**:
1. Полностью закрой OpenCode (Cmd+Q)
2. Очисти кэш:
   ```bash
   rm -rf ~/Library/Caches/ai.opencode.desktop
   rm -rf /var/folders/*/T/opencode/mcp-jira-server
   ```
3. Открой OpenCode заново

#### 5. TypeScript ошибка при сборке oh-my-openagent

**Причина**: Конфликт имён `parentSessionID` vs `parentSessionId`.

**Решение**:
```bash
cd ~/projects/oh-my-openagent
sed -i '' 's/tsc --emitDeclarationOnly && //' package.json
npm run build
```

---

## Структура проекта

```
mcp-jira-server/
├── src/                    # Исходный код
│   ├── index.ts            # Точка входа
│   ├── auth/               # Провайдеры аутентификации
│   │   ├── JiraAuthProvider.ts
│   │   ├── CloudAuthProvider.ts
│   │   ├── PATAuthProvider.ts
│   │   ├── BasicAuthProvider.ts
│   │   └── AuthProviderFactory.ts
│   ├── tools/              # MCP tools (21 tool)
│   ├── prompts/            # MCP prompts (5 prompts)
│   ├── resources/          # MCP resources (5 resources)
│   └── utils/              # Утилиты
│       ├── config.ts       # Загрузка конфигурации
│       ├── logger.ts       # Логирование
│       ├── jira-client.ts  # Jira API клиент
│       └── date-parser.ts  # Парсер дат
├── dist/                   # Скомпилированный код (после build)
├── .env                    # Переменные окружения (не коммитить!)
├── .env.example            # Пример конфигурации
├── package.json            # Зависимости и скрипты
└── tsconfig.json           # TypeScript конфигурация
```

---

## Переменные окружения

### Обязательные

| Переменная | Описание | Пример |
|------------|----------|--------|
| `JIRA_HOST` | URL Jira | `https://jira.company.com` |

### Для Cloud (API Token)

| Переменная | Описание | Пример |
|------------|----------|--------|
| `JIRA_EMAIL` | Email аккаунта | `user@company.com` |
| `JIRA_API_TOKEN` | API токен | `abc123...` |
| `JIRA_AUTH_METHOD` | Метод аутентификации | `cloud` |

### Для Server/DC (PAT)

| Переменная | Описание | Пример |
|------------|----------|--------|
| `JIRA_PAT` | Personal Access Token | `eyJhbGci...` |
| `JIRA_AUTH_METHOD` | Метод аутентификации | `pat` |
| `JIRA_PAT_ID` | ID токена (опционально) | `abc-123` |
| `JIRA_PAT_EXPIRES` | Дата истечения (опционально) | `2027-05-06T10:00:00.000Z` |

### Для Server (Basic Auth, legacy)

| Переменная | Описание | Пример |
|------------|----------|--------|
| `JIRA_USERNAME` | Имя пользователя | `admin` |
| `JIRA_PASSWORD` | Пароль | `password` |
| `JIRA_AUTH_METHOD` | Метод аутентификации | `basic` |

### Опциональные

| Переменная | Описание | По умолчанию |
|------------|----------|--------------|
| `JIRA_DEFAULT_PROJECT` | Проект по умолчанию | - |
| `JIRA_FIELD_STORY_POINTS` | Custom field для story points | Авто-определение |
| `JIRA_FIELD_EPIC_LINK` | Custom field для epic link | Авто-определение |
| `AUTO_CREATE_TEST_TICKETS` | Авто-создание тест-тикетов | `false` |
| `AUTO_DETECT_FIELDS` | Авто-определение полей | `true` |

---

## Получение токенов

### Jira Cloud API Token

1. Перейди на https://id.atlassian.com/manage-profile/security/api-tokens
2. Click "Create API token"
3. Дай имя (например, "MCP Server")
4. Скопируй токен и добавь в `.env`

### Jira Server/Data Center PAT

1. В Jira перейди в Profile → Personal Access Tokens
2. Create token
3. Выбери scopes: `read:jira-user`, `write:jira-user`, `read:jira-work`
4. Скопируй токен (показывается один раз!)
5. Добавь в `.env` как `JIRA_PAT`

---

## Безопасность

⚠️ **НИКОГДА НЕ КОММИТЬ `.env` В GIT**

Файл `.env` содержит credentials и должен быть в `.gitignore`.

### Рекомендуемые практики

1. Используй `.env` для локальной разработки
2. Для production используй secrets manager (HashiCorp Vault, AWS Secrets Manager)
3. Регулярно ротируй токены
4. Ограничь права токенов минимально необходимыми scopes
5. Не логируй токены (включая DEBUG mode)

---

## Troubleshooting

### Логирование

Включи debug логи:
```bash
DEBUG=jira-mcp node dist/index.js
```

Или все логи:
```bash
DEBUG=* node dist/index.js
```

### Частые ошибки

| Ошибка | Причина | Решение |
|--------|---------|---------|
| `Connection closed` | Нет переменных окружения | Проверь `.env` или env vars |
| `Authentication failed` | Неверный токен | Пересоздай токен |
| `Project not found` | Нет доступа к проекту | Проверь права пользователя |
| `Custom field not found` | Неправильный field ID | Используй `diagnose-fields` tool |

### Тестирование подключения

```bash
curl -X GET "https://jira.company.com/rest/api/2/myself" \
  -H "Authorization: Bearer YOUR_PAT_TOKEN"
```

Если возвращает JSON с информацией о пользователе — подключение работает.

---

## Обновление

```bash
git pull
npm install
npm run build
```

Перезапусти OpenCode/Claude Code для применения обновлений.
# Updated
