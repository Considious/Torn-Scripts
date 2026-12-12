# PDA Test Lab integration

Main from 3b7d8fc, launcher 0.4.312. Optional startup panel integration only. Existing storage code and runtime revision unchanged. Distribution, bootstrap, storage-startup and ACK checks passed. Verify the published launcher and a paired submission on a phone.

The companion cancels slink:lab:startup:1 to advertise availability. Send emits slink:lab:report:1 with a fresh request UUID and an allowlisted numeric projection of the Copy report. Flags from low to high indicate missing interface, settings failure, unresolved work, native bridge, manifest failure, cached recovery attempt, fallback and lock wait. The companion sends slink:lab:ack:1 with the request UUID after ingestion. Page events are untrusted, never grant access, and cannot authorize mutations. Confirmation is advisory. No stack traces, account IDs, storage contents or raw report strings leave the panel.

Future instrumentation proposal only, subject to separate storage approval. At existing native dispatch, wait, timeout, late settlement and recovery observation points emit a new versioned event containing only a random correlation UUID, fixed outcome enum and bounded elapsed milliseconds. Do not change queue or storage behavior.
