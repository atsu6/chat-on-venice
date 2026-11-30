/**
 * Service worker: the only part of the extension that talks to the app.
 *
 * The pairing token lives here and in chrome.storage.local, never in a content
 * script and never in the page. A content script that were somehow compromised can
 * ask this worker to post observations about the page it is already reading; it
 * cannot read the token, cannot reach the app on its own (the app refuses a
 * https://chatgpt.com origin), and there is no message that makes the app touch a
 * file, run a command or change a permission.
 *
 * Discovery is a scan of five fixed loopback ports for a /hello that identifies the
 * app. Nothing is broadcast and nothing listens.
 *
 * This worker also owns the observation journal. A content script lives only as long as
 * its page: a reload, a navigation or a crash takes its memory with it, and ChatGPT
 * virtualises old turns, so what is gone is often gone for good. So a content script
 * hands an observation over immediately and the durable copy lives here, in
 * chrome.storage.session — which survives this worker being shut down (Chrome does that
 * after seconds of idling) and dies with the browser, which is the right lifetime for a
 * record the app has not accepted yet.
 */

import { createBrowserControl } from './browser-control.js';
import { createActiveTabs } from './active-tabs.js';
import { createVeniceAppTransport } from './venice-app-transport.js';
// Side-effect import: CLF_I18N serves catalogs to content scripts, which cannot read them.
import './i18n.js';

const activeTabs = globalThis.chrome?.debugger ? createActiveTabs(chrome) : null;

// The app's Auto order (src/shared/browser-bridge.ts): the primary range, then two fallback ranges
// for when Windows reserves 8765-8769 (#1314). Refused local ports fail at once, so scanning is cheap.
const PORTS = [8765, 8766, 8767, 8768, 8769, 18765, 18766, 18767, 18768, 18769, 38765, 38766, 38767, 38768, 38769];
const HELLO_TIMEOUT_MS = 1200;
const REQUEST_TIMEOUT_MS = 10_000;
/**
 * A page's reason for releasing an input before Send: one of its own short codes, some naming what
 * moved the turn ("turn-progressed by app-tool_call"). Free text never travels (#820, #1787).
 */
/** A journal receipt follows durable session writes, which can outlast an ordinary read. */
const EVENTS_REQUEST_TIMEOUT_MS = 60_000;


/** The reason a deadline aborts with, so it is a fact the caller can act on rather than prose. */
const TIMED_OUT = 'the app took too long to answer';
/** Bumped only when the request/response shape changes; the app compares it. */
const BRIDGE_PROTOCOL = 15;
/** Browser-owned presentation preferences also exposed by the popup. */
const RENDER_STREAM_KEY = 'renderStreamEnabled';
const SHOW_TIMES_KEY = 'showStreamTimes';
let companionDiagnosticsFlight = null;

/**
 * Journal caps. The byte figure is what actually matters — chrome.storage.session has a
 * ten-megabyte budget for the whole extension — and the count keeps a pathological run
 * of tiny events from making every write expensive.
 */
const MAX_JOURNAL = 4000;
const MAX_JOURNAL_BYTES = 4 * 1024 * 1024;
const BATCH = 100;
const RETRY_ALARM = 'clf-bridge-drain';
/**
 * How long the worker sleeps between maintenance passes, in minutes.
 *
 * Thirty seconds, because thirty seconds is the floor. Chrome fires an alarm at most twice a
 * minute and clamps anything shorter in a packed extension — an unpacked development copy is
 * exempt, which is the trap: 0.25 works on this machine and silently becomes 0.5 for everybody
 * who installs a release.
 *
 * The app owns repair deadlines and normally wakes this worker over its socket.
 * This alarm is the fallback when that wake is unavailable; it can add up to
 * thirty seconds before the next collection pass.
 *
 * That floor is also why one pass collects *every* repair now due rather than one: the app can
 * decide three at the same instant, and handing them out one per pass would spread three
 * reloads across a minute and a half for no reason anybody chose.
 *
 * A one-shot re-armed at the end of every pass, rather than `periodInMinutes`: a period may not
 * go below a minute at all, and that periodic form was why a repair armed at T+20 could wait
 * until T+75.
 */
const RETRY_PERIOD_MIN = 0.5;
let retryAlarmScheduled = false;

let port = null;
let token = null;
let loaded = false;
/**
 * The one `load()` in flight, shared by everything that has to wait for it.
 *
 * `loaded` alone is not a guard, because it is only set after two awaited storage reads.
 * Chrome stops this worker after seconds of idling, so the cold path is the normal path:
 * two tabs report at the same moment, both see `loaded === false`, and both walk the whole
 * of load(). The first finishes, its handler enqueues an observation and persists it — and
 * then the second finishes and assigns the journal it read *before* that write straight
 * over the global. The entry the first handler already answered `ok` for is gone, and
 * nothing anywhere reports a loss, because as far as both halves are concerned each did
 * its job. Serialising initialisation is the whole fix: after this, the second caller
 * awaits the same promise and never re-reads.
 */
let loading = null;

/**
 * Set when the user disconnected on purpose, and cleared only when they connect again.
 *
 * Without it, "Disconnect" cleared the token and the very next `/hello` handed this
 * browser a new one — a button whose effect lasted until the next poll, roughly two
 * seconds. Auto-provisioning is right for a browser that has never connected and wrong
 * for one that was told to stop, and only this flag can tell those two apart.
 */
let disconnected = false;
/**
 * Monotonic user connection intent for this worker lifetime.
 *
 * `/pair` is an async mint. A user can press Disconnect after that request has left but
 * before its response arrives; without an intent fence the old response writes its token and
 * clears `disconnected`, undoing the newer click. Worker restart needs no persisted generation
 * because an in-flight fetch cannot survive it; the persisted `disconnected` flag is the
 * cross-worker authority.
 */
let connectionEpoch = 0;

/**
 * The `/pair` in flight, shared by everything that wants a token.
 *
 * Several tabs coming back at once all find no token and all call `/pair`. Each call
 * mints a fresh credential and invalidates the one before it, so the tabs rotate each
 * other's tokens: every request 401s, drops its token, and provisions again. One promise
 * means one credential no matter how many callers arrive together.
 */
let pairing = null;
let pairingEpoch = -1;
let pairingReconnect = false;
/** Most recent pairing failure, for the popup. Process-local and never a credential. */
let pairingError = null;

/**
 * When the app was last confirmed to be on `port`, and how long that is believed for.
 *
 * `discover()` used to run a `/hello` before every authenticated request, which doubled
 * the bridge traffic of an already-chatty poll and, with several tabs open, could spend
 * the 900/min budget on nothing but asking whether the app was still there. A failed
 * request re-checks immediately, so nothing is lost by believing a recent answer.
 */
let portCheckedAt = 0;
let portCompatible = null;
let appVersion = null;
let appProtocol = null;
const PORT_TRUST_MS = 30_000;

/**
 * Observations accepted from content scripts but not yet accepted by the app.
 *
 * Each entry carries the conversation it was observed in, captured at that moment.
 * Flushing groups by that field rather than labelling a whole batch with whatever
 * conversation happens to be current — a tab that moves from chat A to chat B while the
 * app is unreachable would otherwise file A's messages into B's history.
 */
let journal = [];
/** Two transport slots, with one in-flight batch per conversation. The journal owns custody. */
const JOURNAL_CONCURRENCY = 2;
const journalWorkers = new Set();
const journalInFlight = new Map();
const journalFailed = new Set();
const journalServed = new Set();

/**
 * What the last /events delivery did, kept only so the popup can show it.
 *
 * Nothing in the transport reads this. It exists because "is my chat actually reaching
 * the app?" was previously answerable only by reading the app's log, and a popup that
 * cannot answer it is a popup that gets replaced by guesswork.
 */
let delivery = { at: 0, ok: null, events: 0, total: 0, conversationId: null, status: 0, error: null };
/** Idempotent conversation-close deliveries awaiting an app ACK. */
let closeOutbox = [];
/** Last autonomous close decision, without chat IDs, for the existing /diagnostics report. */
let closeOutboxDecision = null;
/** Successful managed removals awaiting onRemoved; exact document receipts survive MV3 sleep. */
let tabRemovals = {};
/**
 * Idle chats whose tab this worker borrowed for a new chat, by tab: the exact document and the
 * chat it held. That chat leaving the document is this extension's doing, not the user's (#1086).
 */
let tabReuses = {};
let closing = false;
/**
 * Command acknowledgements accepted from a content script but not yet accepted by the app.
 *
 * A fresh ChatGPT page is allowed to disappear immediately after it tells this worker that
 * its bootstrap was sent. Keeping that result only in the page, or only in the request that
 * happens to be in flight, creates a classic lost-final-ACK window: the app may commit the
 * command and the HTTP response may still be lost, after which the page is gone and nobody
 * retries. This outbox is worker-owned and storage.session-backed for exactly the same reason
 * as the observation journal. The wire payload is intentionally the existing /commands/ack
 * body unchanged; durability is a transport concern, not a protocol fork.
 */
let commandAckOutbox = [];
let ackingCommands = false;

/**
 * Which ChatGPT conversation each browser tab currently represents.
 *
 * Conversation lifetime is a browser-level fact, not a document-level one. A content
 * script dies on reload and `pagehide` fires even though the tab and conversation are
 * still alive; with two tabs on one chat, either document can disappear while the other
 * remains. Keeping this in the service worker lets a tab reload without closing the
 * app-side session and lets `/closed` mean the last live tab really left.
 *
 * Persisted in storage.session because Chrome routinely stops this worker while tabs stay
 * open. `chrome.tabs.onRemoved` wakes it again and can then retire the right conversation.
 */
let tabConversations = {};
/** Browser-supplied document owner for each tab, plus bounded retired owners. */
let tabDocuments = {};
/** Highest same-document SPA navigation generation accepted for each tab. */
let tabEpochs = {};
let retiredDocuments = {};
/** Durable terminal lease; cleared only when a different browser document speaks. */
let terminalDocuments = {};

/** Saved delivery latches, still updated when a captured ACK is replayed. */
let settled = [];
/** Legacy marker data is retained; it never opens a tab or wakes the retired sender. */
let deferredRevivals = [];
// Opening custody is durable independently of a page receipt. Only the app's next outbox
// publication retires an input id; navigation, user-close and MV3 suspension do not.
let inputOpenings = {};
// Saved native Stop custody remains readable; it never authorizes new browser delivery.
let stopOpenings = {};

/** App says an active agent/recovery episode still needs the maintenance cadence. */
let recoveryMonitoring = false;
/** Discard custody; command openings retain their identity until app policy takes over. */
let discardProtectedTabs = {};
const COMMAND_TAB_PROTECTION_MS = 30 * 60_000;
/**
 * This install's connector names in ChatGPT, as the paired app reports them. A computer that
 * shares its ChatGPT account with another one names its connectors with a suffix, e.g.
 * "Chat On Steroids Core (Windows)"; pages recognize exactly these names as this app's traffic.
 * Kept in local storage so a restarted service worker does not fall back to the plain names
 * and claim the other computer's calls until the app answers again. Null until the app says.
 */
let connectorNames = null;
/**
 * This install's Core app as a page last listed it: `{ appId, name }`, name being the exact Core
 * connector name at that moment. A fresh tab whose own plugin list has not arrived yet uses it for
 * the Core mention, so a worker's first message does not go out without one (and, in a workspace
 * shared with another computer, to that computer's plain Core).
 */
let ownCoreApp = null;

function cleanOwnCoreApp(value) {
  return value && typeof value === 'object' && typeof value.appId === 'string' &&
    /^asdk_app_[A-Za-z0-9_-]{1,160}$/.test(value.appId) && typeof value.name === 'string' &&
    /^Chat On Steroids Core(?: \([\p{L}\p{N} ._-]{1,32}\))?$/u.test(value.name)
    ? { appId: value.appId, name: value.name } : null;
}

/** The app's names, or null for anything that is not three plain "Chat On Steroids …" strings. */
function cleanConnectorNames(value) {
  if (!value || typeof value !== 'object') return null;
  const names = {};
  for (const [surface, word] of [['core', 'Core'], ['desktop', 'Desktop'], ['plugins', 'Plugins']]) {
    const name = value[surface];
    if (typeof name !== 'string' || name.length > 80 || (name !== `Chat On Steroids ${word}` &&
        !/^Chat On Steroids (Core|Desktop|Plugins) \([\p{L}\p{N} ._-]{1,32}\)$/u.test(name)) ||
        !name.startsWith(`Chat On Steroids ${word}`)) return null;
    names[surface] = name;
  }
  return names;
}


/**
 * This install's connector apps as the app proved them from its own served requests
 * (connector-identity.ts): ChatGPT keeps an app's id across a rename, so pages recognize a renamed
 * connector by these ids. At most four per surface, ids exact, names one short line.
 */
let connectorApps = null;
function cleanConnectorApps(value) {
  if (!value || typeof value !== 'object') return null;
  const out = {};
  for (const surface of ['core', 'desktop', 'plugins']) {
    out[surface] = (Array.isArray(value[surface]) ? value[surface] : []).slice(0, 4)
      .filter(app => app && typeof app.appId === 'string' && /^asdk_app_[A-Za-z0-9_-]{1,160}$/.test(app.appId))
      .map(app => ({ appId: app.appId,
        linkId: typeof app.linkId === 'string' && /^link_[A-Za-z0-9_-]{1,160}$/.test(app.linkId) ? app.linkId : null,
        name: typeof app.name === 'string' && app.name ? app.name.slice(0, 64) : null }));
  }
  return out;
}
async function rememberConnectorApps(value) {
  const apps = cleanConnectorApps(value);
  if (!apps || JSON.stringify(apps) === JSON.stringify(connectorApps)) return;
  connectorApps = apps;
  try { await chrome.storage.local.set({ connectorApps: apps }); } catch { /* Kept in memory for this worker. */ }
}

async function rememberConnectorNames(value) {
  const names = cleanConnectorNames(value);
  if (!names || JSON.stringify(names) === JSON.stringify(connectorNames)) return;
  connectorNames = names;
  try { await chrome.storage.local.set({ connectorNames: names }); } catch { /* Kept in memory for this worker. */ }
}

function load() {
  if (loaded) return Promise.resolve();
  if (!loading) {
    loading = loadOnce().finally(() => {
      // Only ever cleared after loadOnce() has run to completion or thrown. A throw leaves
      // `loaded` false, so the next caller genuinely retries rather than proceeding on
      // half-initialised globals.
      loading = null;
    });
  }
  return loading;
}

async function loadBrowserIdentity(stored) {
  // Tells this browser apart from another one paired with the same app, so a new chat is opened
  // and sent in one browser only. Random, local, and never tied to the profile or the user.
  browserId = typeof stored.browserId === 'string' && /^[a-z0-9]{16,64}$/.test(stored.browserId) ? stored.browserId : '';
  if (!browserId && typeof globalThis.crypto?.getRandomValues === 'function') {
    browserId = [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
    await chrome.storage.local.set({ browserId });
  }
}

async function loadOnce() {
  if (!chatgptBridgeEnabled()) {
    await loadBrowserIdentity(await chrome.storage.local.get(['browserId']));
    loaded = true;
    return;
  }
  const stored = await chrome.storage.local.get(['port', 'token', 'disconnected', 'deferredRevivals', 'commandAckOutbox', 'inputOpenings', 'desktopInputTabs', 'stopOpenings', 'browserId', 'connectorNames', 'ownCoreApp', 'connectorApps', 'backgroundPlacement']);
  port = typeof stored.port === 'number' ? stored.port : null;
  connectorNames = cleanConnectorNames(stored.connectorNames);
  setBackgroundPlacement(stored.backgroundPlacement);
  ownCoreApp = cleanOwnCoreApp(stored.ownCoreApp);
  connectorApps = cleanConnectorApps(stored.connectorApps);
  await loadBrowserIdentity(stored);
  token = typeof stored.token === 'string' ? stored.token : null;
  // Deliberately in `local` rather than `session`: a choice to disconnect that a browser
  // restart undoes is not a choice, it is a delay.
  disconnected = stored.disconnected === true;
  deferredRevivals = Array.isArray(stored.deferredRevivals) ? stored.deferredRevivals.slice(-100) : [];
  stored.inputOpenings = { ...(stored.desktopInputTabs || {}), ...(stored.inputOpenings || {}) };
  inputOpenings = stored.inputOpenings && typeof stored.inputOpenings === 'object' && !Array.isArray(stored.inputOpenings)
    ? Object.fromEntries(Object.entries(stored.inputOpenings).filter(([id, row]) => /^[a-f0-9-]{36}$/i.test(id) && row && (row.tab === null || Number.isInteger(row.tab))).slice(-1000)) : {};
  // Elections saved under the old key move once into `inputOpenings`: left behind, one forgotten
  // there would come back at the next start (CodeRabbit on #1980).
  if (stored.desktopInputTabs !== undefined) {
    try {
      await chrome.storage.local.set({ inputOpenings });
      await chrome.storage.local.remove('desktopInputTabs');
    } catch { /* The next start merges them again; nothing is lost. */ }
  }
  stopOpenings = stored.stopOpenings && typeof stored.stopOpenings === 'object' && !Array.isArray(stored.stopOpenings)
    ? Object.fromEntries(Object.entries(stored.stopOpenings).filter(([id, row]) => commandMarkerId(id) && row &&
      (row.tab === null || Number.isInteger(row.tab)) && cleanConversationId(row.conversationId) &&
      typeof row.turnId === 'string' && row.turnId.length > 0 && row.turnId.length <= 256 &&
      Number.isFinite(row.expiresAt) && row.expiresAt > Date.now()).slice(-1000)) : {};
  const live = await chrome.storage.session.get([
    'settled',
    'journal',
    'tabConversations',
    'tabDocuments',
    'tabEpochs',
    'retiredDocuments',
    'terminalDocuments',
    'closeOutbox',
    'tabRemovals',
    'tabReuses',
    'commandAckOutbox',
    'recoveryMonitoring',
    'discardProtectedTabs',
    'delivery'
  ]);
  settled = Array.isArray(live.settled) ? live.settled : [];
  journal = Array.isArray(live.journal) ? live.journal : [];
  tabConversations =
    live.tabConversations && typeof live.tabConversations === 'object' && !Array.isArray(live.tabConversations)
      ? { ...live.tabConversations }
      : {};
  tabDocuments = live.tabDocuments && typeof live.tabDocuments === 'object' ? { ...live.tabDocuments } : {};
  tabEpochs = live.tabEpochs && typeof live.tabEpochs === 'object' ? { ...live.tabEpochs } : {};
  retiredDocuments =
    live.retiredDocuments && typeof live.retiredDocuments === 'object' ? { ...live.retiredDocuments } : {};
  terminalDocuments =
    live.terminalDocuments && typeof live.terminalDocuments === 'object' ? { ...live.terminalDocuments } : {};
  closeOutbox = Array.isArray(live.closeOutbox) ? live.closeOutbox.slice(-200) : [];
  tabRemovals = Object.fromEntries(Object.entries(
    live.tabRemovals && typeof live.tabRemovals === 'object' && !Array.isArray(live.tabRemovals) ? live.tabRemovals : {}
  ).filter(([key, row]) => row && String(row.tab) === key && Number.isInteger(row.tab) &&
    typeof row.documentId === 'string' && row.documentId === tabDocuments[key] &&
    Number.isSafeInteger(row.navigationEpoch) && row.navigationEpoch === tabEpochs[key] &&
    cleanConversationId(row.conversationId) === tabConversations[key]).slice(-1000));
  tabReuses = Object.fromEntries(Object.entries(
    live.tabReuses && typeof live.tabReuses === 'object' && !Array.isArray(live.tabReuses) ? live.tabReuses : {}
  ).filter(([key, row]) => row && /^\d+$/.test(key) && typeof row.documentId === 'string' &&
    cleanConversationId(row.conversationId) && Number.isFinite(row.at)).slice(-200));
  // Browser-close durability: a send already accepted by ChatGPT is irreversible. Its final ACK
  // therefore has to survive storage.session being cleared on browser restart. Prefer the local
  // copy, while still accepting the old session copy as an upgrade migration path.
  commandAckOutbox = Array.isArray(stored.commandAckOutbox)
    ? stored.commandAckOutbox.slice(-200)
    : Array.isArray(live.commandAckOutbox)
      ? live.commandAckOutbox.slice(-200)
      : [];
  recoveryMonitoring = live.recoveryMonitoring === true;
  const savedDiscardProtection =
    live.discardProtectedTabs && typeof live.discardProtectedTabs === 'object' && !Array.isArray(live.discardProtectedTabs)
      ? live.discardProtectedTabs
      : {};
  discardProtectedTabs = Object.fromEntries(
    Object.entries(savedDiscardProtection).filter(([id, owned]) => /^\d+$/.test(id) && (owned === true ||
      (owned && commandMarkerId(owned.commandId) && Number.isFinite(owned.at) &&
        (owned.conversationId === null || cleanConversationId(owned.conversationId))))).slice(-1000)
  );
  if (live.delivery && typeof live.delivery === 'object' && !Array.isArray(live.delivery)) {
    delivery = { ...delivery, ...live.delivery };
  }
  loaded = true;
}

async function persist() {
  await chrome.storage.local.set({ port, token, disconnected });
}

let liveWriteQueue = Promise.resolve();

function persistLive() {
  const write = liveWriteQueue.then(() =>
    Promise.all([
      chrome.storage.session.set({
        settled: settled.slice(-40),
        tabConversations,
        tabDocuments,
        tabEpochs,
        retiredDocuments,
        terminalDocuments,
        closeOutbox: closeOutbox.slice(-200),
        tabRemovals,
        tabReuses,
        commandAckOutbox: commandAckOutbox.slice(-200),
        recoveryMonitoring,
        discardProtectedTabs,
        delivery
      }),
      // Only small command-control metadata crosses browser restarts. No transcript and no
      // revival text is duplicated into extension storage.
      chrome.storage.local.set({
        commandAckOutbox: commandAckOutbox.slice(-200),
        inputOpenings,
        stopOpenings,
        deferredRevivals: deferredRevivals.slice(-100)
      })
    ])
  );
  liveWriteQueue = write.then(
    () => undefined,
    () => undefined
  );
  return write;
}

/**
 * Writes the journal where it will survive this worker being shut down.
 *
 * Chrome stops the service worker after seconds of idling, so an in-memory journal is
 * not a journal at all. If the write is refused the size estimate was optimistic, so
 * compact harder and try once more; only if *that* fails is durability genuinely lost,
 * and then the journal says so in place rather than pretending it is safe.
 */
let durabilityGap = false;
let journalWriteQueue = Promise.resolve();

async function persistJournalNow() {
  try {
    await chrome.storage.session.set({ journal });
    durabilityGap = false;
    return true;
  } catch {
    makeRoom(true);
    try {
      await chrome.storage.session.set({ journal });
      durabilityGap = false;
      return true;
    } catch (err) {
      if (!durabilityGap) {
        durabilityGap = true;
        journal.push(
          gapEntry(
            journal.length > 0 ? journal[journal.length - 1] : null,
            'chat_error',
            '⚠ The browser refused to store this extension’s pending observations. Until the app accepts them they exist only in memory, so closing the browser or reloading the extension would lose them.'
          )
        );
      }
      return false;
    }
  }
}

/** The write queued behind the one in flight; it has not taken its snapshot yet. */
let queuedJournalWrite = null;

function persistJournal() {
  // storage.session.set is asynchronous and whole-snapshot writes may complete out of order.
  // Serialize them so an older snapshot can never land after a newer one while both callers
  // were already told their observations were durable.
  //
  // Each write stores the whole journal (up to 4 MiB), and the snapshot is taken when the write
  // starts. Callers arriving while one write is in flight therefore share the next one: it holds
  // all of their observations. One write per message cost a slow Windows machine ~29 s of service
  // worker time in seven minutes and made pages wait up to ~100 s (#1648).
  if (queuedJournalWrite) return queuedJournalWrite;
  const write = journalWriteQueue.then(() => {
    queuedJournalWrite = null;
    return persistJournalNow();
  });
  queuedJournalWrite = write;
  journalWriteQueue = write.then(
    () => undefined,
    () => undefined
  );
  return write;
}

// --------------------------------------------------------------------- journal

/**
 * Events that are dropped only when there is genuinely nothing else to give up.
 *
 * Progress lines are not among them: they are dense, repetitive, and their outline can
 * be inferred from what surrounds them. A user message cannot be inferred from anything.
 */
const ESSENTIAL = new Set(['user_message', 'assistant_message', 'chat_error', 'turn_start', 'turn_end']);

/**
 * Cached per-entry serialised size, kept out-of-band so measuring an entry does not
 * mutate the thing we later write to chrome.storage.session.
 *
 * The old cache lived as `entry.b`. That made every measured entry several bytes larger
 * after it had been measured, so the journal could report itself under the 4 MiB cap
 * while the actual JSON written to Chrome was already over it.
 */
const sizeCache = new WeakMap();
const utf8 = new TextEncoder();

function sizeOf(entry) {
  const cached = sizeCache.get(entry);
  if (typeof cached === 'number') return cached;
  let bytes = 500;
  try {
    // Chrome limits storage by bytes. JS string length counts UTF-16 code units, so German
    // text, CJK and especially emoji could make the journal several times larger than this
    // guard believed and turn an acknowledged observation back into volatile RAM.
    bytes = utf8.encode(JSON.stringify(entry)).byteLength;
  } catch {
    // A malformed observation will be rejected by the app later; keep its pressure
    // estimate conservative here so it cannot bypass the browser journal cap.
  }
  sizeCache.set(entry, bytes);
  return bytes;
}

/** Exact JSON-array size for the journal itself, including commas and brackets. */
function totalBytes() {
  if (journal.length === 0) return 2;
  let sum = 2 + journal.length - 1;
  for (const entry of journal) sum += sizeOf(entry);
  return sum;
}

/**
 * Copies the identity that decides where one queued observation may be delivered.
 *
 * A fresh chat has no conversation id yet, so `provisional` is just as important as the
 * eventual id. Worker provenance also has to stay on the exact row that carried it: combining
 * an agent label from one row with another row's command id would manufacture authority.
 */
function routeOf(entry) {
  return {
    conversationId: entry && typeof entry.conversationId === 'string' ? entry.conversationId : null,
    provisional: entry && typeof entry.provisional === 'string' ? entry.provisional : null,
    agent: entry && typeof entry.agent === 'string' ? entry.agent : null,
    agentCommandId: entry && typeof entry.agentCommandId === 'string' ? entry.agentCommandId : null
  };
}

function routeKey(entry) {
  const route = routeOf(entry);
  return JSON.stringify([route.conversationId, route.provisional, route.agent, route.agentCommandId]);
}

function gapEntry(source, kind, text) {
  return { ...routeOf(source), gap: true, event: { kind, time: Date.now(), text } };
}

/**
 * Brings the journal back inside both budgets — count *and* bytes.
 *
 * Both matter and for different reasons: the count keeps a run of tiny events from
 * making every write expensive, and the byte figure is the one Chrome enforces. Being
 * under one while over the other is what quietly turned this journal back into plain
 * RAM, because chrome.storage.session then refused the write.
 *
 * Progress lines go first, oldest first. Essentials are given up only when dropping
 * every last progress line still leaves the journal over budget — and when that
 * happens it is stated in the record, in place, rather than closed over. A history with
 * an acknowledged hole is usable; one with an invisible hole is not.
 *
 * `tighten` compacts to roughly three quarters of the budget instead of exactly to it,
 * used when Chrome has already refused a write and the estimate is evidently optimistic.
 */
function makeRoom(tighten = false) {
  const countCap = tighten ? Math.floor(MAX_JOURNAL * 0.75) : MAX_JOURNAL;
  const byteCap = tighten ? Math.floor(MAX_JOURNAL_BYTES * 0.75) : MAX_JOURNAL_BYTES;
  // Measure once. sizeOf() is cached, but summing all 4,000 retained entries on every
  // discarded row still made quota compaction quadratic under a long outage.
  let bytes = totalBytes();
  const fits = () => journal.length <= countCap && bytes <= byteCap;
  if (fits()) return;

  const removeAt = (index) => {
    const before = journal.length;
    const [entry] = journal.splice(index, 1);
    if (!entry) return null;
    bytes -= sizeOf(entry) + (before > 1 ? 1 : 0);
    return entry;
  };
  const insertAt = (index, entry) => {
    const comma = journal.length > 0 ? 1 : 0;
    journal.splice(Math.min(index, journal.length), 0, entry);
    bytes += sizeOf(entry) + comma;
  };
  /** Updates a gap and keeps the running exact serialised size in sync. */
  const setGapText = (gap, text) => {
    const before = sizeOf(gap);
    gap.event.text = text;
    sizeCache.delete(gap);
    bytes += sizeOf(gap) - before;
  };

  // Pass one: progress and other non-essential lines, oldest first. The gap marker is
  // inserted on the first removal and counts against the limits while we keep trimming,
  // so pressure can never make the algorithm delete its own evidence of what was lost.
  const progressGaps = new Map();
  let progressAt = 0;
  while (!fits()) {
    while (
      progressAt < journal.length &&
      (journal[progressAt].gap || ESSENTIAL.has(journal[progressAt].event.kind))
    ) {
      progressAt++;
    }
    if (progressAt >= journal.length) break;
    const index = progressAt;
    const entry = removeAt(index);
    if (!entry) break;
    const key = routeKey(entry);
    let bucket = progressGaps.get(key);
    if (!bucket) {
      bucket = { gap: gapEntry(entry, 'progress', ''), dropped: 0 };
      progressGaps.set(key, bucket);
      insertAt(index, bucket.gap);
      progressAt = index + 1;
    }
    bucket.dropped++;
    setGapText(
      bucket.gap,
      `⚠ ${bucket.dropped} progress line(s) observed here were dropped in the browser before the app accepted them. The app was unreachable and the local queue was full.`
    );
  }
  if (fits()) return;

  // Pass two: essentials themselves have to go. This is real loss, so keep one durable
  // marker naming exactly what kinds disappeared. As above, the marker is present while
  // trimming, which guarantees the final journal is genuinely inside both caps.
  const lossGaps = new Map();
  let lossAt = 0;
  while (!fits()) {
    while (lossAt < journal.length && journal[lossAt].gap) lossAt++;
    if (lossAt >= journal.length) break;
    const index = lossAt;
    const entry = removeAt(index);
    if (!entry) break;
    const key = routeKey(entry);
    let bucket = lossGaps.get(key);
    if (!bucket) {
      bucket = { gap: gapEntry(entry, 'chat_error', ''), lost: 0, counts: {} };
      lossGaps.set(key, bucket);
      insertAt(index, bucket.gap);
      lossAt = index + 1;
    }
    bucket.lost++;
    bucket.counts[entry.event.kind] = (bucket.counts[entry.event.kind] || 0) + 1;
    const detail = Object.entries(bucket.counts)
      .map(([kind, count]) => `${count} ${kind}`)
      .join(', ');
    setGapText(
      bucket.gap,
      `⚠ ${bucket.lost} observation(s) (${detail}) were lost in the browser before the app accepted them: the local journal hit its storage limit while the app was unreachable. This part of the history is incomplete.`
    );
  }
}

function enqueue(entries) {
  for (const entry of entries) {
    if (!entry || !entry.event || typeof entry.event.kind !== 'string') continue;
    journal.push({
      conversationId: typeof entry.conversationId === 'string' ? entry.conversationId : null,
      // Observations made before ChatGPT has assigned a conversation id are held under
      // the tab that saw them; bindProvisional() renames them once the id exists.
      provisional: typeof entry.provisional === 'string' ? entry.provisional : null,
      agent: typeof entry.agent === 'string' ? entry.agent : null,
      agentCommandId: typeof entry.agentCommandId === 'string' ? entry.agentCommandId : null,
      // The ChatGPT Project the recording tab showed (#1744); the app puts the chat into the
      // CoS project linked to it. Read from the tab's URL here, never from the page's report.
      chatgptProject: typeof entry.chatgptProject === 'string' && CHATGPT_PROJECT_ID.test(entry.chatgptProject) ? entry.chatgptProject : null,
      event: entry.event
    });
  }
  makeRoom();
}

/**
 * Gives a real conversation id to everything a tab observed before one existed.
 *
 * A brand new chat has no id until ChatGPT accepts the first message, and that is
 * exactly when the first user message is observed. Those entries are journalled here
 * immediately under the tab's key, so a reload in that window does not take them with
 * it, and this renames them the moment the id turns up.
 *
 * Only entries observed in the last ten minutes are bound. A tab that sat on an empty
 * composer this morning and is used for a different chat this afternoon must not have
 * the morning's observations filed into the afternoon's conversation.
 */
const PROVISIONAL_TTL_MS = 10 * 60 * 1000;

function bindProvisional(provisional, conversationId) {
  if (!provisional || !conversationId) return 0;
  const cutoff = Date.now() - PROVISIONAL_TTL_MS;
  let bound = 0;
  for (const entry of journal) {
    if (entry.provisional !== provisional || entry.conversationId) continue;
    if (typeof entry.event.time === 'number' && entry.event.time < cutoff) continue;
    entry.conversationId = conversationId;
    entry.provisional = null;
    sizeCache.delete(entry);
    bound++;
  }
  return bound;
}

/**
 * Promotes a fresh command's durable ACK gate once ChatGPT finally assigns /c/<id>.
 *
 * A command may report `sent` before the fresh route exists. Its observations are still
 * journalled under this document's provisional key, so if the ACK itself is waiting on a
 * transient bridge failure we must carry that same identity forward when `bind` happens.
 * Otherwise the newly named observations could overtake the still-pending command result.
 */
function bindCommandAckProvisional(provisional, conversationId) {
  if (!provisional || !conversationId) return 0;
  let bound = 0;
  for (const entry of commandAckOutbox) {
    if (!entry || entry.conversationId || entry.provisional !== provisional) continue;
    entry.conversationId = conversationId;
    bound++;
  }
  return bound;
}

/**
 * Delivers what the app has not accepted yet, FIFO within each conversation.
 *
 * Nothing leaves the journal until the app answers 200 for that batch. A 413 is the one
 * case where retrying unchanged is pointless, so the batch is halved instead.
 */
/** Records one /events attempt for the popup's diagnostics. Never affects delivery. */
function noteDelivery(result, count, conversationId) {
  delivery = {
    at: Date.now(),
    ok: result.ok === true,
    events: count,
    total: delivery.total + (result.ok === true ? count : 0),
    conversationId: conversationId || null,
    status: result.status || 0,
    error: result.ok === true ? null : String(result.error || `HTTP ${result.status || 0}`)
  };
}

/** Finds the next deliverable conversation and its first batch in one journal pass. */
function nextJournalBatch(excluded = []) {
  const blocked = new Set(excluded);
  for (const ack of commandAckOutbox) {
    if (ack && ack.conversationId) blocked.add(ack.conversationId);
  }
  let conversationId = null;
  let agent;
  let agentCommandId;
  let chatgptProject;
  const mine = [];
  for (const entry of journal) {
    if (!conversationId) {
      if (!entry.conversationId || blocked.has(entry.conversationId)) continue;
      conversationId = entry.conversationId;
    }
    if (entry.conversationId !== conversationId || mine.length >= BATCH) continue;
    mine.push(entry);
    // Recovery provenance must come from the same journal entry. Older entries can have an
    // agent label but no command id; keep delivering them, but never upgrade that label into
    // worker-binding authority by combining it with another row's command id.
    if (!agent && entry.agent && entry.agentCommandId) {
      agent = entry.agent;
      agentCommandId = entry.agentCommandId;
    }
    if (!chatgptProject && entry.chatgptProject) chatgptProject = entry.chatgptProject;
    if (mine.length >= BATCH) break;
  }
  return conversationId ? { conversationId, mine, agent, agentCommandId, chatgptProject } : null;
}

async function deliverJournalBatch(batch) {
  const { conversationId, mine, agent, agentCommandId, chatgptProject } = batch;
  const result = await call('/events', {
    method: 'POST',
    timeoutMs: EVENTS_REQUEST_TIMEOUT_MS,
    body: JSON.stringify({
      conversationId,
      agent,
      agentCommandId,
      chatgptProject,
      events: mine.map((entry) => entry.event)
    })
  });
  noteDelivery(result, mine.length, conversationId);
  if (result.status === 413 && mine.length > 1) {
    // Too big for the app to accept. Send half; the remainder stays queued.
    const half = mine.slice(0, Math.floor(mine.length / 2));
    const retry = await call('/events', {
      method: 'POST',
      timeoutMs: EVENTS_REQUEST_TIMEOUT_MS,
      body: JSON.stringify({ conversationId, agent, agentCommandId, chatgptProject, events: half.map((entry) => entry.event) })
    });
    noteDelivery(retry, half.length, conversationId);
    if (!retry.ok) return false;
    const sent = new Set(half);
    journal = journal.filter((entry) => !sent.has(entry));
    return true;
  }
  if (result.status === 413 && mine.length === 1) {
    const rejected = mine[0];
    journal = journal.filter((entry) => entry !== rejected);
    journal.unshift(
      gapEntry(
        rejected,
        'chat_error',
        '⚠ One browser observation was too large for the local bridge and was replaced by this explicit gap.'
      )
    );
    return true;
  }
  if (!result.ok) {
    // A permanently malformed/authenticated item must not hold every later
    // conversation hostage. Replace it with an explicit gap and continue; transport,
    // auth, throttling and server failures remain retryable.
    if (result.status >= 400 && result.status < 500 && ![401, 408, 409, 426, 429].includes(result.status)) {
      const rejected = mine[0];
      journal = journal.filter((entry) => entry !== rejected);
      if (!rejected.gap) {
        journal.unshift(
          gapEntry(
            rejected,
            'chat_error',
            `⚠ One browser observation was rejected by the local bridge (HTTP ${result.status}) and was replaced by this explicit gap.`
          )
        );
      }
      return true;
    }
    scheduleRetry();
    return false;
  }
  const sent = new Set(mine);
  journal = journal.filter((entry) => !sent.has(entry));
  return true;
}

function selectJournalBatch() {
  const excluded = new Set([...journalInFlight.keys(), ...journalFailed]);
  // A hot conversation must yield to another ready conversation between batches.
  let batch = nextJournalBatch([...excluded, ...journalServed]);
  if (!batch) {
    batch = nextJournalBatch(excluded);
    if (batch) journalServed.clear();
  }
  return batch;
}

async function runJournalWorker(batch) {
  try {
    for (let attempt = 0; batch && attempt < 20; attempt++) {
      const id = batch.conversationId;
      journalServed.add(id);
      const work = deliverJournalBatch(batch);
      journalInFlight.set(id, work);
      try {
        if (!(await work)) journalFailed.add(id);
      } catch {
        journalFailed.add(id);
      } finally {
        if (journalInFlight.get(id) === work) journalInFlight.delete(id);
      }
      batch = selectJournalBatch();
    }
  } finally {
    // Retain the original drain-level storage cadence. App ACKs permit removal;
    // suspension before this snapshot may replay accepted rows, never lose pending ones.
    await persistJournal();
  }
}

function startJournalWorkers() {
  if (!token) return [];
  if (journalWorkers.size === 0) {
    journalFailed.clear();
    journalServed.clear();
  }
  const started = [];
  while (journalWorkers.size < JOURNAL_CONCURRENCY) {
    const batch = selectJournalBatch();
    if (!batch) break;
    const work = runJournalWorker(batch).finally(() => {
      journalWorkers.delete(work);
      if (journal.length > 0) scheduleRetry();
      else clearRetryIfIdle();
    });
    journalWorkers.add(work);
    started.push(work);
  }
  if (journal.length > 0) scheduleRetry();
  return started;
}

/** Normal callers acknowledge journal custody without joining another chat's transport. */
async function drain() {
  await load();
  const alreadyRunning = journalWorkers.size > 0;
  const started = startJournalWorkers();
  if (!alreadyRunning) await Promise.all(started);
  return { ok: true, pending: journal.length };
}

function journalCountForConversation(conversationId) {
  return journal.reduce((count, entry) => count + (entry.conversationId === conversationId ? 1 : 0), 0);
}

// -------------------------------------------------------------------- transport

async function fetchBounded(url, init = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const external = init.signal;
  const abort = () => controller.abort();
  if (external && external.aborted) controller.abort();
  else if (external && typeof external.addEventListener === 'function') external.addEventListener('abort', abort, { once: true });
  // Aborted with a reason on purpose. An abort with none rejects as the platform's opaque
  // "signal is aborted without reason", which is exactly what this worker's own deadline
  // used to put on screen in place of anything a reader could act on.
  const timer = setTimeout(() => controller.abort(new Error(TIMED_OUT)), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (external && typeof external.removeEventListener === 'function') external.removeEventListener('abort', abort);
  }
}

/**
 * Whether the periodic alarm still has something to do.
 *
 * Undelivered records are the obvious half. Open ChatGPT tabs are the other: while this
 * browser is holding chats, the app may need one of them reloaded — see maintain() — and this
 * alarm is the only thing that wakes a stopped service worker to ask. Both halves are work
 * this worker owes somebody, so they share the one alarm rather than growing a second.
 *
 * It is also what ends the cadence: the pass that finds nothing left to do arms nothing, and
 * the worker goes back to sleep until a page or the browser wakes it.
 */
function retryWanted() {
  // Paired at all is reason enough. The app hands out reopen/reload work only when this worker
  // asks for it, and after a browser restart this worker holds no tabs and no queues — which is
  // exactly when a Loop chat the user closed is waiting to be opened again. On 2026-09-02 a Loop
  // prime sat unopened for good because nothing here thought it had a reason to ask.
  return (
    token !== null ||
    // An unpaired worker has no other reason to wake up and ask. After a fresh Load unpacked
    // (new extension id, empty storage) it used to sit idle until someone opened the popup (#568).
    !disconnected ||
    journal.length > 0 ||
    closeOutbox.length > 0 ||
    commandAckOutbox.length > 0 ||
    Object.keys(tabConversations).length > 0 ||
    Object.keys(discardProtectedTabs).length > 0 ||
    recoveryMonitoring
  );
}

function scheduleRetry() {
  if (!chatgptBridgeEnabled()) return;
  if (!retryWanted()) return;
  if (retryAlarmScheduled) return;
  try {
    if (chrome.alarms && typeof chrome.alarms.create === 'function') {
      chrome.alarms.create(RETRY_ALARM, { delayInMinutes: RETRY_PERIOD_MIN });
      retryAlarmScheduled = true;
    }
  } catch {
    // A later content-script message or browser lifecycle wake still retries.
  }
}

function clearRetryIfIdle() {
  if (retryWanted()) return;
  try {
    if (chrome.alarms && typeof chrome.alarms.clear === 'function') void chrome.alarms.clear(RETRY_ALARM);
    retryAlarmScheduled = false;
  } catch {
    // No alarms API in narrow test harnesses.
  }
}

async function hello(candidate, route = '/hello') {
  try {
    // The first greeting should already name the build, but it is a diagnostic: never let it
    // hold up discovery for longer than a packaged file read takes.
    await Promise.race([workerStampReady, new Promise(resolve => setTimeout(resolve, 500))]);
    const response = await fetchBounded(`http://127.0.0.1:${candidate}${route}`, {
      cache: 'no-store',
      headers: versionHeaders()
    }, HELLO_TIMEOUT_MS);
    if (!response.ok) {
      if (route === '/venice/hello') throw new Error(`http_${response.status}`);
      return null;
    }
    const body = await response.json();
    return body && body.app === 'chat-on-steroids' ? body : null;
  } catch (error) {
    // Only Venice discovery needs the failure reason; ordinary discovery stays unchanged.
    if (route === '/venice/hello') throw error;
    return null;
  }
}

/**
 * Which build of this extension is running, as written by scripts/write-extension-stamp.mjs.
 *
 * The manifest version cannot answer that: Chrome keeps a service worker alive across a folder
 * change, so a replaced extension reports the new version and runs the old code. The stamp is
 * written once per packaged build over every file the browser loads, so reading it here is one
 * fetch. A checkout that was never packaged has no stamp and sends no header.
 */
let workerStampValue = '';
let browserId = '';
const workerStampReady = (async () => {
  try {
    const stamped = await (await fetch(chrome.runtime.getURL('build-stamp.txt'))).text();
    if (/^[0-9a-f]{12}$/.test(stamped.trim())) workerStampValue = stamped.trim();
  } catch {
    // No stamp: the app simply cannot compare builds, as before there was one.
  }
})();

/** Lets the app say plainly when the two halves are out of step. */
function versionHeaders() {
  let version = '0';
  try {
    version = chrome.runtime.getManifest().version;
  } catch {
    // Not worth failing a request over.
  }
  return {
    'x-extension-version': version,
    'x-extension-protocol': String(BRIDGE_PROTOCOL),
    ...(workerStampValue ? { 'x-extension-build': workerStampValue } : {}),
    ...(browserId ? { 'x-extension-browser': browserId } : {}),
    // The app tells the person's own browser apart from the CoS browser's copy of this extension.
    'x-extension-host': globalThis.__cosBrowserWorker ? 'cos' : 'browser',
    // Firefox updates its add-on itself; the app neither offers its folder nor asks for a reload.
    ...(typeof chrome.runtime.getBrowserInfo === 'function' ? { 'x-extension-engine': 'gecko' } : {})
  };
}

/**
 * Finds the app, preferring the port that worked last time.
 *
 * A recent confirmation is believed rather than re-checked. The alternative was a
 * `/hello` in front of every authenticated request, which doubled the traffic of a poll
 * that already runs every two seconds in every open tab. Nothing is lost by it: a request
 * to a port the app has left fails, and a failure re-checks immediately.
 */
/** One unforced discovery at a time: requests arriving together share its answer. */
let discoveryFlight = null;
function discover(force = false) {
  if (force) return discoverNow(true);
  discoveryFlight ??= discoverNow(false).finally(() => { discoveryFlight = null; });
  return discoveryFlight;
}

async function discoverNow(force) {
  if (!chatgptBridgeEnabled()) return null;
  await load();
  if (port !== null && !force) {
    if (Date.now() - portCheckedAt < PORT_TRUST_MS) return { port, paired: token !== null, compatible: portCompatible !== false, version: appVersion, bridge: appProtocol };
    const body = await hello(port);
    if (body) {
      if (body.disconnected === true) await latchAppDisconnect();
      portCheckedAt = Date.now();
      portCompatible = body.compatible !== false && body.bridge === BRIDGE_PROTOCOL;
      appVersion = typeof body.version === 'string' ? body.version : null;
      appProtocol = Number.isFinite(Number(body.bridge)) ? Number(body.bridge) : null;
      return { port, paired: body.paired === true, compatible: portCompatible, version: appVersion, bridge: appProtocol };
    }
  }
  for (const candidate of PORTS) {
    const body = await hello(candidate);
    if (body) {
      if (body.disconnected === true) await latchAppDisconnect();
      port = candidate;
      portCheckedAt = Date.now();
      portCompatible = body.compatible !== false && body.bridge === BRIDGE_PROTOCOL;
      appVersion = typeof body.version === 'string' ? body.version : null;
      appProtocol = Number.isFinite(Number(body.bridge)) ? Number(body.bridge) : null;
      await persist();
      return { port: candidate, paired: body.paired === true, compatible: portCompatible, version: appVersion, bridge: appProtocol };
    }
  }
  port = null;
  portCheckedAt = 0;
  portCompatible = null;
  appVersion = null;
  appProtocol = null;
  await persist();
  return null;
}

/** Forgets that the app was ever confirmed, so the next call really looks. */
function forgetPort() {
  portCheckedAt = 0;
  portCompatible = null;
}

/**
 * Mirrors an explicit app-side Disconnect into this browser's own durable latch.
 *
 * `false` from the app is deliberately not authoritative here: this browser may itself have
 * been disconnected from the popup, and merely observing an app that is willing to pair is
 * not user intent to reconnect. Only an explicit successful pair clears the local latch.
 */
async function latchAppDisconnect() {
  closeWakeSocket();
  void getBrowserController().then(controller => controller?.revoke()).catch(() => undefined);
  token = null;
  disconnected = true;
  await renderingLeases(() => activeTabs?.revoke());
  await persist();
}

/** One authenticated request. Returns { ok, status, data } and never throws. */
let veniceAppTransport = null;
async function call(path, init = {}, retried = false) {
  await load();
  if (path.startsWith('/venice/')) {
    return getVeniceAppTransport().call(path, init);
  }
  const found = await discover();
  if (!found) return { ok: false, status: 0, error: 'app_not_found' };
  if (found.compatible === false) return { ok: false, status: 426, error: 'incompatible_extension' };
  if (!token) {
    // Somebody disconnected this browser on purpose. Quietly getting a new token here is
    // how "Disconnect" came to mean "disconnect until the next poll".
    if (disconnected) return { ok: false, status: 401, error: 'disconnected' };
    // First use. Ask the app for a token instead of asking the user for one — see
    // provision() for why that is not a downgrade.
    const got = await provision();
    if (!got.ok) return { ok: false, status: 401, error: got.error || 'not_paired' };
  }
  const { timeoutMs = REQUEST_TIMEOUT_MS, isCurrent, ...rest } = init;
  if (isCurrent && !isCurrent()) return { ok: false, status: 0, error: 'stale_document' };
  try {
    const response = await fetchBounded(
      `http://127.0.0.1:${found.port}${path}`,
      {
        ...rest,
        cache: 'no-store',
        headers: {
          ...(init.body ? { 'content-type': 'application/json' } : {}),
          ...versionHeaders(),
          authorization: `Bearer ${token}`
        }
      },
      timeoutMs
    );
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      if (data && data.error === 'browser_disconnected') {
        await latchAppDisconnect();
        return { ok: false, status: 401, error: 'disconnected', data };
      }
      // Our token no longer matches the app's — it was reset, or the app's storage was
      // rebuilt. Drop ours and provision a new one once, rather than retrying forever
      // with a credential that will never work again or making the user do it by hand.
      token = null;
      await persist();
      if (retried) return { ok: false, status: 401, error: 'not_paired' };
      return call(path, init, true);
    }
    // Any authenticated HTTP success proves the bridge is back. Reattach its wake
    // channel here, rather than making queued work wait for the 30-second alarm
    // to reach maintain(). The server sends current work immediately on auth.
    if (response.ok) {
      try { connectWakeSocket(); } catch { /* Wake availability cannot invalidate an HTTP delivery receipt. */ }
    }
    return { ok: response.ok, status: response.status, data };
  } catch (err) {
    const detail = String(err && err.message ? err.message : err);
    // A deadline disproves nothing about where the app is. It answered on this port, and the
    // request simply outlived the wait — so keep the port, and say so in a way the caller can
    // act on. Dropping it here made every slow answer cost a rediscovery as well.
    if (detail === TIMED_OUT) return { ok: false, status: 0, error: detail, retryable: true };
    // Anything else never reached anything, so the belief that the app is on this port is
    // exactly what has just been disproved. Next call looks properly.
    forgetPort();
    return { ok: false, status: 0, error: detail };
  }
}

function getVeniceAppTransport() {
  veniceAppTransport ??= createVeniceAppTransport({
    ports: [8766, ...PORTS.filter(candidate => candidate !== 8766)],
    hello: candidate => hello(candidate, '/venice/hello'),
    fetchBounded, headers: versionHeaders, storage: chrome.storage.session, protocol: BRIDGE_PROTOCOL
  });
  return veniceAppTransport;
}

/**
 * Gets this browser a bearer token, with nothing for the user to type.
 *
 * There used to be a six-digit code shown in the app and entered in the extension popup.
 * It bought nothing: the only callers that can reach the app at all are already on this
 * machine's loopback interface — the app refuses any web origin outright — so the code
 * was asking the user to prove something the network had already proved. What it did cost
 * was the first-run path, which failed until somebody found the popup.
 *
 * The token itself stays: it is what keeps a second local program from driving the bridge
 * by accident, and it is why the marker in a chat URL is harmless on its own.
 */
function provision(reconnect = false) {
  // Singleflight. Everything that wants a token waits on the same request. Current
  // apps honor automatic reuse across browser profiles; older apps rotate on every
  // /pair, so concurrent requests there would immediately revoke one another.
  // A pairing from an *older* connection intent is deliberately not shared: Disconnect may
  // have happened while it was in flight, and a later explicit Connect must be able to mint
  // under the new intent without waiting for/accepting that stale result.
  const intent = connectionEpoch;
  if (pairing && pairingEpoch === intent && pairingReconnect === reconnect) return pairing;
  const work = pairOnce(intent, reconnect).then((result) => {
    pairingError = result && result.ok
      ? null
      : {
          error: result && result.error ? String(result.error) : 'pair_failed',
          message: result && result.message ? String(result.message) : ''
        };
    return result;
  });
  const tracked = work.finally(() => {
    if (pairing === tracked) {
      pairing = null;
      pairingEpoch = -1;
      pairingReconnect = false;
    }
  });
  pairing = tracked;
  pairingEpoch = intent;
  pairingReconnect = reconnect;
  return tracked;
}

async function pairOnce(intent = connectionEpoch, reconnect = false) {
  const found = await discover(true);
  if (!found) return { ok: false, error: 'app_not_found' };
  if (found.compatible === false) return { ok: false, error: 'incompatible_extension' };
  try {
    const response = await fetchBounded(`http://127.0.0.1:${found.port}/pair`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'content-type': 'application/json', ...versionHeaders() },
      body: JSON.stringify(reconnect ? { reconnect: true } : { reuse: true })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.token !== 'string') {
      if (data && data.error === 'browser_disconnected') {
        await latchAppDisconnect();
        return { ok: false, error: 'disconnected', message: data.message };
      }
      return { ok: false, error: data.error || `HTTP ${response.status}`, message: data.message };
    }
    // The response belongs to the connection state that launched it. A newer Disconnect is
    // authoritative and must not be undone just because the network answered out of order.
    if (intent !== connectionEpoch) return { ok: false, error: 'disconnected' };
    token = data.token;
    // Connecting is the counterpart of disconnecting, and the only thing that clears it.
    disconnected = false;
    await persist();
    scheduleRetry();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function commandAckPayload(id, status, error, conversationId, agent, client, turnId, detail) {
  return {
    id,
    status,
    error: error || undefined,
    ...(typeof detail === 'string' && detail.length <= 160 ? { detail } : {}),
    conversationId: conversationId || undefined,
    agent: agent || undefined,
    client: client || undefined,
    ...(typeof turnId === 'string' && turnId.length <= 256 ? { turnId } : {})
  };
}

/**
 * Retries command ACKs independently of command redemption or page lifetime.
 *
 * 404/409 are terminal ownership answers from the current bridge contract: the command no
 * longer exists or another document owns it, so replaying the same result can never apply it.
 * Transport failures, throttling, auth repair and 426 incompatibility remain queued. A later
 * compatible app/extension pair can therefore finish an ACK that was already durable here.
 */
async function drainCommandAcks(targetId = null) {
  await load();
  if (ackingCommands || commandAckOutbox.length === 0 || !token) {
    return { ok: true, pending: commandAckOutbox.length, queued: commandAckOutbox.length > 0 };
  }
  ackingCommands = true;
  let targetResult = null;
  let changed = false;
  try {
    for (const entry of [...commandAckOutbox]) {
      if (!entry || typeof entry.id !== 'string' || !entry.id) {
        commandAckOutbox = commandAckOutbox.filter((candidate) => candidate !== entry);
        changed = true;
        continue;
      }
      const inputReceipt = entry.kind === 'input';
      const payload = inputReceipt ? { id: entry.id, owner: entry.owner, conversationId: entry.conversationId, messageId: entry.messageId } : commandAckPayload(
        entry.id,
        entry.status === 'failed' ? 'failed' : 'sent',
        entry.error,
        entry.conversationId,
        entry.agent,
        entry.client,
        entry.turnId,
        entry.detail
      );
      const result = await call(inputReceipt ? '/input/ack' : '/commands/ack', { method: 'POST', body: JSON.stringify(payload) });
      if (entry.id === targetId) targetResult = result;

      if (result.ok || result.status === 404 || result.status === 409) {
        if (!inputReceipt && result.ok && result.data?.outcome === 'terminal-failure' && payload.status === 'failed' && !payload.conversationId && entry.source) {
          await retireFailedCommandTab(entry);
        }
        commandAckOutbox = commandAckOutbox.filter((candidate) => candidate !== entry);
        changed = true;
        if (!inputReceipt && result.ok && result.data?.committed !== false && payload.status === 'sent' && !payload.agent) {
          // The app is authoritative. Settling before its ACK made a transient rejection
          // blacklist a valid superseding resume command for the rest of the browser session.
          settled = [...new Set([...settled, payload.id])].slice(-40);
        }
        continue;
      }

      // A normalized current payload should not get a permanent 4xx other than the ownership
      // answers above. Do not spin forever if the bridge explicitly rejects one, but preserve
      // the statuses that can become valid after auth/version/backoff recovery.
      if (result.status >= 400 && result.status < 500 && ![401, 408, 426, 429].includes(result.status)) {
        commandAckOutbox = commandAckOutbox.filter((candidate) => candidate !== entry);
        changed = true;
        continue;
      }
      scheduleRetry();
      break;
    }
    if (changed) await persistLive();
    if (commandAckOutbox.length > 0) scheduleRetry();
    else clearRetryIfIdle();
    if (targetResult) return { ...targetResult, pending: commandAckOutbox.length };
    return { ok: true, pending: commandAckOutbox.length, queued: commandAckOutbox.length > 0 };
  } finally {
    ackingCommands = false;
  }
}

/** Terminal failure owns this exact pre-send document, even though no conversation
 * was created. Reuse the ACK journal's durable custody and ordinary close proof. */
async function retireFailedCommandTab(entry) {
  const source = entry.source;
  if (!ownsDocument(source)) return;
  try {
    const tab = await chrome.tabs.get(source.tab);
    if (!tab || tab.pinned || tab.pendingUrl || !ownsDocument(source)) return;
    // The only chat a failed command's tab may show is the source the app opened to follow its
    // Project link (?clf=<id>&clf_project=1); a failed Project entry left that tab open every time.
    const conversation = conversationFromUrl(tab.url) || null;
    const marked = new URL(tab.url);
    if (conversation && !(marked.searchParams.get('clf') === entry.id && marked.searchParams.get('clf_project') === '1')) return;
    const url = tab.url;
    const proof = await tabReply(source.tab, { type: 'clf-tab-close-check', conversationId: conversation,
      failedCommand: { id: entry.id, client: entry.client } }, { documentId: source.documentId });
    const latest = await chrome.tabs.get(source.tab);
    if (proof?.safe === true && proof.conversationId === conversation && proof.navigationEpoch === source.navigationEpoch &&
        latest && !latest.pinned && !latest.pendingUrl && latest.url === url && ownsDocument(source)) await chrome.tabs.remove(source.tab);
  } catch { /* A busy, edited, replaced or unreadable page stays open. */ }
}

/**
 * Bounded app command identity, shared by every marker this worker handles.
 *
 * Inert on its own: a command id names a row in the app's queue and proves nothing. Redeeming
 * it still requires the pairing bearer token, which is why a marker may travel in a URL.
 */
function commandMarkerId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  return id && id.length <= 128 ? id : null;
}

/**
 * A stable key for the tab an observation came from.
 *
 * The tab id, not the page: it survives a reload, which is exactly the window where an
 * un-bound observation would otherwise be lost. Falls back to a per-worker constant if
 * Chrome does not name the sender, which only costs precision when several fresh chats
 * are opened at once and never misfiles anything that already has a conversation id.
 */
function tabKey(source) {
  return source && Number.isInteger(source.tab) && source.documentId
    ? `tab-${source.tab}:${source.documentId}`
    : 'tab-unknown';
}

function reloadProvisionalKey(tab) {
  return Number.isInteger(tab) ? `reload-tab-${tab}` : null;
}

async function carryFreshReloadProvisional(tab, documentId) {
  if (!Number.isInteger(tab) || !documentId) return 0;
  const from = `tab-${tab}:${documentId}`;
  const to = reloadProvisionalKey(tab);
  if (!to) return 0;
  let moved = 0;
  for (const entry of journal) {
    if (!entry || entry.conversationId || entry.provisional !== from) continue;
    entry.provisional = to;
    sizeCache.delete(entry);
    moved++;
  }
  let ackMoved = 0;
  for (const entry of commandAckOutbox) {
    if (!entry || entry.conversationId || entry.provisional !== from) continue;
    entry.provisional = to;
    ackMoved++;
  }
  if (moved > 0) await persistJournal();
  if (ackMoved > 0) await persistLive();
  return moved + ackMoved;
}

async function adoptFreshReloadProvisional(tab, documentId) {
  if (!Number.isInteger(tab) || !documentId) return 0;
  const from = reloadProvisionalKey(tab);
  if (!from) return 0;
  const to = `tab-${tab}:${documentId}`;
  let moved = 0;
  for (const entry of journal) {
    if (!entry || entry.conversationId || entry.provisional !== from) continue;
    entry.provisional = to;
    sizeCache.delete(entry);
    moved++;
  }
  let ackMoved = 0;
  for (const entry of commandAckOutbox) {
    if (!entry || entry.conversationId || entry.provisional !== from) continue;
    entry.provisional = to;
    ackMoved++;
  }
  if (moved > 0) await persistJournal();
  if (ackMoved > 0) await persistLive();
  return moved + ackMoved;
}

function tabId(sender) {
  return sender && sender.tab && typeof sender.tab.id === 'number' ? sender.tab.id : null;
}

function senderDocument(sender) {
  if (!sender || (sender.frameId !== undefined && sender.frameId !== 0)) return null;
  return typeof sender.documentId === 'string' && sender.documentId.length > 0 ? sender.documentId : null;
}

function messageEpoch(message) {
  const value = Number(message && message.navigationEpoch);
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

/**
 * Whether a terminal lease was a wrong prediction about a document that is still running.
 *
 * `markTerminal` is speculative by construction: it fires from `chrome.tabs.onUpdated`
 * the moment Chrome says a navigation is *starting*, and stamps whichever document the tab
 * currently holds. The design then assumed a replacement document would always arrive and
 * clear the stamp. When one does not — an aborted navigation, a redirect that reports a
 * second `loading` after the replacement has already registered, a soft route change, a
 * prerender that never commits — the stamp lands on the tab's own live document, and from
 * then on `authorizeDocument` answers `tab_closed` to every message it sends while
 * `registerDocument` answers `tab_closed` to its attempt to re-register. Nothing in the
 * browser could clear it, so the tab kept reading ChatGPT perfectly and delivered none of
 * it until the user happened to reload. That is the 2026-08-21 blackout: a live tab whose
 * request-id evidence never reached the app, so `agents action=spawn` was refused with
 * UNIDENTIFIED_CALLER while the popup showed the request id it had already read.
 *
 * A message arriving here is itself the disproof. Chrome does not deliver `runtime.sendMessage`
 * from a document that no longer exists, so an inbound message from the tab's *current*
 * document means that document is alive; a tab that really went away fails `tabs.get`, and a
 * document that really was replaced is barred by `retiredDocuments`, which this never touches.
 * Only the speculative half of the lease is given up.
 */
async function terminalPredictionWrong(id, key, documentId) {
  if (!Object.prototype.hasOwnProperty.call(terminalDocuments, key)) return false;
  if (typeof tabDocuments[key] !== 'string' || tabDocuments[key] !== documentId) return false;
  let tab = null;
  try {
    tab = await chrome.tabs.get(id);
  } catch {
    return false;
  }
  if (!tab || !isChatGptUrl(tab.url)) return false;
  // A document can still send extension IPC during the overlap between navigation starting
  // and Chrome replacing that document. In that window tabs.get() may already describe the
  // destination ChatGPT URL, so the message proves only that the old document is *dying*, not
  // that the loading event was a false terminal prediction. Reopen the lease only after
  // Chrome itself says the tab is settled and has no destination still pending.
  if (tab.status === 'loading') return false;
  if (typeof tab.pendingUrl === 'string' && tab.pendingUrl !== '') return false;
  return true;
}

/**
 * Establishes one current browser document per tab from Chrome's MessageSender authority.
 *
 * A body field would be page-controlled and is not accepted. A different document can take
 * over a live tab (reload/update) and retires the old id permanently. A terminal lease still
 * rejects delayed IPC from a dying document and a document that was actually superseded;
 * what it no longer does is outlive the live document it was wrongly stamped on — see
 * `terminalPredictionWrong`.
 */
async function authorizeDocument(sender, message) {
  await load();
  const id = tabId(sender);
  const documentId = senderDocument(sender);
  if (id === null || !documentId) return { ok: false, error: 'document_identity_missing' };
  const key = String(id);
  const retired = Array.isArray(retiredDocuments[key]) ? retiredDocuments[key] : [];
  if (retired.includes(documentId)) return { ok: false, error: 'stale_document' };
  const current = typeof tabDocuments[key] === 'string' ? tabDocuments[key] : null;
  const requestedEpoch = messageEpoch(message);
  const currentEpoch = Number.isSafeInteger(tabEpochs[key]) ? tabEpochs[key] : 0;
  let terminal = Object.prototype.hasOwnProperty.call(terminalDocuments, key);
  if (terminal && (await terminalPredictionWrong(id, key, documentId))) {
    delete terminalDocuments[key];
    terminal = false;
    await persistLive();
  }
  if (terminal) {
    return { ok: false, error: !current || current === documentId ? 'tab_closed' : 'document_unregistered' };
  }
  if (current === documentId && !terminal) {
    if (requestedEpoch < currentEpoch) return { ok: false, error: 'stale_navigation' };
    if (requestedEpoch > currentEpoch) {
      tabEpochs[key] = requestedEpoch;
      await persistLive();
    }
    return { ok: true, tab: id, documentId, navigationEpoch: requestedEpoch };
  }
  if (current && current !== documentId) {
    retiredDocuments[key] = [...new Set([...retired, current])].slice(-8);
  }
  tabDocuments[key] = documentId;
  tabEpochs[key] = requestedEpoch;
  delete terminalDocuments[key];
  const opening = discardProtectedTabs[key];
  if (opening && opening !== true && !opening.documentId) opening.documentId = documentId;
  await persistLive();
  // A tab this extension opened for a command (a worker, a handoff) gets its rendering lease now,
  // not at the next status pass up to 40 s later: until then the hidden page loaded, chose its model
  // and waited for ChatGPT's composer so slowly that workers missed their start deadline (#1086).
  if (opening && opening !== true && opening.commandId) void maintain(true).catch(() => undefined);
  return { ok: true, tab: id, documentId, navigationEpoch: requestedEpoch };
}

async function registerDocument(sender, message) {
  await load();
  const id = tabId(sender);
  const documentId = senderDocument(sender);
  if (id === null || !documentId) return { ok: false, error: 'document_identity_missing' };
  const key = String(id);
  const retired = Array.isArray(retiredDocuments[key]) ? retiredDocuments[key] : [];
  if (retired.includes(documentId)) return { ok: false, error: 'stale_document' };
  const current = typeof tabDocuments[key] === 'string' ? tabDocuments[key] : null;
  const requestedEpoch = messageEpoch(message);
  const terminal = Object.prototype.hasOwnProperty.call(terminalDocuments, key);
  // Same rule as authorizeDocument, and it matters more here: this is the one message type
  // that bypasses authorization, so it is the only way a live document that was wrongly
  // retired can ever come back. Refusing it on the lease alone is what made the blackout
  // permanent — content.js re-sends `register_document` on every failure and simply got the
  // same `tab_closed` forever.
  if (terminal && current === documentId && !(await terminalPredictionWrong(id, key, documentId))) {
    return { ok: false, error: 'tab_closed' };
  }
  if (current && current !== documentId) await adoptFreshReloadProvisional(id, documentId);
  if (current && current !== documentId) retiredDocuments[key] = [...new Set([...retired, current])].slice(-8);
  tabDocuments[key] = documentId;
  tabEpochs[key] = requestedEpoch;
  delete terminalDocuments[key];
  const opening = discardProtectedTabs[key];
  if (opening && opening !== true && !opening.documentId) opening.documentId = documentId;
  await persistLive();
  // A tab this extension opened for a command (a worker, a handoff) gets its rendering lease now,
  // not at the next status pass up to 40 s later: until then the hidden page loaded, chose its model
  // and waited for ChatGPT's composer so slowly that workers missed their start deadline (#1086).
  if (opening && opening !== true && opening.commandId) void maintain(true).catch(() => undefined);
  return { ok: true, tab: id, documentId, navigationEpoch: requestedEpoch };
}

function ownsDocument(source) {
  if (!source || !Number.isInteger(source.tab) || !source.documentId) return false;
  const key = String(source.tab);
  return (
    tabDocuments[key] === source.documentId &&
    (!Number.isSafeInteger(source.navigationEpoch) || tabEpochs[key] === source.navigationEpoch) &&
    !Object.prototype.hasOwnProperty.call(terminalDocuments, key) &&
    !(Array.isArray(retiredDocuments[key]) && retiredDocuments[key].includes(source.documentId))
  );
}

async function markTerminal(id) {
  await load();
  const key = String(id);
  const documentId = typeof tabDocuments[key] === 'string' ? tabDocuments[key] : null;
  terminalDocuments[key] = documentId;
  // Do not purge provisional fresh-chat observations here. A full ChatGPT reload is a document
  // boundary too, and onUpdated deliberately calls markTerminal() before it knows whether the
  // replacement document is the same chat. releaseTab() owns the destructive purge because it
  // runs only after the tab actually closes or concretely leaves ChatGPT.
  await persistLive();
  return documentId;
}

function cleanConversationId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  return /^[0-9a-f-]{8,64}$/i.test(id) ? id : null;
}

/** Records a tab's current conversation without writing storage on every poll. */
async function noteTabConversation(source, value) {
  const id = source && Number.isInteger(source.tab) ? source.tab : null;
  const conversationId = cleanConversationId(value);
  if (id === null || !conversationId) return false;
  if (!ownsDocument(source)) return false;
  const key = String(id);
  if (tabConversations[key] === conversationId) return false;
  const previous = cleanConversationId(tabConversations[key]);
  tabConversations[key] = conversationId;
  await persistLive();
  scheduleRetry();
  if (!ownsDocument(source)) return false;
  // A same-tab full navigation is not a close until the replacement document proves it is
  // a different conversation. This keeps ordinary reloads alive while still retiring A
  // when the new document eventually binds B.
  if (previous && previous !== conversationId && !conversationStillOpen(previous)) {
    await drain();
    await enqueueClose(previous);
    await drainCloses();
  }
  return true;
}

/**
 * Asks the app whether one of the chats this browser is holding needs putting back together.
 *
 * The app can prove that a chat's local tool calls have stopped being attributable to it —
 * usually that document's own reporting died mid-turn — but it cannot do anything about it:
 * the page it would instruct is the page that stopped listening, and opening the url would
 * make a second tab of a chat that is still on screen. This worker can, because the tab
 * registry here is the authority on which tab that chat is in, so the app hands out the
 * conversation id and nothing else and this decides whether there is a tab to reload.
 *
 * A match reloads, and never more than one tab of a chat exists afterwards: several copies are
 * resolved to the one this registry binds, not left alone. None opens the exact conversation.
 * The scan
 * happens immediately before the action; the content-script registry alone is too stale to
 * prevent duplicates. Only a browser action that actually happened is reported, because only
 * that is worth placing behind the app's per-chat cooldown.
 */
let backgroundWindowFlight = null;
let backgroundWindowBounds = { width: 800, height: 600 };
/**
 * Where background tabs go (#128): the app's own minimized window, or a collapsed tab group in the
 * user's last-focused window. The app publishes it in `/status`; it is kept in local storage so a
 * wake that arrives before this worker's first status pass already places tabs the chosen way.
 * Anything but 'group', including an app that does not send it, means the window.
 */
let backgroundPlacement = 'window';
function setBackgroundPlacement(value) {
  const next = value === 'group' ? 'group' : 'window';
  const changed = next !== backgroundPlacement;
  backgroundPlacement = next;
  return changed;
}
async function rememberBackgroundPlacement(value) {
  if (!setBackgroundPlacement(value)) return;
  try { await chrome.storage.local.set({ backgroundPlacement }); } catch { /* Kept in memory for this worker. */ }
}
/** Group mode needs the setting and the browser's tab-group API; anything else uses the window. */
function groupsAvailable() {
  return backgroundPlacement === 'group' && typeof chrome.tabs?.group === 'function' &&
    typeof chrome.tabGroups?.get === 'function' && typeof chrome.tabGroups?.update === 'function' &&
    typeof chrome.tabGroups?.query === 'function' && typeof chrome.windows?.getLastFocused === 'function' &&
    typeof chrome.windows?.getAll === 'function';
}
/** One serialized owner for window adoption, consolidation and new tab placement. */
function inBackgroundWindow(work) {
  const flight = (backgroundWindowFlight || Promise.resolve()).catch(() => undefined).then(work);
  backgroundWindowFlight = flight;
  return flight.finally(() => { if (backgroundWindowFlight === flight) backgroundWindowFlight = null; });
}
/**
 * The app's Background chats window. Session storage loses it whenever the extension reloads,
 * which every self-update does, so it is mirrored to local storage. Window ids are only valid
 * for one browser session: onStartup drops the mirror, and the mirror is adopted only while
 * that window still holds nothing but ChatGPT tabs, never one of the user's own windows.
 */
const BACKGROUND_WINDOW_MIRROR = 'chatBackgroundWindowMirror';
async function rememberBackgroundWindow(id) {
  await chrome.storage.session.set({ chatBackgroundWindow: id });
  await chrome.storage.local.set({ [BACKGROUND_WINDOW_MIRROR]: id });
}
async function forgetBackgroundWindow() {
  await chrome.storage.session.remove('chatBackgroundWindow');
  await chrome.storage.local.remove(BACKGROUND_WINDOW_MIRROR);
}
async function storedBackgroundWindow() {
  const { chatBackgroundWindow: current } = await chrome.storage.session.get('chatBackgroundWindow');
  const mirrored = Number.isInteger(current) ? null : (await chrome.storage.local.get(BACKGROUND_WINDOW_MIRROR))[BACKGROUND_WINDOW_MIRROR];
  const id = Number.isInteger(current) ? current : mirrored;
  if (!Number.isInteger(id)) return null;
  try {
    const window = await chrome.windows.get(id, { populate: !Number.isInteger(current) });
    if (!Number.isInteger(current)) {
      const tabs = Array.isArray(window?.tabs) ? window.tabs : [];
      if (window?.type !== 'normal' || !tabs.length || tabs.some(tab => !isChatGptUrl(tab.pendingUrl || tab.url || ''))) {
        await chrome.storage.local.remove(BACKGROUND_WINDOW_MIRROR);
        return null;
      }
      await chrome.storage.session.set({ chatBackgroundWindow: id });
    }
    return window;
  }
  catch { await forgetBackgroundWindow(); return null; }
}
/**
 * The app's tab group in tab-group mode (#128). Like the window, its id is kept in session storage
 * and mirrored to local storage, because every self-update reloads this worker. A mirrored id is
 * only trusted while the group still carries the app's title: group ids are per browser session,
 * onStartup drops the mirror, and a group the user renamed is theirs now.
 */
const BACKGROUND_GROUP_TITLE = 'Chat On Steroids';
const BACKGROUND_GROUP_MIRROR = 'chatBackgroundGroupMirror';
async function rememberBackgroundGroup(id) {
  await chrome.storage.session.set({ chatBackgroundGroup: id });
  await chrome.storage.local.set({ [BACKGROUND_GROUP_MIRROR]: id });
}
async function forgetBackgroundGroup() {
  await chrome.storage.session.remove('chatBackgroundGroup');
  await chrome.storage.local.remove(BACKGROUND_GROUP_MIRROR);
}
async function storedBackgroundGroup() {
  const { chatBackgroundGroup: current } = await chrome.storage.session.get('chatBackgroundGroup');
  const id = Number.isInteger(current) ? current : (await chrome.storage.local.get(BACKGROUND_GROUP_MIRROR))[BACKGROUND_GROUP_MIRROR];
  if (!Number.isInteger(id)) return null;
  try {
    const group = await chrome.tabGroups.get(id);
    if (!Number.isInteger(group?.windowId)) throw new Error('group_without_window');
    if (!Number.isInteger(current)) {
      if (group.title !== BACKGROUND_GROUP_TITLE) { await chrome.storage.local.remove(BACKGROUND_GROUP_MIRROR); return null; }
      await chrome.storage.session.set({ chatBackgroundGroup: id });
    }
    return group;
  } catch { await forgetBackgroundGroup(); return null; }
}
/**
 * Where a new group or a chat for the user goes: the user's last-focused normal window, never the app's own background
 * window and never an incognito one. Chrome can name the app's own window as last-focused
 * (measured on macOS), so the fallback is the eligible window whose tab was used most recently,
 * then the lowest id; with none, window mode.
 */
async function groupTargetWindow() {
  const excluded = (await storedBackgroundWindow())?.id;
  const eligible = window => Number.isInteger(window?.id) && window.type === 'normal' && window.incognito !== true && window.id !== excluded;
  try {
    const last = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
    if (eligible(last)) return last.id;
  } catch { /* No focused window yet; fall through to any eligible one. */ }
  const all = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => []);
  const candidates = (Array.isArray(all) ? all : []).filter(eligible);
  if (!candidates.length) return null;
  const tabs = await chrome.tabs.query({}).catch(() => []);
  const used = id => Math.max(0, ...(Array.isArray(tabs) ? tabs : [])
    .filter(tab => tab.windowId === id && Number.isFinite(tab.lastAccessed)).map(tab => tab.lastAccessed));
  const [first] = candidates.sort((a, b) => used(b.id) - used(a.id) || a.id - b.id);
  return first.id;
}
/**
 * A chat the user should see goes into their own window, never an incognito one (#1524): with the
 * extension allowed in incognito, Chrome put it in whichever window was last focused, and ChatGPT
 * is signed out there. Without a regular window it opens one.
 */
async function createUserWindowTab(url, active) {
  // Firefox for Android has no windows to choose from (and no incognito window beside them).
  if (typeof chrome.windows?.getLastFocused !== 'function' || typeof chrome.windows?.getAll !== 'function') {
    return chrome.tabs.create({ url, active });
  }
  const windowId = await groupTargetWindow();
  if (Number.isInteger(windowId)) return chrome.tabs.create({ url, windowId, active });
  const window = await chrome.windows.create({ url, type: 'normal', incognito: false, focused: active });
  if (!Number.isInteger(window?.id) || !window.tabs?.[0]) throw new Error('chat_window_not_ready');
  return window.tabs[0];
}
/**
 * One inactive tab in the app's group, creating the group collapsed the first time. Only a group
 * made here is collapsed: collapsing one that holds the window's active tab would switch the
 * user's tab. Null hands the tab to window mode before anything was created.
 */
async function createGroupedTab(url) {
  let group = await storedBackgroundGroup();
  const windowId = group ? group.windowId : await groupTargetWindow();
  if (!Number.isInteger(windowId)) return null;
  const members = group ? await chrome.tabs.query({ groupId: group.id }).catch(() => []) : [];
  const indexes = (Array.isArray(members) ? members : []).filter(tab => tab.windowId === windowId && Number.isInteger(tab.index)).map(tab => tab.index);
  const tab = await chrome.tabs.create({ url, windowId, active: false, ...(indexes.length ? { index: Math.max(...indexes) + 1 } : {}) });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      if (group) {
        await chrome.tabs.group({ groupId: group.id, tabIds: [tab.id] });
        return { ...tab, windowId: group.windowId };
      }
      const created = await chrome.tabs.group({ tabIds: [tab.id], createProperties: { windowId: tab.windowId ?? windowId } });
      await rememberBackgroundGroup(created);
      const titled = await chrome.tabGroups.update(created, { title: BACKGROUND_GROUP_TITLE, color: 'grey', collapsed: true });
      return { ...tab, windowId: titled?.windowId ?? tab.windowId ?? windowId };
    } catch {
      // The group vanished or moved under us. Start one fresh in the tab's window, once.
      await forgetBackgroundGroup().catch(() => undefined);
      group = null;
    }
  }
  return moveToBackgroundWindow(tab);
}
/** Last resort for a tab grouping could not place: the app's minimized window, never the user's strip. */
async function moveToBackgroundWindow(tab) {
  const existing = await storedBackgroundWindow();
  if (existing) {
    await chrome.tabs.move(tab.id, { windowId: existing.id, index: -1 });
    return { ...tab, windowId: existing.id };
  }
  const window = await chrome.windows.create({ tabId: tab.id, type: 'normal', ...backgroundWindowBounds, focused: false });
  if (!Number.isInteger(window?.id)) throw new Error('background_window_not_ready');
  await rememberBackgroundWindow(window.id);
  await chrome.windows.update(window.id, { state: 'minimized', focused: false });
  return { ...tab, windowId: window.id };
}
/** Reconstruct ownership from the app's existing tab policy after extension reload or
 * OS browser startup. A cached window id alone never survives a browser restart. */
async function reconcileBackgroundWindow(policy) {
  const grouped = groupsAvailable();
  // Helper tabs (model catalog, successor chats) are background even with Background chats off,
  // so group mode re-finds its group either way. Window mode keeps today's gate.
  if (policy.background !== true && !grouped) return;
  const managed = new Set((Array.isArray(policy.managedConversations) ? policy.managedConversations : []).map(cleanConversationId).filter(Boolean));
  const inputIds = new Set((Array.isArray(policy.inputs) ? policy.inputs : []).map(input => input?.id).filter(id => typeof id === 'string'));
  const owns = tab => {
    if (managed.has(conversationForTab(tab))) return true;
    try {
      const url = new URL(tab.pendingUrl || tab.url || '');
      if (url.origin !== 'https://chatgpt.com') return false;
      const inputId = url.searchParams.get('cos-input') || new URLSearchParams(url.hash.slice(1)).get('cos-input');
      // Catalog markers retain ownership across browser restart so the warm empty
      // document can be handed to the first authored input without another window.
      const catalogHelper = url.pathname === '/' && /^[a-f0-9-]{36}$/i.test(url.searchParams.get('cos-model-catalog') || '');
      return (inputId && inputIds.has(inputId)) || catalogHelper;
    } catch { return false; }
  };
  // #128: group mode never moves tabs. Tabs the user dragged out stay out, and nothing is pulled
  // into or out of the user's own window; only the group itself is re-found.
  if (grouped) return inBackgroundWindow(() => adoptBackgroundGroup(owns));
  return inBackgroundWindow(async () => {
    let window = await storedBackgroundWindow();
    const tabs = await chrome.tabs.query({});
    const owned = tabs.filter(tab => Number.isInteger(tab.id) && Number.isInteger(tab.windowId) && !tab.pinned && owns(tab));
    if (!window) {
      // Only adopt a window made entirely of app-owned tabs. A personal window
      // containing one managed conversation is not authority over its other tabs.
      const ids = [...new Set(owned.map(tab => tab.windowId))].sort((a, b) => a - b);
      for (const id of ids) {
        if (tabs.some(tab => tab.windowId === id && !owns(tab))) continue;
        try { window = await chrome.windows.get(id); } catch { continue; }
        await rememberBackgroundWindow(id);
        break;
      }
    }
    if (!window || !Number.isInteger(window.id)) return false;
    for (const tab of owned) {
      if (tab.windowId === window.id) continue;
      // The app's policy is conversation/command scoped; re-read after every
      // async boundary so navigation cannot move an unrelated replacement tab.
      try {
        const current = await chrome.tabs.get(tab.id);
        if (current.pinned || !owns(current) || current.windowId === window.id) continue;
        await chrome.tabs.move(current.id, { windowId: window.id, index: -1 });
      } catch { /* A closing/navigating tab is reconsidered by the next ordinary status pass. */ }
    }
    return true;
  });
}
/** Re-finds the app's group after an extension reload or a browser restart that restored it. */
async function adoptBackgroundGroup(owns) {
  if (await storedBackgroundGroup()) return true;
  let groups = [];
  try { groups = await chrome.tabGroups.query({ title: BACKGROUND_GROUP_TITLE }); } catch { return false; }
  const tabs = await chrome.tabs.query({});
  // Chrome matches the title as a pattern; only the exact title counts, and the oldest group wins.
  for (const group of (Array.isArray(groups) ? groups : []).filter(group => group?.title === BACKGROUND_GROUP_TITLE).sort((a, b) => a.id - b.id)) {
    const members = tabs.filter(tab => tab.groupId === group.id);
    // Any tab the app does not own makes it the user's group.
    if (!members.length || members.some(tab => tab.incognito === true || !owns(tab))) continue;
    const window = await chrome.windows.get(group.windowId).catch(() => null);
    if (window?.type !== 'normal' || window.incognito === true) continue;
    await rememberBackgroundGroup(group.id);
    return true;
  }
  return false;
}

/** Only app-owned windows are sized; no tab placement changes window focus/state. */
async function createChatTab(url, background = false, active = !background) {
  if (!background) return createUserWindowTab(url, active);
  return inBackgroundWindow(async () => {
    if (groupsAvailable()) {
      // A grouped tab is always inactive: selecting it would switch the user's own window.
      const grouped = await createGroupedTab(url);
      if (grouped) return grouped;
    }
    const existing = await storedBackgroundWindow();
    if (existing) {
      return chrome.tabs.create({ url, windowId: existing.id, active });
    }
    // Chrome forbids geometry together with minimized state. Establish a small,
    // unfocused restore size first, then minimize only this newly owned window.
    const window = await chrome.windows.create({ url, type: 'normal', ...backgroundWindowBounds, focused: false });
    if (!Number.isInteger(window?.id) || !window.tabs?.[0]) throw new Error('background_window_not_ready');
    await rememberBackgroundWindow(window.id);
    await chrome.windows.update(window.id, { state: 'minimized', focused: false });
    return window.tabs[0];
  });
}

/** Bound rendering leases so common maintenance can continue. */
const RENDERING_LEASE_WAIT_MS = 3000;
/** A rendering lease change, waited for a bounded time and never failing its caller; it goes on by itself. */
function renderingLeases(change) {
  return browserReply(async () => { await change(); return null; }, RENDERING_LEASE_WAIT_MS);
}

async function browserReply(read, timeoutMs = 3000) {
  let timer;
  try {
    return await Promise.race([
      read(),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), timeoutMs); })
    ]);
  } catch { return null; } finally { clearTimeout(timer); }
}

function tabReply(tabId, message, options, timeoutMs = 3000) {
  return browserReply(() => chrome.tabs.sendMessage(tabId, message, options), timeoutMs);
}

let maintenanceFlight = null;
let maintenanceAgain = false;
let wakeSocket = null;
// MV3 service workers require static imports; import() rejects before registration.
// Instantiate the backend only on hosts exposing Chrome's debugger API.
// Credentials stay in call(); pages/content scripts cannot submit browser commands.
let browserController;
function getBrowserController() {
  if (!globalThis.chrome?.debugger) return Promise.resolve(null);
  browserController ||= Promise.resolve(createBrowserControl(chrome, call,
    (tabId, url, caller) => {
      const conversation = conversationFromUrl(url);
      return activeTabs?.owns(tabId) || Boolean(conversation && (conversation === caller || discardProtectedTabs[String(tabId)]));
    }));
  return browserController;
}
function pumpBrowserControl() { return getBrowserController().then(controller => controller?.pump()); }
globalThis.chrome?.debugger?.onEvent.addListener((source, method, params) => {
  if (!chatgptBridgeEnabled()) return;
  void getBrowserController().then(controller => controller?.event(source, method, params)).catch(() => undefined);
});
globalThis.chrome?.debugger?.onDetach.addListener(source => {
  if (!chatgptBridgeEnabled()) return;
  void activeTabs?.detached(source).catch(() => undefined);
  void getBrowserController().then(controller => controller?.detached(source)).catch(() => undefined);
});

function closeWakeSocket() {
  const previous = wakeSocket; wakeSocket = null;
  if (previous) previous.close();
}

function connectWakeSocket() {
  if (!token || disconnected || !port || typeof WebSocket === 'undefined') return;
  // Which copy this is, never a credential: the token goes in the first message, below.
  const url = `ws://127.0.0.1:${port}/wake?host=${globalThis.__cosBrowserWorker ? 'cos' : 'browser'}`;
  if (wakeSocket?.url === url && wakeSocket.readyState <= 1) return;
  closeWakeSocket();
  const connection = new WebSocket(url);
  wakeSocket = connection;
  connection.onopen = () => {
    if (wakeSocket !== connection || !token || disconnected) { connection.close(); return; }
    // Pairing credentials never enter a URL, content script or page.
    connection.send(token);
  };
  connection.onmessage = (event) => {
    if (wakeSocket !== connection) return;
    if (event.data === 'ping') connection.send('pong');
    else if (event.data === 'browser-control') void pumpBrowserControl().catch(() => undefined);
    else if (event.data === 'wake') {
      void pumpBrowserControl().catch(() => undefined);
      void maintain(true).catch(() => undefined);
    }
  };
  connection.onerror = () => connection.close();
  connection.onclose = () => {
    if (wakeSocket === connection) {
      wakeSocket = null;
      void activeTabs?.revoke().catch(() => undefined);
    }
  };
  // Existing startup/maintenance reconnects after app/browser restart. No retry timer.
}
async function applyRequestedBrowserPreferences(request) {
  if (!request || !/^[a-f0-9-]{36}$/i.test(request.nonce) || !Number.isFinite(request.expiresAt) ||
      request.expiresAt <= Date.now() || request.expiresAt > Date.now() + 70000 || !request.patch ||
      Object.keys(request.patch).some(key => !['overwrite', 'durations'].includes(key) || typeof request.patch[key] !== 'boolean')) return;
  const key = 'browserPreferenceReceipt';
  const stored = await chrome.storage.session.get(key);
  let receipt = stored[key];
  if (!receipt || receipt.nonce !== request.nonce) {
    // Reserve before the write: a worker crash must not replay an ambiguous change
    // over a newer popup choice. Report uncertainty through this same request.
    receipt = { nonce: request.nonce, values: null, error: 'The previous preference write was not confirmed. Refresh before changing it again.' };
    await chrome.storage.session.set({ [key]: receipt });
    try {
      const patch = {};
      if (typeof request.patch.overwrite === 'boolean') patch.renderStreamEnabled = request.patch.overwrite;
      if (typeof request.patch.durations === 'boolean') patch.showStreamTimes = request.patch.durations;
      if (Object.keys(patch).length) await chrome.storage.local.set(patch);
      const actual = await chrome.storage.local.get(['renderStreamEnabled', 'showStreamTimes']);
      receipt = { nonce: request.nonce, values: { overwrite: actual.renderStreamEnabled !== false, durations: actual.showStreamTimes === true } };
      await chrome.storage.session.set({ [key]: receipt });
    } catch {
      receipt = { nonce: request.nonce, values: null, error: 'The extension could not confirm its saved preferences. Refresh before retrying.' };
      await chrome.storage.session.set({ [key]: receipt });
    }
  }
  await call('/browser/preferences', { method: 'POST', body: JSON.stringify(receipt) });
}

/** A marked start page this old, for a message or command the app no longer lists, is left over. */
const LEFTOVER_OPENING_MS = 5 * 60_000;
/**
 * Closes a start page this extension opened for a new chat's first message, or for a worker or
 * handoff command, once the app no longer lists that message or command at all. The cancel path
 * closes a message's page through its own entry, but a claim that outlived a change of ChatGPT
 * browser and an app restart left one on ChatGPT's start page for 13 hours, and a worker that
 * failed before its first message left its page behind (2.1.41 bug hunt). Only an old, inactive,
 * unpinned page closes, and only when the page proves it untouched: its own marker, no chat,
 * nothing typed, attached or sent.
 */
async function closeLeftoverOpenings(tabs, listed, handed, liveCommands = null) {
  for (const tab of tabs) {
    if (!Number.isInteger(tab.id) || tab.pinned || tab.active || tab.pendingUrl || conversationFromUrl(tab.url)) continue;
    if (!Number.isFinite(tab.lastAccessed) || Date.now() - tab.lastAccessed < LEFTOVER_OPENING_MS) continue;
    let id = null, command = null;
    try {
      const url = new URL(tab.url || '');
      if (url.origin !== 'https://chatgpt.com') continue;
      const hash = new URLSearchParams(url.hash.slice(1));
      id = url.searchParams.get('cos-input') || hash.get('cos-input');
      command = url.searchParams.get('clf') || hash.get('clf');
    } catch { continue; }
    const leftoverInput = !!id && /^[a-f0-9-]{36}$/i.test(id) && !listed.has(id) && !handed.has(id);
    // A command page closes only against the app's own command list, never by its absence.
    const leftoverCommand = !id && !!command && /^[a-f0-9]{8,64}$/i.test(command) && liveCommands !== null && !liveCommands.has(command);
    if (!leftoverInput && !leftoverCommand) continue;
    const source = { tab: tab.id, documentId: tabDocuments[String(tab.id)], navigationEpoch: tabEpochs[String(tab.id)] };
    if (!ownsDocument(source)) continue;
    try {
      const proof = await tabReply(tab.id, leftoverInput ? { type: 'clf-close-cancelled-opening', id } : { type: 'clf-close-cancelled-opening', command },
        { documentId: source.documentId });
      const current = await chrome.tabs.get(tab.id);
      if (proof?.safe === true && ownsDocument(source) && current && !current.pinned && !current.active &&
          !current.pendingUrl && current.url === tab.url) await chrome.tabs.remove(tab.id);
    } catch { /* only the exact, still-owned, untouched start page closes */ }
  }
}

/** Retire idle app-owned documents and redundant copies, preserving exact unsent drafts. */

async function pruneManagedTabs(tabs, policy, protectedChats, closable) {
  const retired = new Set((Array.isArray(policy.retiredConversations) ? policy.retiredConversations : []).map(cleanConversationId).filter(Boolean));
  const managed = new Set((Array.isArray(policy.managedConversations) ? policy.managedConversations : []).map(cleanConversationId).filter(Boolean));
  for (const id of closable) managed.add(id);
  const owned = tab => managed.has(conversationForTab(tab));
  // Keep the selected/recent copy. The oldest surplus goes first, independent of query order.
  const ordered = [...tabs].sort((a, b) => Number(b.active === true) - Number(a.active === true) || (b.lastAccessed || 0) - (a.lastAccessed || 0) || a.id - b.id);
  const keeper = new Map();
  for (const tab of ordered) if (owned(tab) && !keeper.has(conversationForTab(tab))) keeper.set(conversationForTab(tab), tab.id);
  const activity = policy.conversationActivityAt || {};
  // Order by model work. Recent user access separately vetoes ordinary idle closure;
  // reading an old chat must not make its model work look active or change reuse policy.
  const reading = tab => {
    if (tab.active) return true;
    const age = Date.now() - tab.lastAccessed;
    return Number.isFinite(tab.lastAccessed) && tab.lastAccessed > 0 && age >= 0 &&
      Number.isFinite(policy.idleCloseAfterMs) && policy.idleCloseAfterMs > 0 && age < policy.idleCloseAfterMs;
  };
  const candidates = ordered.filter(owned).sort((a, b) =>
    Number(keeper.get(conversationForTab(b)) !== b.id) - Number(keeper.get(conversationForTab(a)) !== a.id) ||
    (activity[conversationForTab(a)] || 0) - (activity[conversationForTab(b)] || 0) || a.id - b.id);
  let remaining = [...tabs];
  for (const tab of candidates) {
    const conversationId = conversationForTab(tab);
    if (!Number.isInteger(tab.id) || tab.pinned) continue;
    const duplicate = keeper.get(conversationId) !== tab.id && remaining.some(other => other.id !== tab.id && conversationForTab(other) === conversationId);
    if (protectedChats.has(conversationId)) continue;
    // App policy can release an idle page without retiring its durable worker/chat.
    // Keep a selected or recently read page; terminal/duplicate cleanup keeps its own rules.
    if (!duplicate && !retired.has(conversationId) && !closable.has(conversationId)) continue;
    const idlePage = !duplicate && !retired.has(conversationId);
    if (idlePage && reading(tab)) continue;
    const source = { tab: tab.id, documentId: tabDocuments[String(tab.id)], navigationEpoch: tabEpochs[String(tab.id)] };
    if (!ownsDocument(source) || journalCountForConversation(conversationId) > 0) continue;
    const cancelledClaims = (Array.isArray(policy.cancelledDecisionClaims) ? policy.cancelledDecisionClaims : [])
      .filter(claim => claim.conversationId === conversationId);
    const cancelledDecisions = cancelledClaims.filter(claim => claim.owner === `${source.tab}:${source.documentId}:${source.navigationEpoch}`);
    // Cancellation names a document, not every future tab that happens to reopen its chat.
    if (cancelledClaims.length && !cancelledDecisions.length) continue;
    try {
      const current = await chrome.tabs.get(tab.id);
      if (current.pinned || (idlePage && reading(current)) || conversationFromUrl(current.url) !== conversationId || current.pendingUrl) continue;

      const proof = await tabReply(tab.id, { type: 'clf-tab-close-check', conversationId,
        ...(cancelledDecisions.length ? { cancelledDecisions } : {}) }, { documentId: source.documentId });
      if (proof?.safe !== true || proof.conversationId !== conversationId || proof.navigationEpoch !== source.navigationEpoch || !ownsDocument(source)) continue;
      // Tidying is this extension's decision, not the user's: report it as such, so the app does
      // not pause the chat's recovery as if its owner had closed it (2026-09-26: a stopped prime
      // was pruned four times and each close read as "closed deliberately", which blocked its
      // automatic restart for good).
      // Queue onRemoved behind the actual API result (the Internal host may emit it
      // before remove resolves). An attempted/rejected removal is not origin proof.
      const removed = await serializeTab(tab.id, async () => {
        const latest = await chrome.tabs.get(tab.id);
        if (latest.pinned || (idlePage && reading(latest)) || latest.pendingUrl || conversationFromUrl(latest.url) !== conversationId || !ownsDocument(source) || journalCountForConversation(conversationId) > 0) return false;
        await chrome.tabs.remove(tab.id);
        tabRemovals[String(tab.id)] = { ...source, conversationId };
        tabRemovals = Object.fromEntries(Object.entries(tabRemovals).slice(-1000));
        await persistLive();
        return true;
      });
      if (removed) remaining = remaining.filter(other => other.id !== tab.id);
    } catch { /* Missing document, navigation or unreadable draft state is not close permission. */ }
  }
  return remaining;
}

/**
 * Pairs a worker that has no token yet, unless the user disconnected it on purpose.
 *
 * Nothing else pairs on its own: `/pair` used to run only from the popup or from a request a
 * ChatGPT page triggered. A freshly loaded extension (new id, empty storage) therefore stayed
 * unpaired until someone opened the popup (#568). This retained legacy transport no longer
 * installs recorders into ChatGPT pages.
 */
async function ensurePaired() {
  if (!chatgptBridgeEnabled()) return false;
  if (token !== null || disconnected) return false;
  const result = await provision();
  if (!result || !result.ok) return false;
  // Attach the wake channel now rather than on the next 30-second maintenance pass.
  try { connectWakeSocket(); } catch { /* The next maintenance pass attaches it. */ }
  return true;
}

function maintain(woken = false) {
  // Alarm, observation-drain and startup can arrive while tabs.create is awaiting Chrome.
  // Share the whole scan/create pass so one outbox UUID cannot acquire two tabs before ACK.
  if (maintenanceFlight) { maintenanceAgain ||= woken; return maintenanceFlight; }
  maintenanceFlight = (async () => {
    do { maintenanceAgain = false; await maintainOnce(); } while (maintenanceAgain);
  })().finally(() => { maintenanceFlight = null; });
  return maintenanceFlight;
}

/**
 * Reloads this extension into the newer build the app ships, when nothing would be cut off.
 *
 * Chrome keeps running the old service worker after the folder changes, so an app update used to
 * leave every user on the old extension until they found Reload in chrome://extensions. The app
 * now offers the newer build in `/status`; this waits until the app runs no tool call, no input
 * or command is in flight and every ChatGPT page answers that it is idle, then has the app update
 * the folder and reloads at once. `onInstalled` re-injects the open ChatGPT tabs afterwards.
 * One attempt per (running build, offered build): an extension loaded from some other folder
 * would come back as the same old build, and must not reload again and again.
 */
/**
 * The extension follows the app it is paired with.
 *
 * Its texts use the app's interface language (i18n.js reads `appLanguage`), not Chrome's. And a
 * reinstalled extension, whose new id starts with empty storage, takes back the preferences the
 * app kept for it; values stored here always win over the app's copy.
 */
const APP_LANGUAGE_KEY = 'appLanguage';
const APP_LANGUAGES = new Set(['en', 'de', 'es', 'fr', 'pt-BR', 'pt-PT', 'ru', 'tr', 'vi', 'ja', 'ko', 'zh-CN', 'zh-TW']);
/*
 * 2026-10-30: the extension in one Chrome never stored the app's language in weeks (the same build
 * stored it at once elsewhere) and showed Chrome's language until its worker restarted. Nothing said
 * why: a storage read that never answers, or a refused write, was swallowed. So the read is bounded,
 * the language is written once per worker and again on a change rather than trusted to the stored copy,
 * and the outcome is kept for the diagnostics report (`appLanguageState`).
 */
const FOLLOW_READ_MS = 5_000;
let appLanguageApplied = null;
let appLanguageError = null;
/** A write that failed or timed out may still land later, so the next status writes again (CodeRabbit on #1940). */
let appLanguageUnconfirmed = false;
function appLanguageState() {
  return { applied: appLanguageApplied, error: appLanguageError };
}
/** A storage call that gives up after FOLLOW_READ_MS instead of waiting for good. */
async function boundedStorage(call, what) {
  let timer = null;
  try {
    return await Promise.race([
      call,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`storage ${what} did not answer within ${FOLLOW_READ_MS / 1000} s`)), FOLLOW_READ_MS); })
    ]);
  } finally { clearTimeout(timer); }
}
function boundedStorageGet(keys) {
  return boundedStorage(chrome.storage.local.get(keys), 'read');
}
// Statuses are applied one at a time, so a slow older read can never write its language after a
// newer one. While one runs, only the newest waiting status is kept: a burst of statuses must not
// queue a read each and hold a newer language back (CodeRabbit on #1940). A status without a
// language or kept preferences keeps the waiting one's.
let followWaiting = null;
let followRunning = null;
function followApp(data) {
  followWaiting = {
    language: data?.language ?? followWaiting?.language,
    browserPreferences: data?.browserPreferences ?? followWaiting?.browserPreferences
  };
  followRunning ??= (async () => {
    try {
      while (followWaiting) {
        const next = followWaiting;
        followWaiting = null;
        await followAppNow(next).catch(() => undefined);
      }
    } finally { followRunning = null; }
  })();
  return followRunning;
}
/**
 * Settles once no status is being applied, at most after two bounded storage calls and a little: a
 * diagnostics snapshot read just after a language change otherwise saw the old stored language,
 * and the app logged a mismatch that was not one (CodeRabbit on #1940).
 */
function followSettled() {
  let timer = null;
  return Promise.race([followRunning ?? Promise.resolve(), new Promise(resolve => { timer = setTimeout(resolve, 2 * FOLLOW_READ_MS + 1_000); })])
    .catch(() => undefined).finally(() => clearTimeout(timer));
}
async function followAppNow(data) {
  const language = APP_LANGUAGES.has(data?.language) ? data.language : null;
  const kept = data?.browserPreferences;
  const keptValid = kept && typeof kept.overwrite === 'boolean' && typeof kept.durations === 'boolean';
  if ((!language || (language === appLanguageApplied && !appLanguageUnconfirmed)) && !keptValid) return;
  let readFailed = null;
  const stored = await boundedStorageGet([APP_LANGUAGE_KEY, RENDER_STREAM_KEY, SHOW_TIMES_KEY])
    .catch(error => { readFailed = String(error?.message || error).slice(0, 200); return null; });
  const patch = {};
  // Unread storage still gets the language: it is the app's, not a preference the person set here.
  if (language && (language !== appLanguageApplied || appLanguageUnconfirmed) && (!stored || stored[APP_LANGUAGE_KEY] !== language)) patch[APP_LANGUAGE_KEY] = language;
  // Kept preferences only fill an extension that provably has none, so they need the read.
  if (keptValid && stored && !(RENDER_STREAM_KEY in stored) && !(SHOW_TIMES_KEY in stored)) {
    patch[RENDER_STREAM_KEY] = kept.overwrite;
    patch[SHOW_TIMES_KEY] = kept.durations;
  }
  // The worker takes the app's language at once, whatever storage does: a page that asks
  // (`i18n_catalog` with `current`) gets it even while the write below fails (CodeRabbit on #1940).
  // A failed write stays unconfirmed, so the next status writes again.
  if (language) appLanguageApplied = language;
  try {
    // A write that never answers is bounded too: it must not hold every later status (CodeRabbit on #1940).
    if (Object.keys(patch).length) await boundedStorage(chrome.storage.local.set(patch), 'write');
    if (language) appLanguageApplied = language;
    // Confirmed only by writing the language, or by reading it already stored: a status with kept
    // preferences alone proves nothing about it (CodeRabbit on #1940).
    if (patch[APP_LANGUAGE_KEY] || (language && stored?.[APP_LANGUAGE_KEY] === language)) appLanguageUnconfirmed = false;
    // An unconfirmed language keeps the error that left it unsaved (CodeRabbit on #1940).
    if (!appLanguageUnconfirmed) appLanguageError = readFailed;
  } catch (error) {
    if (patch[APP_LANGUAGE_KEY]) appLanguageUnconfirmed = true;
    // A failed preferences-only write does not replace the reason the language is still unsaved (CodeRabbit on #1940).
    if (patch[APP_LANGUAGE_KEY] || !appLanguageUnconfirmed) appLanguageError = String(error?.message || error).slice(0, 200);
  }
}

/**
 * The popup paints with the app's colors and theme (the app's extension-appearance.ts sends them with
 * every status). Stored when they change, so a popup opened while the app is closed keeps the last look.
 */
const APP_APPEARANCE_KEY = 'appAppearance';
const APPEARANCE_THEMES = new Set(['light', 'dark', 'system']);
// Every color the app sends (main/extension-appearance.ts); a palette missing one is no palette.
const APPEARANCE_TOKENS = ['--page', '--card', '--ink', '--soft', '--faint', '--line', '--edge', '--hover', '--track',
  '--accent', '--accent-wash', '--accent-fill', '--on-accent', '--knob-off', '--knob-on', '--green', '--green-wash',
  '--red', '--red-wash'];
let appAppearanceApplied = null;
let appAppearanceWriting = null;
let appAppearancePending = null;
function validAppearanceTokens(tokens) {
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) return false;
  const entries = Object.entries(tokens);
  return entries.length > 0 && entries.length <= 40 && entries.every(([name, value]) => /^--[a-z-]{2,30}$/.test(name) && /^#[0-9a-f]{6}$/i.test(value)) &&
    APPEARANCE_TOKENS.every(name => Object.hasOwn(tokens, name));
}
function followAppearance(value) {
  if (!value || !APPEARANCE_THEMES.has(value.theme) || !validAppearanceTokens(value.light) || !validAppearanceTokens(value.dark)) return;
  writeAppearance(JSON.stringify({ theme: value.theme, light: value.light, dark: value.dark }));
}
function writeAppearance(json) {
  // One write at a time. Colors that arrive meanwhile wait, and only the newest of them is written
  // after it: a theme changed during a slow write is not lost if no status follows.
  if (appAppearanceWriting) { appAppearancePending = json; return; }
  appAppearancePending = null;
  if (json === appAppearanceApplied) return;
  appAppearanceWriting = boundedStorage(chrome.storage.local.set({ [APP_APPEARANCE_KEY]: JSON.parse(json) }), 'write')
    .then(() => { appAppearanceApplied = json; })
    // A write that failed or timed out may still land later: nothing is known to be stored, so the
    // next colors are written even when they equal the last ones written (CodeRabbit on #2013).
    .catch(() => { appAppearanceApplied = null; })
    .finally(() => {
      appAppearanceWriting = null;
      if (appAppearancePending) writeAppearance(appAppearancePending);
    });
}

let extensionReloadPending = false;
/**
 * Why an offered extension update has not happened yet, reported with the next `/status` so the
 * app can log it once. Without it, an update that never ran left no trace anywhere: on 2026-10-03
 * an idle browser kept the old build after the app updated, and nothing said which check held it.
 */
let extensionUpdateHold = null;
/**
 * Firefox runs the signed add-on installed from its .xpi and updates it through its own update
 * manifest; the folder the app keeps for Chromium is not what Firefox loads, so reloading would
 * only reload the same build. `runtime.getBrowserInfo` exists only in Firefox.
 */
function updatedByBrowser() {
  return typeof chrome.runtime.getBrowserInfo === 'function';
}

/** How long an offered update waits only for answering ChatGPT pages before it goes ahead anyway. */
const CHAT_BUSY_UPDATE_AFTER_MS = 30 * 60_000;
/** Since when this update attempt has waited for answering pages, kept across worker restarts. */
let chatBusySince = null;
async function chatBusyWait(attempt) {
  const key = 'extensionUpdateBusySince';
  if (!chatBusySince) {
    const stored = await chrome.storage.session?.get?.(key).catch(() => null);
    const saved = stored?.[key];
    if (saved && saved.attempt === attempt && Number.isFinite(saved.at)) chatBusySince = saved;
  }
  if (!chatBusySince || chatBusySince.attempt !== attempt) {
    chatBusySince = { attempt, at: Date.now() };
    await chrome.storage.session?.set?.({ [key]: chatBusySince }).catch(() => undefined);
  }
  return Math.max(0, Date.now() - chatBusySince.at);
}

async function reloadForExtensionUpdate(offer, liveOpenings, liveCommands, liveSending = null) {
  if (extensionReloadPending) return;
  if (updatedByBrowser()) { extensionUpdateHold = offer ? 'browser-updates-itself' : null; return; }
  if (!offer || typeof offer.build !== 'string' || !/^[0-9a-f]{12}$/.test(offer.build)) { extensionUpdateHold = null; return; }
  await workerStampReady;
  if (!workerStampValue || workerStampValue === offer.build) { extensionUpdateHold = null; return; }
  // A chat with an agent or an active Goal is usually just waiting; only running work counts.
  if (offer.busy !== false) { extensionUpdateHold = 'app-busy'; return; }
  // Only a message being sent holds the update: one the browser claimed, or one whose tab this browser is
  // still preparing. A message that only waits in the queue (a blocked chat can keep one for hours) is
  // offered again after the reload. An app that does not list the ones being sent keeps the old rule.
  // A tab only kept for a message (`ready`, the send check holding it) prepares nothing (CodeRabbit).
  const sending = liveSending
    ? liveSending.size > 0 || [...liveOpenings].some(id => ['opening', 'preparing'].includes(inputOpenings[id]?.stage))
    : liveOpenings.size > 0;
  if (sending) { extensionUpdateHold = 'sending'; return; }
  if (liveCommands.size) { extensionUpdateHold = 'commands'; return; }
  const attempt = `${workerStampValue}>${offer.build}`;
  if ((await chrome.storage.local.get('extensionReloadAttempt')).extensionReloadAttempt === attempt) { extensionUpdateHold = 'already-tried'; return; }
  let busyFor = 0;
  for (const tab of await chrome.tabs.query({ url: CHATGPT_TAB_URLS })) {
    if (!Number.isInteger(tab.id) || tab.discarded === true) continue;
    const ping = await tabReply(tab.id, { type: 'clf-recorder-ping' }).catch(() => null);
    // A page that cannot answer has nothing running here. One that answers without `busy` runs an
    // older recorder that cannot say, so it is treated as busy.
    if (ping && ping.busy !== false) {
      // Long Goal and Loop chats answer almost without a pause, so an update that waits for every
      // page to be idle could wait for days (2026-10-31, the maintainer's Mac). After waiting this
      // long only for answering pages, it goes ahead at a moment when no tool call runs and nothing
      // is being sent: the reload re-injects the pages, and the app recovers an answer in progress.
      busyFor = await chatBusyWait(attempt);
      if (busyFor < CHAT_BUSY_UPDATE_AFTER_MS) { extensionUpdateHold = 'chat-busy'; return; }
      break;
    }
  }
  extensionReloadPending = true;
  try {
    const prepared = await call('/extension/update', { method: 'POST',
      body: JSON.stringify(busyFor ? { pastBusyChatsMs: busyFor } : {}) });
    // The app saw a message go out since the last status: that holds the update, as one listed would.
    if (prepared.ok && prepared.data?.hold === 'sending') { extensionUpdateHold = 'sending'; return; }
    // A tool call started after the last status: the app holds the update at the last moment too.
    if (prepared.ok && prepared.data?.hold === 'app-busy') { extensionUpdateHold = 'app-busy'; return; }
    if (!prepared.ok || prepared.data?.ready !== true || prepared.data.build !== offer.build) { extensionUpdateHold = 'folder-not-ready'; return; }
    extensionUpdateHold = null;
    await chrome.storage.local.set({ extensionReloadAttempt: attempt });
    chrome.runtime.reload();
  } finally {
    extensionReloadPending = false;
  }
}

async function maintainOnce() {
  // The app decides whether there is recovery work; a worker holding no tabs is not a worker
  // with nothing to do, it is the one that has to open the chat the app is owed.
  if (token === null) {
    await renderingLeases(() => activeTabs?.revoke());
    if (!(await ensurePaired().catch(() => false)) || token === null) return;
  }
  const intent = connectionEpoch;
  let observedTabs = [];
  try { observedTabs = await chrome.tabs.query({ url: CHATGPT_TAB_URLS }); } catch { /* Status/recovery still runs; no unobserved tab is pruned. */ }
  const openConversations = [...new Set(observedTabs.map(conversationForTab).filter(Boolean))];
  if (intent !== connectionEpoch || !token || disconnected) return;
  // A discarded or frozen tab still answers the query with its URL, but its page is gone or
  // suspended: nothing the app owes that chat — recording, input, a wake — can arrive until
  // it is reloaded, and no close or silence path will ever say so. Report the shells
  // separately so the app can tell "open" from "alive". (`frozen` exists on Chrome 132+;
  // older versions simply report undefined.)
  const stalledConversations = [...new Set(observedTabs
    .filter((tab) => tab && (tab.discarded === true || tab.frozen === true))
    .map(conversationForTab)
    .filter(Boolean))];
  if (intent !== connectionEpoch || !token || disconnected) return;
  const reply = await call('/status', { method: 'POST', body: JSON.stringify({ openConversations, stalledConversations,
    ...(extensionUpdateHold ? { updateHold: extensionUpdateHold } : {}) }) });
  if (intent !== connectionEpoch || !token || disconnected) return;
  if (!reply.ok || !reply.data) { await renderingLeases(() => activeTabs?.revoke()); return; }
  await rememberBackgroundPlacement(reply.data.backgroundPlacement);
  const liveChats = new Set(Array.isArray(reply.data.nonDiscardableConversations) ? reply.data.nonDiscardableConversations : []);
  const liveOpenings = new Set(Array.isArray(reply.data.inputOpeningIds) ? reply.data.inputOpeningIds : []);
  const liveCommands = new Set(Array.isArray(reply.data.commandIds) ? reply.data.commandIds : []);
  const liveSending = Array.isArray(reply.data.inputSendingIds) ? new Set(reply.data.inputSendingIds) : null;
  void reloadForExtensionUpdate(reply.data.extensionUpdate, liveOpenings, liveCommands, liveSending).catch(() => undefined);
  void followApp(reply.data).catch(() => undefined);
  followAppearance(reply.data.appearance);
  // Only the app's own list of open messages may call a marked page left over; an older app sends none.
  if (Array.isArray(reply.data.inputOpeningIds)) void closeLeftoverOpenings(observedTabs, liveOpenings,
    new Set((Array.isArray(reply.data.inputs) ? reply.data.inputs : []).map(input => input?.id)),
    Array.isArray(reply.data.commandIds) ? liveCommands : null).catch(() => undefined);
  const renderingWanted = tab => {
    if (intent !== connectionEpoch || !token || disconnected) return false;
    if (liveChats.has(conversationForTab(tab))) return true;
    try {
      const url = new URL(tab.url);
      // A worker/resume owns a command before it owns a provider conversation.
      // Discard protection alone does not let a minimized page paint its editor.
      // Reuse the created-tab custody and the app's current command publication.
      const custody = discardProtectedTabs[String(tab.id)];
      const queryCommand = url.searchParams.get('clf'), hashCommand = new URLSearchParams(url.hash.slice(1)).get('clf');
      if (custody && custody !== true && liveCommands.has(custody.commandId) &&
          Date.now() >= custody.at && Date.now() - custody.at < COMMAND_TAB_PROTECTION_MS &&
          !Object.prototype.hasOwnProperty.call(terminalDocuments, String(tab.id)) &&
          (!custody.documentId || custody.documentId === tabDocuments[String(tab.id)])) {
        // Once the provider conversation is bound, its ordinary live-chat grant
        // takes over. A manual move to another chat cannot borrow this opening.
        const start = custody.url ? new URL(custody.url) : null;
        if (!conversationFromUrl(tab.url) && url.origin === 'https://chatgpt.com' &&
            url.pathname === (start?.pathname || '/') &&
            (!queryCommand || !hashCommand || queryCommand === hashCommand) &&
            (queryCommand || hashCommand) === custody.commandId) return true;
      }
      const id = url.searchParams.get('cos-input') || new URLSearchParams(url.hash.slice(1)).get('cos-input');
      if (liveOpenings.has(id) && inputOpenings[id]?.tab === tab.id) return true;
      // Reuse has no input marker until native New Chat/Work -> Chat finishes.
      // Its elected document owns that one transition, including the home render.
      return Object.entries(inputOpenings).some(([inputId, opening]) =>
        liveOpenings.has(inputId) && opening.stage === 'preparing' && opening.tab === tab.id &&
        opening.documentId === tabDocuments[String(tab.id)] &&
        !Object.prototype.hasOwnProperty.call(terminalDocuments, String(tab.id)) &&
        (tab.url === opening.url && tabEpochs[String(tab.id)] === opening.navigationEpoch ||
          conversationFromUrl(opening.url) && url.origin === 'https://chatgpt.com' && url.pathname === '/' && !id &&
          tabEpochs[String(tab.id)] >= opening.navigationEpoch && tabEpochs[String(tab.id)] <= opening.navigationEpoch + 1));
    } catch { return false; }
  };
  const refreshRendering = async (tabs) => {
    if (!activeTabs || intent !== connectionEpoch || !token || disconnected) return;
    tabs ||= await chrome.tabs.query({ url: CHATGPT_TAB_URLS });
    // Bounded, and never fatal to the pass: a lease is a debugger command to each background chat tab,
    // and one that never answered, or failed to release, kept every later pass from reaching its repairs
    // (2026-11-01: a Loop chat's repairs were handed out ten times and never claimed, twice).
    if (intent === connectionEpoch && token && !disconnected)
      await renderingLeases(() => activeTabs.set('policy', tabs.filter(renderingWanted), renderingWanted));
  };
  // Reuse the app's current work policy. Old history, pins and tab presence do not qualify.
  await refreshRendering(observedTabs);
  // Generic connection diagnostics share one bounded flight and never hold common maintenance.
  publishCompanionDiagnostics();
  connectWakeSocket();
  void pumpBrowserControl().catch(() => undefined);
  await applyRequestedBrowserPreferences(reply.data.browserPreferenceRequest);
  const bounds = reply.data.browserWindowBounds;
  if (bounds && Number.isInteger(bounds.width) && bounds.width > 0 && bounds.width <= 800 &&
      Number.isInteger(bounds.height) && bounds.height > 0 && bounds.height <= 600) {
    backgroundWindowBounds = { width: bounds.width, height: bounds.height,
      ...(Number.isInteger(bounds.left) && Number.isInteger(bounds.top) ? { left: bounds.left, top: bounds.top } : {}) };
  }
  const backgroundReady = await reconcileBackgroundWindow(reply.data);
  await rememberConnectorNames(reply.data.connectorNames);
  await rememberConnectorApps(reply.data.connectorApps);
  if (!backgroundReady) await reconcileBackgroundWindow(reply.data);
  const monitoring = reply.data.recoveryMonitoring === true;
  if (monitoring !== recoveryMonitoring) {
    recoveryMonitoring = monitoring;
    await persistLive().catch(() => undefined);
  }
  const nonDiscardable = new Set(
    (Array.isArray(reply.data.nonDiscardableConversations) ? reply.data.nonDiscardableConversations : [])
      .map(cleanConversationId)
      .filter(Boolean)
  );
  const protectionWork = nonDiscardable.size > 0 || Object.keys(discardProtectedTabs).length > 0;
  // Chats the app has finished with: compacted source chats and stopped worker chats beyond
  // the ones the prime is likely to come back to. Their tabs are memory and nothing else.
  const closable = new Set(
    (Array.isArray(reply.data.closableConversations) ? reply.data.closableConversations : [])
      .map(cleanConversationId)
      .filter((conversationId) => conversationId && !nonDiscardable.has(conversationId))
  );
  const managedWork = Array.isArray(reply.data.managedConversations) && reply.data.managedConversations.length > 0;
  if (!protectionWork && !managedWork && closable.size === 0) return clearRetryIfIdle();
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: CHATGPT_TAB_URLS });
  } catch {
    return;
  }
  // Include this pass's newly elected input tab. The outbox projection, not its old marker,
  // keeps the opening eligible until the conversation's normal activity grant takes over.
  await refreshRendering(tabs);
  tabs = await pruneManagedTabs(tabs, reply.data, nonDiscardable, closable);
  if (protectionWork) {
    let changed = false;
    for (const tab of tabs) {
      if (!Number.isInteger(tab && tab.id)) continue;
      const key = String(tab.id);
      const custody = discardProtectedTabs[key];
      const ours = Boolean(custody);
      const conversation = conversationForTab(tab);
      const carrying = custody && custody !== true && Array.isArray(reply.data.commandIds) &&
        reply.data.commandIds.includes(custody.commandId) && Date.now() >= custody.at &&
        Date.now() - custody.at < COMMAND_TAB_PROTECTION_MS &&
        (!custody.conversationId || custody.conversationId === conversation) &&
        (!tab.pendingUrl || tab.pendingUrl === tab.url ||
          !conversation && tab.pendingUrl === custody.url);
      if (carrying && conversation && !custody.conversationId) {
        custody.conversationId = conversation;
        changed = true;
      }
      // Legacy input openings still use their marker; a retired command cannot borrow it.
      const opening = custody === true && !conversation && /[?&#](?:clf|cos-input)=/.test(tab.pendingUrl || tab.url || '');
      const protect = opening || carrying || nonDiscardable.has(conversation);
      if (custody && custody !== true && !carrying && protect) {
        discardProtectedTabs[key] = true;
        changed = true;
      }
      if (protect && tab.autoDiscardable !== false) {
        try {
          await chrome.tabs.update(tab.id, { autoDiscardable: false });
          if (!ours) {
            discardProtectedTabs[key] = true;
            changed = true;
          }
        } catch {
          // The tab changed after the scan. Its lifecycle event or the next pass reconciles it.
        }
      } else if (!protect && ours) {
        try {
          await chrome.tabs.update(tab.id, { autoDiscardable: true });
          delete discardProtectedTabs[key];
          changed = true;
        } catch {
          // Keep ownership so a transient failure cannot leave the tab protected forever.
        }
      }
    }
    if (changed) await persistLive().catch(() => undefined);
  }
  return clearRetryIfIdle();
}

function conversationStillOpen(conversationId) {
  return Object.values(tabConversations).some((value) => value === conversationId);
}

/**
 * The persisted tab-to-chat cache is an optimization, not proof that a user closed a tab.
 * After a worker restart or a document reload, the cache can be temporarily empty even
 * while Chrome still has the conversation open. Never file a deliberate close from that
 * absence alone. A failed tab query must defer the close rather than assert departure.
 */
async function verifiedConversationGone(conversationId) {
  if (conversationStillOpen(conversationId)) return 'present';
  let tabs;
  try { tabs = await chrome.tabs.query({ url: CHATGPT_TAB_URLS }); }
  catch { return 'unknown'; }
  if (!Array.isArray(tabs)) return 'unknown';
  // A navigation in progress still carries its *old* committed tab.url. The
  // pending URL is authoritative for departure so we do not keep a chat open
  // merely because the tab is on its way to a different page.
  if (tabs.some(tab => conversationFromUrl(tab.pendingUrl || tab.url) === conversationId)) return 'present';
  // A fresh content-script bind may have arrived while tabs.query was pending.
  return conversationStillOpen(conversationId) ? 'present' : 'gone';
}

// Each pending close is a distinct attempt. Repeated drains may see the same
// reason hundreds of times while a tab stays open; the activity log only needs
// the transition. Weak keys disappear with completed/replaced outbox entries and
// add no fields to persisted closeOutbox records.
const closeDecisionByEntry = new WeakMap();
function noteCloseDecision(entry, action, reason) {
  const previous = closeDecisionByEntry.get(entry);
  if (previous?.action === action && previous?.reason === reason) return;
  closeDecisionByEntry.set(entry, { action, reason });
  // Keep the reason finite and data-free. The app's existing diagnostics report
  // logs one actionable line; the worker console also shows it immediately.
  closeOutboxDecision = { at: Math.max(Date.now(), (closeOutboxDecision?.at || 0) + 1), action, reason };
  console.info(`close outbox: ${action} close; ${reason}`);
  if (typeof publishCompanionDiagnostics === 'function') void publishCompanionDiagnostics(true);
}

async function enqueueClose(conversationId, byExtension = false) {
  const id = cleanConversationId(conversationId);
  if (!id) return false;
  // Publish the final departure and let the existing maintenance pass revoke its protection.
  // The close itself never grants a replacement tab.
  recoveryMonitoring = true;
  const previous = closeOutbox.find((entry) => entry && entry.conversationId === id);
  if (!previous || (!byExtension && previous.byExtension === true)) {
    // A later user close must supersede an unacknowledged automatic departure.
    // Replace the entry so an older in-flight response cannot retire the new fact.
    closeOutbox = closeOutbox.filter((entry) => entry !== previous);
    closeOutbox.push({ conversationId: id, queuedAt: Date.now(), ...(byExtension ? { byExtension: true } : {}) });
    closeOutbox = closeOutbox.slice(-200);
    await persistLive();
  }
  scheduleRetry();
  return true;
}

async function drainCloses() {
  await load();
  if (closing || closeOutbox.length === 0 || !token) return { ok: true, pending: closeOutbox.length };
  closing = true;
  let changed = false;
  try {
    for (const entry of [...closeOutbox]) {
      const conversationId = cleanConversationId(entry && entry.conversationId);
      if (!conversationId) {
        closeOutbox = closeOutbox.filter((candidate) => candidate !== entry);
        changed = true;
        continue;
      }
      // An extension-owned navigation already has exact authority for this
      // departure. Its old tab URL may still be visible while Chrome navigates;
      // checking it would incorrectly suppress the close (#1086).
      if (entry.byExtension !== true) {
        const presence = await verifiedConversationGone(conversationId);
        if (presence === 'present') {
          if (conversationStillOpen(conversationId)) {
            // A new binding proves this queued close was superseded.
            noteCloseDecision(entry, 'discarded', 'conversation_binding_open');
            closeOutbox = closeOutbox.filter((candidate) => candidate !== entry);
            changed = true;
          } else {
            // A close can be queued before Chrome finishes the navigation.
            // Keep it for the next pass rather than discard the only departure.
            noteCloseDecision(entry, 'deferred', 'chrome_tab_open');
          }
          continue;
        }
        if (presence === 'unknown') {
          noteCloseDecision(entry, 'deferred', 'chrome_inventory_unavailable');
          continue;
        }
      }
      const result = await call('/closed', {
        method: 'POST',
        // Only a proven managed removal is non-manual; legacy/unknown departures stay conservative.
        body: JSON.stringify({ conversationId, manual: entry.byExtension !== true })
      });
      if (!result.ok) {
        scheduleRetry();
        break;
      }
      closeOutbox = closeOutbox.filter((candidate) => candidate !== entry);
      changed = true;
    }
    if (changed) await persistLive();
    clearRetryIfIdle();
    return { ok: true, pending: closeOutbox.length };
  } finally {
    closing = false;
  }
}

/**
 * Removes one tab's ownership and closes the app-side conversation only if it was last.
 *
 * `expected` protects an old page's delayed close from deleting a mapping that the same
 * tab has already replaced with a new conversation.
 */
/** A borrowed page leaves its chat within seconds; an older record belongs to a borrow that was abandoned. */
const TAB_REUSE_MS = 2 * 60_000;
/**
 * Whether this chat leaving this exact document was the borrow recorded in `tabReuses`. Spent on
 * first use: once the chat has left, any later departure of it is the user's again.
 */
function spendTabReuse(tab, conversationId, documentId) {
  const key = String(tab), row = tabReuses[key];
  if (!row || !documentId || row.documentId !== documentId || row.conversationId !== cleanConversationId(conversationId)) return false;
  delete tabReuses[key];
  void persistLive().catch(() => undefined);
  if (!(Date.now() - row.at < TAB_REUSE_MS)) return false;
  return true;
}

async function releaseTab(tab, expected = null, expectedDocument = null, expectedEpoch = null, byExtension = false) {
  await load();
  if (typeof tab !== 'number') return { ok: true, closed: false };
  const key = String(tab);
  const stillOwned = () =>
    (!expectedDocument || tabDocuments[key] === expectedDocument) &&
    (!Number.isSafeInteger(expectedEpoch) || tabEpochs[key] === expectedEpoch);
  if (!stillOwned()) return { ok: true, closed: false };
  // A fresh chat can have durable provisional observations before ChatGPT assigns /c/<id>.
  // Once this browser tab concretely leaves ChatGPT (or closes), those observations cannot be
  // safely rebound to a later unrelated chat that happens to reuse the same tab id.
  const provisional = expectedDocument ? `tab-${tab}:${expectedDocument}` : null;
  const reloadProvisional = reloadProvisionalKey(tab);
  const beforeJournal = journal.length;
  journal = journal.filter(
    (entry) =>
      (!provisional || entry.provisional !== provisional) &&
      (!reloadProvisional || entry.provisional !== reloadProvisional)
  );
  if (journal.length !== beforeJournal) await persistJournal();
  if (!stillOwned()) return { ok: true, closed: false };
  const current = cleanConversationId(tabConversations[key]);
  const wanted = cleanConversationId(expected);
  const protectedHere = Boolean(discardProtectedTabs[key]);
  if (current && (!wanted || current === wanted)) {
    delete tabConversations[key];
  }
  if (protectedHere) {
    try {
      await chrome.tabs.update(tab, { autoDiscardable: true });
    } catch {
      // A closed tab needs no restoration; navigation races are reconciled on the next pass.
    }
    delete discardProtectedTabs[key];
  }
  if ((current && (!wanted || current === wanted)) || protectedHere) await persistLive();
  if (!stillOwned()) return { ok: true, closed: false };
  const conversationId = wanted || current;
  if (!conversationId || conversationStillOpen(conversationId)) {
    return { ok: true, closed: false };
  }
  // Deliver anything still queued before telling the app the final browser view is gone.
  await drain();
  if (!stillOwned() || conversationStillOpen(conversationId)) return { ok: true, closed: false };
  await enqueueClose(conversationId, byExtension);
  const delivered = await drainCloses();
  // Closing runs inside this tab's ownership queue. Maintenance can offer input to
  // the same document and await its claim through that queue: awaiting it here
  // deadlocks New Chat reuse. Request the existing flight's next pass, then release
  // tab ownership so the elected document can claim its queued input.
  if (delivered.pending === 0) void maintain(true).catch(() => undefined);
  return { ok: true, closed: delivered.pending === 0, pendingClose: delivered.pending };
}

function conversationFromUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || (url.hostname !== 'chatgpt.com' && url.hostname !== 'chat.openai.com')) return null;
    // Matches chatgpt-dom.js: a Project conversation is `/g/<project>/c/<id>`, while
    // `/share/c/<id>` is a public snapshot the service worker must never bind a tab to.
    const match = /^\/(?:g\/[^/]+\/)?c\/([0-9a-f-]{8,64})(?:\/|$)/i.exec(url.pathname);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * The ChatGPT Project a URL belongs to, or null.
 *
 * Matches src/main/session/continuation.ts's
 * normalizeProjectId: only `g-p-` plus 32 hex digits counts. A Project chat's path appends the
 * Project's display name to that id, so the name is stripped here rather than carried into an
 * address that a rename would invalidate. Custom GPTs are also served from `/g/`, and their
 * slugs do not have this shape, so they are correctly not Projects.
 */
function projectFromUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || (url.hostname !== 'chatgpt.com' && url.hostname !== 'chat.openai.com')) return null;
    if (url.pathname.length > 512) return null;
    const match = /^\/g\/(g-p-[0-9a-f]{32})(?:-[^/]*)?\//i.exec(url.pathname);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

const CHATGPT_PROJECT_ID = /^g-p-[0-9a-f]{32}$/;

/**
 * The ChatGPT Project the recording tab shows this chat in (#1744), from the tab's own URL: the
 * chat's own Project route (`/g/g-p-…/c/<id>`) or, for a fresh chat's first observations before
 * ChatGPT names it, the Project home it was started on. Null when the tab is on another chat,
 * on a route without a chat for a named one, outside any Project, or cannot be read.
 */
async function tabChatgptProject(source, conversationId) {
  const tab = await chrome.tabs.get(source.tab).catch(() => null);
  if (!tab || tab.pendingUrl) return null;
  const shown = conversationFromUrl(tab.url);
  // A named chat counts only on its own route; a route without a chat (the Project home) only
  // for a fresh chat's first observations, so a late batch never takes the Project shown by then.
  if (shown ? shown !== conversationId : Boolean(conversationId)) return null;
  return projectFromUrl(tab.url);
}

function isChatGptUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' && (url.hostname === 'chatgpt.com' || url.hostname === 'chat.openai.com');
  } catch {
    return false;
  }
}

/** Serializes every ownership transition and owned side effect for one browser tab. */
const tabOperationQueues = new Map();

function serializeTab(tab, operation) {
  if (!Number.isInteger(tab)) return operation();
  const prior = tabOperationQueues.get(tab) || Promise.resolve();
  const current = prior.then(operation, operation);
  const tracked = current.finally(() => {
    if (tabOperationQueues.get(tab) === tracked) tabOperationQueues.delete(tab);
  });
  tabOperationQueues.set(tab, tracked);
  return tracked;
}

async function currentConversationDocument(source, conversationId) {
  if (!conversationId || !ownsDocument(source)) return false;
  const tab = await chrome.tabs.get(source.tab).catch(() => null);
  return Boolean(tab && !tab.pendingUrl && ownsDocument(source) && conversationFromUrl(tab.url) === conversationId);
}

/** Bind the exact accepted opening before any path can publish its first recorder evidence. */
async function bindPendingInputProject(message, source, conversationId) {
  const claim = message.projectInput;
  if (!claim) return { ok: true, projectBound: undefined };
  const ownerPrefix = `${source.tab}:${source.documentId}:`;
  if (!conversationId || !/^[a-f0-9-]{36}$/i.test(String(claim.id || '')) ||
      typeof claim.owner !== 'string' || !claim.owner.startsWith(ownerPrefix)) {
    return { ok: false, error: 'project_binding_pending' };
  }
  // A fresh Send legitimately promotes the same document from no route to /c/<id> and its
  // navigation epoch can advance. The stable document plus the input ledger's exact owner is
  // the authority; re-read Chrome around the app await so a later document/route cannot inherit it.
  if (!(await currentConversationDocument(source, conversationId))) return { ok: false, error: 'project_binding_pending' };
  const bound = await call('/input/bind', {
    method: 'POST', body: JSON.stringify({ id: claim.id, owner: claim.owner, conversationId })
  });
  if (!bound.ok || bound.data?.ok !== true || !(await currentConversationDocument(source, conversationId))) {
    return { ok: false, error: 'project_binding_pending' };
  }
  return { ok: true, projectBound: claim.id };
}

/**
 * The approval card's words and an answer's outcome, as this document reported them (2.1.38): the
 * person answers ChatGPT's card in the app, and only the page that shows the card presses it.
 * Bounded and reshaped here, so a page can send nothing else through these two parameters.
 */
function approvalQuery(message) {
  let query = '';
  const card = message.approvalCard;
  if (card && typeof card === 'object' && typeof card.id === 'string' && Array.isArray(card.lines)) {
    const lines = card.lines.filter(line => typeof line === 'string').slice(0, 8).map(line => line.slice(0, 300));
    query += `&approvalCard=${encodeURIComponent(JSON.stringify({ id: card.id.slice(0, 64), lines, allow: card.allow === true }))}`;
  }
  const result = message.approvalResult;
  if (result && typeof result === 'object' && typeof result.token === 'string' && typeof result.outcome === 'string')
    query += `&approvalResult=${encodeURIComponent(JSON.stringify({ token: result.token.slice(0, 64), outcome: result.outcome.slice(0, 20) }))}`;
  return query;
}

const HANDLERS = {

  async i18n_catalog(message) {
    // `current`: the language this worker applied from the app's last status (see followApp), so a
    // page whose own storage read hangs still shows it.
    const language = message?.current === true ? appLanguageApplied : String(message?.language || '');
    if (!language) return { ok: false };
    const messages = await globalThis.CLF_I18N?.catalogFor?.(language).catch(() => null);
    return messages ? { ok: true, ...(message?.current === true ? { language } : {}), messages } : { ok: false };
  },
  async register_document(_message, sender) {
    let result = await registerDocument(sender, _message);
    if (result?.ok === true) void maintain(true).catch(() => undefined);
    return result;
  },

  async status() {
    await load();
    const found = await discover();
    // Provisioning here as well as in call() is what makes the popup show "Connected"
    // the first time it is opened, rather than a truthful but useless "not paired".
    // Not after a deliberate disconnect: opening the popup to check is not a request to
    // undo the thing the popup was opened to check.
    if (found && !token && !disconnected) await provision();
    if (found && token) {
      void drainCommandAcks()
        .then(() => drain())
        .then(() => drainCloses())
        .catch(() => undefined);
    }
    return {
      connected: found !== null,
      port: found ? found.port : null,
      paired: token !== null,
      disconnected,
      connectorNames,
      connectorApps,
      ownCoreApp,
      pending: journal.length,
      pendingCommandAcks: commandAckOutbox.length,
      compatible: found ? found.compatible !== false : null,
      appVersion: found ? found.version : null,
      appProtocol: found ? found.bridge : null,
      extensionVersion: chrome.runtime.getManifest().version,
      extensionProtocol: BRIDGE_PROTOCOL,
      signInOffer: null, // The retired ChatGPT transfer has no active offer.
      ...(pairingError ? { pairError: pairingError } : {})
    };
  },
  async pair() {
    await load();
    // This message exists only behind the popup's Connect/Retry control. Advance the intent
    // generation so an older silent provision already on the wire cannot win after this
    // explicit reconnect, then tell the app this /pair is allowed to clear its durable latch.
    connectionEpoch++;
    const result = await provision(true);
    if (result && result.ok) {
      void drainCommandAcks()
        .then(() => drain())
        .then(() => drainCloses())
        .catch(() => undefined);
    }
    return result;
  },
  async unpair() {
    await load();
    closeWakeSocket();
    if (browserController) await (await browserController).revoke();
    // Invalidate any `/pair` already on the wire before changing the visible/persisted state.
    connectionEpoch++;
    token = null;
    // Remembered, not just cleared. Otherwise the next request — two seconds away in any
    // open tab — provisions a new token and the browser is connected again.
    disconnected = true;
    await renderingLeases(() => activeTabs?.revoke());
    pairingError = null;
    await persist();
    return { ok: true };
  },

  /**
   * Takes observations off a content script's hands.
   *
   * Answering ok means "journalled here", not "the app has it". That is the point: the
   * page can be reloaded a moment later, and this worker will keep retrying delivery.
   * Entries with no conversation id yet are journalled too, under the tab that saw
   * them, so the very first message of a fresh chat is durable before ChatGPT has
   * decided what to call the conversation.
   */
  async events(message, _sender, source) {
    await load();
    if (!ownsDocument(source)) return { ok: false, error: 'stale_document' };
    const conversationId = cleanConversationId(message.conversationId);
    const binding = await bindPendingInputProject(message, source, conversationId);
    if (!binding.ok) return binding;
    await noteTabConversation(source, message.conversationId);
    if (!ownsDocument(source) || (binding.projectBound && !await currentConversationDocument(source, conversationId)))
      return { ok: false, error: 'stale_document' };
    const key = tabKey(source);
    const chatgptProject = await tabChatgptProject(source, conversationId);
    const entries = (Array.isArray(message.entries) ? message.entries : []).map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const placed = chatgptProject ? { ...entry, chatgptProject } : entry;
      return placed.conversationId ? placed : { ...placed, provisional: key };
    });
    enqueue(entries);
    let ackBound = 0;
    if (message.conversationId) {
      bindProvisional(key, message.conversationId);
      ackBound = bindCommandAckProvisional(key, message.conversationId);
    }
    const stored = await persistJournal();
    if (ackBound > 0) await persistLive();
    if (!ownsDocument(source) || (binding.projectBound && !await currentConversationDocument(source, conversationId)))
      return { ok: false, error: 'stale_document' };
    if (ackBound > 0) await drainCommandAcks();
    const result = await drain();
    if (!ownsDocument(source) || (binding.projectBound && !await currentConversationDocument(source, conversationId)))
      return { ok: false, error: 'stale_document' };
    return { ok: true, pending: result.pending, durable: stored, projectBound: binding.projectBound };
  },

  /**
   * The tab now knows which conversation it is in.
   *
   * Everything it observed beforehand belongs to that conversation, including anything
   * journalled during a page load that happened before the id existed — the tab key
   * survives a reload, which is the whole reason it is the tab and not the page.
   */
  async bind(message, _sender, source) {
    await load();
    if (!ownsDocument(source)) return { ok: false, error: 'stale_document' };
    const conversationId = cleanConversationId(message.conversationId);
    const binding = await bindPendingInputProject(message, source, conversationId);
    if (!binding.ok) return binding;
    await noteTabConversation(source, message.conversationId);
    if (!ownsDocument(source) || (binding.projectBound && !await currentConversationDocument(source, conversationId)))
      return { ok: false, error: 'stale_document' };
    const key = tabKey(source);
    const bound = bindProvisional(key, String(message.conversationId || ''));
    const ackBound = bindCommandAckProvisional(key, String(message.conversationId || ''));
    if (bound > 0) {
      await persistJournal();
    }
    if (ackBound > 0) await persistLive();
    if (!ownsDocument(source) || (binding.projectBound && !await currentConversationDocument(source, conversationId)))
      return { ok: false, error: 'stale_document' };
    if (ackBound > 0) await drainCommandAcks();
    if (bound > 0) await drain();
    if (!ownsDocument(source) || (binding.projectBound && !await currentConversationDocument(source, conversationId)))
      return { ok: false, error: 'stale_document' };
    return { ok: true, bound, ackBound, projectBound: binding.projectBound };
  },
  async drain() {
    return drain();
  },
  /**
   * Registers exact request-id ownership for the currently live ChatGPT turn.
   *
   * Unlike normal transcript events this is an acknowledged identity operation: the app
   * creates/reuses the conversation session, stores the request-id join, reads it back, and
   * tells the page which ids are actually confirmed. content.js retries unconfirmed ids on a
   * later Fiber scan, so a sleeping worker/app can delay attribution but cannot silently turn a
   * known request into a permanent Unattributed call.
   */
  async correlate(message, _sender, source) {
    await load();
    if (!ownsDocument(source)) return { ok: false, error: 'stale_document' };
    const conversationId = cleanConversationId(message.conversationId);
    if (!conversationId) return { ok: false, error: 'bad_conversation_id' };
    const binding = await bindPendingInputProject(message, source, conversationId);
    if (!binding.ok) return binding;
    await noteTabConversation(source, conversationId);
    if (!(await currentConversationDocument(source, conversationId))) return { ok: false, error: 'stale_document' };
    const calls = Array.isArray(message.calls) ? message.calls : [];
    if (calls.length === 0) return { ok: false, error: 'bad_request_evidence' };
    const agent = typeof message.agent === 'string' && /^[a-z0-9-]{1,40}$/i.test(message.agent) ? message.agent : null;
    const agentCommandId = agent && typeof message.agentCommandId === 'string' && message.agentCommandId.length <= 200
      ? message.agentCommandId
      : null;
    const result = await call('/correlations', {
      method: 'POST',
      body: JSON.stringify({ conversationId, calls, ...(agent && agentCommandId ? { agent, agentCommandId } : {}) })
    });
    if (!(await currentConversationDocument(source, conversationId))) return { ok: false, error: 'stale_document' };
    return binding.projectBound && result.data && typeof result.data === 'object'
      ? { ...result, data: { ...result.data, projectBound: binding.projectBound } }
      : result;
  },
  async activity(message, _sender, source) {
    await load();
    if (!ownsDocument(source)) return { ok: false, error: 'stale_document' };
    await noteTabConversation(source, message.conversationId);
    if (!ownsDocument(source)) return { ok: false, error: 'stale_document' };
    // Goal drafts are conversation-scoped in the app but browser writes are tab-scoped. Tell
    // the app which tab is polling so two tabs showing the same chat cannot both receive and
    // submit one ready Goal draft.
    const query =
      `?conversationId=${encodeURIComponent(message.conversationId)}` +
      `&since=${Number(message.since) || 0}` +
      `&goalClient=${encodeURIComponent(String(source.tab))}` +
      // Forward only the helper states this document may report; these are diagnostics.
      (['absent', 'empty', 'ok'].includes(message.fiber) ? `&fiber=${message.fiber}` : '') +
      (typeof message.generating === 'boolean' ? `&generating=${message.generating ? 1 : 0}` : '') +
      (typeof message.approval === 'boolean' ? `&approval=${message.approval ? 1 : 0}` : '') +
      approvalQuery(message);
    const result = await call(`/activity${query}`);
    return ownsDocument(source) ? result : { ok: false, error: 'stale_document' };
  },
  /** Reads one already-recorded call only for the exact currently bound page document. */
  async activity_detail(message, _sender, source) {
    await load();
    const conversationId = cleanConversationId(message.conversationId);
    const callId = typeof message.callId === 'string' && message.callId.length > 0 && message.callId.length <= 200
      ? message.callId
      : null;
    const detailRevision = Number.isSafeInteger(message.detailRevision) && message.detailRevision > 0
      ? message.detailRevision
      : null;
    if (!conversationId || !callId || detailRevision === null) {
      return { ok: false, status: 400, error: 'bad_activity_detail' };
    }
    const current = async () => {
      if (!ownsDocument(source) || cleanConversationId(tabConversations[String(source.tab)]) !== conversationId) return false;
      const tab = await chrome.tabs.get(source.tab).catch(() => null);
      return Boolean(
        tab && !tab.pendingUrl && tab.status !== 'loading' && ownsDocument(source) &&
        cleanConversationId(tabConversations[String(source.tab)]) === conversationId &&
        conversationFromUrl(tab.url) === conversationId
      );
    };
    if (!(await current())) return { ok: false, error: 'stale_document' };
    const result = await call('/activity/detail', {
      method: 'POST',
      body: JSON.stringify({ conversationId, callId, detailRevision })
    });
    return await current() ? result : { ok: false, error: 'stale_document' };
  },
  async closed(message, _sender, source) {
    // releaseTab drains the queue and posts /closed itself, and only when this was the
    // last live tab on the conversation.
    return releaseTab(source.tab, message.conversationId, source.documentId, source.navigationEpoch,
      spendTabReuse(source.tab, message.conversationId, source.documentId));
  },

};

/** This browser's own name and version, for the diagnostics report; nothing else about it. */
async function browserIdentity() {
  const clean = (name, version) => /^[A-Za-z0-9 ._-]{1,40}$/.test(String(name || '')) && /^[0-9][0-9.]{0,30}$/.test(String(version || ''))
    ? { name: String(name), version: String(version) } : null;
  try {
    // Firefox answers for itself; Chrome-family browsers have no such call.
    if (typeof browser !== 'undefined' && typeof browser.runtime?.getBrowserInfo === 'function') {
      const info = await browser.runtime.getBrowserInfo();
      const named = clean(info?.name, info?.version);
      if (named) return named;
    }
  } catch { /* Fall through to the Chrome-family brands. */ }
  try {
    const data = navigator.userAgentData;
    const values = data && typeof data.getHighEntropyValues === 'function' ? await data.getHighEntropyValues(['fullVersionList']) : null;
    const brands = (Array.isArray(values?.fullVersionList) ? values.fullVersionList : Array.isArray(data?.brands) ? data.brands : [])
      .filter(entry => !/not.?a.?brand/i.test(String(entry?.brand || '')));
    // "Chromium" is listed by every Chrome-family browser; the other brand says which one it is.
    const entry = brands.find(item => item.brand !== 'Chromium') || brands[0];
    const named = entry && clean(entry.brand, entry.version);
    if (named) return named;
  } catch { /* Unknown below. */ }
  return { name: 'unknown', version: null };
}

/**
 * Browser and ChatGPT tab facts for the diagnostics report (2026-10-15): the browser's name and
 * version, ChatGPT tabs counted by state, and which of ChatGPT's controls the most recently used
 * awake tab still has. Counts and booleans only.
 */
async function environmentDiagnostics() {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: CHATGPT_TAB_URLS }); } catch { tabs = []; }
  if (!Array.isArray(tabs)) tabs = [];
  const backgroundWindow = await storedBackgroundWindow().catch(() => null);
  const count = test => tabs.filter(test).length;
  return {
    browser: await browserIdentity(),
    tabs: {
      open: tabs.length,
      discarded: count(tab => tab.discarded === true),
      frozen: count(tab => tab.frozen === true),
      loading: count(tab => tab.status === 'loading'),
      grouped: count(tab => Number.isInteger(tab.groupId) && tab.groupId >= 0),
      inBackgroundWindow: Number.isInteger(backgroundWindow?.id) ? count(tab => tab.windowId === backgroundWindow.id) : 0
    },
    page: null // No retired provider DOM is observed.
  };
}

/** Cache generic browser metadata for one minute without probing provider DOM. */
let environmentCache = null;
async function cachedEnvironmentDiagnostics() {
  if (environmentCache && Date.now() - environmentCache.at < 60_000) return environmentCache.value;
  const value = await environmentDiagnostics().catch(() => null);
  environmentCache = { at: Date.now(), value };
  return value;
}

/** Snapshot sent only to the current paired bridge; it does not grant work or recovery. */
async function companionDiagnosticSnapshot(found) {
  // Bounded like followApp's read: a storage that never answers must not hold every later report back.
  await followSettled();
  let readFailed = null;
  const preferences = await boundedStorageGet([RENDER_STREAM_KEY, SHOW_TIMES_KEY, APP_LANGUAGE_KEY])
    .catch(error => { readFailed = String(error?.message || error).slice(0, 200); return {}; });
  const languageState = appLanguageState();
  return {
    capturedAt: Date.now(),
    ...(closeOutboxDecision ? { closeOutboxDecision } : {}),
    language: { ...languageState, error: languageState.error ?? readFailed,
      stored: typeof preferences[APP_LANGUAGE_KEY] === 'string' ? preferences[APP_LANGUAGE_KEY] : null },
    status: {
      connected: found !== null,
      port: found ? found.port : null,
      paired: token !== null,
      disconnected,
      pending: journal.length,
      pendingCommandAcks: commandAckOutbox.length,
      compatible: found ? found.compatible !== false : null,
      appVersion: found ? found.version : null,
      appProtocol: found ? found.bridge : null,
      extensionVersion: chrome.runtime.getManifest().version,
      extensionProtocol: BRIDGE_PROTOCOL,
      pairError: pairingError
        ? { error: String(pairingError.error || ''), message: String(pairingError.message || '') }
        : null
    },
    preferences: { overwrite: preferences[RENDER_STREAM_KEY] !== false, durations: preferences[SHOW_TIMES_KEY] === true },
    // Defaults on a fresh install are not choices; the app keeps only values someone stored.
    preferencesStored: RENDER_STREAM_KEY in preferences || SHOW_TIMES_KEY in preferences,
    tab: null, // Retain the nullable diagnostics slot without the retired popup probe.
    environment: await cachedEnvironmentDiagnostics(),
  };
}

// Coalesce a follow-up snapshot when shared settings or delivery state changed during a report.
let companionDiagnosticsDirty = false;
function publishCompanionDiagnostics(changed = false) {
  if (companionDiagnosticsFlight && changed) companionDiagnosticsDirty = true;
  if (companionDiagnosticsFlight || !token || disconnected) return companionDiagnosticsFlight;
  const intent = connectionEpoch, credential = token, endpoint = port;
  const work = (async () => {
    const found = await discover();
    if (!found) return;
    const snapshot = await companionDiagnosticSnapshot(found);
    if (intent !== connectionEpoch || credential !== token || endpoint !== port || disconnected) return;
    await call('/diagnostics', { method: 'POST', body: JSON.stringify(snapshot) });
  })().catch(() => undefined).finally(() => {
    if (companionDiagnosticsFlight === work) companionDiagnosticsFlight = null;
    if (companionDiagnosticsDirty) { companionDiagnosticsDirty = false; void publishCompanionDiagnostics(); }
  });
  companionDiagnosticsFlight = work;
  return work;
}

// Venice work-tab bridge. Kept separate from the ChatGPT handlers below.
const VENICE_DOM_TOOLS = Object.freeze({
  query: function ({selector} = {}) {
    try {
      if (typeof selector !== 'string' || !selector.trim()) throw new TypeError('selector must be a non-empty string');
      const nodes = document.querySelectorAll(selector);
      return {ok: true, result: {count: nodes.length, matches: Array.from(nodes).slice(0, 20).map((element, i) => ({
        index: i + 1, tagName: element.tagName, id: element.id,
        className: (element.getAttribute('class') ?? '').slice(0, 80),
        text: (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
      }))}};
    } catch (error) {
      return {ok: false, error: error.message};
    }
  },
  read_text: function ({selector} = {}) {
    try {
      if (selector !== undefined && (typeof selector !== 'string' || !selector.trim())) {
        throw new TypeError('selector must be a non-empty string');
      }
      const element = selector === undefined ? document.body : document.querySelector(selector);
      if (!element) throw new Error('Element not found');
      return {ok: true, result: element.innerText.replace(/\s+/g, ' ').trim().slice(0, 2000)};
    } catch (error) {
      return {ok: false, error: error.message};
    }
  },
  click_selector: function ({selector} = {}) {
    try {
      if (typeof selector !== 'string' || !selector.trim()) throw new TypeError('selector must be a non-empty string');
      const element = document.querySelector(selector);
      if (!element) throw new Error('Element not found');
      if (element.matches(':disabled') || element.closest('[inert]') || typeof element.click !== 'function') {
        throw new Error('Element cannot be clicked');
      }
      element.scrollIntoView({block: 'center', inline: 'nearest'});
      if (!element.isConnected) throw new Error('Element was detached before click');
      let clicked = false;
      const onClick = () => { clicked = true; };
      element.addEventListener('click', onClick, {capture: true});
      try {
        element.click();
      } finally {
        element.removeEventListener('click', onClick, {capture: true});
      }
      if (!clicked) throw new Error('No click event was observed');
      return {ok: true, result: {clicked: true}};
    } catch (error) {
      return {ok: false, error: error.message};
    }
  },
  scroll: function ({dy} = {}) {
    try {
      if (typeof dy !== 'number' || !Number.isFinite(dy)) throw new TypeError('dy must be a finite number');
      window.scrollBy(0, dy);
      return {ok: true, result: window.scrollY};
    } catch (error) {
      return {ok: false, error: error.message};
    }
  },
  fill: function ({selector, value} = {}) {
    try {
      if (typeof selector !== 'string' || !selector.trim()) throw new TypeError('selector must be a non-empty string');
      if (typeof value !== 'string') throw new TypeError('value must be a string');
      const element = document.querySelector(selector);
      if (!element) throw new Error('Element not found');
      element.scrollIntoView({block: 'center', inline: 'nearest'});
      let prototype = Object.getPrototypeOf(element), setter;
      while (prototype && !setter) {
        setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
        prototype = Object.getPrototypeOf(prototype);
      }
      if (!setter) throw new Error('Element has no value setter');
      setter.call(element, value);
      element.dispatchEvent(new Event('input', {bubbles: true}));
      element.dispatchEvent(new Event('change', {bubbles: true}));
      return {ok: true, result: {filled: true}};
    } catch (error) {
      return {ok: false, error: error.message};
    }
  },
  press: function ({selector, key} = {}) {
    try {
      if (typeof selector !== 'string' || !selector.trim()) throw new TypeError('selector must be a non-empty string');
      if (typeof key !== 'string' || !key) throw new TypeError('key must be a non-empty string');
      const element = document.querySelector(selector);
      if (!element) throw new Error('Element not found');
      for (const type of ['keydown', 'keypress', 'keyup']) {
        element.dispatchEvent(new KeyboardEvent(type, {
          key, bubbles: true, cancelable: true, composed: true, isComposing: false,
          ...(key === 'Enter' ? {code: 'Enter', keyCode: 13, charCode: type === 'keypress' ? 13 : 0, which: 13} : {})
        }));
      }
      return {ok: true, result: {pressed: true, key}};
    } catch (error) {
      return {ok: false, error: error.message};
    }
  },
  wait: async function ({ms} = {}) {
    try {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) throw new TypeError('ms must be a non-negative finite number');
      const delay = Math.min(ms, 10_000);
      await new Promise(resolve => setTimeout(resolve, delay));
      return {ok: true, result: {ms: delay}};
    } catch (error) {
      return {ok: false, error: error.message};
    }
  },
});

// Navigation must settle before the next eval can read the destination rather than the old page.
function waitForVeniceWorkTab(id) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const finish = (error, tab) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      if (error) reject(error); else resolve(tab);
    };
    const inspect = () => chrome.tabs.get(id).then(tab => {
      if (tab.status === 'complete' && !tab.pendingUrl) finish(null, tab);
    }, error => finish(error));
    const onUpdated = tabId => { if (tabId === id) void inspect(); };
    const onRemoved = tabId => { if (tabId === id) finish(new Error('作業タブが閉じられました。')); };
    const timer = setTimeout(() => finish(new Error('作業タブの読み込みが30秒でタイムアウトしました。')), 30_000);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
    void inspect();
  });
}

// Stored document binding survives MV3 sleep; cancellation does not wait behind a tool/grant HTTP call.
async function revokeVeniceGrant(tabId, documentId = null, requestId = null) {
  const binding = await serializeTab(tabId, async () => {
    await load();
    const key = `cosVeniceGrant:${tabId}`, current = (await chrome.storage.session.get(key))[key];
    if (!current || (documentId && current.documentId !== documentId) ||
        (requestId && current.requestId !== requestId)) return null;
    await chrome.storage.session.set({[key]: {...current, cancelled: true}});
    return current;
  });
  if (!binding) return false;
  const reply = await call('/venice/grant/revoke', {method: 'POST', body: JSON.stringify({
    sender: {tabId, documentId: binding.documentId}, ...(binding.runId ? {runId: binding.runId} : {})
  })});
  if (!reply.ok) throw new Error('runの失効を確認できませんでした。');
  return Boolean(reply.data?.revoked);
}
// Opt-in, one-tab diagnostics only; never an authority or a persistent browser history.
const VENICE_GRANT_LIFECYCLE_REVISION = 'document-loading-3';
let veniceNavigationDiagnostics = null;
function recordVeniceNavigation(tabId, change, tab, decision) {
  if (veniceNavigationDiagnostics?.tabId !== tabId || (!change.status && !change.url)) return;
  const pathname = value => {
    try { return new URL(value).pathname.slice(0, 180); } catch { return null; }
  };
  const events = veniceNavigationDiagnostics.events;
  events.push({time: Date.now(), status: change.status ?? null, changedPath: pathname(change.url),
    currentPath: pathname(tab?.url), pendingPath: pathname(tab?.pendingUrl), decision});
  if (events.length > 16) events.shift();
}
function isInitialVeniceChatLocation(beforeUrl, afterUrl) {
  try {
    const before = new URL(beforeUrl), after = new URL(afterUrl);
    return before.origin === 'https://venice.ai' && after.origin === before.origin &&
      before.pathname.replace(/\/$/, '') === '/chat/agent' && /^\/chat\/agent\/[^/]+$/.test(after.pathname);
  } catch { return false; }
}
// Chrome also reports loading+URL for history.replaceState. Like the ChatGPT route
// listener, prove the exact document's location instead of treating loading as a reload.
async function proveVeniceDocumentLocation(tabId, binding, url, tab) {
  if (!binding.runId || !binding.documentId || typeof url !== 'string' ||
      tab?.url !== url || tab.pendingUrl ||
      (binding.tabUrl !== url && !isInitialVeniceChatLocation(binding.tabUrl, url))) return false;
  try {
    const results = await chrome.scripting.executeScript({
      target: {tabId, documentIds: [binding.documentId]}, world: 'ISOLATED',
      injectImmediately: true, func: () => location.href
    });
    if (!Array.isArray(results) || !results.some(row => row.frameId === 0 &&
        row.documentId === binding.documentId && row.result === url)) return false;
    const current = await chrome.tabs.get(tabId);
    return current.url === url && !current.pendingUrl;
  } catch { return false; }
}
// Only the first empty-chat -> id transition is retained, never another chat/document.
async function updateVeniceGrantLocation(tabId, change, tab) {
  const record = decision => recordVeniceNavigation(tabId, change, tab, decision);
  if (change.status !== 'loading' && !change.url) { record('ignore-no-url'); return; }
  await load();
  const key = `cosVeniceGrant:${tabId}`, observed = (await chrome.storage.session.get(key))[key];
  if (!observed || observed.cancelled) { record('ignore-no-live-binding'); return; }
  // Status-only loading also follows the initial id. Read Chrome's actual tab URL,
  // then require the same document proof; a missing change.url is not a reload.
  const url = change.url ?? tab?.url;
  // Do not hold the tab queue while Chrome proves identity: Stop must still win.
  const sameDocument = change.status === 'loading' && await proveVeniceDocumentLocation(tabId, observed, url, tab);
  const retained = await serializeTab(tabId, async () => {
    const binding = (await chrome.storage.session.get(key))[key];
    if (!binding || binding.cancelled || binding.documentId !== observed.documentId ||
        binding.requestId !== observed.requestId || binding.runId !== observed.runId) {
      record('ignore-replaced-binding'); return true;
    }
    if (change.status === 'loading' && !sameDocument) { record('revoke-loading'); return false; }
    if (binding.tabUrl === url) { record(change.url ? 'retain-same-url' : 'retain-proven-document'); return true; }
    if (!binding.runId || !binding.tabUrl) { record('revoke-unbound-url'); return false; }
    if (!isInitialVeniceChatLocation(binding.tabUrl, url)) { record('revoke-other-url'); return false; }
    await chrome.storage.session.set({[key]: {...binding, tabUrl: url}});
    record('retain-initial-chat-id');
    return true;
  });
  if (!retained) return revokeVeniceGrant(tabId, observed.documentId, observed.requestId);
}
// Bootstrap follows the ChatGPT listeners; standalone bridge use shares the same registration.
let veniceGrantLifecycleStarted = false;
function startVeniceGrantLifecycle() {
  if (veniceGrantLifecycleStarted) return;
  veniceGrantLifecycleStarted = true;
  chrome.tabs.onUpdated.addListener((id, change, tab) => updateVeniceGrantLocation(id, change, tab).catch(() => {}));
  chrome.tabs.onRemoved.addListener(id => {
    if (veniceNavigationDiagnostics?.tabId === id) veniceNavigationDiagnostics = null;
    void revokeVeniceGrant(id).catch(() => {});
  });
}

async function handleVeniceBridge(message, sender) {
  // Never infer authority from message fields supplied by the page.
  if (sender?.id !== chrome.runtime.id || sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) ||
      (sender.origin !== undefined && sender.origin !== 'https://venice.ai') ||
      !isVeniceBridgeUrl(sender.url)) {
    return {ok: false, error: 'Venice bridge sender is not authorized'};
  }
  startVeniceGrantLifecycle();
  if (['localIdentity', 'setLocalRun', 'localTool', 'requestGrant', 'revokeLocal', 'localDocument', 'previewPatch', 'execOutput', 'runEvent'].includes(message.op)) {
    if (typeof sender.documentId !== 'string' || !sender.documentId) throw new Error('Venice document identity is missing');
    // A dying document must be able to revoke its own run even during navigation.
    if (message.op === 'revokeLocal') {
      const revoked = await revokeVeniceGrant(sender.tab.id, sender.documentId);
      return {ok: true, result: {revoked}};
    }
    const brain = await chrome.tabs.get(sender.tab.id);
    if (!isVeniceBridgeUrl(brain.url) || brain.pendingUrl) throw new Error('Venice brain tab has navigated away');
    await load();
    const identity = {browserId, tabId: sender.tab.id, documentId: sender.documentId};
    const source = {tabId: sender.tab.id, documentId: sender.documentId};
    const runKey = `cosVeniceLocalRun:${sender.tab.id}:${sender.documentId}`;
    const bindingKey = `cosVeniceGrant:${sender.tab.id}`;
    if (message.op === 'localIdentity') {
      if (typeof message.args?.diagnostics !== 'boolean') return {ok: true, result: identity};
      const result = {...identity, workerRevision: VENICE_GRANT_LIFECYCLE_REVISION, recording: message.args.diagnostics,
        navigationDiagnostics: veniceNavigationDiagnostics?.tabId === sender.tab.id
          ? {documentId: veniceNavigationDiagnostics.documentId, events: veniceNavigationDiagnostics.events.slice()} : null};
      if (message.args.diagnostics) veniceNavigationDiagnostics = {tabId: sender.tab.id, documentId: sender.documentId, events: []};
      else if (veniceNavigationDiagnostics?.tabId === sender.tab.id) veniceNavigationDiagnostics = null;
      return {ok: true, result};
    }
    if (message.op === 'localDocument') {
      const previous = (await chrome.storage.session.get(bindingKey))[bindingKey];
      if (previous && previous.documentId !== sender.documentId) await revokeVeniceGrant(sender.tab.id, previous.documentId);
      await call('/venice/grant/document', {method: 'POST', body: JSON.stringify({sender: source})});
      return {ok: true, result: {ok: true}};
    }
    if (message.op === 'setLocalRun') {
      if (typeof message.args?.runId !== 'string') throw new Error('runId is required');
      await chrome.storage.session.set({[runKey]: message.args.runId});
      return {ok: true, result: {runId: message.args.runId}};
    }
    if (message.op === 'requestGrant') {
      await revokeVeniceGrant(sender.tab.id, sender.documentId);
      const requestId = message.id;
      await serializeTab(sender.tab.id, () => chrome.storage.session.set({[bindingKey]: {documentId: sender.documentId, tabUrl: brain.url, requestId, cancelled: false}}));
      const reply = await call('/venice/grant/request', {method: 'POST', timeoutMs: 125_000, body: JSON.stringify({
        sender: source, tabUrl: sender.url, requestId, tools: ['core/read', 'core/find'],
        instructionSummary: String(message.args?.instructionSummary ?? '').slice(0, 1000),
        ...(typeof message.args?.instruction === 'string' ? {instruction: message.args.instruction} : {})
      })});
      const accepted = await serializeTab(sender.tab.id, async () => {
        const binding = (await chrome.storage.session.get(bindingKey))[bindingKey];
        if (!binding || binding.requestId !== requestId || binding.cancelled) return false;
        if (!reply.ok || !reply.data?.runId) throw new Error(reply.data?.error || reply.error || 'アプリの承認を取得できませんでした。');
        await chrome.storage.session.set({[runKey]: reply.data.runId, [bindingKey]: {...binding, runId: reply.data.runId}});
        return true;
      });
      if (!accepted) {
        if (reply.data?.runId) await call('/venice/grant/revoke', {method: 'POST', body: JSON.stringify({sender: source, runId: reply.data.runId})});
        throw new Error('このrunは停止されました。');
      }
      return {ok: true, result: {runId: reply.data.runId}};
    }
    const runId = (await chrome.storage.session.get(runKey))[runKey];
    if (typeof runId !== 'string') throw new Error('先に app の grant を設定してください。');
    if (message.op === 'runEvent') {
      const reply = await call('/venice/run/event', {method: 'POST', body: JSON.stringify({sender: source, runId, event: message.args?.event})});
      if (!reply.ok) throw new Error('VENICE_HISTORY_SAVE_FAILED');
      return {ok: true, result: reply.data};
    }
    const args = message.args ?? {};
    const allowedTool = args.surface === 'core' && ['read', 'find', 'apply_patch', 'exec_command', 'write_stdin'].includes(args.tool) || args.surface === 'desktop' && args.tool === 'observe';
    if (!allowedTool || (message.op === 'previewPatch' && args.tool !== 'apply_patch') || (message.op === 'execOutput' && args.tool !== 'exec_command')) throw new Error('Tool is not available on the Venice gateway');
    const reply = await call('/venice/tools', {method: 'POST', body: JSON.stringify({sender: source,
      ...(message.op === 'previewPatch' ? {preview: true} : {}),
      ...(message.op === 'execOutput' ? {output: true} : {}),
      request: {runId, callId: args.callId, surface: args.surface, tool: args.tool, args: args.args}
    })});
    if (!reply.ok) throw new Error(`Venice local tool transport failed: ${reply.data?.error || reply.error || reply.status}`);
    return {ok: true, result: reply.data};
  }
  return serializeTab(sender.tab.id, async () => {
    const brain = await chrome.tabs.get(sender.tab.id);
    if (!isVeniceBridgeUrl(brain.url) || (brain.pendingUrl && !isVeniceBridgeUrl(brain.pendingUrl))) {
      return {ok: false, error: 'Venice brain tab has navigated away'};
    }
    // One working tab per brain tab. Session storage survives service-worker suspension.
    const key = `cosVeniceWorkTab:${sender.tab.id}`;
    const stored = (await chrome.storage.session.get(key))[key];
    let work = null;
    if (Number.isInteger(stored)) {
      if (stored === sender.tab.id) throw new Error('Venice brain tab cannot be used as the work tab');
      try {
        work = await chrome.tabs.get(stored);
      } catch (error) {
        if (!/No tab with id/i.test(error.message)) throw error;
        await chrome.storage.session.remove(key);
      }
    }
    const args = message.args ?? {};
    if (message.op === 'ensureTab') {
      if (typeof args.url !== 'string') throw new TypeError('url must be an absolute HTTP(S) URL');
      const url = new URL(args.url);
      if (!['http:', 'https:'].includes(url.protocol)) throw new TypeError('url must be an absolute HTTP(S) URL');
      if (work) {
        work = await chrome.tabs.update(work.id, {url: url.href});
      } else {
        work = await chrome.tabs.create({url: url.href, active: false});
        try {
          await chrome.storage.session.set({[key]: work.id});
        } catch (error) {
          await chrome.tabs.remove(work.id);
          throw error;
        }
      }
      const loaded = await waitForVeniceWorkTab(work.id);
      return {ok: true, result: {tabId: work.id, url: loaded.url}};
    }
    if (!work) return {ok: false, error: '作業タブがありません。先に tab_open(url) を実行してください。'};
    if (message.op === 'eval') {
      if (!Object.hasOwn(VENICE_DOM_TOOLS, args.name)) throw new Error('未登録のDOMツール: ' + args.name);
      const results = await chrome.scripting.executeScript({
        target: {tabId: work.id, frameIds: [0]}, world: 'ISOLATED',
        func: VENICE_DOM_TOOLS[args.name], args: [args.args ?? {}]
      });
      const main = results.find(row => row.frameId === 0);
      if (!main || typeof main.result?.ok !== 'boolean') throw new Error('作業タブからDOMツールの結果を取得できませんでした。');
      return main.result;
    }
    if (message.op === 'activate') {
      await chrome.tabs.update(work.id, {active: true});
      return {ok: true, result: {tabId: work.id}};
    }
    if (message.op === 'close') {
      await chrome.tabs.remove(work.id);
      await chrome.storage.session.remove(key);
      return {ok: true, result: {tabId: work.id}};
    }
    return {ok: false, error: '未登録のVenice操作: ' + message.op};
  });
}

function isVeniceBridgeUrl(url) {
  try { return new URL(url).origin === 'https://venice.ai'; } catch { return false; }
}
// End Venice work-tab bridge.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'cos-venice-bridge') {
    handleVeniceBridge(message, sender).then(sendResponse, error =>
      sendResponse({ok: false, error: String(error?.message ?? error)}));
    return true;
  }
  if (message?.type === 'cos-venice-status') {
    if (sender?.id !== chrome.runtime.id || sender.tab || sender.url !== chrome.runtime.getURL('venice-popup.html')) {
      sendResponse({ok: false, error: 'forbidden_status'});
      return false;
    }
    getVeniceAppTransport().status().then(sendResponse, () => sendResponse({connected: false, error: 'venice_app_unavailable'}));
    return true;
  }
  if (!chatgptBridgeEnabled() && message?.type !== 'i18n_catalog') {
    sendResponse({ok: false, error: 'unsupported_provider'});
    return false;
  }
  const handler = message && typeof message.type === 'string' ? HANDLERS[message.type] : null;
  if (!handler) {
    sendResponse({ ok: false, error: 'unknown_message' });
    return false;
  }
  const owned = new Set([
    'events',
    'bind',
    'activity',
    'activity_detail',
    'correlate',
    'closed',
    'repair_fiber',
  ]);
  const run = async () => {
    let source = null;
    if (owned.has(message.type)) {
      source = await authorizeDocument(sender, message);
      if (!source.ok) return source;
    }
    return handler(message, sender, source);
  };
  const id = tabId(sender);
  const operation = owned.has(message.type) || message.type === 'register_document' ? serializeTab(id, run) : run();
  operation.then(sendResponse, (err) =>
    sendResponse({ ok: false, error: String(err && err.message ? err.message : err) })
  );
  return true;
});

/**
 * Best current conversation identity for one ChatGPT tab.
 *
 * A concrete `/c/<id>` URL wins. During full reload/startup Chrome can temporarily expose only
 * the ChatGPT root, a pending URL, or no URL at all while our tab registry still durably knows
 * which conversation this numeric tab represents. That transient shape must count as "the exact
 * worker tab is present" for revival routing, otherwise recovery creates a duplicate tab ~at
 * random depending on which lifecycle event won the race.
 *
 * The registry is deliberately ignored when a concrete *different* conversation is in the URL;
 * that is a real A->B navigation and stale registry state must not keep A artificially present.
 */
function conversationForTab(tab) {
  if (!tab || typeof tab.id !== 'number') return null;
  const current = conversationFromUrl(tab.url);
  if (current) return current;
  const pending = conversationFromUrl(tab.pendingUrl);
  if (pending) return pending;
  const urls = [tab.url, tab.pendingUrl].filter((value) => typeof value === 'string' && value);
  if (urls.some((value) => !isChatGptUrl(value))) return null;
  return cleanConversationId(tabConversations[String(tab.id)]);
}

// Document unload is not conversation lifetime. A real tab close is: reload keeps the
// same tab id, while closing it wakes the service worker and retires only that tab's claim.
chrome.tabs.onRemoved.addListener((id) => {
  if (!chatgptBridgeEnabled()) return;
  void activeTabs?.navigation(id).catch(() => undefined);
  if (discardProtectedTabs[String(id)]) {
    delete discardProtectedTabs[String(id)];
    void persistLive().catch(() => undefined);
  }
  void serializeTab(id, async () => {
    await load();
    const key = String(id), removal = tabRemovals[key];
    const byExtension = Boolean(removal && removal.documentId === tabDocuments[key] &&
      removal.navigationEpoch === tabEpochs[key] && removal.conversationId === tabConversations[key]);
    const documentId = await markTerminal(id);
    const result = await releaseTab(id, null, documentId, null, byExtension);
    if (removal && tabRemovals[key] === removal) {
      delete tabRemovals[key];
      await persistLive();
    }
    return result;
  }).catch(() => undefined);
});

// A tab can survive while its ChatGPT document does not: navigating it to another site kills
// the content script, so neither pagehide nor any later observer can retire this conversation.
// onRemoved never fires because the tab itself still exists. A URL outside ChatGPT is terminal
// here, and so is a full document load of any ChatGPT URL that is concretely not chat A's own:
// the root, another chat, a project page. The user typing chatgpt.com into a Prime's tab used to
// leave A bound to that tab until some later chat happened to be given an id there, so the app
// never heard that A's page was gone and never reopened it (2026-09-03). A same-chat reload
// carries A's own URL and stays ambiguous until the replacement document binds. Chrome also
// emits loading+URL for history.replaceState; only its exact document can prove that route.
chrome.tabs.onUpdated.addListener((id, changeInfo, tab) => {
  if (!chatgptBridgeEnabled()) return;
  if (!changeInfo) return;
  const documentId = tabDocuments[String(id)];
  // Chrome's InjectionResult owns document identity. Reading the new location in
  // that exact document distinguishes SPA routing from a dying page or reload,
  // without relying on tab loading/focus or running any provider handlers.
  const sameDocument = typeof changeInfo.url === 'string' && isChatGptUrl(changeInfo.url) &&
    documentId && tab?.url === changeInfo.url && !tab.pendingUrl
    ? browserReply(() => chrome.scripting.executeScript({ target: { tabId: id, documentIds: [documentId] },
      injectImmediately: true, func: () => location.href })).then(results =>
      ownsDocument({ tab: id, documentId }) && Array.isArray(results) && results.some(result => result.frameId === 0 &&
        result.documentId === documentId && result.result === changeInfo.url)).catch(() => false)
    : Promise.resolve(false);
  if (changeInfo.status === 'loading' || typeof changeInfo.url === 'string') {
    const rendering = activeTabs?.owns(id);
    void sameDocument.then(async same => {
      if (documentId && tabDocuments[String(id)] !== documentId) return;
      // The page's own once-a-second check can run far less often in a hidden tab (Firefox's
      // minimized window for app-opened chats, 2026-10-15); a Send waiting there on its new
      // chat's address learns it now. Messages reach such a page at once; its timers do not.
      if (same) void tabReply(id, { type: 'clf-route-changed' }, { documentId }).catch(() => undefined);
      await renderingLeases(() => activeTabs?.navigation(id, same ? tab : null));
      if (rendering && same) return maintain(true);
    }).catch(() => undefined);
  }
  const fullNavigation = changeInfo.status === 'loading';
  const completedNavigation = changeInfo.status === 'complete';
  const leftChatGpt = typeof changeInfo.url === 'string' && !isChatGptUrl(changeInfo.url);
  if (!fullNavigation && !completedNavigation && !leftChatGpt) return;
  // An unproved loading transition conservatively retires the old document.
  // A replacement must register its own MessageSender.documentId before IPC.
  if (completedNavigation && !leftChatGpt) {
    // Recheck only existing command custody when its document finishes loading.
    // Retired desktop inputs never wake or start a new delivery here.
    void load().then(async () => {
      if (discardProtectedTabs[String(id)]?.commandId) return maintain(true);
    }).catch(() => undefined);
    void (async () => {
      const key = String(id);
      const { documentId, epoch, conversation } = await serializeTab(id, async () => ({
        documentId: tabDocuments[key], epoch: tabEpochs[key],
        conversation: cleanConversationId(tabConversations[key])
      }));
      // With ChatGPT-only host permission Chrome hides an external destination's URL.
      // Loading alone is ambiguous. A completed tab absent from a successful ChatGPT
      // query proves departure without requesting access to the user's other sites.
      const stillDeparting = () => Boolean(documentId) && tabDocuments[key] === documentId &&
        tabEpochs[key] === epoch && terminalDocuments[key] === documentId;
      if (!conversation || !stillDeparting()) return;
      try {
        const tab = await chrome.tabs.get(id);
        const targetUrl = tab?.pendingUrl || tab?.url;
        if (tab?.status !== 'complete' || (targetUrl && isChatGptUrl(targetUrl))) return;
        const present = await chrome.tabs.query({ url: CHATGPT_TAB_URLS });
        if (!Array.isArray(present) || present.some((tab) => tab.id === id) || !stillDeparting()) return;
      } catch {
        // Query failure is unknown presence, never permission to detach a live chat.
        return;
      }
      // Let replacement-document registration proceed while the browser query is pending.
      // Re-enter the tab's mutation queue only to commit the still-current departure.
      return serializeTab(id, () => stillDeparting() ?
        releaseTab(id, conversation, documentId, epoch) : undefined);
    })().catch(() => undefined);
    return;
  }
  void serializeTab(id, async () => {
    if (await sameDocument || (documentId && tabDocuments[String(id)] !== documentId)) return;
    // A brand-new chat can be reloaded before ChatGPT has assigned /c/<id>. Keep only that
    // id-less root reload's provisional journal across the document swap. It is parked under
    // a reload-only key and adopted by the replacement document when it registers. Known-chat
    // navigations do not use this path, so chat A cannot hand its provisional observations to B.
    // The known chat this tab is concretely leaving for another ChatGPT URL, or null.
    let departed = null;
    if (fullNavigation && !leftChatGpt) {
      const key = String(id);
      const knownConversation = cleanConversationId(tabConversations[key]);
      let targetUrl = typeof changeInfo.url === 'string' ? changeInfo.url : '';
      if (!targetUrl) {
        try {
          const tab = await chrome.tabs.get(id);
          targetUrl = typeof tab?.pendingUrl === 'string' && tab.pendingUrl ? tab.pendingUrl :
            typeof tab?.url === 'string' ? tab.url : '';
        } catch {
          targetUrl = '';
        }
      }
      let rootReload = false;
      try {
        const url = new URL(targetUrl);
        rootReload = isChatGptUrl(targetUrl) && (url.pathname === '/' || url.pathname === '');
      } catch {
        rootReload = false;
      }
      const documentId = typeof tabDocuments[key] === 'string' ? tabDocuments[key] : null;
      // Not an ambiguous reload: Chrome is replacing known chat A's document with a URL that is
      // not A's. releaseTab() below retires A here and now — its provisional observations are
      // too old to be adopted by whatever loads next, and its final tab leaving is the app's
      // cue to bring it back if a turn is still running in it.
      if (knownConversation && targetUrl && (!isChatGptUrl(targetUrl) || conversationFromUrl(targetUrl) !== knownConversation)) {
        departed = knownConversation;
      } else if (!knownConversation && rootReload && documentId) {
        await carryFreshReloadProvisional(id, documentId);
      }
    }
    const departedDocument = await markTerminal(id);
    // A full ChatGPT navigation may be a normal reload of the same conversation. Block the
    // dying document immediately, but preserve the conversation until the replacement page
    // binds and proves whether it is the same chat or a different one.
    if (fullNavigation && !leftChatGpt && !departed) return { ok: true, closed: false };
    return releaseTab(id, departed, departedDocument, null, spendTabReuse(id, departed, departedDocument));
  }).catch(() => undefined);
});

// -------------------------------------------------------------------- recovery

/**
 * Restores the page half of the bridge after this extension itself is updated/reloaded.
 *
 * Chrome invalidates an extension's isolated content-script world when the extension is
 * reloaded, but it does not reload the user's already-open ChatGPT document. The dead
 * content.js then cannot send observations, request-id evidence or even the conversation's
 * first /events batch, while fiber.js can remain visibly alive in the page's MAIN world.
 * That exact split produces a healthy MCP tunnel plus a permanently growing Unattributed
 * session and no session at all for the ChatGPT tab.
 *
 * runtime.onInstalled fires for unpacked Reload as an update, so repair only at that real
 * lifecycle boundary — never from the service worker's ordinary wake/sleep cycle. The
 * isolated content script has its own one-instance guard because a newly loading page can
 * receive both its static manifest injection and this recovery injection.
 */
const CHATGPT_TAB_URLS = ['https://chatgpt.com/*', 'https://chat.openai.com/*'];

/** The manifest owns provider support, including autonomous startup and recovery work. */
function chatgptBridgeEnabled() {
  const matches = (chrome.runtime.getManifest().content_scripts ?? []).flatMap(entry => entry.matches);
  return !matches.includes('https://venice.ai/*') || matches.some(url => CHATGPT_TAB_URLS.includes(url));
}


chrome.runtime.onInstalled.addListener(() => {
  if (!chatgptBridgeEnabled()) return;
  void load()
    .then(() => ensurePaired())
    .catch(() => undefined)
    .then(() => scheduleRetry());
});

if (chrome.runtime.onStartup && typeof chrome.runtime.onStartup.addListener === 'function') {
  chrome.runtime.onStartup.addListener(() => {
    if (!chatgptBridgeEnabled()) return;
    // A new browser session numbers its windows afresh; an old background window id means nothing.
    void chrome.storage.local.remove(BACKGROUND_WINDOW_MIRROR).catch(() => undefined);
    // Tab-group ids are per browser session too (#128).
    void chrome.storage.local.remove(BACKGROUND_GROUP_MIRROR).catch(() => undefined);
    void load()
      .then(() => drainCommandAcks())
      .then(() => drain())
      .then(() => drainCloses())
      // The browser just came back; the app may have been waiting the whole time it was gone.
      .then(() => maintain())
      .catch(() => undefined)
      .then(() => scheduleRetry());
  });
}

if (chrome.alarms && chrome.alarms.onAlarm && typeof chrome.alarms.onAlarm.addListener === 'function') {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (!chatgptBridgeEnabled()) return;
    if (!alarm || alarm.name !== RETRY_ALARM) return;
    void drainCommandAcks()
      .then(() => drain())
      .then(() => drainCloses())
      .then(() => maintain())
      .catch(() => undefined)
      .then(() => {
        // Re-armed here and nowhere else. Every other caller of scheduleRetry() finds the
        // alarm already standing and leaves it alone, which is what keeps a burst of failing
        // requests from pushing the next pass further and further away.
        retryAlarmScheduled = false;
        scheduleRetry();
      });
  });
}

if (chatgptBridgeEnabled()) void load()
  .then(() => ensurePaired())
  .catch(() => undefined)
  .then(() => scheduleRetry());
else void Promise.resolve(chrome.alarms?.clear?.(RETRY_ALARM)).catch(() => undefined);

startVeniceGrantLifecycle();
