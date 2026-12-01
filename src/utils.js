/**
 * @fileoverview Utility functions for formatting file sizes and timestamps.
 */

/**
 * Formats a byte count into a human-readable string with binary units (B, KB, MB, GB, TB).
 *
 * @param {number|null|undefined} bytes - Size in bytes.
 * @returns {string} Formatted size string (e.g., `"1.5 MB"`), or an empty string if input is nullish.
 */
export function formatSize(bytes) {
    if (bytes === undefined || bytes === null) return '';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let size = bytes;
    let u = 0;
    while (size >= 1024 && u < units.length - 1) {
        size /= 1024;
        u++;
    }
    return u === 0 ? `${size} ${units[u]}` : `${size.toFixed(1)} ${units[u]}`;
}

/**
 * Formats a UNIX timestamp in milliseconds into a `DD.MM.YYYY HH:mm` date-time string.
 *
 * @param {number} ms - Timestamp in milliseconds since the UNIX epoch.
 * @returns {string} Formatted date-time string, or `"-"` if timestamp is falsy.
 */
export function fmtDate(ms) {
    if (!ms) return '-';
    const d = new Date(ms);
    const pad2 = (n) => String(n).padStart(2, '0');
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
