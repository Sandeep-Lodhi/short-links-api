// Reads a simple CSV of "url,alias" rows. The alias column and a header row are optional.
// Quoted fields are not supported: a URL that contains a comma must be percent-encoded.
export const parseLinksCsv = (text) => {
  const rows = [];
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const [url = '', alias = ''] = trimmed.split(',').map((cell) => cell.trim());
    if (index === 0 && url.toLowerCase() === 'url') return;
    rows.push({ line: index + 1, url, alias: alias || undefined });
  });
  return rows;
};
