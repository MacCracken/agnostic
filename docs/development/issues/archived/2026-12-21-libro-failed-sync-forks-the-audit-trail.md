# A failed sync during an audit append leaves the trail reading `altered`

**Discovered:** 2026-12-21, by libro, after its 2.15.0 audit.
**Severity:** Medium. It takes an I/O error, but one is enough, and the verdict stays for good.
**Affects:** agnostic 0.2.1 to 0.4.6, `_agnostic_audit_record_locked` (`src/engine/audit.cyr:548`).
**Status:** Closed in 0.4.7, with libro 2.15.0.

## How it was closed

- After an append that failed, `patrastore_has` says whether the store holds the entry. Held: it is counted and shown, the
  head stays on it, the log says "audit entry stored, not synced", and the answer is 0, so a tool call it was written ahead
  of does not run. Not held, or not readable: the head goes back and the entry counts as dropped, as before.
- The head an open takes is refused only when the last entry's stored hash is no hash, 64 lowercase hex digits, and not when
  that entry fails `entry_verify`, as proposed below. libro refuses an append for the first alone. An entry whose text was
  altered keeps its place in the chain, so the one after it still links and the trail shows one break, not two.
- `tests/audit.tcyr`: `audit/failed-sync` is the test below, and `audit/damaged-head` the one for libro 2.15.0. Both fail
  without the repair.

The rest of this file is as it was filed.

## What happens

When `patrastore_append` fails, `_agnostic_audit_record_locked` puts the chain's head back on the
entry before the one that failed. That is right only if the failed entry is not in the store. The
module header (`src/engine/audit.cyr:55-58`) gives the reason it cannot be: every error patra's
INSERT returns comes before its page write, "read at 1.15.1".

**Since patra 1.16.2 that is no longer so.** An INSERT ends in `_db_hdr_commit`, which writes the
file header and syncs, after the row is written. Through 1.16.1 the INSERT ignored that result. Now
it returns `PATRA_ERR_IO` with the row in place. patra's changelog for 1.16.2 says so: "An autocommit
statement that fails this way **has been applied**".

So the failed entry is stored, and the next one names the same predecessor. The trail has a fork, and
both the check at open and `agnostic_audit_reverify` read a fork as an alteration.

patra comes with the cyrius pin. In 0.2.0 (cyrius 6.7.9, patra 1.16.0) a failed sync still did no
harm. 0.2.1 (6.7.18) has patra 1.16.6, and 0.4.6 (6.7.24) has 1.17.3.

## Measured

agnostic 0.4.6 at 009b911, in a copy: two good appends, one whose `fdatasync` answers EIO, one good
append.

| | today | with the fix |
|---|---|---|
| the failed append answers | 0 | 0 |
| entries in the store | 4 | 4 |
| `agnostic_audit_dropped()` | 1, though nothing is missing | 0 |
| `agnostic_audit_next_index()` | 3 | 4 |
| `agnostic_audit_reverify()` | 0 | 1 |
| verdict after a reopen | `altered`, one break, at index 3 | `intact` |

- Three failed syncs in a row give three breaks.
- If the very first append of a trail is the one that fails, the verdict is `restarts`.
- If no append follows in that process, nothing breaks: the next open takes the head from the store.
- patra's fault seam and failing the system call from outside the process (`ptrace`) agree.
- A failed write of the file header does the same. The run above makes 48 writes. Failing each in
  turn left an entry stored and reported as failed 4 times, once per append, and 3 of those broke the
  trail. In the 20 other cases where an append failed, the entry was not stored, and putting the head
  back was right.

## Fix

Ask the store for the entry before moving the head. This needs no re-pin. Above
`_agnostic_audit_record_locked`:

```
# 1 when the store holds the entry `e`, found by its hash; 0 when it does not; -1 when it cannot
# be read. The caller holds the audit lock.
fn _agnostic_audit_holds_locked(e): i64 {
    var db = load64(_agnostic_audit_store);
    var st = patra_prepare(db, "SELECT COUNT(*) FROM audit_entries WHERE hash = ?");
    if (st == 0) { return 0 - 1; }
    patra_bind_text(st, 0, str_data(entry_hash(e)), str_len(entry_hash(e)));
    var rs = patra_query_prepared(db, st);
    patra_finalize(st);
    if (rs == 0) { return 0 - 1; }
    var n = patra_result_get_int(rs, 0, 0);
    patra_result_free(rs);
    if (n > 0) { return 1; }
    return 0;
}
```

and in it, from the append to the end:

```
    var rc = patrastore_append(_agnostic_audit_store, e);
    if (rc != PATRA_OK && _agnostic_audit_holds_locked(e) != 1) {
        chain_set_prev_hash(_agnostic_audit_chain, entry_prev_hash(e));
        _agnostic_audit_dropped = _agnostic_audit_dropped + 1;
        agnostic_log_kv_str(SK_ERROR, "audit append failed; the trail has a gap", 40,
          "action", 6, action);
        return 0;
    }
    _agnostic_audit_appended = _agnostic_audit_appended + 1;
    _agnostic_audit_ring_put_locked(e);
    if (rc != PATRA_OK) {
        agnostic_log_kv_str(SK_ERROR, "audit entry stored, not synced", 30, "action", 6, action);
        return 0;
    }
    return 1;
```

- **It answers 0 for an entry that is stored and not synced, on purpose.** The tool journal
  (`src/engine/crew.cyr:293-321`) lets a tool run only when the answer is 1, and ADR 0040 wants the
  intent on the trail before the call. Answering 1 would let the call run on an intent that may not
  be on disk.
- **Do not compare `patrastore_len` with `at_open + appended + 1` instead.** One count that could not
  be read leaves that sum wrong, and a later append that stored nothing is then taken as stored.
- When the store cannot be read (-1), the head goes back, as today.
- The query reads the whole table under the audit lock, about 25 ms at 20,000 entries on an x86_64
  desktop, and only after an append has failed.
- Three comments say what is no longer so: lines 55-58, lines 563-566, and lines 533-536 ("the return
  is checked by nobody on purpose": the tool journal checks it).

Run on the copy: failing each of the 11 syncs and 48 writes in turn never breaks the trail, the
dropped count is exact in every case, and `tests/audit.tcyr` (with the test below) and
`tests/tools.tcyr` pass.

## When libro is re-pinned to 2.15.0

`patrastore_has(s, e)` is this query, so `_agnostic_audit_holds_locked` can go.

⚠ **2.15.0 needs one more change here.** Its store refuses an entry whose `prev_hash` is neither empty
nor a hash. agnostic takes its head from the last stored entry even when the trail is damaged. With
that entry's hash overwritten, 2.11.3 goes on recording, and 2.15.0 refuses every append, restarts
included, and with them every tool call. That is the denial of service the open avoids on purpose
(`audit.cyr:256-259`). In `_agnostic_audit_seed_head_locked`, before it sets the head:

```
    if (entry_verify(vec_get(entries, n - 1)) == 0) { return 0; }
```

The next entry then starts a new chain, which reads as a `restart` break beside the `altered` one.
Both run on the copy, with and without the guard.

## Test

`audit/failed-write` covers an entry refused before the write, which still works. This one, for
`tests/audit.tcyr`, fails today on three assertions (dropped, verdict, breaks) and passes with the
fix, on libro 2.11.3 and 2.15.0:

```
# A sync that fails after the row is written: patrastore_append answers an error, and the entry
# is in the store.
fn test_a_failed_sync_keeps_the_chain_linked() {
    test_group("audit/failed-sync");

    assert_eq(_t_fresh(), 1, "fresh store");
    agnostic_audit_record(SEV_INFO, AGNOSTIC_AUDIT_SRC, str_from("one"), str_from("k=1"));
    # patra's own fault seam: every fdatasync of this fd answers EIO while it is on.
    _pt_sync_fail_fd = _db_fd(load64(_agnostic_audit_store));
    _pt_sync_fail_skip = 0;
    _pt_sync_fail_on = 1;
    assert_eq(agnostic_audit_record(SEV_INFO, AGNOSTIC_AUDIT_SRC, str_from("two"), str_from("k=2")), 0,
      "an entry not known to be on disk answers 0");
    _pt_sync_fail_on = 0;
    agnostic_audit_record(SEV_INFO, AGNOSTIC_AUDIT_SRC, str_from("three"), str_from("k=3"));
    assert_eq(agnostic_audit_count(), 3, "and it is in the store");
    assert_eq(agnostic_audit_dropped(), 0, "so nothing was dropped");
    assert_eq(_t_reopen(), 1, "reopened");
    assert_eq(agnostic_audit_verdict(), AGNOSTIC_AV_INTACT, "the trail is intact across the failed sync");
    assert_eq(agnostic_audit_break_count(), 0, "with no break");
}
```

## Not covered

**The pages of a failed sync can still be lost**, at a power cut or when the kernel drops them. The
next append rewrites the failed entry's own page, but not the one before it, which holds the link to
it. In a simulation that put that one page back to its old state, the trail opened as `intact` and
ended before the failed entry, with every later entry missing. The "stored, not synced" line in the
log is then the only sign.

## A trail that already has this

Its mark is entries in a row that name the same predecessor (or none, at the start of the trail) and
all hash correctly: one more than the syncs that failed. An inserted entry looks the same. Each failed
sync also left an ERROR line, "audit append failed; the trail has a gap", with the action of an entry
that is in the trail. That can explain a break. It does not clear it.

## Also seen

The roadmap's patra item "an INSERT whose page write fails reports success" is done: patra 1.17.0 fixed
it, and 0.4.6 is the first agnostic release with it. None of the 48 failed writes had an entry reported
as stored that was not.
