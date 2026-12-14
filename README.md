# Fastest Top-10 Word Frequency Sprint in Node

Reads the single input file from `MAKEFUN_INPUT_DIR` (fallback `/input`),
counts lowercase ASCII words separated by whitespace, and writes the ten
most frequent words to `MAKEFUN_OUTPUT_DIR` (fallback `/output`) as
`<word> <count>` lines — count descending, ties broken by ascending byte
order.

## Approach

- One pass over the raw file bytes; no string is allocated per token.
- Words are counted in a custom open-addressing hash table (interleaved
  `Int32Array` slots: hash, offset, length, count), sized to the input
  and grown at 70% load.
- A hash hit is always confirmed by comparing the full word bytes
  (backwards, so words sharing a very long prefix differ immediately),
  so hash collisions can only cost time, never correctness.
- The top ten are selected by insertion into a small sorted array,
  comparing words only when counts tie.

Run with `node main.ts` (Node 22, standard library only).
