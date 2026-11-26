import test from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns";
import dnsPromises from "node:dns/promises";
import { configureMongoDns } from "../server/dns.js";
import { createDatabaseClient } from "../server/database.js";

test("DNS opcional: conserva defaults y cubre callbacks, promises y clientes", async () => {
  const defaults = dns.getServers();
  const promiseDefaults = dnsPromises.getServers();
  const previousEnv = process.env.MONGODB_DNS_SERVERS;
  let client;
  try {
    delete process.env.MONGODB_DNS_SERVERS;
    configureMongoDns();
    configureMongoDns("  ");
    assert.deepEqual(dns.getServers(), defaults);
    assert.deepEqual(dnsPromises.getServers(), promiseDefaults);

    assert.throws(
      () => configureMongoDns("invalid-dns"),
      /MONGODB_DNS_SERVERS/,
    );
    assert.deepEqual(dns.getServers(), defaults);
    assert.deepEqual(dnsPromises.getServers(), promiseDefaults);

    process.env.MONGODB_DNS_SERVERS = " 8.8.8.8, 8.8.4.4 ";
    client = createDatabaseClient("mongodb://127.0.0.1:27017");
    assert.deepEqual(dns.getServers(), ["8.8.8.8", "8.8.4.4"]);
    assert.deepEqual(dnsPromises.getServers(), ["8.8.8.8", "8.8.4.4"]);

    const callbackSetter = test.mock.method(dns, "setServers");
    const promiseSetter = test.mock.method(dnsPromises, "setServers");
    configureMongoDns();
    assert.equal(
      callbackSetter.mock.callCount(),
      0,
      "No reinicia resolvers al reconectar",
    );
    assert.equal(promiseSetter.mock.callCount(), 0);
  } finally {
    test.mock.restoreAll();
    await client?.close();
    dns.setServers(defaults);
    dnsPromises.setServers(promiseDefaults);
    if (previousEnv === undefined) delete process.env.MONGODB_DNS_SERVERS;
    else process.env.MONGODB_DNS_SERVERS = previousEnv;
  }
});
