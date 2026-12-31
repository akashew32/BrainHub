# Personal Notes Library: ownership and recovery review

`/roadmaps/notes` searches the existing browser lesson-note namespace and the current installation's owned profile notes. It joins copies by the complete `subject:topic` identity and derives subject/stage context from public canonical metadata. Thus probability and discrete-math `stars-and-bars` remain distinct. An identity outside the current catalog stays readable and recoverable without an inferred lesson/editor URL.

## Separate sources and stable reviews

Browser notes belong to the browser/site origin. They are never attributed to whichever local profile is currently selected. Profile notes carry their actual durable local owner identity and note revision. The library reuses `readDeviceLessonNotes` for browser enumeration and the existing owned profile-note list endpoint for profile copies; it does not introduce another notes table, schema or API resource.

Source states distinguish loading, successfully read, unavailable and uninitialized. A failed, malformed or interrupted read is unknown, not a successful empty collection. An absent established profile also means unknown owned profile-note state. A previously successful read remains available for recovery, explicitly marked unconfirmed. One source's failure does not hide the other source.

Search, subject, stage, source and comparison filters operate on loaded/retained copies. Results are paginated in groups of twenty. Publication labels use the existing validated curriculum hook; unavailable publication metadata never turns a note into an outline or hides its text. Search changes stay in component state instead of placing private note queries in the browser URL.

Opening a review explicitly pins its two source snapshots and initializes a visit-only recovery draft. Each reviewed identity keeps its own draft across filtering, source refreshes, closing/reopening and other reviews. Later browser text, profile owner identity, note presence, revision or exact text changes are flagged; they never replace the pinned snapshots or draft. Reviewing the latest loaded copies is another explicit action and keeps the draft. Replacing the recovery draft from a reviewed copy is explicit and affects only that visit-local draft.

Copies are compared exactly, including empty strings and whitespace. Missing and saved-empty copies are distinct. Matching text is described as a comparison of reviewed/read snapshots, never as proof of synchronization or save time. The library does not save, upload, merge, delete or replace note text, and does not import grades, mastery or study time.

## Passive owned list option

The original `GET /api/roadmaps/profile-notes` called `resolve_local_user`, which can create an identity on first read. Review therefore added the narrow `existing_only=true` option to that same route/service, preserving default/false behavior and the original default response shape.

The option reuses the exact `read_local_user` helper shared with the stage-coverage work: only an established singleton mapping determines the owner; no user is inferred from unrelated rows. An absent mapping returns `{version:1, profile_state:"uninitialized", profile:null, items:[]}`. An established owner returns `profile_state:"available"` with the existing exact note serialization. The frontend requires this explicit passive response contract and requests the option with no-store GET and a twelve-second timeout.

The passive path does not bootstrap, autoflush, commit or repair identity. Pending caller ORM mutations are rejected without flushing, rollback or overwriting unflushed note text. SQL read failures return a private no-store 503 with unknown-state language and no driver/private-note details. Existing guarded single-note review/save/copy endpoints remain unchanged. No migration is needed.

The full app also requires the shared passive provider shell from the coverage work. It must preserve provider/assessment instances while suppressing background initialization, cache writes and queued flush starts on exactly `/roadmaps/notes`, `/roadmaps/coverage` and `/roadmaps/reference`. Query editor mode has the same pathname. This isolated library review does not claim that the older baseline provider layout is already passive; integration must include that shared patch.

## Explicit protected editor entry

The audit found that outline and unavailable lesson pages can omit their embedded note controls. The notes page therefore offers an explicit new-tab `/roadmaps/notes?edit=subject:topic` entry validated against all 300 canonical identities. It mounts the existing `LessonNotes` and `ProfileLessonNotes` components, independently of teaching/assessment publication. Repeated, malformed or archived identities do not open an editor.

This mode preserves existing browser storage conflict checks, raw editor state and profile owner/revision protections. Typing attempts the normal browser save; profile review, save and copy remain explicit. A recovery draft is not transferred automatically. The original library tab remains available while the user reviews/downloads/copies the desired text. Existing lesson workspaces are not replaced or remounted by the new navigation links; learning, roadmap, lesson and embedded-note entry points open a separate tab.

## Exact recovery downloads

TXT contains only the current recovery draft. JSON contains the pinned lesson identity, browser scope, reviewed copies/owner/revision and visit-only draft, with explicit unsaved flags. It projects no arbitrary server fields or learning results and has no automatic import operation. Full owned learning exports remain available through the existing data controls.

Whitespace, tabs, CRLF, emoji, NUL and arbitrary literal markup are not trimmed, evaluated or reformatted in the data model. TXT uses a UTF-8 Blob with transparent line endings. Browser Blob construction sanitizes unpaired surrogate code units, so TXT is refused for that case and JSON is offered to preserve the original code units through escaping. [MDN Blob constructor](https://developer.mozilla.org/en-US/docs/Web/API/Blob/Blob)

Downloads use an explicit temporary anchor with the download attribute and a Blob URL. Success wording says that a download was prepared and asks the user to confirm the browser's file; it does not claim that a disk save completed. [MDN anchor download property](https://developer.mozilla.org/en-US/docs/Web/API/HTMLAnchorElement/download)

The temporary anchor and object URL are cleaned up after success or failure. A failure retains the recovery draft and offers manual copying/retry; editing the draft clears any earlier download-prepared status. [MDN object URL release](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static)

## Verification and review improvements

The implementation was reviewed for canonical identity collisions, unknown-versus-empty state, owner/revision drift, archived copies, raw text preservation, query editor policy and request lifetime. Review improved pinned-snapshot wording, callback cleanup for stale requests, malformed-Unicode recovery and first-view identity passivity. A read-only review by the coverage author identified the original list's bootstrap behavior; the resulting passive option has explicit SQL-level regression checks.

The new frontend suites contain **72 cases**: 33 model/protocol, 26 real interactions/hydration and 13 actual route/navigation cases. They cover exact joins and stages, filters and pagination, independent failures/retry, uninitialized owner, retained prior reads, profile switches and same-text revision changes, browser storage events, recovery draft retention, plain-text/JSON payloads, download failure, literal markup, labels/focus, Strict Mode, pending-request serialization, stale unmounted responses and actual parsed-HTML hydration. Tests use only disposable jsdom storage, mock requests and captured Blob payloads.

All eight related frontend suites pass **165 cases**, including existing browser/profile conflict and portability flows. Full TypeScript, scoped ESLint with zero warnings and scoped Prettier pass. The backend's ten new API/service cases and existing profile-note/local-owner suites pass **58 cases**. SQL event tracing proves no DML, DDL or commit for passive reads, including fresh/unmapped/established owners; old default behavior remains covered. Changed Python passes Ruff and the full application passes mypy (58 files).

The author did not run servers, a production build, a browser against real notes, migrations or remote writes. Parent integration owns full provider-shell checks, production build/browser review and GitHub delivery. Exact files, commands and overlap notes are recorded in the isolated handoff.
