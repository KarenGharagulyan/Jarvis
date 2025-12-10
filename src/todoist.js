/**
 * JARVIS Todoist Module
 * Handles all interactions with the Todoist REST API v2
 * Provides task management, project listing, and daily summaries
 */

const API_BASE_URL = 'https://api.todoist.com/rest/v2';

class Todoist {
  constructor(apiToken = null) {
    this.apiToken = apiToken || process.env.TODOIST_API_TOKEN || null;
    this.initialized = false;
  }

  /**
   * Initialize the Todoist module
   * Verifies the API token by making a test request
   */
  async initialize() {
    if (!this.apiToken) {
      console.warn('[Todoist] No API token provided. Module disabled.');
      return false;
    }

    try {
      // Test the connection by fetching projects
      await this.getProjects();
      this.initialized = true;
      console.log('[Todoist] Module initialized successfully');
      return true;
    } catch (error) {
      console.error('[Todoist] Failed to initialize:', error.message);
      this.initialized = false;
      return false;
    }
  }

  /**
   * Make an authenticated request to the Todoist API
   * @param {string} endpoint - API endpoint
   * @param {object} options - Fetch options
   * @returns {Promise<any>} Response data
   */
  async request(endpoint, options = {}) {
    if (!this.apiToken) {
      throw new Error('Todoist API token not configured');
    }

    const url = `${API_BASE_URL}${endpoint}`;
    const headers = {
      'Authorization': `Bearer ${this.apiToken}`,
      'Content-Type': 'application/json',
      ...options.headers
    };

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Todoist API error (${response.status}): ${errorText}`);
    }

    // Some endpoints return no content (204)
    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  // ==================== TASKS ====================

  /**
   * Get all tasks, optionally filtered
   * @param {object} filter - Filter options (projectId, label, priority)
   * @returns {Promise<array>} Array of tasks
   */
  async getTasks(filter = {}) {
    try {
      const params = new URLSearchParams();
      
      if (filter.projectId) {
        params.append('project_id', filter.projectId);
      }
      if (filter.label) {
        params.append('label', filter.label);
      }

      const queryString = params.toString();
      const endpoint = queryString ? `/tasks?${queryString}` : '/tasks';
      
      let tasks = await this.request(endpoint);

      // Filter by priority if specified (API doesn't support this directly)
      if (filter.priority) {
        tasks = tasks.filter(task => task.priority === filter.priority);
      }

      console.log(`[Todoist] Retrieved ${tasks.length} tasks`);
      return tasks;
    } catch (error) {
      console.error('[Todoist] Failed to get tasks:', error.message);
      throw error;
    }
  }

  /**
   * Get a single task by ID
   * @param {string} taskId - Task ID
   * @returns {Promise<object>} Task object
   */
  async getTask(taskId) {
    try {
      const task = await this.request(`/tasks/${taskId}`);
      return task;
    } catch (error) {
      console.error(`[Todoist] Failed to get task ${taskId}:`, error.message);
      throw error;
    }
  }

  /**
   * Create a new task
   * @param {object} params - Task parameters
   * @returns {Promise<object>} Created task
   */
  async createTask(params) {
    try {
      const body = {
        content: params.content
      };

      // Add optional parameters
      if (params.description) body.description = params.description;
      if (params.projectId) body.project_id = params.projectId;
      if (params.sectionId) body.section_id = params.sectionId;
      if (params.parentId) body.parent_id = params.parentId;
      if (params.labels) body.labels = params.labels;
      if (params.priority) body.priority = params.priority;
      if (params.dueString) body.due_string = params.dueString;
      if (params.dueDate) body.due_date = params.dueDate;
      if (params.dueDatetime) body.due_datetime = params.dueDatetime;

      const task = await this.request('/tasks', {
        method: 'POST',
        body: JSON.stringify(body)
      });

      console.log(`[Todoist] Created task: ${task.content}`);
      return task;
    } catch (error) {
      console.error('[Todoist] Failed to create task:', error.message);
      throw error;
    }
  }

  /**
   * Update an existing task
   * @param {string} taskId - Task ID
   * @param {object} params - Parameters to update
   * @returns {Promise<object>} Updated task
   */
  async updateTask(taskId, params) {
    try {
      const body = {};

      if (params.content) body.content = params.content;
      if (params.description !== undefined) body.description = params.description;
      if (params.labels) body.labels = params.labels;
      if (params.priority) body.priority = params.priority;
      if (params.dueString) body.due_string = params.dueString;
      if (params.dueDate) body.due_date = params.dueDate;
      if (params.dueDatetime) body.due_datetime = params.dueDatetime;

      const task = await this.request(`/tasks/${taskId}`, {
        method: 'POST',
        body: JSON.stringify(body)
      });

      console.log(`[Todoist] Updated task: ${task.content}`);
      return task;
    } catch (error) {
      console.error(`[Todoist] Failed to update task ${taskId}:`, error.message);
      throw error;
    }
  }

  /**
   * Complete (close) a task
   * @param {string} taskId - Task ID
   * @returns {Promise<boolean>} Success status
   */
  async completeTask(taskId) {
    try {
      await this.request(`/tasks/${taskId}/close`, {
        method: 'POST'
      });
      console.log(`[Todoist] Completed task ${taskId}`);
      return true;
    } catch (error) {
      console.error(`[Todoist] Failed to complete task ${taskId}:`, error.message);
      throw error;
    }
  }

  /**
   * Reopen a completed task
   * @param {string} taskId - Task ID
   * @returns {Promise<boolean>} Success status
   */
  async reopenTask(taskId) {
    try {
      await this.request(`/tasks/${taskId}/reopen`, {
        method: 'POST'
      });
      console.log(`[Todoist] Reopened task ${taskId}`);
      return true;
    } catch (error) {
      console.error(`[Todoist] Failed to reopen task ${taskId}:`, error.message);
      throw error;
    }
  }

  /**
   * Delete a task
   * @param {string} taskId - Task ID
   * @returns {Promise<boolean>} Success status
   */
  async deleteTask(taskId) {
    try {
      await this.request(`/tasks/${taskId}`, {
        method: 'DELETE'
      });
      console.log(`[Todoist] Deleted task ${taskId}`);
      return true;
    } catch (error) {
      console.error(`[Todoist] Failed to delete task ${taskId}:`, error.message);
      throw error;
    }
  }

  // ==================== PROJECTS ====================

  /**
   * Get all projects
   * @returns {Promise<array>} Array of projects
   */
  async getProjects() {
    try {
      const projects = await this.request('/projects');
      return projects;
    } catch (error) {
      console.error('[Todoist] Failed to get projects:', error.message);
      throw error;
    }
  }

  /**
   * Get a single project by ID
   * @param {string} projectId - Project ID
   * @returns {Promise<object>} Project object
   */
  async getProject(projectId) {
    try {
      const project = await this.request(`/projects/${projectId}`);
      return project;
    } catch (error) {
      console.error(`[Todoist] Failed to get project ${projectId}:`, error.message);
      throw error;
    }
  }

  /**
   * Get tasks for a specific project
   * @param {string} projectId - Project ID
   * @returns {Promise<array>} Array of tasks
   */
  async getTasksByProject(projectId) {
    return this.getTasks({ projectId });
  }

  // ==================== LABELS ====================

  /**
   * Get all labels
   * @returns {Promise<array>} Array of labels
   */
  async getLabels() {
    try {
      const labels = await this.request('/labels');
      return labels;
    } catch (error) {
      console.error('[Todoist] Failed to get labels:', error.message);
      throw error;
    }
  }

  /**
   * Get tasks with a specific label
   * @param {string} label - Label name
   * @returns {Promise<array>} Array of tasks
   */
  async getTasksByLabel(label) {
    return this.getTasks({ label });
  }

  // ==================== SEARCH & UTILITIES ====================

  /**
   * Search tasks by content
   * @param {string} query - Search query
   * @returns {Promise<array>} Matching tasks
   */
  async searchTasks(query) {
    try {
      const allTasks = await this.getTasks();
      const lowerQuery = query.toLowerCase();
      
      return allTasks.filter(task =>
        task.content.toLowerCase().includes(lowerQuery) ||
        (task.description && task.description.toLowerCase().includes(lowerQuery))
      );
    } catch (error) {
      console.error('[Todoist] Failed to search tasks:', error.message);
      throw error;
    }
  }

  /**
   * Detect duplicate tasks (same content)
   * @returns {Promise<array>} Array of duplicate groups
   */
  async detectDuplicates() {
    try {
      const tasks = await this.getTasks();
      const duplicateGroups = [];
      const processed = new Set();

      for (const task of tasks) {
        if (processed.has(task.id)) continue;

        const normalizedContent = task.content.toLowerCase().trim();
        const duplicates = tasks.filter(t =>
          t.id !== task.id &&
          !processed.has(t.id) &&
          t.content.toLowerCase().trim() === normalizedContent
        );

        if (duplicates.length > 0) {
          duplicateGroups.push({
            original: task,
            duplicates: duplicates
          });
          processed.add(task.id);
          duplicates.forEach(d => processed.add(d.id));
        }
      }

      console.log(`[Todoist] Found ${duplicateGroups.length} duplicate groups`);
      return duplicateGroups;
    } catch (error) {
      console.error('[Todoist] Failed to detect duplicates:', error.message);
      throw error;
    }
  }

  /**
   * Get tasks due today
   * @returns {Promise<array>} Today's tasks
   */
  async getTodayTasks() {
    try {
      const tasks = await this.getTasks();
      const today = new Date().toISOString().split('T')[0];
      
      return tasks.filter(task => task.due && task.due.date === today);
    } catch (error) {
      console.error('[Todoist] Failed to get today tasks:', error.message);
      throw error;
    }
  }

  /**
   * Get overdue tasks
   * @returns {Promise<array>} Overdue tasks
   */
  async getOverdueTasks() {
    try {
      const tasks = await this.getTasks();
      const today = new Date().toISOString().split('T')[0];
      
      return tasks.filter(task => task.due && task.due.date < today);
    } catch (error) {
      console.error('[Todoist] Failed to get overdue tasks:', error.message);
      throw error;
    }
  }

  /**
   * Generate a daily summary of tasks
   * @returns {Promise<object>} Summary object
   */
  async getDailySummary() {
    try {
      const tasks = await this.getTasks();
      const projects = await this.getProjects();
      const projectMap = new Map(projects.map(p => [p.id, p.name]));

      const today = new Date().toISOString().split('T')[0];
      
      const summary = {
        total: tasks.length,
        byPriority: { 1: 0, 2: 0, 3: 0, 4: 0 },
        byProject: {},
        overdue: 0,
        dueToday: 0
      };

      for (const task of tasks) {
        // Count by priority
        summary.byPriority[task.priority] = (summary.byPriority[task.priority] || 0) + 1;

        // Count by project
        const projectName = task.project_id ? projectMap.get(task.project_id) || 'Unknown' : 'Inbox';
        summary.byProject[projectName] = (summary.byProject[projectName] || 0) + 1;

        // Count overdue and due today
        if (task.due) {
          const dueDate = task.due.date;
          if (dueDate < today) {
            summary.overdue++;
          } else if (dueDate === today) {
            summary.dueToday++;
          }
        }
      }

      console.log('[Todoist] Generated daily summary');
      return summary;
    } catch (error) {
      console.error('[Todoist] Failed to generate daily summary:', error.message);
      throw error;
    }
  }

  /**
   * Format a summary as readable text
   * @param {object} summary - Summary object from getDailySummary
   * @returns {string} Formatted summary text
   */
  formatSummary(summary) {
    let text = `📋 Daily Task Summary\n\n`;
    text += `Total tasks: ${summary.total}\n`;
    text += `Due today: ${summary.dueToday}\n`;
    text += `Overdue: ${summary.overdue}\n\n`;
    
    text += `By Priority:\n`;
    text += `  🔴 P1 (Urgent): ${summary.byPriority[4] || 0}\n`;
    text += `  🟠 P2 (High): ${summary.byPriority[3] || 0}\n`;
    text += `  🟡 P3 (Medium): ${summary.byPriority[2] || 0}\n`;
    text += `  ⚪ P4 (Low): ${summary.byPriority[1] || 0}\n\n`;
    
    text += `By Project:\n`;
    for (const [project, count] of Object.entries(summary.byProject)) {
      text += `  ${project}: ${count}\n`;
    }
    
    return text;
  }

  /**
   * Check if the module is initialized
   * @returns {boolean}
   */
  isInitialized() {
    return this.initialized;
  }
}

// Export a singleton instance
const todoist = new Todoist();
export default todoist;
export { Todoist };
