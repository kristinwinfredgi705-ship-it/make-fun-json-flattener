// Fastest Nested JSON Flattener to Dotted CSV
//
// Reads the only file in the input directory (MAKEFUN_INPUT_DIR, else
// /input): a JSON array of row objects. Nested plain objects are
// flattened into dotted column names (a.b.c); arrays stay as compact
// JSON text; null and missing fields are empty cells. Writes the CSV
// table to the matching .out file in the output directory
// (MAKEFUN_OUTPUT_DIR, else /output): the sorted column names as the
// header line, then one line per row in input order, LF line ends
// (including after the last line), and a field quoted exactly when it
// holds a comma, a double quote, a line feed or a carriage return,
// with inner double quotes doubled.
//
// The input is read with JSON.parse, which the rules' own timings
// show beating a hand-written scanner on these tests. The walk keeps
// a tree of path nodes: each node caches its children by their short
// key, its full dotted name, and — once the path is seen as a leaf —
// its column's provisional index. So a repeated path costs one short
// key lookup per level instead of building and hashing the whole
// dotted name again for every cell, which is where deep or long-keyed
// inputs spend their time. A node can hold both a column and
// children, because the same key may be a leaf in one row and an
// object in another; and a leaf's column is resolved through a
// name-to-index object without a prototype the first time a node is
// a leaf, so a dotted key and the nested path of the same name share
// one column, and keys like __proto__ and constructor are ordinary
// names. Every leaf appends its provisional index and its finished
// CSV field text to two flat arrays shared by all rows (row
// boundaries are offsets into them), so no per-row container is
// allocated.
//
// After the walk the column names are sorted with JavaScript's
// default string order (UTF-16 code units) and every stored index is
// remapped in place to its sorted position. Rows are then rendered
// one of two ways, chosen by shape. Ordinarily each row drops its
// cells into one reused array of empty strings and joins it with
// commas in native code, clearing just the slots that row used. But
// when the table is far wider than a row is full (more than forty
// columns per cell in an average row), joining hundreds of empty
// strings per row costs more than the cells themselves, so the row's
// few cells are insertion-sorted by position and the line is built
// from comma runs between them. Local timings put the tree walk and
// the sparse rendering well ahead of building every dotted name and
// joining every row: about a third faster on the practice example,
// and several times faster on deeply nested rows.
//
// This file is the entrypoint make.fun runs (`node main.ts`); it is
// plain JavaScript, so Node's type stripping has nothing to strip,
// and keeping the program here rather than behind an import saves a
// module load on every timed run.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const names = readdirSync(inputDir);
let inputName = names[0];
for (let i = 0; i < names.length; i++) {
  if (names[i].endsWith('.in')) {
    inputName = names[i];
    break;
  }
}

const rows = JSON.parse(readFileSync(inputDir + '/' + inputName, 'utf8'));

// A field is quoted exactly when it holds one of these four.
const NEEDS_QUOTES = /[,"\n\r]/;

// Doubling quotes is a second scan; skip it when there is no quote
// to double (the common comma-or-newline-only field).
const escapeField = (text) =>
  !NEEDS_QUOTES.test(text)
    ? text
    : '"' + (text.indexOf('"') < 0 ? text : text.replaceAll('"', '""')) + '"';

const columns = []; // column names in first-seen (provisional) order
const columnIndex = Object.create(null); // name -> provisional index
const cellColumns = []; // every row's leaf provisional indices
const cellTexts = []; // the matching finished CSV field texts
const rowStarts = []; // offset into the two arrays where each row begins

// A path node is [children, column, name]: children maps a short key
// to the node below it, column is this path's provisional column
// index once it has been a leaf (-1 until then), and name is the
// full dotted name (null only at the root, so even an empty key
// would join correctly).
const root = [Object.create(null), -1, null];

function walk(object, node) {
  const children = node[0];
  for (const key in object) {
    const value = object[key];
    let child = children[key];
    if (child === undefined) {
      child = [
        Object.create(null),
        -1,
        node[2] === null ? key : node[2] + '.' + key,
      ];
      children[key] = child;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      // A nested plain object contributes only its own leaves; an
      // empty one contributes nothing and names no column.
      walk(value, child);
      continue;
    }
    let index = child[1];
    if (index < 0) {
      index = columnIndex[child[2]];
      if (index === undefined) {
        index = columns.length;
        columnIndex[child[2]] = index;
        columns.push(child[2]);
      }
      child[1] = index;
    }
    cellColumns.push(index);
    // Numbers and booleans: String() writes a number exactly as
    // JSON.stringify does (1e+21, 1e-7, 0.000001, -2.5), and neither
    // can hold a character that needs quoting.
    cellTexts.push(
      value === null
        ? ''
        : Array.isArray(value)
          ? escapeField(JSON.stringify(value))
          : typeof value === 'string'
            ? escapeField(value)
            : '' + value,
    );
  }
}

for (let i = 0; i < rows.length; i++) {
  rowStarts.push(cellColumns.length);
  walk(rows[i], root);
}
rowStarts.push(cellColumns.length);

// Default sort: UTF-16 code units over the whole dotted name. The
// remap turns a provisional index into its sorted position; it is
// filled from the still-intact name-to-provisional map, then applied
// to every stored cell once, so rendering never looks a name or a
// remap up again.
columns.sort();
const columnCount = columns.length;
const remap = new Int32Array(columnCount);
const headerCells = new Array(columnCount);
for (let i = 0; i < columnCount; i++) {
  remap[columnIndex[columns[i]]] = i;
  headerCells[i] = escapeField(columns[i]);
}
for (let i = 0; i < cellColumns.length; i++) {
  cellColumns[i] = remap[cellColumns[i]];
}

const lines = [headerCells.join(',')];
if (columnCount * rows.length > cellColumns.length * 40) {
  // Far wider than a row is full: sort each row's few cells by
  // position (insertion sort; segments are short) and build the
  // line from the comma runs between them instead of joining a
  // whole row of mostly empty strings. `previous` starts at 0, so
  // the first cell's run is exactly its position in commas, and an
  // empty row falls through to the trailing run of columnCount - 1.
  for (let r = 0; r < rows.length; r++) {
    const start = rowStarts[r];
    const end = rowStarts[r + 1];
    for (let i = start + 1; i < end; i++) {
      const position = cellColumns[i];
      const text = cellTexts[i];
      let j = i - 1;
      while (j >= start && cellColumns[j] > position) {
        cellColumns[j + 1] = cellColumns[j];
        cellTexts[j + 1] = cellTexts[j];
        j--;
      }
      cellColumns[j + 1] = position;
      cellTexts[j + 1] = text;
    }
    let line = '';
    let previous = 0;
    for (let i = start; i < end; i++) {
      line += ','.repeat(cellColumns[i] - previous) + cellTexts[i];
      previous = cellColumns[i];
    }
    line += ','.repeat(columnCount - 1 - previous);
    lines.push(line);
  }
} else {
  const cells = new Array(columnCount).fill('');
  for (let r = 0; r < rows.length; r++) {
    const start = rowStarts[r];
    const end = rowStarts[r + 1];
    for (let i = start; i < end; i++) {
      cells[cellColumns[i]] = cellTexts[i];
    }
    lines.push(cells.join(','));
    for (let i = start; i < end; i++) {
      cells[cellColumns[i]] = '';
    }
  }
}

const outputName = inputName.endsWith('.in')
  ? inputName.slice(0, -3) + '.out'
  : inputName + '.out';
writeFileSync(outputDir + '/' + outputName, lines.join('\n') + '\n');
