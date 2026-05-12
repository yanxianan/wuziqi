const assert = require("node:assert/strict");
const { once } = require("node:events");
const { server } = require("../src/server");

async function main() {
  const clients = [];
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    const page = await fetch(baseUrl);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /双人五子棋/);

    const playerA = await openClient(port, "A");
    const playerB = await openClient(port, "B");
    clients.push(playerA, playerB);

    playerA.send({ type: "join", nickname: "甲", deviceId: "device-a" });
    const joined = await playerA.waitFor("joined");
    assert.match(joined.code, /^\d{6}$/);

    playerB.send({ type: "join", code: joined.code, nickname: "乙", deviceId: "device-b" });
    await playerB.waitFor("joined");

    const state = await playerA.waitFor("state", (payload) => payload.state.players.length === 2);
    assert.equal(state.state.players[0].color, "black");
    assert.equal(state.state.players[1].color, "white");

    const moves = [
      [playerA, 0, 0],
      [playerB, 1, 0],
      [playerA, 0, 1],
      [playerB, 1, 1],
      [playerA, 0, 2],
      [playerB, 1, 2],
      [playerA, 0, 3],
      [playerB, 1, 3],
      [playerA, 0, 4]
    ];

    for (const [index, [client, row, col]] of moves.entries()) {
      client.send({ type: "place", row, col });
      await playerA.waitFor("state", (payload) => payload.state.moves.length === index + 1);
    }

    const win = await playerA.waitFor("state", (payload) => payload.state.winner === "black");
    assert.equal(win.state.winner, "black");
    console.log("Smoke test passed");
  } finally {
    for (const client of clients) {
      client.close();
    }
    server.close();
  }
}

function openClient(port, label) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const messages = [];
  const waiters = [];

  socket.addEventListener("message", (event) => {
    const payload = JSON.parse(event.data);
    if (process.env.DEBUG_SMOKE) {
      console.log(label, payload);
    }
    messages.push(payload);
    for (let index = waiters.length - 1; index >= 0; index -= 1) {
      const waiter = waiters[index];
      if (matches(payload, waiter.type, waiter.predicate)) {
        waiters.splice(index, 1);
        waiter.resolve(payload);
      }
    }
  });

  return new Promise((resolve, reject) => {
    socket.addEventListener("open", () => {
      resolve({
        send(payload) {
          socket.send(JSON.stringify(payload));
        },
        waitFor(type, predicate = () => true) {
          const existing = messages.find((payload) => matches(payload, type, predicate));
          if (existing) {
            return Promise.resolve(existing);
          }

          return new Promise((waitResolve, waitReject) => {
            const timer = setTimeout(() => {
              waitReject(new Error(`Timed out waiting for ${type}`));
            }, 2000);

            waiters.push({
              type,
              predicate,
              resolve(payload) {
                clearTimeout(timer);
                waitResolve(payload);
              }
            });
          });
        },
        close() {
          socket.close();
        }
      });
    });
    socket.addEventListener("error", reject);
  });
}

function matches(payload, type, predicate) {
  return payload.type === type && predicate(payload);
}

main().catch((error) => {
  server.close();
  console.error(error);
  process.exitCode = 1;
});
