# make-fun-json-flattener

[![make.fun · u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/kristinwinfredgi705-ship-it/make-fun-json-flattener/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/kristinwinfredgi705-ship-it/make-fun-json-flattener/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Fastest Nested JSON Flattener to Dotted CSV: flatten a JSON array of
objects into one CSV table in pure Node — nested plain objects become
dotted columns (`a.b.c`), arrays stay as compact JSON text, and null
or missing fields are empty cells. Columns are every name any row
has, sorted in JavaScript's default string order (UTF-16 code
units); rows keep input order; a field is quoted exactly when it
holds a comma, a double quote, a line feed or a carriage return,
with inner quotes doubled; every line ends with an LF, the last one
included.

The input is read with `JSON.parse`. The walk keeps a tree of path
nodes — each caches its children by their short key, its full dotted
name, and its column's provisional index once the path has been a
leaf — so a repeated path costs one short key lookup per level
instead of building and hashing the whole dotted name for every
cell. A node holds both a column and children (the same key may be a
leaf in one row and an object in another), and a leaf's column is
resolved through an object without a prototype, so a dotted key and
the nested path of the same name share one column and `__proto__`
and `constructor` are ordinary names. Every leaf appends its index
and its finished CSV field text to two flat arrays shared by all
rows. After the walk the names are sorted and every stored index is
remapped in place to its sorted position; each row is then rendered
by dropping its cells into one reused array of empty strings and
joining it with commas in native code — or, when the table is far
wider than a row is full, by sorting the row's few cells and
building the line from the comma runs between them. The whole
program is `main.ts`, plain JavaScript with no import hop.

Repository: kristinwinfredgi705-ship-it/make-fun-json-flattener

## Run it

With Node.js 22 or later, no dependencies to install:

```sh
mkdir -p /tmp/json-flattener-in /tmp/json-flattener-out
printf '[{"id":1,"user":{"name":"Ada","age":30}},{"id":2,"user":{"name":"Bob, Jr."},"active":true}]' > /tmp/json-flattener-in/sample.in
MAKEFUN_INPUT_DIR=/tmp/json-flattener-in MAKEFUN_OUTPUT_DIR=/tmp/json-flattener-out node main.ts
cat /tmp/json-flattener-out/sample.out
```

Output:

```text
active,id,user.age,user.name
,1,30,Ada
true,2,,"Bob, Jr."
```

In grading, the input directory holds the single test file
`/input/<id>.in` and the answer is written to `/output/<id>.out`.

Entered on [make.fun](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce).
