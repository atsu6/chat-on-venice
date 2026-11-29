// Independent loopback connection: Venice must never borrow the ordinary CoS token/port.
export function createVeniceAppTransport({ports, hello, fetchBounded, headers, storage, protocol}) {
  const key = 'cosVeniceAppConnection';
  let connection = null, loading, discovery, pairing;
  const failure = (error, status = 0) => ({ok: false, status, error});
  const save = async value => { connection = value; await storage.set({[key]: value}); };
  async function load() {
    loading ??= (async () => {
      const value = (await storage.get(key))[key];
      if (value && ports.includes(value.port) && (value.token === null || typeof value.token === 'string')) connection = value;
    })();
    await loading;
  }
  async function identify() {
    await load();
    // Keep the same endpoint across MV3 suspension; otherwise prefer the development port.
    const candidates = [...new Set([connection?.port, ...ports].filter(Number.isInteger))];
    const failures = [];
    for (const port of candidates) {
      let body;
      try { body = await hello(port); }
      catch (error) {
        // No response bodies, credentials or arbitrary network-error text reach the page.
        const reason = /^http_\d{3}$/.test(error?.message) ? error.message
          : error?.name === 'SyntaxError' ? 'invalid_json'
          : error?.name === 'AbortError' || error?.message === 'the app took too long to answer' ? 'timeout' : 'network_error';
        failures.push(`${port}=${reason}`);
        continue;
      }
      if (!body || body.app !== 'chat-on-steroids' || body.veniceGateway !== 1) continue;
      if (body.bridge !== protocol || body.compatible === false) return failure('incompatible_venice_app', 426);
      if (body.disconnected === true) {
        await save(null);
        return failure('venice_app_disconnected', 401);
      }
      if (connection?.port !== port) await save({port, token: null});
      return {ok: true, connection, version: typeof body.version === 'string' ? body.version.slice(0, 32) : null, bridge: body.bridge};
    }
    await save(null);
    return failure('venice_app_not_found' + (failures.length ? ` (/venice/hello: ${failures.join(', ')})` : ''));
  }
  function discover() {
    discovery ??= identify().finally(() => { discovery = null; });
    return discovery;
  }
  async function provision(current) {
    if (connection?.port === current.port && connection.token) return {ok: true, token: connection.token};
    if (pairing?.connection === current) return pairing.promise;
    const pending = {connection: current};
    pending.promise = (async () => {
      const response = await fetchBounded(`http://127.0.0.1:${current.port}/pair`, {
        method: 'POST', cache: 'no-store', headers: {'content-type': 'application/json', ...headers()},
        body: JSON.stringify({reuse: true})
      }, 10_000);
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.token !== 'string') return failure(data.error || 'venice_app_not_paired', response.status);
      if (connection !== current) return failure('venice_app_changed');
      // Store only in the worker's session storage, never in a page/content-script reply.
      await save({...current, token: data.token});
      return {ok: true, token: data.token};
    })().finally(() => { if (pairing === pending) pairing = null; });
    pairing = pending;
    return pending.promise;
  }
  async function call(path, init = {}) {
    if (!path.startsWith('/venice/')) return failure('invalid_venice_route');
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const found = await discover();
        if (!found.ok) return found;
        const current = found.connection;
        const paired = await provision(current);
        if (!paired.ok) return paired;
        const {timeoutMs = 10_000, ...rest} = init;
        const response = await fetchBounded(`http://127.0.0.1:${current.port}${path}`, {
          ...rest, cache: 'no-store', headers: {
            ...(init.body ? {'content-type': 'application/json'} : {}), ...headers(),
            authorization: `Bearer ${paired.token}`
          }
        }, timeoutMs);
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
          if (connection?.port === current.port && connection.token === paired.token) await save({...connection, token: null});
          if (data.error === 'browser_disconnected') return failure('venice_app_disconnected', 401);
          // A 401 precedes execution. Refresh only this endpoint's credential once.
          if (attempt === 0) continue;
        }
        return {ok: response.ok, status: response.status, data};
      }
    } catch (error) {
      // Unknown delivery must return to the callId ledger, not repeat a tool here.
      return failure(error.message);
    }
  }
  // Read-only endpoint discovery for the extension popup: opening it never pairs or grants access.
  async function status() {
    try {
      const found = await discover();
      return found.ok ? {connected: true, port: found.connection.port, version: found.version, bridge: found.bridge}
        : {connected: false, error: found.error};
    } catch { return {connected: false, error: 'venice_app_unavailable'}; }
  }
  return {call, status};
}
