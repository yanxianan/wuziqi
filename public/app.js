const nicknameInput = document.querySelector("#nicknameInput");
const roomCodeInput = document.querySelector("#roomCodeInput");
const createButton = document.querySelector("#createButton");
const joinButton = document.querySelector("#joinButton");
const leaveButton = document.querySelector("#leaveButton");
const restartButton = document.querySelector("#restartButton");
const homeView = document.querySelector("#homeView");
const gameView = document.querySelector("#gameView");
const statusText = document.querySelector("#statusText");
const roomCodeText = document.querySelector("#roomCodeText");
const playersElement = document.querySelector("#players");
const messageElement = document.querySelector("#message");
const boardElement = document.querySelector("#board");

const storage = {
  nickname: "gomoku.nickname",
  deviceId: "gomoku.deviceId"
};

let socket = null;
let currentState = null;
let currentDeviceId = getOrCreateDeviceId();
let currentRoomCode = null;

nicknameInput.value = localStorage.getItem(storage.nickname) || "";
renderBoard(emptyBoard());

createButton.addEventListener("click", () => {
  joinRoom("");
});

joinButton.addEventListener("click", () => {
  joinRoom(roomCodeInput.value);
});

leaveButton.addEventListener("click", () => {
  send({ type: "leave" });
  showHome("已离开房间");
});

restartButton.addEventListener("click", () => {
  send({ type: "restart" });
});

roomCodeInput.addEventListener("input", () => {
  roomCodeInput.value = roomCodeInput.value.replace(/\D/g, "").slice(0, 6);
});

function joinRoom(code) {
  const nickname = nicknameInput.value.trim();
  if (!nickname) {
    showStatus("请先输入昵称");
    nicknameInput.focus();
    return;
  }

  const cleanCode = String(code || "").trim();
  if (cleanCode && !/^\d{6}$/.test(cleanCode)) {
    showStatus("请输入 6 位房间码");
    roomCodeInput.focus();
    return;
  }

  localStorage.setItem(storage.nickname, nickname);
  connect(() => {
    send({
      type: "join",
      code: cleanCode,
      nickname,
      deviceId: currentDeviceId
    });
  });
}

function connect(onOpen) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    onOpen();
    return;
  }

  const protocol = location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(`${protocol}://${location.host}/ws`);
  showStatus("正在连接");

  socket.addEventListener("open", onOpen);
  socket.addEventListener("message", (event) => {
    const payload = JSON.parse(event.data);
    handleServerMessage(payload);
  });
  socket.addEventListener("close", () => {
    if (currentRoomCode) {
      showStatus("连接已断开，可刷新页面重连");
    }
  });
  socket.addEventListener("error", () => {
    showStatus("连接失败，请稍后重试");
  });
}

function handleServerMessage(payload) {
  if (payload.type === "joined") {
    currentRoomCode = payload.code;
    roomCodeText.textContent = payload.code;
    homeView.classList.add("hidden");
    gameView.classList.remove("hidden");
    leaveButton.classList.remove("hidden");
    showStatus("已进入房间");
    return;
  }

  if (payload.type === "state") {
    currentState = payload.state;
    renderState(payload.state);
    return;
  }

  if (payload.type === "error") {
    showStatus(payload.message);
    return;
  }

  if (payload.type === "left") {
    showHome("已离开房间");
  }
}

function renderState(state) {
  roomCodeText.textContent = state.code;
  renderPlayers(state.players);
  renderBoard(state.board);
  updateMessage(state);
}

function renderPlayers(players) {
  playersElement.innerHTML = "";

  for (const color of ["black", "white"]) {
    const player = players.find((item) => item.color === color);
    const element = document.createElement("div");
    element.className = "player";

    const name = document.createElement("div");
    name.className = "player-name";
    name.textContent = player ? player.nickname : "等待加入";

    const meta = document.createElement("div");
    meta.className = "player-meta";

    const dot = document.createElement("span");
    dot.className = `stone-dot ${color}`;

    const text = document.createElement("span");
    text.textContent = `${color === "black" ? "黑棋" : "白棋"}${player && !player.connected ? " · 离线" : ""}`;

    meta.append(dot, text);
    element.append(name, meta);
    playersElement.append(element);
  }
}

function renderBoard(board) {
  boardElement.innerHTML = "";

  board.forEach((row, rowIndex) => {
    row.forEach((value, colIndex) => {
      const cell = document.createElement("button");
      cell.className = `cell ${value || ""}`;
      cell.type = "button";
      cell.setAttribute("aria-label", `${rowIndex + 1} 行 ${colIndex + 1} 列`);
      cell.addEventListener("click", () => {
        send({ type: "place", row: rowIndex, col: colIndex });
      });
      boardElement.append(cell);
    });
  });
}

function updateMessage(state) {
  if (state.players.length < 2) {
    messageElement.textContent = "等待对手加入";
    showStatus("把房间码告诉对方即可加入");
    return;
  }

  if (state.winner === "draw") {
    messageElement.textContent = "平局";
    showStatus("本局结束");
    return;
  }

  if (state.winner) {
    const winner = state.players.find((player) => player.color === state.winner);
    messageElement.textContent = `${winner ? winner.nickname : colorName(state.winner)} 获胜`;
    showStatus("本局结束，可以再来一局");
    return;
  }

  const current = state.players.find((player) => player.color === state.turn);
  messageElement.textContent = `轮到 ${current ? current.nickname : colorName(state.turn)} 落子`;
  showStatus(state.turn === "black" ? "黑棋回合" : "白棋回合");
}

function send(payload) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    showStatus("还没有连接到服务器");
    return;
  }
  socket.send(JSON.stringify(payload));
}

function showHome(message) {
  currentRoomCode = null;
  currentState = null;
  homeView.classList.remove("hidden");
  gameView.classList.add("hidden");
  leaveButton.classList.add("hidden");
  showStatus(message);
}

function showStatus(message) {
  statusText.textContent = message;
}

function colorName(color) {
  return color === "black" ? "黑棋" : "白棋";
}

function emptyBoard() {
  return Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => null));
}

function getOrCreateDeviceId() {
  const existing = localStorage.getItem(storage.deviceId);
  if (existing) {
    return existing;
  }

  const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  localStorage.setItem(storage.deviceId, id);
  return id;
}
