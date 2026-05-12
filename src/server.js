const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const {
  createRoom,
  generateRoomCode,
  joinRoom,
  markDisconnected,
  placeStone,
  restartRoom,
  snapshotRoom
} = require("./game");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "..", "public");
const rooms = new Map();
const clients = new Map();

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    res.writeHead(200, {
      "content-type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(content);
  });
});

server.on("upgrade", (req, socket) => {
  if (req.url !== "/ws") {
    socket.destroy();
    return;
  }

  const key = req.headers["sec-websocket-key"];
  if (!key) {
    socket.destroy();
    return;
  }

  const acceptKey = crypto
    .createHash("sha1")
    .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest("base64");

  socket.write([
    "HTTP/1.1 101 Switching Protocols",
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${acceptKey}`,
    "",
    ""
  ].join("\r\n"));

  const client = { socket, roomCode: null, deviceId: null, buffer: Buffer.alloc(0) };
  clients.set(socket, client);

  socket.on("data", (buffer) => handleSocketData(client, buffer));
  socket.on("close", () => handleDisconnect(client));
  socket.on("error", () => handleDisconnect(client));
});

function handleSocketData(client, buffer) {
  client.buffer = Buffer.concat([client.buffer, buffer]);

  while (client.buffer.length > 0) {
    let frame;
    try {
      frame = readFrame(client.buffer);
    } catch (error) {
      send(client, { type: "error", message: "消息格式错误" });
      client.buffer = Buffer.alloc(0);
      return;
    }

    if (!frame) {
      return;
    }

    client.buffer = frame.remaining;
    if (frame.close) {
      client.socket.end();
      return;
    }

    let message;
    try {
      message = JSON.parse(frame.text);
      handleMessage(client, message);
    } catch (error) {
      send(client, { type: "error", message: error.message || "操作失败" });
    }
  }
}

function handleMessage(client, message) {
  if (!message || typeof message.type !== "string") {
    throw new Error("消息类型无效");
  }

  if (message.type === "join") {
    handleJoin(client, message);
    return;
  }

  const room = rooms.get(client.roomCode);
  if (!room) {
    throw new Error("请先进入房间");
  }

  if (message.type === "place") {
    placeStone(room, client.deviceId, message.row, message.col);
    broadcastRoom(room);
    return;
  }

  if (message.type === "restart") {
    restartRoom(room);
    broadcastRoom(room);
    return;
  }

  if (message.type === "leave") {
    leaveRoom(client);
    return;
  }

  throw new Error("未知操作");
}

function handleJoin(client, message) {
  const deviceId = String(message.deviceId || "").trim();
  const nickname = String(message.nickname || "").trim();
  const requestedCode = String(message.code || "").trim();
  let room;

  if (requestedCode) {
    if (!/^\d{6}$/.test(requestedCode)) {
      throw new Error("请输入 6 位房间码");
    }
    room = rooms.get(requestedCode);
    if (!room) {
      throw new Error("房间不存在");
    }
  } else {
    const code = generateRoomCode(rooms);
    room = createRoom(code);
    rooms.set(code, room);
  }

  joinRoom(room, deviceId, nickname);
  client.roomCode = room.code;
  client.deviceId = deviceId;

  send(client, { type: "joined", code: room.code, deviceId });
  broadcastRoom(room);
}

function handleDisconnect(client) {
  if (!clients.has(client.socket)) {
    return;
  }

  clients.delete(client.socket);
  const room = rooms.get(client.roomCode);
  if (room && client.deviceId) {
    markDisconnected(room, client.deviceId);
    broadcastRoom(room);
  }
}

function leaveRoom(client) {
  const room = rooms.get(client.roomCode);
  if (room && client.deviceId) {
    markDisconnected(room, client.deviceId);
    broadcastRoom(room);
  }
  send(client, { type: "left" });
  client.roomCode = null;
}

function broadcastRoom(room) {
  const state = snapshotRoom(room);
  for (const client of clients.values()) {
    if (client.roomCode === room.code) {
      send(client, { type: "state", state, you: client.deviceId });
    }
  }
}

function send(client, payload) {
  if (!client.socket.destroyed) {
    client.socket.write(encodeFrame(JSON.stringify(payload)));
  }
}

function readFrame(buffer) {
  if (buffer.length < 2) {
    return null;
  }

  const firstByte = buffer[0];
  const opcode = firstByte & 0x0f;
  if (opcode === 0x8) {
    return { close: true, remaining: buffer.subarray(2) };
  }
  if (opcode !== 0x1) {
    throw new Error("Only text frames are supported");
  }

  const secondByte = buffer[1];
  const masked = (secondByte & 0x80) === 0x80;
  let payloadLength = secondByte & 0x7f;
  let offset = 2;

  if (payloadLength === 126) {
    if (buffer.length < offset + 2) {
      return null;
    }
    payloadLength = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (payloadLength === 127) {
    throw new Error("Message too large");
  }

  if (!masked) {
    throw new Error("Client frame must be masked");
  }

  if (buffer.length < offset + 4 + payloadLength) {
    return null;
  }

  const maskingKey = buffer.subarray(offset, offset + 4);
  offset += 4;
  const payload = buffer.subarray(offset, offset + payloadLength);
  const decoded = Buffer.alloc(payloadLength);

  for (let index = 0; index < payloadLength; index += 1) {
    decoded[index] = payload[index] ^ maskingKey[index % 4];
  }

  return {
    text: decoded.toString("utf8"),
    remaining: buffer.subarray(offset + payloadLength)
  };
}

function encodeFrame(text) {
  const payload = Buffer.from(text);
  const length = payload.length;

  if (length < 126) {
    return Buffer.concat([Buffer.from([0x81, length]), payload]);
  }

  if (length < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(length, 2);
    return Buffer.concat([header, payload]);
  }

  throw new Error("Message too large");
}

if (require.main === module) {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`双人五子棋已启动: http://localhost:${PORT}`);
  });
}

module.exports = {
  server,
  rooms
};
