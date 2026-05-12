const BOARD_SIZE = 15;
const COLORS = ["black", "white"];

function createBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => null));
}

function createRoom(code) {
  return {
    code,
    players: [],
    board: createBoard(),
    turn: "black",
    winner: null,
    moves: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function generateRoomCode(existingCodes) {
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  throw new Error("No room code available");
}

function sanitizeNickname(value) {
  const nickname = String(value || "").trim().slice(0, 16);
  return nickname || "棋手";
}

function joinRoom(room, deviceId, nickname) {
  if (!deviceId || typeof deviceId !== "string") {
    throw new Error("缺少设备标识");
  }

  const cleanNickname = sanitizeNickname(nickname);
  const existingPlayer = room.players.find((player) => player.deviceId === deviceId);

  if (existingPlayer) {
    existingPlayer.nickname = cleanNickname;
    existingPlayer.connected = true;
    room.updatedAt = Date.now();
    return existingPlayer;
  }

  if (room.players.length >= 2) {
    throw new Error("房间已满");
  }

  const player = {
    deviceId,
    nickname: cleanNickname,
    color: COLORS[room.players.length],
    connected: true
  };

  room.players.push(player);
  room.updatedAt = Date.now();
  return player;
}

function markDisconnected(room, deviceId) {
  const player = room.players.find((item) => item.deviceId === deviceId);
  if (player) {
    player.connected = false;
    room.updatedAt = Date.now();
  }
}

function restartRoom(room) {
  room.board = createBoard();
  room.turn = "black";
  room.winner = null;
  room.moves = [];
  room.updatedAt = Date.now();
}

function placeStone(room, deviceId, row, col) {
  const player = room.players.find((item) => item.deviceId === deviceId);
  if (!player) {
    throw new Error("你不在这个房间中");
  }
  if (room.players.length < 2) {
    throw new Error("等待对手加入");
  }
  if (room.winner) {
    throw new Error("本局已经结束");
  }
  if (player.color !== room.turn) {
    throw new Error("还没轮到你");
  }
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
    throw new Error("落子位置无效");
  }
  if (room.board[row][col]) {
    throw new Error("这里已经有棋子了");
  }

  room.board[row][col] = player.color;
  room.moves.push({ row, col, color: player.color });

  if (hasFive(room.board, row, col, player.color)) {
    room.winner = player.color;
  } else if (room.moves.length === BOARD_SIZE * BOARD_SIZE) {
    room.winner = "draw";
  } else {
    room.turn = player.color === "black" ? "white" : "black";
  }

  room.updatedAt = Date.now();
}

function hasFive(board, row, col, color) {
  const directions = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1]
  ];

  return directions.some(([rowStep, colStep]) => {
    const total = 1 + countDirection(board, row, col, color, rowStep, colStep) + countDirection(board, row, col, color, -rowStep, -colStep);
    return total >= 5;
  });
}

function countDirection(board, row, col, color, rowStep, colStep) {
  let count = 0;
  let currentRow = row + rowStep;
  let currentCol = col + colStep;

  while (
    currentRow >= 0 &&
    currentRow < BOARD_SIZE &&
    currentCol >= 0 &&
    currentCol < BOARD_SIZE &&
    board[currentRow][currentCol] === color
  ) {
    count += 1;
    currentRow += rowStep;
    currentCol += colStep;
  }

  return count;
}

function snapshotRoom(room) {
  return {
    code: room.code,
    players: room.players.map((player) => ({
      nickname: player.nickname,
      color: player.color,
      connected: player.connected
    })),
    board: room.board,
    turn: room.turn,
    winner: room.winner,
    moves: room.moves,
    updatedAt: room.updatedAt
  };
}

module.exports = {
  BOARD_SIZE,
  createRoom,
  generateRoomCode,
  joinRoom,
  markDisconnected,
  placeStone,
  restartRoom,
  snapshotRoom
};
