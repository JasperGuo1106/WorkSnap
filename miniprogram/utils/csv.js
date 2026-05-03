function parseCsv(text) {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    if (ch === '"') {
      if (inQuotes && source[i + 1] === '"') {
        field += '"';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      i += 1;
      continue;
    }

    if (!inQuotes && ch === ',') {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }

    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && source[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      field = '';
      if (row.length > 1 || String(row[0] || '').trim()) {
        rows.push(row);
      }
      row = [];
      i += 1;
      continue;
    }

    field += ch;
    i += 1;
  }

  row.push(field);
  if (row.length > 1 || String(row[0] || '').trim()) {
    rows.push(row);
  }

  return rows;
}

module.exports = {
  parseCsv
};

