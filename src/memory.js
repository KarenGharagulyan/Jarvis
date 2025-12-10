/**
 * JARVIS Memory Module
 * Handles persistent storage using SQLite for data persistence
 * Stores preferences, conversation history, and action logs
 */

import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class Memory {
  constructor(dbPath = null) {
    // Default database path in the data directory
    this.dbPath = dbPath || path.join(__dirname, '..', 'data', 'jarvis.db');
    this.db = null;
  }

  /**
   * Initialize the database and create tables if they don't exist
   */
  async initialize() {
    try {
      // Ensure the data directory exists
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Open the database connection
      this.db = new Database(this.dbPath);

      // Create tables
      this.createTables();

      console.log(`[Memory] Initialized at ${this.dbPath}`);
      return true;
    } catch (error) {
      console.error('[Memory] Failed to initialize:', error.message);
      throw error;
    }
  }

  /**
   * Create all necessary tables
   */
  createTables() {
    // Main key-value storage table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS memory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        metadata TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_memory_type ON memory(type);
      CREATE INDEX IF NOT EXISTS idx_memory_key ON memory(key);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_memory_type_key ON memory(type, key);
    `);

    // Conversation history table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_conversations_session ON conversations(session_id);
    `);

    // Action history table for logging all Jarvis actions
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS action_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action_type TEXT NOT NULL,
        module TEXT NOT NULL,
        params TEXT,
        result TEXT,
        success INTEGER NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_action_history_type ON action_history(action_type);
      CREATE INDEX IF NOT EXISTS idx_action_history_module ON action_history(module);
    `);
  }

  /**
   * Set a value in memory (upsert)
   * @param {string} type - Type of memory entry (preference, note, project, etc.)
   * @param {string} key - Unique key for the entry
   * @param {string} value - Value to store
   * @param {object} metadata - Optional metadata object
   */
  set(type, key, value, metadata = null) {
    if (!this.db) throw new Error('Database not initialized');

    const metadataStr = metadata ? JSON.stringify(metadata) : null;
    const stmt = this.db.prepare(`
      INSERT INTO memory (type, key, value, metadata, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(type, key) DO UPDATE SET
        value = excluded.value,
        metadata = excluded.metadata,
        updated_at = CURRENT_TIMESTAMP
    `);

    stmt.run(type, key, value, metadataStr);
    console.log(`[Memory] Set ${type}:${key}`);
  }

  /**
   * Get a value from memory
   * @param {string} type - Type of memory entry
   * @param {string} key - Key to retrieve
   * @returns {object|null} The memory entry or null
   */
  get(type, key) {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare(`
      SELECT id, type, key, value, metadata, created_at, updated_at
      FROM memory WHERE type = ? AND key = ?
    `);

    const row = stmt.get(type, key);
    if (row && row.metadata) {
      row.metadata = JSON.parse(row.metadata);
    }
    return row || null;
  }

  /**
   * Get all entries of a specific type
   * @param {string} type - Type of memory entries to retrieve
   * @returns {array} Array of memory entries
   */
  getAll(type = null) {
    if (!this.db) throw new Error('Database not initialized');

    let stmt;
    let rows;

    if (type) {
      stmt = this.db.prepare(`
        SELECT id, type, key, value, metadata, created_at, updated_at
        FROM memory WHERE type = ? ORDER BY updated_at DESC
      `);
      rows = stmt.all(type);
    } else {
      stmt = this.db.prepare(`
        SELECT id, type, key, value, metadata, created_at, updated_at
        FROM memory ORDER BY updated_at DESC
      `);
      rows = stmt.all();
    }

    // Parse metadata for each row
    return rows.map(row => {
      if (row.metadata) {
        row.metadata = JSON.parse(row.metadata);
      }
      return row;
    });
  }

  /**
   * Delete a memory entry
   * @param {string} type - Type of memory entry
   * @param {string} key - Key to delete
   * @returns {boolean} True if deleted, false if not found
   */
  delete(type, key) {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare('DELETE FROM memory WHERE type = ? AND key = ?');
    const result = stmt.run(type, key);
    console.log(`[Memory] Deleted ${type}:${key}`);
    return result.changes > 0;
  }

  /**
   * Search memory entries
   * @param {string} query - Search query
   * @param {string} type - Optional type filter
   * @returns {array} Matching entries
   */
  search(query, type = null) {
    if (!this.db) throw new Error('Database not initialized');

    const searchPattern = `%${query}%`;
    let stmt;
    let rows;

    if (type) {
      stmt = this.db.prepare(`
        SELECT id, type, key, value, metadata, created_at, updated_at
        FROM memory WHERE type = ? AND (key LIKE ? OR value LIKE ?)
        ORDER BY updated_at DESC
      `);
      rows = stmt.all(type, searchPattern, searchPattern);
    } else {
      stmt = this.db.prepare(`
        SELECT id, type, key, value, metadata, created_at, updated_at
        FROM memory WHERE key LIKE ? OR value LIKE ?
        ORDER BY updated_at DESC
      `);
      rows = stmt.all(searchPattern, searchPattern);
    }

    return rows.map(row => {
      if (row.metadata) {
        row.metadata = JSON.parse(row.metadata);
      }
      return row;
    });
  }

  /**
   * Add a conversation message
   * @param {string} sessionId - Session identifier
   * @param {string} role - 'user' or 'assistant'
   * @param {string} content - Message content
   */
  addConversation(sessionId, role, content) {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare(`
      INSERT INTO conversations (session_id, role, content)
      VALUES (?, ?, ?)
    `);

    stmt.run(sessionId, role, content);
  }

  /**
   * Get conversation history
   * @param {string} sessionId - Session identifier
   * @param {number} limit - Maximum number of messages to retrieve
   * @returns {array} Conversation messages
   */
  getConversation(sessionId, limit = 50) {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare(`
      SELECT role, content, created_at
      FROM conversations WHERE session_id = ?
      ORDER BY created_at DESC LIMIT ?
    `);

    const rows = stmt.all(sessionId, limit);
    return rows.reverse(); // Return in chronological order
  }

  /**
   * Log an action
   * @param {string} actionType - Type of action
   * @param {string} module - Module that performed the action
   * @param {object} params - Action parameters
   * @param {any} result - Action result
   * @param {boolean} success - Whether the action succeeded
   */
  logAction(actionType, module, params, result, success) {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare(`
      INSERT INTO action_history (action_type, module, params, result, success)
      VALUES (?, ?, ?, ?, ?)
    `);

    stmt.run(
      actionType,
      module,
      JSON.stringify(params),
      JSON.stringify(result),
      success ? 1 : 0
    );
  }

  /**
   * Get action history
   * @param {number} limit - Maximum number of actions to retrieve
   * @param {string} module - Optional module filter
   * @returns {array} Action history entries
   */
  getActionHistory(limit = 100, module = null) {
    if (!this.db) throw new Error('Database not initialized');

    let stmt;
    let rows;

    if (module) {
      stmt = this.db.prepare(`
        SELECT id, action_type, module, params, result, success, created_at
        FROM action_history WHERE module = ?
        ORDER BY created_at DESC LIMIT ?
      `);
      rows = stmt.all(module, limit);
    } else {
      stmt = this.db.prepare(`
        SELECT id, action_type, module, params, result, success, created_at
        FROM action_history ORDER BY created_at DESC LIMIT ?
      `);
      rows = stmt.all(limit);
    }

    return rows.map(row => ({
      ...row,
      params: JSON.parse(row.params || '{}'),
      result: JSON.parse(row.result || 'null'),
      success: row.success === 1
    }));
  }

  // Convenience methods for preferences

  /**
   * Set a user preference
   * @param {string} key - Preference key
   * @param {string} value - Preference value
   */
  setPreference(key, value) {
    this.set('preference', key, value);
  }

  /**
   * Get a user preference
   * @param {string} key - Preference key
   * @returns {string|null} Preference value or null
   */
  getPreference(key) {
    const entry = this.get('preference', key);
    return entry?.value || null;
  }

  /**
   * Get all preferences
   * @returns {object} Object with all preferences
   */
  getAllPreferences() {
    const entries = this.getAll('preference');
    const prefs = {};
    for (const entry of entries) {
      prefs[entry.key] = entry.value;
    }
    return prefs;
  }

  // Convenience methods for notes

  /**
   * Save a note
   * @param {string} key - Note identifier
   * @param {string} content - Note content
   */
  saveNote(key, content) {
    this.set('note', key, content);
  }

  /**
   * Get a note
   * @param {string} key - Note identifier
   * @returns {string|null} Note content or null
   */
  getNote(key) {
    const entry = this.get('note', key);
    return entry?.value || null;
  }

  /**
   * Get all notes
   * @returns {array} Array of notes
   */
  getAllNotes() {
    return this.getAll('note');
  }

  /**
   * Close the database connection
   */
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      console.log('[Memory] Database closed');
    }
  }

  /**
   * Check if memory is initialized
   * @returns {boolean}
   */
  isInitialized() {
    return this.db !== null;
  }
}

// Export a singleton instance
const memory = new Memory();
export default memory;
export { Memory };
