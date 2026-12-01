import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import { Component, Box, ANSI, truncateAnsi, padRight, padLeft } from 'tiny-tui';

import { formatSize, fmtDate } from './utils.js';

/**
 * Single directory listing panel for the terminal file manager.
 * Handles directory reading, sorting, scrolling, selection history,
 * and keyboard navigation within a directory tree.
 *
 * @extends Component
 */
export class FilePanel extends Component {
    /**
     * Creates a new FilePanel instance.
     *
     * @param {Object} [props={}] - Component properties.
     * @param {string} [props.cwd] - Initial working directory path (defaults to user home directory).
     * @param {boolean} [props.active=false] - Whether this panel is initially focused.
     */
    constructor(props = {}) {
        super(props);

        /**
         * Panel state.
         * @type {{
         *   cwd: string,
         *   items: Array<Object>,
         *   selectedIndex: number,
         *   scrollOffset: number,
         *   active: boolean,
         *   sortBy: 'name'|'size'|'date'|'type',
         *   sortDir: 'asc'|'desc'
         * }}
         */
        this.state = {
            cwd: props.cwd || os.homedir(),
            items: [],
            selectedIndex: 0,
            scrollOffset: 0,
            active: Boolean(props.active),
            sortBy: 'name',
            sortDir: 'asc',
        };

        /**
         * Cache storing cursor and scroll positions per visited directory path.
         * @type {Map<string, { selectedIndex: number, scrollOffset: number }>}
         */
        this.dirPositions = new Map();
        this.refresh();
    }

    /**
     * Saves the current selection index and scroll offset for the active directory.
     */
    savePosition() {
        const { cwd, selectedIndex, scrollOffset } = this.state;
        this.dirPositions.set(cwd, { selectedIndex, scrollOffset });
    }

    /**
     * Restores the previously saved cursor and scroll position for a given directory,
     * or resets both to 0 if the directory has not been visited yet.
     *
     * @param {string} cwd - Directory path to restore position for.
     */
    restorePosition(cwd) {
        const saved = this.dirPositions.get(cwd);
        if (saved) {
            this.setState({ selectedIndex: saved.selectedIndex, scrollOffset: saved.scrollOffset });
        } else {
            this.setState({ selectedIndex: 0, scrollOffset: 0 });
        }
    }

    /**
     * Reads the current directory from disk, collects file metadata (size, mtime, type, permissions),
     * prepends the parent directory entry (`..`) when not at root, and sorts the entries.
     */
    refresh() {
        const cwd = this.state.cwd;
        let entries;
        try {
            entries = fs.readdirSync(cwd, { withFileTypes: true });
        } catch (err) {
            this.setState({
                items: [{ name: `Read error: ${err.message}`, size: '', isDir: false, mark: ' ' }],
                selectedIndex: 0,
            });
            return;
        }

        const rows = [];

        // Add parent directory entry ('..') unless already at filesystem root
        if (path.dirname(cwd) !== cwd) {
            rows.push({
                name: '..',
                mark: '',
                size: '',
                sizeBytes: 0,
                mtime: 0,
                type: 'dir',
                isDir: true,
                fullPath: path.dirname(cwd),
            });
        }

        entries.forEach((entry) => {
            const full = path.join(cwd, entry.name);
            let mark = ' ';
            let sizeStr = '';
            let sizeBytes = 0;
            let mtime = 0;
            let type = 'file';

            if (entry.isDirectory()) {
                sizeStr = '<dir>';
                sizeBytes = 0;
                type = 'dir';
                try {
                    const st = fs.statSync(full);
                    mtime = st.mtimeMs;
                } catch { /* ignore stat errors */ }
            } else if (entry.isSymbolicLink()) {
                mark = '@';
                type = 'link';
                try {
                    const st = fs.statSync(full);
                    sizeStr = formatSize(st.size);
                    sizeBytes = st.size;
                    mtime = st.mtimeMs;
                } catch { /* ignore stat errors */ }
            } else {
                try {
                    const st = fs.statSync(full);
                    sizeStr = formatSize(st.size);
                    sizeBytes = st.size;
                    mtime = st.mtimeMs;
                    if (st.mode & 0o111) mark = '*';
                } catch { /* ignore stat errors */ }
            }

            rows.push({
                name: entry.name,
                mark,
                size: sizeStr,
                sizeBytes,
                mtime,
                type,
                isDir: entry.isDirectory(),
                fullPath: full,
            });
        });

        const { sortBy, sortDir } = this.state;
        const dir = sortDir === 'desc' ? -1 : 1;

        // Keep '..' pinned at the top by excluding it from sorting
        const dotDotIdx = rows.findIndex((r) => r.name === '..');
        const dotDot = dotDotIdx >= 0 ? rows.splice(dotDotIdx, 1)[0] : null;

        rows.sort((a, b) => {
            // Directories always appear above files when sorting by name
            if (sortBy === 'name') {
                if (a.isDir !== b.isDir) return b.isDir - a.isDir;
                return a.name.localeCompare(b.name) * dir;
            }
            if (sortBy === 'size') return (a.sizeBytes - b.sizeBytes) * dir;
            if (sortBy === 'date') return (a.mtime - b.mtime) * dir;
            if (sortBy === 'type') {
                if (a.type !== b.type) return a.type.localeCompare(b.type) * dir;
                return a.name.localeCompare(b.name) * dir;
            }
            return 0;
        });

        if (dotDot) rows.unshift(dotDot);

        const idx = Math.min(this.state.selectedIndex, Math.max(0, rows.length - 1));
        this.setState({ items: rows, selectedIndex: idx });
    }

    /**
     * Returns the currently highlighted file or directory item.
     *
     * @returns {Object|null} Selected item object, or `null` if the list is empty.
     */
    selected() {
        const { items, selectedIndex } = this.state;
        if (!items.length) return null;
        return items[selectedIndex];
    }

    /**
     * Enters the currently selected directory, or navigates up if `'..'` is selected.
     * Does nothing if the selected item is a regular file.
     */
    enterSelected() {
        const item = this.selected();
        if (!item) return;
        if (item.name === '..') {
            this.goUp();
            return;
        }
        if (!item.isDir) return;
        this.savePosition();
        this.setState({ cwd: item.fullPath });
        this.restorePosition(item.fullPath);
        this.refresh();
    }

    /**
     * Navigates up one level to the parent directory.
     */
    goUp() {
        const parent = path.dirname(this.state.cwd);
        if (parent === this.state.cwd) return;
        this.savePosition();
        this.setState({ cwd: parent });
        this.restorePosition(parent);
        this.refresh();
    }

    /**
     * Moves the selection cursor vertically by a relative offset.
     *
     * @param {number} delta - Number of rows to move (negative for up, positive for down).
     */
    moveSelection(delta) {
        const { items, selectedIndex } = this.state;
        if (!items.length) return;
        const next = Math.min(Math.max(0, selectedIndex + delta), items.length - 1);
        if (next === selectedIndex) return;
        this.setState({ selectedIndex: next });
    }

    /**
     * Processes keyboard navigation and sorting shortcuts when the panel is active.
     *
     * Supported keys:
     * - `up` / `down`: Move selection cursor
     * - `return`: Enter selected directory
     * - `backspace`: Go to parent directory
     * - `1`–`4`: Sort by name, size, date, or type
     *
     * @param {Object} key - Parsed key event object.
     * @param {string} key.name - Name of the pressed key.
     */
    handleKey(key) {
        if (!this.state.active) return;
        if (!key) return;
        if (key.name === 'up') { this.moveSelection(-1); return; }
        if (key.name === 'down') { this.moveSelection(1); return; }
        if (key.name === 'return') { this.enterSelected(); return; }
        if (key.name === 'backspace') { this.goUp(); return; }
        if (key.name === '1') { this.setSort('name'); return; }
        if (key.name === '2') { this.setSort('size'); return; }
        if (key.name === '3') { this.setSort('date'); return; }
        if (key.name === '4') { this.setSort('type'); return; }
    }

    /**
     * Updates the sort field and toggles direction if the same field is already active.
     *
     * @param {'name'|'size'|'date'|'type'} by - Column field to sort by.
     */
    setSort(by) {
        if (this.state.sortBy === by) {
            this.setState({ sortDir: this.state.sortDir === 'asc' ? 'desc' : 'asc' });
        } else {
            this.setState({ sortBy: by, sortDir: 'asc' });
        }
        this.refresh();
    }

    /**
     * Renders the bordered panel box, column headers, and visible file rows.
     *
     * @param {number} availWidth - Available panel width in columns.
     * @param {number} availHeight - Available panel height in rows.
     * @returns {string} Rendered ANSI string output.
     */
    render(availWidth, availHeight) {
        const { items, selectedIndex, scrollOffset: stateOffset, cwd, sortBy, sortDir } = this.state;
        const innerHeight = Math.max(3, availHeight - 2);
        const innerWidth = Math.max(10, availWidth - 4);

        // Column widths for content (excluding selection marker and inter-column padding)
        const sizeCol = 10;
        const dateCol = 17;
        const typeCol = 6;
        const betweenCols = 3; // Spaces between the 4 columns
        const markerW = 2;     // Fixed prefix width: '  ' or '► '
        let nameCol = innerWidth - markerW - sizeCol - dateCol - typeCol - 3 * betweenCols;
        if (nameCol < 5) nameCol = 5;

        const dirArrow = sortDir === 'asc' ? '▲' : '▼';
        const sortName = { name: 'Name', size: 'Size', date: 'Date', type: 'Type' }[sortBy] || 'Name';

        const headerLine = ANSI.bold(
            '  ' +
            padRight(truncateAnsi(sortName + ' ' + dirArrow, nameCol), nameCol) +
            ' '.repeat(betweenCols) +
            padRight(truncateAnsi('Size', sizeCol), sizeCol) +
            ' '.repeat(betweenCols) +
            padRight(truncateAnsi('Modified', dateCol), dateCol) +
            ' '.repeat(betweenCols) +
            padRight(truncateAnsi('Type', typeCol), typeCol)
        );

        // File rows (column header occupies 1 line inside the Box)
        const maxFileRows = Math.max(1, innerHeight - 1);
        let offset = Math.min(stateOffset, Math.max(0, items.length - maxFileRows));
        if (selectedIndex < offset) offset = selectedIndex;
        if (selectedIndex >= offset + maxFileRows) offset = selectedIndex - maxFileRows + 1;
        offset = Math.max(0, offset);
        this.state.scrollOffset = offset;

        const lines = [headerLine];
        const visible = items.slice(offset, offset + maxFileRows);
        visible.forEach((item, i) => {
            const idx = offset + i;
            const isSel = idx === selectedIndex;

            // Fixed-width prefix prevents horizontal shifting when moving the cursor.
            // Arrow marker is shown only on the active panel's selected row.
            const isActive = this.state.active;
            const prefix = isSel && isActive ? ANSI.cyan('►') + ' ' : '  ';

            const displayName = item.isDir ? '/' + item.name : item.name + item.mark;
            const name = padRight(truncateAnsi(displayName, nameCol), nameCol);
            const size = padLeft(item.size, sizeCol);
            const date = padRight(fmtDate(item.mtime), dateCol);
            const type = padRight(item.type, typeCol);

            const raw =
                name +
                ' '.repeat(betweenCols) +
                size +
                ' '.repeat(betweenCols) +
                date +
                ' '.repeat(betweenCols) +
                type;

            // Full-row background highlight (Midnight Commander style), visible on both panels
            const label = isSel ? ANSI.bold.bgBlue(raw) : raw;
            lines.push(`${prefix}${label}`);
        });

        const title = cwd.length > availWidth - 6 ? `…${cwd.slice(-(availWidth - 8))}` : cwd;
        return new Box({
            width: availWidth,
            height: availHeight,
            borderColor: this.state.active ? ANSI.cyan : ANSI.white,
            title: ` ${title} `,
            children: lines,
        }).render(availWidth, availHeight);
    }
}
