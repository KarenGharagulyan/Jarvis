# JARVIS - Personal AI Assistant

JARVIS is an autonomous personal assistant built in pure JavaScript that helps you manage tasks, automate workflows, and stay organized. It integrates with Todoist for task management and Telegram for messaging, with a built-in scheduler for automated actions.

## Features

- **Todoist Integration**: Full task management including create, read, update, complete, and delete tasks
- **Telegram Bot**: Receive commands and notifications via Telegram
- **Memory System**: Persistent storage for preferences, notes, and conversation history
- **Scheduler**: Automated tasks with cron-based scheduling
- **CLI Interface**: Interactive command-line interface for local use
- **Intelligent Agent**: Natural language processing for understanding commands

## Requirements

- Node.js 18+ (ES modules support)
- npm or yarn
- Todoist account (for task management)
- Telegram account (for bot functionality)

## Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/yourusername/jarvis.git
   cd jarvis
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` and add your API tokens (see Configuration section below).

4. **Run JARVIS**:
   ```bash
   npm start
   ```

## Configuration

### Todoist API Token

1. Go to [Todoist Integrations](https://todoist.com/app/settings/integrations/developer)
2. Scroll down to "API token"
3. Copy your token and add it to `.env`:
   ```
   TODOIST_API_TOKEN=your_token_here
   ```

### Telegram Bot Token

1. Open Telegram and search for [@BotFather](https://t.me/BotFather)
2. Send `/newbot` and follow the instructions
3. Copy the token provided and add it to `.env`:
   ```
   TELEGRAM_BOT_TOKEN=your_bot_token_here
   ```

4. (Optional) Restrict bot access to specific users:
   - Message [@userinfobot](https://t.me/userinfobot) to get your user ID
   - Add to `.env`:
     ```
     TELEGRAM_ALLOWED_USERS=your_user_id
     ```

## Usage

### CLI Mode

After starting JARVIS, you can interact with it via the command line:

```
JARVIS> list my tasks
JARVIS> create task Buy groceries
JARVIS> complete Buy groceries
JARVIS> daily summary
JARVIS> help
JARVIS> exit
```

### Telegram Commands

Once connected, use these commands in Telegram:

| Command | Description |
|---------|-------------|
| `/start` | Start the bot |
| `/help` | Show available commands |
| `/tasks` | List all tasks |
| `/today` | Show tasks due today |
| `/summary` | Get daily summary |
| `/add [task]` | Create a new task |
| `/done [task]` | Complete a task |
| `/remember [key] [value]` | Save to memory |
| `/recall [key]` | Recall from memory |
| `/status` | Check bot status |
| `/ping` | Test responsiveness |

You can also send natural language messages:
- "What are my tasks for today?"
- "Add a task to call mom"
- "Mark buy groceries as done"
- "Give me a summary of my tasks"

### Natural Language Commands

JARVIS understands natural language. Here are some examples:

**Task Management:**
- "list my tasks"
- "show tasks due today"
- "show overdue tasks"
- "create task [name]"
- "complete [task name]"
- "delete task [name]"
- "search tasks [query]"
- "find duplicates"
- "daily summary"

**Memory:**
- "remember [key] is [value]"
- "what is [key]"
- "forget [key]"

**System:**
- "status"
- "help"

## Project Structure

```
jarvis/
├── index.js           # Main entry point
├── src/
│   ├── agent.js       # Core agent with reasoning
│   ├── memory.js      # SQLite-based memory system
│   ├── todoist.js     # Todoist API integration
│   ├── telegram.js    # Telegram bot module
│   └── scheduler.js   # Task scheduler
├── data/
│   └── jarvis.db      # SQLite database (auto-created)
├── tests/             # Test files
├── .env.example       # Environment template
├── .env               # Your configuration (not in git)
├── package.json
└── README.md
```

## Modules

### Agent (`src/agent.js`)

The core intelligence of JARVIS. It:
- Parses natural language input
- Determines user intent
- Routes to appropriate modules
- Executes multi-step actions
- Returns formatted responses

### Memory (`src/memory.js`)

Persistent storage using SQLite:
- Key-value storage for preferences and notes
- Conversation history
- Action logging
- Search functionality

### Todoist (`src/todoist.js`)

Full Todoist REST API v2 integration:
- CRUD operations for tasks
- Project and label management
- Search and filtering
- Duplicate detection
- Daily summaries

### Telegram (`src/telegram.js`)

Telegram Bot API integration:
- Command handling
- Message processing
- Notifications
- Inline keyboards

### Scheduler (`src/scheduler.js`)

Cron-based task scheduling:
- Hourly, daily, weekly schedules
- Custom cron expressions
- Persistent task storage
- Action handlers

## Extending JARVIS

### Adding New Commands

1. **Agent Commands**: Add new intent patterns in `agent.js`:
   ```javascript
   // In parseIntent()
   if (this.matchesPattern(lowerMessage, ['your', 'keywords'])) {
     return { action: 'your_action', target: 'module', params: {}, confidence: 0.9 };
   }
   
   // In executeIntent()
   case 'your_action':
     return await this.handleYourAction();
   ```

2. **Telegram Commands**: Register in `agent.js`:
   ```javascript
   telegram.registerCommand({
     command: 'yourcommand',
     description: 'Your command description',
     handler: async (msg, args) => {
       return 'Your response';
     }
   });
   ```

### Adding Scheduled Tasks

```javascript
import scheduler from './src/scheduler.js';

// Register an action handler
scheduler.registerActionHandler('my_action', async (params) => {
  // Your action code
});

// Schedule the task
scheduler.scheduleDaily('My Task', 9, 0, 'my_action', { param1: 'value' });
```

## Deployment

### Railway

1. Create a new project on [Railway](https://railway.app)
2. Connect your GitHub repository
3. Add environment variables in Railway dashboard
4. Deploy

### Render

1. Create a new Web Service on [Render](https://render.com)
2. Connect your repository
3. Set build command: `npm install`
4. Set start command: `npm start`
5. Add environment variables

### Docker

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
CMD ["npm", "start"]
```

## Troubleshooting

### "Todoist is not connected"
- Check that `TODOIST_API_TOKEN` is set in `.env`
- Verify the token is valid at [Todoist Settings](https://todoist.com/app/settings/integrations/developer)

### "Telegram bot not responding"
- Check that `TELEGRAM_BOT_TOKEN` is set in `.env`
- Verify the token with [@BotFather](https://t.me/BotFather)
- Check if your user ID is in `TELEGRAM_ALLOWED_USERS`

### "Memory system not available"
- Ensure the `data/` directory exists and is writable
- Check for SQLite errors in the console

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT License - see LICENSE file for details.

## Author

Built with care for personal productivity.

---
*Last verified: December 2025*
