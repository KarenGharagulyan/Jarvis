/**
 * JARVIS Scheduler Module
 * Handles automated task scheduling using node-cron
 * Supports hourly, daily, weekly, and custom cron expressions
 */

import cron from 'node-cron';
import memory from './memory.js';

class Scheduler {
  constructor() {
    this.jobs = new Map(); // Map of job ID to { task, job }
    this.actionHandlers = new Map(); // Map of action name to handler function
    this.enabled = process.env.SCHEDULER_ENABLED !== 'false';
    this.initialized = false;
  }

  /**
   * Initialize the scheduler
   * Loads any saved scheduled tasks from memory
   */
  async initialize() {
    if (!this.enabled) {
      console.warn('[Scheduler] Scheduler is disabled');
      return false;
    }

    try {
      // Load saved tasks from memory if memory is initialized
      if (memory.isInitialized()) {
        await this.loadSavedTasks();
      }

      this.initialized = true;
      console.log('[Scheduler] Initialized');
      return true;
    } catch (error) {
      console.error('[Scheduler] Failed to initialize:', error.message);
      return false;
    }
  }

  /**
   * Load saved scheduled tasks from memory
   */
  async loadSavedTasks() {
    try {
      const savedTasks = memory.getAll('scheduled_task');
      for (const entry of savedTasks) {
        const task = JSON.parse(entry.value);
        if (task.enabled) {
          this.scheduleTask(task);
        }
      }
      console.log(`[Scheduler] Loaded ${savedTasks.length} saved tasks`);
    } catch (error) {
      console.error('[Scheduler] Failed to load saved tasks:', error.message);
    }
  }

  /**
   * Register an action handler
   * @param {string} action - Action name
   * @param {function} handler - Async function to execute
   */
  registerActionHandler(action, handler) {
    this.actionHandlers.set(action, handler);
    console.log(`[Scheduler] Registered action handler: ${action}`);
  }

  /**
   * Unregister an action handler
   * @param {string} action - Action name
   */
  unregisterActionHandler(action) {
    this.actionHandlers.delete(action);
  }

  /**
   * Schedule a task
   * @param {object} task - Task object with id, name, cronExpression, action, params, enabled
   * @returns {boolean} Success status
   */
  scheduleTask(task) {
    if (!this.enabled) {
      console.warn('[Scheduler] Cannot schedule task: scheduler is disabled');
      return false;
    }

    // Validate cron expression
    if (!cron.validate(task.cronExpression)) {
      console.error(`[Scheduler] Invalid cron expression: ${task.cronExpression}`);
      return false;
    }

    // Cancel existing job with same ID if exists
    if (this.jobs.has(task.id)) {
      this.cancelTask(task.id);
    }

    // Create the cron job
    const job = cron.schedule(task.cronExpression, async () => {
      await this.executeTask(task);
    });

    // Store the job
    this.jobs.set(task.id, { task, job });
    console.log(`[Scheduler] Scheduled task: ${task.name} (${task.cronExpression})`);

    // Save to memory
    this.saveTask(task);
    return true;
  }

  /**
   * Execute a scheduled task
   * @param {object} task - Task to execute
   */
  async executeTask(task) {
    console.log(`[Scheduler] Executing task: ${task.name}`);

    const handler = this.actionHandlers.get(task.action);
    if (!handler) {
      console.error(`[Scheduler] No handler registered for action: ${task.action}`);
      return;
    }

    try {
      await handler(task.params);

      // Update last run time
      const updatedTask = {
        ...task,
        lastRun: new Date().toISOString()
      };

      const cronJob = this.jobs.get(task.id);
      if (cronJob) {
        cronJob.task = updatedTask;
      }

      // Save updated task
      this.saveTask(updatedTask);

      // Log action to memory
      if (memory.isInitialized()) {
        memory.logAction('scheduled_task', 'Scheduler', { taskId: task.id, action: task.action }, { success: true }, true);
      }

      console.log(`[Scheduler] Task completed: ${task.name}`);
    } catch (error) {
      console.error(`[Scheduler] Task failed: ${task.name}`, error.message);

      // Log failure to memory
      if (memory.isInitialized()) {
        memory.logAction('scheduled_task', 'Scheduler', { taskId: task.id, action: task.action }, { error: error.message }, false);
      }
    }
  }

  /**
   * Save a task to memory
   * @param {object} task - Task to save
   */
  saveTask(task) {
    if (memory.isInitialized()) {
      memory.set('scheduled_task', task.id, JSON.stringify(task));
    }
  }

  /**
   * Cancel a scheduled task
   * @param {string} taskId - Task ID to cancel
   * @returns {boolean} Success status
   */
  cancelTask(taskId) {
    const cronJob = this.jobs.get(taskId);
    if (!cronJob) {
      return false;
    }

    cronJob.job.stop();
    this.jobs.delete(taskId);
    console.log(`[Scheduler] Cancelled task: ${cronJob.task.name}`);
    return true;
  }

  /**
   * Delete a scheduled task (cancel and remove from memory)
   * @param {string} taskId - Task ID to delete
   * @returns {boolean} Success status
   */
  async deleteTask(taskId) {
    this.cancelTask(taskId);
    if (memory.isInitialized()) {
      memory.delete('scheduled_task', taskId);
    }
    return true;
  }

  /**
   * Pause a scheduled task
   * @param {string} taskId - Task ID to pause
   * @returns {boolean} Success status
   */
  pauseTask(taskId) {
    const cronJob = this.jobs.get(taskId);
    if (!cronJob) {
      return false;
    }

    cronJob.job.stop();
    cronJob.task.enabled = false;
    this.saveTask(cronJob.task);
    console.log(`[Scheduler] Paused task: ${cronJob.task.name}`);
    return true;
  }

  /**
   * Resume a paused task
   * @param {string} taskId - Task ID to resume
   * @returns {boolean} Success status
   */
  resumeTask(taskId) {
    const cronJob = this.jobs.get(taskId);
    if (!cronJob) {
      return false;
    }

    cronJob.job.start();
    cronJob.task.enabled = true;
    this.saveTask(cronJob.task);
    console.log(`[Scheduler] Resumed task: ${cronJob.task.name}`);
    return true;
  }

  /**
   * Get a task by ID
   * @param {string} taskId - Task ID
   * @returns {object|null} Task object or null
   */
  getTask(taskId) {
    const cronJob = this.jobs.get(taskId);
    return cronJob?.task || null;
  }

  /**
   * Get all scheduled tasks
   * @returns {array} Array of task objects
   */
  getAllTasks() {
    return Array.from(this.jobs.values()).map(cj => cj.task);
  }

  /**
   * Create a new task object
   * @param {object} params - Task parameters
   * @returns {object} Task object
   */
  createTask(params) {
    return {
      id: `task_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      name: params.name,
      cronExpression: params.cronExpression,
      action: params.action,
      params: params.params || {},
      enabled: true,
      createdAt: new Date().toISOString()
    };
  }

  // ==================== CONVENIENCE METHODS ====================

  /**
   * Schedule a task to run every hour
   * @param {string} name - Task name
   * @param {string} action - Action to execute
   * @param {object} params - Action parameters
   * @returns {object|null} Created task or null
   */
  scheduleHourly(name, action, params = {}) {
    const task = this.createTask({
      name,
      cronExpression: '0 * * * *', // At minute 0 of every hour
      action,
      params
    });

    if (this.scheduleTask(task)) {
      return task;
    }
    return null;
  }

  /**
   * Schedule a task to run daily at a specific time
   * @param {string} name - Task name
   * @param {number} hour - Hour (0-23)
   * @param {number} minute - Minute (0-59)
   * @param {string} action - Action to execute
   * @param {object} params - Action parameters
   * @returns {object|null} Created task or null
   */
  scheduleDaily(name, hour, minute, action, params = {}) {
    const task = this.createTask({
      name,
      cronExpression: `${minute} ${hour} * * *`,
      action,
      params
    });

    if (this.scheduleTask(task)) {
      return task;
    }
    return null;
  }

  /**
   * Schedule a task to run weekly
   * @param {string} name - Task name
   * @param {number} dayOfWeek - Day of week (0-6, 0 = Sunday)
   * @param {number} hour - Hour (0-23)
   * @param {number} minute - Minute (0-59)
   * @param {string} action - Action to execute
   * @param {object} params - Action parameters
   * @returns {object|null} Created task or null
   */
  scheduleWeekly(name, dayOfWeek, hour, minute, action, params = {}) {
    const task = this.createTask({
      name,
      cronExpression: `${minute} ${hour} * * ${dayOfWeek}`,
      action,
      params
    });

    if (this.scheduleTask(task)) {
      return task;
    }
    return null;
  }

  /**
   * Schedule a task to run every N minutes
   * @param {string} name - Task name
   * @param {number} minutes - Interval in minutes
   * @param {string} action - Action to execute
   * @param {object} params - Action parameters
   * @returns {object|null} Created task or null
   */
  scheduleEveryMinutes(name, minutes, action, params = {}) {
    const task = this.createTask({
      name,
      cronExpression: `*/${minutes} * * * *`,
      action,
      params
    });

    if (this.scheduleTask(task)) {
      return task;
    }
    return null;
  }

  /**
   * Schedule a morning summary (default 8:00 AM)
   * @param {string} action - Action to execute
   * @param {object} params - Action parameters
   * @returns {object|null} Created task or null
   */
  scheduleMorningSummary(action = 'daily_summary', params = {}) {
    return this.scheduleDaily('Morning Summary', 8, 0, action, params);
  }

  /**
   * Schedule an evening review (default 6:00 PM)
   * @param {string} action - Action to execute
   * @param {object} params - Action parameters
   * @returns {object|null} Created task or null
   */
  scheduleEveningReview(action = 'evening_review', params = {}) {
    return this.scheduleDaily('Evening Review', 18, 0, action, params);
  }

  /**
   * Stop all scheduled tasks
   */
  async stop() {
    for (const [taskId, cronJob] of this.jobs) {
      cronJob.job.stop();
      console.log(`[Scheduler] Stopped task: ${taskId}`);
    }
    this.jobs.clear();
    this.initialized = false;
    console.log('[Scheduler] Stopped');
  }

  /**
   * Check if scheduler is enabled
   * @returns {boolean}
   */
  isEnabled() {
    return this.enabled;
  }

  /**
   * Check if scheduler is initialized
   * @returns {boolean}
   */
  isInitialized() {
    return this.initialized;
  }

  /**
   * Get count of active tasks
   * @returns {number}
   */
  getActiveTaskCount() {
    return this.jobs.size;
  }
}

// Export a singleton instance
const scheduler = new Scheduler();
export default scheduler;
export { Scheduler };
