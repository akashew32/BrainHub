# Personal topic study collections

`/roadmaps/collections` is a personal planning tool. Named lists, intentions and ordered canonical topic IDs live only in this browser. Creating, reordering, importing or deleting a collection does not award learning credit, record study time, change a bookmark or alter a lesson's mastery evidence.

## Ownership and availability

The small read-only `GET /api/roadmaps/profile` returns `{version: 1, profile: {id, name, created_at}}` using the existing canonical local-profile resolver. Its response is private and not cached. No collection content is sent to this endpoint or stored in the database. The canonical profile remains a local identity, not a new authentication system.

The browser namespace includes the normalized API location, profile ID and complete UTC creation timestamp, including its microseconds. A display-name change keeps the same namespace. A different API, profile or reused ID with a different creation timestamp does not share collections. Every save confirms the current server profile again before touching browser storage. Optional bookmark loading confirms the profile both before and after its read and only offers canonical, available topics with matching generated study URLs.

The topic catalog comes from the existing public 300-topic roadmap metadata. Live validated curriculum metadata determines whether a link is an authored lesson or a curriculum outline. A failed metadata refresh labels availability unconfirmed and leaves saved lists read-only. A server/profile/storage error likewise keeps the last acknowledged list and raw editor visible. Unknown or corrupt stored data is never silently reset or partially imported.

## Storage and concurrent editing

The version-1 store permits up to 20 uniquely named collections, each with up to 30 distinct canonical topics, an 80-character name and a 1,000-character intention. A complete store/import is bounded to 256,000 UTF-8 bytes. Collection records contain only an ID, name, intention, ordered topic keys and creation/update timestamps.

Cooperating same-origin tabs serialize writes through an exclusive browser Web Lock for the profile namespace. Inside that lock the writer checks a fresh profile, its current availability guard and the complete acknowledged store snapshot. Each successful change advances the bounded revision and uses a fresh write UUID. Comparing the full snapshot also catches same-revision forks. The written value is read back before success is announced. Browsers without write coordination expose a read-only list and export controls; they do not fall back to a racy write.

The browser's [Web Locks specification](https://w3c.github.io/web-locks/) describes the same-origin coordination used here. It coordinates this application's participating tabs; it does not make storage tamper-proof or recover browser data after the user clears it.

Refreshes, storage events, stale asynchronous profile responses and import previews do not replace a raw editor. A conflicting save requires reviewing the current saved name, intention and ordered topics, followed by an explicit decision. A collection removed elsewhere can be recovered only by explicitly saving a new copy. Editing while a save is pending preserves the later raw edits as unsaved work.

## Backups and reviewed imports

Saved lists and a valid unsaved editor can be exported separately as JSON. Export remains available for the last acknowledged data during an outage. Download URLs are revoked after use. Back up a collection before clearing browser data.

An import must be a bounded supported collection archive for the same confirmed API/profile creation identity. Unknown fields, imported URLs, learning records, unknown topics, duplicate topic IDs and unsupported schema versions are rejected. Previewing never changes storage. Nothing is selected automatically. The learner selects lists, reviews the concrete new names and ordered topics, then explicitly imports fresh copies. Existing IDs are never overwritten, colliding names receive a visible import suffix and stale profile/input/selection/store snapshots require another review. Existing server notes, bookmarks, scores, answers, frozen assignments and learning history are untouched.
