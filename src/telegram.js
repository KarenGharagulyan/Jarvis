/**
 * JARVIS Telegram Module
 * Handles Telegram bot interactions for receiving commands and sending notifications
 * Uses the Telegram Bot API via node-telegram-bot-api
 */

import TelegramBot from 'node-telegram-bot-api';

class Telegram {
  constructor(botToken = null, allowedUsers = []) {
    this.botToken = botToken || process.env.TELEGRAM_BOT_TOKEN || null;
    this.allowedUsers = allowedUsers.length > 0 
      ? allowedUsers 
      : (process.env.TELEGRAM_ALLOWED_USERS 
          ? process.env.TELEGRAM_ALLOWED_USERS.split(',').map(Number) 
          : []);
    this.bot = null;
    this.commands = new Map();
    this.messageHandler = null;
    this.initialized = false;
  }

  /**
   * Initialize the Telegram bot
   * Sets up polling and registers default commands
   */
  async initialize() {
    if (!this.botToken) {
      console.warn('[Telegram] No bot token provided. Module disabled.');
      return false;
    }

    try {
      // Create bot instance with polling
      this.bot = new TelegramBot(this.botToken, { polling: true });

      // Set up message handler
      this.bot.on('message', async (msg) => {
        await this.handleMessage(msg);
      });

      // Handle polling errors
      this.bot.on('polling_error', (error) => {
        console.error('[Telegram] Polling error:', error.message);
      });

      // Register default commands
      this.registerDefaultCommands();

      // Get bot info
      const me = await this.bot.getMe();
      this.initialized = true;
      console.log(`[Telegram] Bot initialized: @${me.username}`);
      return true;
    } catch (error) {
      console.error('[Telegram] Failed to initialize:', error.message);
      this.bot = null;
      return false;
    }
  }

  /**
   * Handle incoming messages
   * @param {object} msg - Telegram message object
   */
  async handleMessage(msg) {
    if (!msg.text || !msg.from) return;

    const chatId = msg.chat.id;
    const userId = msg.from.id;

    // Check if user is authorized
    if (this.allowedUsers.length > 0 && !this.allowedUsers.includes(userId)) {
      console.warn(`[Telegram] Unauthorized user attempted access: ${userId}`);
      await this.sendMessage(chatId, 'Sorry, you are not authorized to use this bot.');
      return;
    }

    // Create a standardized message object
    const telegramMessage = {
      chatId,
      messageId: msg.message_id,
      text: msg.text,
      from: {
        id: userId,
        firstName: msg.from.first_name,
        lastName: msg.from.last_name,
        username: msg.from.username
      },
      date: msg.date
    };

    // Handle commands (messages starting with /)
    if (msg.text.startsWith('/')) {
      await this.handleCommand(telegramMessage);
    } else if (this.messageHandler) {
      // Pass to custom message handler (for agent integration)
      await this.messageHandler(telegramMessage);
    }
  }

  /**
   * Handle command messages
   * @param {object} msg - Standardized message object
   */
  async handleCommand(msg) {
    const parts = msg.text.split(' ');
    const commandName = parts[0].substring(1).toLowerCase().split('@')[0]; // Remove / and @botname
    const args = parts.slice(1);

    const command = this.commands.get(commandName);
    if (command) {
      try {
        const response = await command.handler(msg, args);
        if (response) {
          await this.sendMessage(msg.chatId, response);
        }
      } catch (error) {
        console.error(`[Telegram] Error executing command ${commandName}:`, error.message);
        await this.sendMessage(msg.chatId, 'An error occurred while executing the command.');
      }
    } else {
      await this.sendMessage(msg.chatId, `Unknown command: /${commandName}. Use /help to see available commands.`);
    }
  }

  /**
   * Register default bot commands
   */
  registerDefaultCommands() {
    // /start command
    this.registerCommand({
      command: 'start',
      description: 'Start the bot',
      handler: async () => {
        return `Hello! I am JARVIS, your personal assistant.

I can help you with:
- Managing your Todoist tasks
- Setting reminders
- Answering questions
- Running automated actions

Use /help to see all available commands.`;
      }
    });

    // /help command
    this.registerCommand({
      command: 'help',
      description: 'Show available commands',
      handler: async () => {
        const commandList = Array.from(this.commands.values())
          .map(cmd => `/${cmd.command} - ${cmd.description}`)
          .join('\n');
        return `Available commands:\n\n${commandList}`;
      }
    });

    // /status command
    this.registerCommand({
      command: 'status',
      description: 'Check bot status',
      handler: async () => {
        return 'JARVIS is online and ready to assist you.';
      }
    });

    // /ping command
    this.registerCommand({
      command: 'ping',
      description: 'Test bot responsiveness',
      handler: async () => {
        return 'Pong! JARVIS is responding.';
      }
    });
  }

  /**
   * Register a new command
   * @param {object} command - Command object with command, description, and handler
   */
  registerCommand(command) {
    this.commands.set(command.command.toLowerCase(), command);
    console.log(`[Telegram] Registered command: /${command.command}`);
  }

  /**
   * Unregister a command
   * @param {string} commandName - Command name to remove
   */
  unregisterCommand(commandName) {
    this.commands.delete(commandName.toLowerCase());
  }

  /**
   * Set a custom message handler for non-command messages
   * @param {function} handler - Async function to handle messages
   */
  setMessageHandler(handler) {
    this.messageHandler = handler;
  }

  /**
   * Send a message to a chat
   * @param {number} chatId - Chat ID to send to
   * @param {string} text - Message text
   * @param {object} options - Additional options
   * @returns {Promise<object>} Sent message
   */
  async sendMessage(chatId, text, options = {}) {
    if (!this.bot) {
      console.warn('[Telegram] Bot not initialized, cannot send message');
      return null;
    }

    try {
      const message = await this.bot.sendMessage(chatId, text, {
        parse_mode: 'Markdown',
        ...options
      });
      console.log(`[Telegram] Sent message to ${chatId}`);
      return message;
    } catch (error) {
      console.error(`[Telegram] Failed to send message to ${chatId}:`, error.message);
      throw error;
    }
  }

  /**
   * Send a notification to all allowed users
   * @param {string} text - Notification text
   */
  async sendNotification(text) {
    if (!this.bot || this.allowedUsers.length === 0) {
      console.warn('[Telegram] Cannot send notification: bot not initialized or no allowed users');
      return;
    }

    for (const userId of this.allowedUsers) {
      try {
        await this.sendMessage(userId, text);
      } catch (error) {
        console.error(`[Telegram] Failed to send notification to ${userId}:`, error.message);
      }
    }
  }

  /**
   * Send a reminder message
   * @param {number} chatId - Chat ID
   * @param {string} reminder - Reminder text
   * @param {Date} dueTime - Optional due time
   */
  async sendReminder(chatId, reminder, dueTime = null) {
    const timeStr = dueTime ? ` (Due: ${dueTime.toLocaleString()})` : '';
    await this.sendMessage(chatId, `⏰ *Reminder*: ${reminder}${timeStr}`);
  }

  /**
   * Send a task notification
   * @param {number} chatId - Chat ID
   * @param {string} taskName - Task name
   * @param {string} action - Action performed (created, completed, etc.)
   */
  async sendTaskNotification(chatId, taskName, action) {
    await this.sendMessage(chatId, `✅ Task ${action}: *${taskName}*`);
  }

  /**
   * Send a daily summary
   * @param {number} chatId - Chat ID
   * @param {object} summary - Summary object
   */
  async sendDailySummary(chatId, summary) {
    const message = `
📋 *Daily Summary*

Total tasks: ${summary.total}
Due today: ${summary.dueToday}
Overdue: ${summary.overdue}
${summary.completed !== undefined ? `Completed today: ${summary.completed}` : ''}
    `.trim();

    await this.sendMessage(chatId, message);
  }

  /**
   * Send a message with a custom keyboard
   * @param {number} chatId - Chat ID
   * @param {string} text - Message text
   * @param {array} buttons - 2D array of button labels
   */
  async sendWithKeyboard(chatId, text, buttons) {
    if (!this.bot) return null;

    const keyboard = {
      keyboard: buttons.map(row => row.map(text => ({ text }))),
      resize_keyboard: true,
      one_time_keyboard: true
    };

    return this.sendMessage(chatId, text, { reply_markup: keyboard });
  }

  /**
   * Send a message with inline buttons
   * @param {number} chatId - Chat ID
   * @param {string} text - Message text
   * @param {array} buttons - 2D array of button objects with text and callbackData
   */
  async sendWithInlineKeyboard(chatId, text, buttons) {
    if (!this.bot) return null;

    const inlineKeyboard = {
      inline_keyboard: buttons.map(row =>
        row.map(btn => ({ text: btn.text, callback_data: btn.callbackData }))
      )
    };

    return this.sendMessage(chatId, text, { reply_markup: inlineKeyboard });
  }

  /**
   * Set up a callback query handler for inline buttons
   * @param {function} handler - Async function to handle callback queries
   */
  onCallbackQuery(handler) {
    if (!this.bot) return;

    this.bot.on('callback_query', async (query) => {
      try {
        await handler(query);
        await this.bot.answerCallbackQuery(query.id);
      } catch (error) {
        console.error('[Telegram] Error handling callback query:', error.message);
      }
    });
  }

  /**
   * Stop the bot
   */
  async stop() {
    if (this.bot) {
      await this.bot.stopPolling();
      this.bot = null;
      this.initialized = false;
      console.log('[Telegram] Bot stopped');
    }
  }

  /**
   * Check if the module is initialized
   * @returns {boolean}
   */
  isInitialized() {
    return this.initialized;
  }

  /**
   * Get the bot instance
   * @returns {TelegramBot|null}
   */
  getBot() {
    return this.bot;
  }
}

// Export a singleton instance
const telegram = new Telegram();
export default telegram;
export { Telegram };
