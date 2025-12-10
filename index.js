#!/usr/bin/env node

/**
 * JARVIS - Personal AI Assistant
 * Main entry point
 * 
 * This file initializes all modules, starts the Telegram bot,
 * and provides a CLI interface for interacting with JARVIS.
 */

import 'dotenv/config';
import readline from 'readline';
import agent from './src/agent.js';
import memory from './src/memory.js';
import todoist from './src/todoist.js';
import telegram from './src/telegram.js';
import scheduler from './src/scheduler.js';

// ASCII art banner
const BANNER = `
     ██╗ █████╗ ██████╗ ██╗   ██╗██╗███████╗
     ██║██╔══██╗██╔══██╗██║   ██║██║██╔════╝
     ██║███████║██████╔╝██║   ██║██║███████╗
██   ██║██╔══██║██╔══██╗╚██╗ ██╔╝██║╚════██║
╚█████╔╝██║  ██║██║  ██║ ╚████╔╝ ██║███████║
 ╚════╝ ╚═╝  ╚═╝╚═╝  ╚═╝  ╚═══╝  ╚═╝╚══════╝
        Personal AI Assistant v1.0.0
`;

/**
 * Print the startup banner
 */
function printBanner() {
  console.log(BANNER);
  console.log('─'.repeat(50));
}

/**
 * Print module status
 */
function printStatus() {
  console.log('\nModule Status:');
  console.log(`  Memory:    ${memory.isInitialized() ? '✓ Connected' : '✗ Disconnected'}`);
  console.log(`  Todoist:   ${todoist.isInitialized() ? '✓ Connected' : '✗ Not configured'}`);
  console.log(`  Telegram:  ${telegram.isInitialized() ? '✓ Running' : '✗ Not configured'}`);
  console.log(`  Scheduler: ${scheduler.isInitialized() ? '✓ Running' : '✗ Disabled'}`);
  console.log('─'.repeat(50));
}

/**
 * Start the CLI interface
 */
function startCLI() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '\nJARVIS> '
  });

  console.log('\nCLI Mode Active. Type "help" for commands, "exit" to quit.\n');
  rl.prompt();

  rl.on('line', async (line) => {
    const input = line.trim();

    if (!input) {
      rl.prompt();
      return;
    }

    // Handle special CLI commands
    if (input.toLowerCase() === 'exit' || input.toLowerCase() === 'quit') {
      console.log('\nShutting down JARVIS...');
      await shutdown();
      rl.close();
      process.exit(0);
    }

    if (input.toLowerCase() === 'clear') {
      console.clear();
      printBanner();
      rl.prompt();
      return;
    }

    if (input.toLowerCase() === 'status') {
      printStatus();
      rl.prompt();
      return;
    }

    // Process the message through the agent
    try {
      const response = await agent.processMessage(input);
      console.log(`\n${response}`);
    } catch (error) {
      console.error(`\nError: ${error.message}`);
    }

    rl.prompt();
  });

  rl.on('close', async () => {
    console.log('\nGoodbye!');
    await shutdown();
    process.exit(0);
  });
}

/**
 * Graceful shutdown
 */
async function shutdown() {
  console.log('\n[JARVIS] Initiating shutdown...');
  await agent.stop();
  console.log('[JARVIS] Shutdown complete.');
}

/**
 * Main function
 */
async function main() {
  printBanner();

  // Check for required environment variables
  console.log('\nChecking configuration...');
  
  if (!process.env.TODOIST_API_TOKEN) {
    console.warn('  ⚠ TODOIST_API_TOKEN not set - Todoist features disabled');
  } else {
    console.log('  ✓ Todoist API token configured');
  }

  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.warn('  ⚠ TELEGRAM_BOT_TOKEN not set - Telegram bot disabled');
  } else {
    console.log('  ✓ Telegram bot token configured');
  }

  console.log('\nInitializing JARVIS...\n');

  try {
    // Initialize the agent (which initializes all modules)
    const success = await agent.initialize();

    if (!success) {
      console.error('\n[JARVIS] Failed to initialize. Check your configuration.');
      process.exit(1);
    }

    printStatus();

    // Set up graceful shutdown handlers
    process.on('SIGINT', async () => {
      await shutdown();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      await shutdown();
      process.exit(0);
    });

    // Start the CLI
    startCLI();

  } catch (error) {
    console.error('\n[JARVIS] Fatal error:', error.message);
    process.exit(1);
  }
}

// Export modules for external use
export {
  agent,
  memory,
  todoist,
  telegram,
  scheduler
};

// Run main function
main();
