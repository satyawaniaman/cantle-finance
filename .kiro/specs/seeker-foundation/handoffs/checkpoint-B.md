## Checkpoint B: primitives and runtime
- Done_Gate on merged tree (seeker/): typecheck ✅ · lint ✅ · format:check ✅ · test ✅ (71 passed, 0 failed, 128 expect() calls, 5 files)
- Fixes: none needed; no wave-3 file changed at the checkpoint.
- 1.3 smoke: GO for klend-sdk 12.0.0, @jup-ag/lend/borrow 0.3.0, @jup-ag/lend-read 0.0.14, @solana/kit-v2 alias 2.3.0, and kit/compat/web3.js. No fallback re-carding of 15.1 or 16.1.
- Ticked: 7.2, 8.2, 11, 11.1, 12.1, 12.2, 13.1, 13.3, 14.
- Not ticked: optional property tests (9.2, 10.2, 12.4, ...) were skipped. 12.3, 13.2, and parents 12 and 13 were left unticked, per the checkpoint instruction.
- Note: `bun test` prints its summary but the process does not exit on its own in this shell. Results were read from the output.
