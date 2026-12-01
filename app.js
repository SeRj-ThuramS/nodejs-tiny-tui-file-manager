/**
 * @fileoverview Application entry point for launching the dual-pane terminal file manager.
 * Initializes the {@link FileManager} root component, wraps it in an {@link App} instance,
 * binds the exit callback, and starts the terminal event loop.
 */

import { App } from 'tiny-tui';
import { FileManager } from './src/index.js';

/**
 * Root file manager component instance.
 * Initialized with a placeholder exit handler that is bound once {@link app} is created.
 * @type {FileManager}
 */
const fileManager = new FileManager(() => {});

/**
 * Main terminal application controller managing rendering and input loops.
 * @type {App}
 */
const app = new App(fileManager);

// Bind the file manager exit action ('q' key) to terminate the application cleanly
fileManager.onExit = () => app.exit();

// Start the terminal UI application
app.start();
