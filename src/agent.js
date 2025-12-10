/**
 * JARVIS Agent Module
 * Core agent that interprets user messages, decides which modules to call,
 * executes multi-step actions, and returns clear responses
 */

import memory from './memory.js';
import todoist from './todoist.js';
import telegram from './telegram.js';
import scheduler from './scheduler.js';

class Agent {
  constructor() {
    this.modules = {
      memory,
      todoist,
      telegram,
      scheduler
    };
    this.sessionId = `session_${Date.now()}`;
    this.initialized = false;
  }

  /**
   * Initialize the agent and all modules
   */
  async initialize() {
    console.log('[Agent] Initializing JARVIS...');

    try {
      // Initialize memory first (required for other modules)
      await memory.initialize();

      // Initialize other modules
      await todoist.initialize();
      await telegram.initialize();
      await scheduler.initialize();

      // Register scheduler action handlers
      this.registerSchedulerActions();

      // Set up Telegram message handler
      if (telegram.isInitialized()) {
        telegram.setMessageHandler(async (msg) => {
          const response = await this.processMessage(msg.text, msg.chatId);
          await telegram.sendMessage(msg.chatId, response);
        });

        // Register Telegram commands
        this.registerTelegramCommands();
      }

      this.initialized = true;
      console.log('[Agent] JARVIS initialized successfully');
      return true;
    } catch (error) {
      console.error('[Agent] Failed to initialize:', error.message);
      return false;
    }
  }

  /**
   * Register scheduler action handlers
   */
  registerSchedulerActions() {
    // Daily summary action
    scheduler.registerActionHandler('daily_summary', async (params) => {
      if (todoist.isInitialized()) {
        const summary = await todoist.getDailySummary();
        const text = todoist.formatSummary(summary);
        
        if (telegram.isInitialized() && params?.chatId) {
          await telegram.sendMessage(params.chatId, text);
        }
        
        console.log('[Agent] Daily summary generated');
      }
    });

    // Send notification action
    scheduler.registerActionHandler('send_notification', async (params) => {
      if (telegram.isInitialized() && params?.message) {
        await telegram.sendNotification(params.message);
      }
    });

    // Check overdue tasks action
    scheduler.registerActionHandler('check_overdue', async (params) => {
      if (todoist.isInitialized()) {
        const overdue = await todoist.getOverdueTasks();
        if (overdue.length > 0 && telegram.isInitialized()) {
          const message = `⚠️ You have ${overdue.length} overdue task(s):\n\n` +
            overdue.map(t => `- ${t.content}`).join('\n');
          await telegram.sendNotification(message);
        }
      }
    });
  }

  /**
   * Register Telegram commands
   */
  registerTelegramCommands() {
    // Tasks command
    telegram.registerCommand({
      command: 'tasks',
      description: 'List your tasks',
      handler: async (msg) => {
        return await this.processMessage('list my tasks', msg.chatId);
      }
    });

    // Today command
    telegram.registerCommand({
      command: 'today',
      description: 'Show tasks due today',
      handler: async (msg) => {
        return await this.processMessage('show tasks due today', msg.chatId);
      }
    });

    // Summary command
    telegram.registerCommand({
      command: 'summary',
      description: 'Get daily summary',
      handler: async (msg) => {
        return await this.processMessage('give me a daily summary', msg.chatId);
      }
    });

    // Add task command
    telegram.registerCommand({
      command: 'add',
      description: 'Add a new task',
      handler: async (msg, args) => {
        if (args.length === 0) {
          return 'Please provide a task name. Usage: /add Buy groceries';
        }
        const taskName = args.join(' ');
        return await this.processMessage(`create task ${taskName}`, msg.chatId);
      }
    });

    // Complete task command
    telegram.registerCommand({
      command: 'done',
      description: 'Complete a task',
      handler: async (msg, args) => {
        if (args.length === 0) {
          return 'Please provide a task name or ID. Usage: /done Buy groceries';
        }
        const taskName = args.join(' ');
        return await this.processMessage(`complete task ${taskName}`, msg.chatId);
      }
    });

    // Remember command
    telegram.registerCommand({
      command: 'remember',
      description: 'Save something to memory',
      handler: async (msg, args) => {
        if (args.length < 2) {
          return 'Usage: /remember key value';
        }
        const key = args[0];
        const value = args.slice(1).join(' ');
        return await this.processMessage(`remember ${key} is ${value}`, msg.chatId);
      }
    });

    // Recall command
    telegram.registerCommand({
      command: 'recall',
      description: 'Recall something from memory',
      handler: async (msg, args) => {
        if (args.length === 0) {
          return 'Usage: /recall key';
        }
        const key = args[0];
        return await this.processMessage(`what is ${key}`, msg.chatId);
      }
    });
  }

  /**
   * Process a user message and return a response
   * @param {string} message - User's message
   * @param {number} chatId - Optional chat ID for context
   * @returns {Promise<string>} Response message
   */
  async processMessage(message, chatId = null) {
    console.log(`[Agent] Processing: "${message}"`);

    // Store the conversation
    if (memory.isInitialized()) {
      memory.addConversation(this.sessionId, 'user', message);
    }

    try {
      // Parse the intent
      const intent = this.parseIntent(message);
      console.log(`[Agent] Intent: ${intent.action} (confidence: ${intent.confidence})`);

      // Execute the action
      const response = await this.executeIntent(intent, chatId);

      // Store the response
      if (memory.isInitialized()) {
        memory.addConversation(this.sessionId, 'assistant', response);
        memory.logAction(intent.action, 'Agent', { message, intent }, { response }, true);
      }

      return response;
    } catch (error) {
      console.error('[Agent] Error processing message:', error.message);
      
      const errorResponse = `Sorry, I encountered an error: ${error.message}`;
      
      if (memory.isInitialized()) {
        memory.addConversation(this.sessionId, 'assistant', errorResponse);
        memory.logAction('error', 'Agent', { message }, { error: error.message }, false);
      }

      return errorResponse;
    }
  }

  /**
   * Parse user message to determine intent
   * @param {string} message - User's message
   * @returns {object} Intent object with action, target, params, confidence
   */
  parseIntent(message) {
    const lowerMessage = message.toLowerCase().trim();

    // Task-related intents
    if (this.matchesPattern(lowerMessage, ['list', 'show', 'get', 'what are', 'display'], ['task', 'tasks', 'todo', 'todos'])) {
      return { action: 'list_tasks', target: 'todoist', params: {}, confidence: 0.9 };
    }

    if (this.matchesPattern(lowerMessage, ['today', 'due today', "today's"])) {
      return { action: 'today_tasks', target: 'todoist', params: {}, confidence: 0.9 };
    }

    if (this.matchesPattern(lowerMessage, ['overdue', 'late', 'missed'])) {
      return { action: 'overdue_tasks', target: 'todoist', params: {}, confidence: 0.9 };
    }

    if (this.matchesPattern(lowerMessage, ['create', 'add', 'new'], ['task', 'todo'])) {
      const taskContent = this.extractTaskContent(message);
      return { action: 'create_task', target: 'todoist', params: { content: taskContent }, confidence: 0.85 };
    }

    if (this.matchesPattern(lowerMessage, ['complete', 'done', 'finish', 'check off'], ['task', 'todo']) ||
        lowerMessage.startsWith('complete ') || lowerMessage.startsWith('done ')) {
      const taskContent = this.extractTaskContent(message);
      return { action: 'complete_task', target: 'todoist', params: { content: taskContent }, confidence: 0.85 };
    }

    if (this.matchesPattern(lowerMessage, ['delete', 'remove'], ['task', 'todo'])) {
      const taskContent = this.extractTaskContent(message);
      return { action: 'delete_task', target: 'todoist', params: { content: taskContent }, confidence: 0.85 };
    }

    if (this.matchesPattern(lowerMessage, ['summary', 'summarize', 'overview', 'report'])) {
      return { action: 'daily_summary', target: 'todoist', params: {}, confidence: 0.9 };
    }

    if (this.matchesPattern(lowerMessage, ['project', 'projects'])) {
      return { action: 'list_projects', target: 'todoist', params: {}, confidence: 0.85 };
    }

    if (this.matchesPattern(lowerMessage, ['label', 'labels', 'tag', 'tags'])) {
      return { action: 'list_labels', target: 'todoist', params: {}, confidence: 0.85 };
    }

    if (this.matchesPattern(lowerMessage, ['duplicate', 'duplicates'])) {
      return { action: 'find_duplicates', target: 'todoist', params: {}, confidence: 0.85 };
    }

    if (this.matchesPattern(lowerMessage, ['search', 'find'], ['task', 'tasks'])) {
      const query = this.extractSearchQuery(message);
      return { action: 'search_tasks', target: 'todoist', params: { query }, confidence: 0.8 };
    }

    // Memory-related intents
    if (this.matchesPattern(lowerMessage, ['remember', 'save', 'store', 'note'])) {
      const { key, value } = this.extractKeyValue(message);
      return { action: 'remember', target: 'memory', params: { key, value }, confidence: 0.85 };
    }

    if (this.matchesPattern(lowerMessage, ['recall', 'what is', 'what was', 'tell me about'])) {
      const key = this.extractRecallKey(message);
      return { action: 'recall', target: 'memory', params: { key }, confidence: 0.8 };
    }

    if (this.matchesPattern(lowerMessage, ['forget', 'delete'], ['memory', 'note', 'preference'])) {
      const key = this.extractRecallKey(message);
      return { action: 'forget', target: 'memory', params: { key }, confidence: 0.8 };
    }

    // Scheduler-related intents
    if (this.matchesPattern(lowerMessage, ['schedule', 'remind', 'set reminder'])) {
      return { action: 'schedule', target: 'scheduler', params: { message }, confidence: 0.7 };
    }

    if (this.matchesPattern(lowerMessage, ['scheduled', 'reminders', 'automations'])) {
      return { action: 'list_scheduled', target: 'scheduler', params: {}, confidence: 0.85 };
    }

    // Status and help
    if (this.matchesPattern(lowerMessage, ['status', 'health', 'how are you'])) {
      return { action: 'status', target: 'system', params: {}, confidence: 0.9 };
    }

    if (this.matchesPattern(lowerMessage, ['help', 'what can you do', 'commands'])) {
      return { action: 'help', target: 'system', params: {}, confidence: 0.9 };
    }

    // Greeting
    if (this.matchesPattern(lowerMessage, ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening'])) {
      return { action: 'greeting', target: 'system', params: {}, confidence: 0.95 };
    }

    // Default: unknown intent
    return { action: 'unknown', target: null, params: { message }, confidence: 0.3 };
  }

  /**
   * Check if message matches any of the patterns
   * @param {string} message - Lowercase message
   * @param {array} keywords - Keywords to match
   * @param {array} context - Optional context words
   * @returns {boolean}
   */
  matchesPattern(message, keywords, context = []) {
    const hasKeyword = keywords.some(kw => message.includes(kw));
    if (context.length === 0) return hasKeyword;
    const hasContext = context.some(ctx => message.includes(ctx));
    return hasKeyword && hasContext;
  }

  /**
   * Extract task content from message
   * @param {string} message - Original message
   * @returns {string} Task content
   */
  extractTaskContent(message) {
    // Remove common prefixes
    const prefixes = [
      'create task', 'add task', 'new task',
      'create todo', 'add todo', 'new todo',
      'complete task', 'done task', 'finish task',
      'complete', 'done', 'finish',
      'delete task', 'remove task'
    ];

    let content = message;
    for (const prefix of prefixes) {
      if (content.toLowerCase().startsWith(prefix)) {
        content = content.substring(prefix.length).trim();
        break;
      }
    }

    return content || message;
  }

  /**
   * Extract search query from message
   * @param {string} message - Original message
   * @returns {string} Search query
   */
  extractSearchQuery(message) {
    const prefixes = ['search for', 'search', 'find task', 'find tasks', 'find'];
    let query = message;
    
    for (const prefix of prefixes) {
      if (query.toLowerCase().startsWith(prefix)) {
        query = query.substring(prefix.length).trim();
        break;
      }
    }

    return query;
  }

  /**
   * Extract key-value pair from message
   * @param {string} message - Original message
   * @returns {object} { key, value }
   */
  extractKeyValue(message) {
    // Try to parse "remember X is Y" or "remember X: Y"
    const patterns = [
      /remember\s+(\w+)\s+is\s+(.+)/i,
      /remember\s+(\w+):\s*(.+)/i,
      /save\s+(\w+)\s+as\s+(.+)/i,
      /note\s+(\w+):\s*(.+)/i
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match) {
        return { key: match[1], value: match[2] };
      }
    }

    // Fallback: use timestamp as key
    return { key: `note_${Date.now()}`, value: message };
  }

  /**
   * Extract key for recall from message
   * @param {string} message - Original message
   * @returns {string} Key to recall
   */
  extractRecallKey(message) {
    const prefixes = ['recall', 'what is', 'what was', 'tell me about', 'forget'];
    let key = message;

    for (const prefix of prefixes) {
      if (key.toLowerCase().startsWith(prefix)) {
        key = key.substring(prefix.length).trim();
        break;
      }
    }

    // Remove trailing question mark
    return key.replace(/\?$/, '').trim();
  }

  /**
   * Execute an intent and return a response
   * @param {object} intent - Parsed intent
   * @param {number} chatId - Optional chat ID
   * @returns {Promise<string>} Response message
   */
  async executeIntent(intent, chatId = null) {
    switch (intent.action) {
      // Task actions
      case 'list_tasks':
        return await this.handleListTasks();
      
      case 'today_tasks':
        return await this.handleTodayTasks();
      
      case 'overdue_tasks':
        return await this.handleOverdueTasks();
      
      case 'create_task':
        return await this.handleCreateTask(intent.params.content);
      
      case 'complete_task':
        return await this.handleCompleteTask(intent.params.content);
      
      case 'delete_task':
        return await this.handleDeleteTask(intent.params.content);
      
      case 'daily_summary':
        return await this.handleDailySummary();
      
      case 'list_projects':
        return await this.handleListProjects();
      
      case 'list_labels':
        return await this.handleListLabels();
      
      case 'find_duplicates':
        return await this.handleFindDuplicates();
      
      case 'search_tasks':
        return await this.handleSearchTasks(intent.params.query);

      // Memory actions
      case 'remember':
        return await this.handleRemember(intent.params.key, intent.params.value);
      
      case 'recall':
        return await this.handleRecall(intent.params.key);
      
      case 'forget':
        return await this.handleForget(intent.params.key);

      // Scheduler actions
      case 'list_scheduled':
        return await this.handleListScheduled();

      // System actions
      case 'status':
        return this.handleStatus();
      
      case 'help':
        return this.handleHelp();
      
      case 'greeting':
        return this.handleGreeting();

      // Unknown
      default:
        return this.handleUnknown(intent.params.message);
    }
  }

  // ==================== TASK HANDLERS ====================

  async handleListTasks() {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    const tasks = await todoist.getTasks();
    if (tasks.length === 0) {
      return 'You have no tasks. Great job!';
    }

    const taskList = tasks.slice(0, 10).map((t, i) => 
      `${i + 1}. ${t.content}${t.due ? ` (due: ${t.due.date})` : ''}`
    ).join('\n');

    return `📋 Your tasks (${tasks.length} total):\n\n${taskList}${tasks.length > 10 ? '\n\n...and more' : ''}`;
  }

  async handleTodayTasks() {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    const tasks = await todoist.getTodayTasks();
    if (tasks.length === 0) {
      return 'No tasks due today!';
    }

    const taskList = tasks.map((t, i) => `${i + 1}. ${t.content}`).join('\n');
    return `📅 Tasks due today (${tasks.length}):\n\n${taskList}`;
  }

  async handleOverdueTasks() {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    const tasks = await todoist.getOverdueTasks();
    if (tasks.length === 0) {
      return 'No overdue tasks! You\'re all caught up.';
    }

    const taskList = tasks.map((t, i) => 
      `${i + 1}. ${t.content} (was due: ${t.due.date})`
    ).join('\n');

    return `⚠️ Overdue tasks (${tasks.length}):\n\n${taskList}`;
  }

  async handleCreateTask(content) {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    if (!content) {
      return 'Please specify what task you want to create.';
    }

    const task = await todoist.createTask({ content });
    return `✅ Task created: "${task.content}"`;
  }

  async handleCompleteTask(content) {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    if (!content) {
      return 'Please specify which task to complete.';
    }

    // Search for the task
    const tasks = await todoist.searchTasks(content);
    if (tasks.length === 0) {
      return `No task found matching "${content}"`;
    }

    // Complete the first matching task
    const task = tasks[0];
    await todoist.completeTask(task.id);
    return `✅ Completed: "${task.content}"`;
  }

  async handleDeleteTask(content) {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    if (!content) {
      return 'Please specify which task to delete.';
    }

    const tasks = await todoist.searchTasks(content);
    if (tasks.length === 0) {
      return `No task found matching "${content}"`;
    }

    const task = tasks[0];
    await todoist.deleteTask(task.id);
    return `🗑️ Deleted: "${task.content}"`;
  }

  async handleDailySummary() {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    const summary = await todoist.getDailySummary();
    return todoist.formatSummary(summary);
  }

  async handleListProjects() {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    const projects = await todoist.getProjects();
    const projectList = projects.map(p => `- ${p.name}`).join('\n');
    return `📁 Your projects:\n\n${projectList}`;
  }

  async handleListLabels() {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    const labels = await todoist.getLabels();
    if (labels.length === 0) {
      return 'You have no labels.';
    }

    const labelList = labels.map(l => `- ${l.name}`).join('\n');
    return `🏷️ Your labels:\n\n${labelList}`;
  }

  async handleFindDuplicates() {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    const duplicates = await todoist.detectDuplicates();
    if (duplicates.length === 0) {
      return 'No duplicate tasks found.';
    }

    const dupList = duplicates.map(d => 
      `- "${d.original.content}" (${d.duplicates.length + 1} copies)`
    ).join('\n');

    return `⚠️ Found ${duplicates.length} duplicate groups:\n\n${dupList}`;
  }

  async handleSearchTasks(query) {
    if (!todoist.isInitialized()) {
      return 'Todoist is not connected. Please configure your API token.';
    }

    if (!query) {
      return 'Please specify what to search for.';
    }

    const tasks = await todoist.searchTasks(query);
    if (tasks.length === 0) {
      return `No tasks found matching "${query}"`;
    }

    const taskList = tasks.map((t, i) => `${i + 1}. ${t.content}`).join('\n');
    return `🔍 Found ${tasks.length} task(s) matching "${query}":\n\n${taskList}`;
  }

  // ==================== MEMORY HANDLERS ====================

  async handleRemember(key, value) {
    if (!memory.isInitialized()) {
      return 'Memory system is not available.';
    }

    memory.set('note', key, value);
    return `✅ I'll remember that ${key} is "${value}"`;
  }

  async handleRecall(key) {
    if (!memory.isInitialized()) {
      return 'Memory system is not available.';
    }

    // First try exact match
    const entry = memory.get('note', key);
    if (entry) {
      return `📝 ${key}: ${entry.value}`;
    }

    // Try searching
    const results = memory.search(key, 'note');
    if (results.length > 0) {
      const found = results[0];
      return `📝 ${found.key}: ${found.value}`;
    }

    return `I don't have any information about "${key}"`;
  }

  async handleForget(key) {
    if (!memory.isInitialized()) {
      return 'Memory system is not available.';
    }

    const deleted = memory.delete('note', key);
    if (deleted) {
      return `✅ I've forgotten about "${key}"`;
    }
    return `I don't have any information about "${key}" to forget.`;
  }

  // ==================== SCHEDULER HANDLERS ====================

  async handleListScheduled() {
    if (!scheduler.isInitialized()) {
      return 'Scheduler is not available.';
    }

    const tasks = scheduler.getAllTasks();
    if (tasks.length === 0) {
      return 'No scheduled tasks.';
    }

    const taskList = tasks.map(t => 
      `- ${t.name} (${t.cronExpression})${t.lastRun ? ` - last run: ${t.lastRun}` : ''}`
    ).join('\n');

    return `⏰ Scheduled tasks:\n\n${taskList}`;
  }

  // ==================== SYSTEM HANDLERS ====================

  handleStatus() {
    const status = [];
    status.push('🤖 JARVIS Status:\n');
    status.push(`Memory: ${memory.isInitialized() ? '✅ Connected' : '❌ Disconnected'}`);
    status.push(`Todoist: ${todoist.isInitialized() ? '✅ Connected' : '❌ Not configured'}`);
    status.push(`Telegram: ${telegram.isInitialized() ? '✅ Running' : '❌ Not configured'}`);
    status.push(`Scheduler: ${scheduler.isInitialized() ? `✅ Running (${scheduler.getActiveTaskCount()} tasks)` : '❌ Disabled'}`);
    
    return status.join('\n');
  }

  handleHelp() {
    return `🤖 JARVIS - Your Personal Assistant

**Task Management:**
- "list my tasks" - Show all tasks
- "show tasks due today" - Today's tasks
- "show overdue tasks" - Overdue tasks
- "create task [name]" - Create a new task
- "complete [task name]" - Mark task as done
- "delete task [name]" - Delete a task
- "daily summary" - Get task overview
- "search tasks [query]" - Search tasks
- "find duplicates" - Find duplicate tasks

**Memory:**
- "remember [key] is [value]" - Save information
- "what is [key]" - Recall information
- "forget [key]" - Delete information

**Other:**
- "status" - Check system status
- "help" - Show this help

You can also use natural language - I'll try to understand!`;
  }

  handleGreeting() {
    const hour = new Date().getHours();
    let greeting;
    
    if (hour < 12) {
      greeting = 'Good morning';
    } else if (hour < 18) {
      greeting = 'Good afternoon';
    } else {
      greeting = 'Good evening';
    }

    return `${greeting}! I'm JARVIS, your personal assistant. How can I help you today?`;
  }

  handleUnknown(message) {
    return `I'm not sure how to help with that. Try saying "help" to see what I can do, or rephrase your request.`;
  }

  /**
   * Stop the agent and all modules
   */
  async stop() {
    console.log('[Agent] Shutting down JARVIS...');
    
    await scheduler.stop();
    await telegram.stop();
    memory.close();
    
    this.initialized = false;
    console.log('[Agent] JARVIS stopped');
  }

  /**
   * Check if agent is initialized
   * @returns {boolean}
   */
  isInitialized() {
    return this.initialized;
  }
}

// Export a singleton instance
const agent = new Agent();
export default agent;
export { Agent };
