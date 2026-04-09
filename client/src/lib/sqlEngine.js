/**
 * In-browser SQL engine — extracted verbatim from DataDocAI monolith.
 * Supports SELECT, WHERE, GROUP BY, ORDER BY, LIMIT, aggregates.
 */

export function executeQuery(rows, columns, query) {
  // Simple in-browser query engine supporting SELECT, WHERE, GROUP BY, ORDER BY, LIMIT, aggregates
  const q = query.trim().replace(/;$/, "");
  const upperQ = q.toUpperCase();

  if (!upperQ.startsWith("SELECT")) throw new Error("Only SELECT queries are supported.");

  // Parse query parts
  const fromIdx = upperQ.indexOf("FROM");
  const whereIdx = upperQ.indexOf("WHERE");
  const groupIdx = upperQ.indexOf("GROUP BY");
  const orderIdx = upperQ.indexOf("ORDER BY");
  const limitIdx = upperQ.indexOf("LIMIT");
  const havingIdx = upperQ.indexOf("HAVING");

  // Get SELECT columns
  const selectPart = q.substring(6, fromIdx > 0 ? fromIdx : q.length).trim();

  // Get WHERE clause
  let filtered = [...rows];
  if (whereIdx > 0) {
    const whereEnd = [groupIdx, orderIdx, limitIdx, havingIdx].filter(i => i > whereIdx);
    const endIdx = whereEnd.length > 0 ? Math.min(...whereEnd) : q.length;
    const whereClause = q.substring(whereIdx + 5, endIdx).trim();
    filtered = applyWhere(filtered, whereClause);
  }

  // Parse GROUP BY
  let groupCols = [];
  if (groupIdx > 0) {
    const groupEnd = [orderIdx, limitIdx, havingIdx].filter(i => i > groupIdx);
    const endIdx = groupEnd.length > 0 ? Math.min(...groupEnd) : q.length;
    groupCols = q.substring(groupIdx + 8, endIdx).trim().split(",").map(s => s.trim());
  }

  // Parse aggregates and columns from SELECT
  const selectCols = parseSelectColumns(selectPart);

  let resultRows;
  if (groupCols.length > 0 || selectCols.some(c => c.aggregate)) {
    resultRows = applyGroupBy(filtered, groupCols, selectCols);
  } else {
    if (selectCols.length === 1 && selectCols[0].raw === "*") {
      resultRows = filtered.map(r => ({ ...r }));
    } else {
      resultRows = filtered.map(r => {
        const out = {};
        selectCols.forEach(c => { out[c.alias] = r[c.column]; });
        return out;
      });
    }
  }

  // ORDER BY
  if (orderIdx > 0) {
    const orderEnd = limitIdx > orderIdx ? limitIdx : q.length;
    const orderClause = q.substring(orderIdx + 8, orderEnd).trim();
    const orderParts = orderClause.split(",").map(s => {
      const parts = s.trim().split(/\s+/);
      return { col: parts[0], desc: (parts[1] || "").toUpperCase() === "DESC" };
    });
    resultRows.sort((a, b) => {
      for (const { col, desc } of orderParts) {
        const av = a[col], bv = b[col];
        const an = Number(av), bn = Number(bv);
        let cmp = 0;
        if (!isNaN(an) && !isNaN(bn)) cmp = an - bn;
        else cmp = String(av || "").localeCompare(String(bv || ""));
        if (cmp !== 0) return desc ? -cmp : cmp;
      }
      return 0;
    });
  }

  // LIMIT
  if (limitIdx > 0) {
    const limitVal = parseInt(q.substring(limitIdx + 5).trim());
    if (!isNaN(limitVal)) resultRows = resultRows.slice(0, limitVal);
  }

  const resultColumns = resultRows.length > 0 ? Object.keys(resultRows[0]) :
    selectCols.map(c => c.alias);

  return { rows: resultRows, columns: resultColumns };
}

function parseSelectColumns(selectPart) {
  const cols = [];
  const parts = splitSelectParts(selectPart);

  parts.forEach(part => {
    const p = part.trim();
    const aggMatch = p.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*(\*|[\w.]+)\s*\)(?:\s+(?:AS\s+)?(\w+))?$/i);
    if (aggMatch) {
      const fn = aggMatch[1].toUpperCase();
      const col = aggMatch[2];
      const alias = aggMatch[3] || `${fn.toLowerCase()}_${col}`;
      cols.push({ aggregate: fn, column: col, alias, raw: p });
    } else {
      const aliasMatch = p.match(/^([\w.]+)(?:\s+(?:AS\s+)?(\w+))?$/i);
      if (aliasMatch) {
        cols.push({ column: aliasMatch[1], alias: aliasMatch[2] || aliasMatch[1], raw: p });
      } else {
        cols.push({ column: p, alias: p, raw: p });
      }
    }
  });
  return cols;
}

function splitSelectParts(selectPart) {
  const parts = [];
  let depth = 0, current = "";
  for (const ch of selectPart) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current);
  return parts;
}

function applyWhere(rows, clause) {
  // Support basic conditions: =, !=, >, <, >=, <=, LIKE, AND, OR
  return rows.filter(row => evaluateCondition(row, clause));
}

function evaluateCondition(row, clause) {
  const c = clause.trim();

  // Handle OR
  const orParts = splitLogical(c, " OR ");
  if (orParts.length > 1) return orParts.some(p => evaluateCondition(row, p));

  // Handle AND
  const andParts = splitLogical(c, " AND ");
  if (andParts.length > 1) return andParts.every(p => evaluateCondition(row, p));

  // Basic comparison
  const ops = [">=", "<=", "!=", "<>", "=", ">", "<"];
  for (const op of ops) {
    const idx = c.indexOf(op);
    if (idx > 0) {
      const left = c.substring(0, idx).trim();
      const right = c.substring(idx + op.length).trim().replace(/^'|'$/g, "").replace(/^"|"$/g, "");
      const val = row[left];
      const numVal = Number(val), numRight = Number(right);
      const useNum = !isNaN(numVal) && !isNaN(numRight);

      switch (op) {
        case "=": return useNum ? numVal === numRight : String(val).toLowerCase() === right.toLowerCase();
        case "!=": case "<>": return useNum ? numVal !== numRight : String(val).toLowerCase() !== right.toLowerCase();
        case ">": return useNum ? numVal > numRight : false;
        case "<": return useNum ? numVal < numRight : false;
        case ">=": return useNum ? numVal >= numRight : false;
        case "<=": return useNum ? numVal <= numRight : false;
      }
    }
  }

  // LIKE
  const likeMatch = c.match(/^(\w+)\s+LIKE\s+'(.+)'$/i);
  if (likeMatch) {
    const val = String(row[likeMatch[1]] || "").toLowerCase();
    const pattern = likeMatch[2].toLowerCase().replace(/%/g, ".*");
    return new RegExp(`^${pattern}$`).test(val);
  }

  return true;
}

function splitLogical(clause, separator) {
  const parts = [];
  let depth = 0, current = "";
  const sepUpper = separator.toUpperCase();
  const upper = clause.toUpperCase();

  for (let i = 0; i < clause.length; i++) {
    if (clause[i] === "(") depth++;
    if (clause[i] === ")") depth--;
    if (depth === 0 && upper.substring(i, i + sepUpper.length) === sepUpper) {
      parts.push(current);
      current = "";
      i += sepUpper.length - 1;
    } else {
      current += clause[i];
    }
  }
  if (current.trim()) parts.push(current);
  return parts.length > 1 ? parts : [clause];
}

function applyGroupBy(rows, groupCols, selectCols) {
  const groups = {};
  rows.forEach(row => {
    const key = groupCols.map(c => row[c]).join("|||");
    if (!groups[key]) groups[key] = { keyValues: groupCols.map(c => row[c]), rows: [] };
    groups[key].rows.push(row);
  });

  return Object.values(groups).map(group => {
    const out = {};
    groupCols.forEach((c, i) => { out[c] = group.keyValues[i]; });
    selectCols.forEach(c => {
      if (c.aggregate) {
        const vals = group.rows.map(r => c.column === "*" ? 1 : Number(r[c.column])).filter(v => !isNaN(v));
        switch (c.aggregate) {
          case "COUNT": out[c.alias] = c.column === "*" ? group.rows.length : vals.length; break;
          case "SUM": out[c.alias] = vals.reduce((a, b) => a + b, 0); break;
          case "AVG": out[c.alias] = vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : 0; break;
          case "MIN": out[c.alias] = vals.length ? Math.min(...vals) : 0; break;
          case "MAX": out[c.alias] = vals.length ? Math.max(...vals) : 0; break;
        }
      } else if (!groupCols.includes(c.column)) {
        out[c.alias] = group.rows[0]?.[c.column];
      }
    });
    return out;
  });
}
