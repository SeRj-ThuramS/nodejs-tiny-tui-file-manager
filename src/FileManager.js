import { ANSI, Box, Component, Flex } from "tiny-tui";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

import { FilePanel } from './FilePanel.js';

/**
 * Dual-pane terminal file manager component.
 * Manages two side-by-side {@link FilePanel} instances, global keyboard shortcuts,
 * and file system operations (copy, move, delete).
 *
 * @extends Component
 */
export class FileManager extends Component {
    /**
     * Creates a new FileManager instance.
     *
     * @param {Function} [onExit] - Callback invoked when the user triggers exit (e.g., pressing 'q').
     */
    constructor(onExit) {
        super();
        /** @type {Function|undefined} */
        this.onExit = onExit;

        /**
         * Component state.
         * @type {{
         *   active: 'left'|'right',
         *   message: string,
         *   confirm: { path: string, name: string } | null
         * }}
         */
        this.state = {
            active: 'left',
            message: '',
            confirm: null,
        };

        /** @type {FilePanel} Left file browser panel (defaults to current working directory). */
        this.leftPanel = this.mount(new FilePanel({ cwd: process.cwd(), active: true }));
        /** @type {FilePanel} Right file browser panel (defaults to user home directory). */
        this.rightPanel = this.mount(new FilePanel({ cwd: os.homedir(), active: false }));

        this.leftPanel.props.flex = 1;
        this.rightPanel.props.flex = 1;
    }

    /**
     * Returns the currently focused panel.
     *
     * @returns {FilePanel} The active FilePanel instance.
     */
    activePanel() {
        return this.state.active === 'left' ? this.leftPanel : this.rightPanel;
    }

    /**
     * Returns the unfocused (destination) panel.
     *
     * @returns {FilePanel} The inactive FilePanel instance.
     */
    passivePanel() {
        return this.state.active === 'left' ? this.rightPanel : this.leftPanel;
    }

    /**
     * Displays a temporary status message in the footer bar.
     *
     * @param {string} text - The status text to display.
     * @param {number} [ms=2500] - Duration in milliseconds before clearing the message. Pass 0 to persist.
     */
    setMessage(text, ms = 2500) {
        this.setState({ message: text });
        if (ms > 0) {
            setTimeout(() => {
                this.setState({ message: '' });
            }, ms);
        }
    }

    /**
     * Processes incoming keyboard events.
     * Intercepts global shortcuts first; otherwise delegates to the active panel.
     *
     * @param {Object} key - Parsed key event object.
     * @param {string} key.name - Name of the pressed key.
     */
    handleKey(key) {
        if (!key) return;

        // Global keys are handled by the root component first
        if (this.onGlobalKey(key)) return;

        const panel = this.activePanel();
        if (panel && panel.handleKey) {
            panel.handleKey(key);
        } else {
            for (const child of this.children) {
                if (child.handleKey) child.handleKey(key);
            }
        }
    }

    /**
     * Handles global shortcuts and file operations across panels.
     *
     * Supported shortcuts:
     * - `q`: Quit application
     * - `tab`: Switch active panel
     * - `r`: Refresh both panels
     * - `c`: Copy selected item to passive panel
     * - `m`: Move selected item to passive panel
     * - `d`: Prompt deletion of selected item
     *
     * @param {Object} key - Parsed key event object.
     * @param {string} key.name - Name of the pressed key.
     * @returns {boolean} `true` if the key event was consumed; otherwise `false`.
     */
    onGlobalKey(key) {
        const { active, confirm } = this.state;

        if (key.name === 'q') {
            this.onExit && this.onExit();
            return true;
        }
        if (key.name === 'tab') {
            const next = active === 'left' ? 'right' : 'left';
            this.setState({ active: next });
            this.leftPanel.setState({ active: next === 'left' });
            this.rightPanel.setState({ active: next === 'right' });
            return true;
        }
        if (key.name === 'r') {
            this.leftPanel.refresh();
            this.rightPanel.refresh();
            this.setMessage('Refreshed');
            return true;
        }

        // Confirmation mode for file/directory deletion
        if (confirm) {
            if (key.name === 'y') {
                this.doDelete(confirm.path);
                this.setState({ confirm: null });
                return true;
            }
            if (key.name === 'n' || key.name === 'escape') {
                this.setState({ confirm: null, message: '' });
                return true;
            }
            return true; // Ignore other keys while awaiting confirmation
        }

        const item = this.activePanel().selected();
        if (!item) return false;

        if (key.name === 'c') {
            const dest = path.join(this.passivePanel().state.cwd, item.name);
            try {
                fs.cpSync(item.fullPath, dest, { recursive: true, preserveTimestamps: true });
                this.passivePanel().refresh();
                this.setMessage(`Copied: ${item.name}`);
            } catch (err) {
                this.setMessage(`Copy error: ${err.message}`);
            }
            return true;
        }

        if (key.name === 'm') {
            const dest = path.join(this.passivePanel().state.cwd, item.name);
            try {
                fs.renameSync(item.fullPath, dest);
                this.leftPanel.refresh();
                this.rightPanel.refresh();
                this.setMessage(`Moved: ${item.name}`);
            } catch (err) {
                // Cross-device fallback: copy + remove
                try {
                    fs.cpSync(item.fullPath, dest, { recursive: true });
                    fs.rmSync(item.fullPath, { recursive: true, force: true });
                    this.leftPanel.refresh();
                    this.rightPanel.refresh();
                    this.setMessage(`Moved: ${item.name}`);
                } catch (err2) {
                    this.setMessage(`Move error: ${err2.message}`);
                }
            }
            return true;
        }

        if (key.name === 'd') {
            this.setState({ confirm: { path: item.fullPath, name: item.name } });
            this.setState({ message: `Delete "${item.name}"? (y/n)` });
            return true;
        }

        return false;
    }

    /**
     * Recursively deletes a file or directory at the specified path and refreshes both panels.
     *
     * @param {string} fullPath - Absolute path to the target file or directory.
     */
    doDelete(fullPath) {
        try {
            fs.rmSync(fullPath, { recursive: true, force: true });
            this.leftPanel.refresh();
            this.rightPanel.refresh();
            this.setMessage('Deleted');
        } catch (err) {
            this.setMessage(`Delete error: ${err.message}`);
        }
    }

    /**
     * Renders the header bar, dual file panels, and status footer.
     *
     * @param {number} width - Available terminal width in columns.
     * @param {number} height - Available terminal height in rows.
     * @returns {string} Rendered ANSI string output.
     */
    render(width, height) {
        const { active, message, confirm } = this.state;

        const headerText =
            ` DUAL-PANE FILE MANAGER  │  Active: ${active === 'left' ? 'LEFT' : 'RIGHT'}  │  ` +
            `Tab—Switch  Enter—Open  Backspace—Up  C—Copy  M—Move  D—Delete  R—Refresh  Q—Quit`;

        const hint = confirm
            ? ` Delete "${confirm.name}"? (y/n) `
            : message
                ? ` ${message} `
                : ` ${this.leftPanel.state.cwd}   ◄─►   ${this.rightPanel.state.cwd}   1-4—Sort`;

        const header = new Box({
            height: 3,
            borderColor: ANSI.magenta,
            children: [headerText],
        });

        const body = new Flex({
            direction: 'row',
            gap: 1,
            flex: 1,
            children: [this.leftPanel, this.rightPanel],
        });

        const footer = new Box({
            height: 3,
            borderColor: ANSI.gray,
            children: [hint],
        });

        return new Flex({
            direction: 'column',
            width,
            height,
            children: [header, body, footer],
        }).render(width, height);
    }
}
