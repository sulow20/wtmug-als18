"use strict";

(function () {
  var PEER_PREFIX = "als18-satranc-";
  var CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  var PIECE_UNICODE = {
    w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
    b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
  };

  var PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  var els = {
    connectionStatus: document.getElementById("connectionStatus"),
    matchPanel: document.getElementById("matchPanel"),
    myCode: document.getElementById("myCode"),
    myQR: document.getElementById("myQR"),
    manualCode: document.getElementById("manualCode"),
    connectButton: document.getElementById("connectButton"),
    cameraButton: document.getElementById("cameraButton"),
    flipButton: document.getElementById("flipButton"),
    testButton: document.getElementById("testButton"),
    matchMessage: document.getElementById("matchMessage"),

    verificationPanel: document.getElementById("verificationPanel"),
    verificationCode: document.getElementById("verificationCode"),
    verificationMessage: document.getElementById("verificationMessage"),
    verifyButton: document.getElementById("verifyButton"),

    dicePanel: document.getElementById("dicePanel"),
    myDice: document.getElementById("myDice"),
    diceQR: document.getElementById("diceQR"),
    enemyDice: document.getElementById("enemyDice"),
    enemyDiceStatus: document.getElementById("enemyDiceStatus"),
    rollButton: document.getElementById("rollButton"),
    diceMessage: document.getElementById("diceMessage"),

    gamePanel: document.getElementById("gamePanel"),
    opponentInfo: document.getElementById("opponentInfo"),
    opponentCaptured: document.getElementById("opponentCaptured"),
    board: document.getElementById("board"),
    myInfo: document.getElementById("myInfo"),
    myCaptured: document.getElementById("myCaptured"),
    moveNumber: document.getElementById("moveNumber"),
    turnInfo: document.getElementById("turnInfo"),
    rtt: document.getElementById("rtt"),
    material: document.getElementById("material"),
    gameStatus: document.getElementById("gameStatus"),
    history: document.getElementById("history"),
    drawButton: document.getElementById("drawButton"),
    resignButton: document.getElementById("resignButton"),
    replayButton: document.getElementById("replayButton"),
    disconnectButton: document.getElementById("disconnectButton"),

    cameraInfo: document.getElementById("cameraInfo"),
    lastError: document.getElementById("lastError"),
    reportButton: document.getElementById("reportButton"),
    qrTestButton: document.getElementById("qrTestButton"),
    pieceTestButton: document.getElementById("pieceTestButton"),
    hashTestButton: document.getElementById("hashTestButton"),
    testResults: document.getElementById("testResults"),

    cameraPip: document.getElementById("cameraPip"),
    pipSizeButton: document.getElementById("pipSizeButton"),
    pipMoveButton: document.getElementById("pipMoveButton"),
    closeCameraButton: document.getElementById("closeCameraButton"),
    cameraVideo: document.getElementById("cameraVideo"),
    scanStatus: document.getElementById("scanStatus"),

    toast: document.getElementById("toast")
  };

  var state = {
    myCode: "",
    peerId: "",
    remoteCode: "",
    peer: null,
    conn: null,
    stage: "match", // match | verify | dice | game
    verificationCode: "",
    iVerified: false,
    enemyVerified: false,
    myDice: null,
    enemyDice: null,
    myColor: "w", // w | b
    chess: typeof window.Chess === "function" ? new window.Chess() : null,
    selectedSquare: null,
    possibleMoves: [],
    gameOver: false,
    facingMode: "environment",
    stream: null,
    scanTimer: null,
    pingTimer: null,
    lastPingSent: 0,
    lastErrorText: "Yok"
  };

  function setError(err) {
    var msg = err && err.message ? err.message : String(err);
    state.lastErrorText = new Date().toLocaleTimeString("tr-TR") + " - " + msg;
    if (els.lastError) {
      els.lastError.textContent = state.lastErrorText;
    }
  }

  function showToast(text) {
    if (!els.toast) return;
    els.toast.textContent = text;
    els.toast.style.display = "block";
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      els.toast.style.display = "none";
    }, 2400);
  }

  function setStatus(text, color) {
    if (!els.connectionStatus) return;
    els.connectionStatus.textContent = text;
    els.connectionStatus.style.color = color || "#ffc65c";
  }

  function showPanel(stageName) {
    state.stage = stageName;
    els.matchPanel.classList.toggle("hidden", stageName !== "match");
    els.verificationPanel.classList.toggle("hidden", stageName !== "verify");
    els.dicePanel.classList.toggle("hidden", stageName !== "dice");
    els.gamePanel.classList.toggle("hidden", stageName !== "game");
  }

  function generateCode(len) {
    var length = len || 8;
    var arr = new Uint32Array(length);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (var i = 0; i < length; i++) {
        arr[i] = Math.floor(Math.random() * 1e9);
      }
    }
    var out = "";
    for (var j = 0; j < length; j++) {
      out += CODE_CHARS[arr[j] % CODE_CHARS.length];
    }
    return out;
  }

  function computeVerificationCode(codeA, codeB) {
    var pair = [String(codeA || "").toUpperCase(), String(codeB || "").toUpperCase()].sort().join(":");
    var hash = 2166136261;
    for (var i = 0; i < pair.length; i++) {
      hash ^= pair.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    var num = (hash >>> 0) % 10000;
    return String(num).padStart(4, "0");
  }

  function renderQR(canvas, text) {
    if (!canvas || !text) return;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (window.QRCode && typeof window.QRCode.toCanvas === "function") {
      window.QRCode.toCanvas(
        canvas,
        String(text),
        { width: canvas.width - 16, margin: 1 },
        function (err) {
          if (err) {
            setError(err);
            drawFallbackQRText(ctx, canvas, String(text), "QR Hata");
          }
        }
      );
      return;
    }

    drawFallbackQRText(ctx, canvas, String(text), "QRCode Yok");
  }

  function drawFallbackQRText(ctx, canvas, text, label) {
    ctx.fillStyle = "#101820";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = "bold 16px monospace";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 14);
  }

  function sendMsg(payload) {
    if (state.conn && state.conn.open) {
      state.conn.send(payload);
    }
  }

  function initPeer() {
    if (typeof window.Peer !== "function") {
      setError("PeerJS yüklenemedi.");
      els.matchMessage.textContent = "PeerJS kütüphanesi yüklenemedi.";
      return;
    }

    state.myCode = generateCode(8);
    state.peerId = PEER_PREFIX + state.myCode;
    els.myCode.textContent = state.myCode;
    renderQR(els.myQR, state.myCode);

    if (state.peer) {
      state.peer.destroy();
    }

    state.peer = new window.Peer(state.peerId);

    state.peer.on("open", function () {
      setStatus("Hazır (" + state.myCode + ")", "#8de0a4");
      els.matchMessage.textContent = "Rakibin QR kodu okutmasını veya kodunu girmesini bekle.";
    });

    state.peer.on("connection", function (incomingConn) {
      attachConnection(incomingConn, false);
    });

    state.peer.on("error", function (err) {
      setError(err);
      setStatus("Bağlantı hatası", "#ff7b7b");
      els.matchMessage.textContent = "Bağlantı hatası: " + (err.type || err.message);
    });
  }

  function connectToCode(rawCode) {
    var clean = String(rawCode || "").trim().toUpperCase();
    if (!clean || clean.length < 4) {
      showToast("Geçerli bir kod girin.");
      return;
    }
    if (clean === state.myCode) {
      showToast("Kendi kodunuza bağlanamazsınız.");
      return;
    }
    if (!state.peer) {
      initPeer();
    }

    state.remoteCode = clean;
    els.matchMessage.textContent = clean + " koduna bağlanılıyor...";
    setStatus("Bağlanıyor...", "#ffc65c");

    var outgoing = state.peer.connect(PEER_PREFIX + clean, { reliable: true });
    attachConnection(outgoing, true);
  }

  function attachConnection(conn, isInitiator) {
    if (state.conn && state.conn !== conn) {
      state.conn.close();
    }
    state.conn = conn;

    conn.on("open", function () {
      setStatus("Bağlandı", "#8de0a4");
      stopCamera();
      sendMsg({ type: "hello", code: state.myCode, initiator: isInitiator });
      enterVerification();
    });

    conn.on("data", function (data) {
      handleMessage(data);
    });

    conn.on("close", function () {
      stopPing();
      setStatus("Bağlantı kesildi", "#ff7b7b");
      showToast("Rakip bağlantısı kapandı.");
      resetToMatch("Rakip bağlantısı kesildi.");
    });

    conn.on("error", function (err) {
      setError(err);
      showToast("Veri kanalı hatası.");
    });
  }

  function enterVerification() {
    state.iVerified = false;
    state.enemyVerified = false;
    els.verifyButton.disabled = false;
    state.verificationCode = computeVerificationCode(state.myCode, state.remoteCode || "PEER");
    els.verificationCode.textContent = state.verificationCode;
    els.verificationMessage.textContent = "İki ekranda da aynı 4 haneli kodu görüyorsanız onaylayın.";
    showPanel("verify");
  }

  function checkVerificationComplete() {
    if (state.iVerified && state.enemyVerified) {
      enterDiceStage();
    } else if (state.iVerified) {
      els.verificationMessage.textContent = "Onayınız gönderildi. Rakibin onayı bekleniyor...";
    } else if (state.enemyVerified) {
      els.verificationMessage.textContent = "Rakip kodu onayladı. Kendi onayınızı verin.";
    }
  }

  function enterDiceStage() {
    state.myDice = null;
    state.enemyDice = null;
    els.myDice.textContent = "?";
    els.enemyDice.textContent = "?";
    els.enemyDiceStatus.textContent = "Zar bekleniyor";
    els.rollButton.disabled = false;
    els.diceMessage.textContent = "Yüksek zar atan Beyaz olur. Zar atın.";
    renderQR(els.diceQR, "ALS18-DICE-WAIT");
    showPanel("dice");
  }

  function rollDice() {
    if (state.myDice !== null) return;
    var val = Math.floor(Math.random() * 6) + 1;
    state.myDice = val;
    els.myDice.textContent = String(val);
    els.rollButton.disabled = true;
    renderQR(els.diceQR, "DICE:" + state.myCode + ":" + val);
    els.diceMessage.textContent = "Zarınız: " + val + ". Rakibin zarı bekleniyor...";
    sendMsg({ type: "dice", value: val });
    resolveDiceIfReady();
  }

  function resolveDiceIfReady() {
    if (state.myDice === null || state.enemyDice === null) return;

    if (state.myDice === state.enemyDice) {
      els.diceMessage.textContent = "Berabere (" + state.myDice + ")! Yeniden zar atılıyor...";
      setTimeout(function () {
        state.myDice = null;
        state.enemyDice = null;
        els.myDice.textContent = "?";
        els.enemyDice.textContent = "?";
        els.rollButton.disabled = false;
      }, 1000);
      return;
    }

    state.myColor = state.myDice > state.enemyDice ? "w" : "b";
    els.diceMessage.textContent =
      "Sen: " + state.myDice + " | Rakip: " + state.enemyDice +
      " → " + (state.myColor === "w" ? "Beyaz (İlk hamle)" : "Siyah") + " sensin!";

    setTimeout(function () {
      startGame();
    }, 1200);
  }

  function startGame() {
    if (!state.chess) {
      state.chess = typeof window.Chess === "function" ? new window.Chess() : null;
    }
    if (state.chess) {
      state.chess.reset();
    }
    state.selectedSquare = null;
    state.possibleMoves = [];
    state.gameOver = false;

    els.myInfo.textContent = "Sen (" + (state.myColor === "w" ? "Beyaz" : "Siyah") + ")";
    els.opponentInfo.textContent = "Rakip (" + (state.myColor === "w" ? "Siyah" : "Beyaz") + ")";
    els.gameStatus.textContent = "Oyun başladı.";
    showPanel("game");
    startPing();
    renderBoardAndInfo();
  }

  function getDisplaySquares() {
    var files = ["a", "b", "c", "d", "e", "f", "g", "h"];
    var ranks = ["8", "7", "6", "5", "4", "3", "2", "1"];
    if (state.myColor === "b") {
      files = files.slice().reverse();
      ranks = ranks.slice().reverse();
    }
    var list = [];
    for (var r = 0; r < ranks.length; r++) {
      for (var f = 0; f < files.length; f++) {
        var isLight = (r + f) % 2 === 0;
        list.push({
          sq: files[f] + ranks[r],
          isLight: isLight
        });
      }
    }
    return list;
  }

  function renderBoardAndInfo() {
    if (!els.board || !state.chess) return;

    els.board.innerHTML = "";
    var squares = getDisplaySquares();
    var targetSet = {};
    for (var i = 0; i < state.possibleMoves.length; i++) {
      targetSet[state.possibleMoves[i].to] = true;
    }

    for (var idx = 0; idx < squares.length; idx++) {
      var item = squares[idx];
      var sq = item.sq;
      var piece = state.chess.get(sq);

      var div = document.createElement("div");
      div.className = "square " + (item.isLight ? "light" : "dark");
      div.dataset.square = sq;

      if (state.selectedSquare === sq) {
        div.classList.add("selected");
      }
      if (targetSet[sq]) {
        div.classList.add("possible");
      }

      if (piece) {
        var span = document.createElement("span");
        span.className = "piece";
        span.textContent = PIECE_UNICODE[piece.color][piece.type];
        div.appendChild(span);
      }

      div.addEventListener("click", onSquareClick);
      els.board.appendChild(div);
    }

    var turn = state.chess.turn();
    var history = state.chess.history();
    els.moveNumber.textContent = String(Math.floor(history.length / 2) + 1);
    els.turnInfo.textContent = turn === "w" ? "Beyaz" : "Siyah";
    els.history.textContent = history.length ? formatSanHistory(history) : "Henüz hamle yok.";

    updateMaterialAndCaptures();
    updateGameEndState();
  }

  function formatSanHistory(history) {
    var parts = [];
    for (var i = 0; i < history.length; i += 2) {
      var moveNo = Math.floor(i / 2) + 1;
      var whiteMove = history[i] || "";
      var blackMove = history[i + 1] ? " " + history[i + 1] : "";
      parts.push(moveNo + ". " + whiteMove + blackMove);
    }
    return parts.join("  ");
  }

  function updateMaterialAndCaptures() {
    if (!state.chess) return;
    var startCounts = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    var current = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0 }
    };
    var boardArr = state.chess.board();
    var wMat = 0;
    var bMat = 0;

    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var p = boardArr[r][c];
        if (!p) continue;
        if (p.type !== "k") {
          current[p.color][p.type] = (current[p.color][p.type] || 0) + 1;
          if (p.color === "w") wMat += PIECE_VALUES[p.type] || 0;
          else bMat += PIECE_VALUES[p.type] || 0;
        }
      }
    }

    var diff = state.myColor === "w" ? wMat - bMat : bMat - wMat;
    els.material.textContent = (diff > 0 ? "+" : "") + diff;

    var capturedByWhite = [];
    var capturedByBlack = [];
    var types = ["q", "r", "b", "n", "p"];
    for (var t = 0; t < types.length; t++) {
      var k = types[t];
      var lostBlack = Math.max(0, startCounts[k] - current.b[k]);
      var lostWhite = Math.max(0, startCounts[k] - current.w[k]);
      for (var x = 0; x < lostBlack; x++) capturedByWhite.push(PIECE_UNICODE.b[k]);
      for (var y = 0; y < lostWhite; y++) capturedByBlack.push(PIECE_UNICODE.w[k]);
    }

    var myCap = state.myColor === "w" ? capturedByWhite.join("") : capturedByBlack.join("");
    var oppCap = state.myColor === "w" ? capturedByBlack.join("") : capturedByWhite.join("");
    els.myCaptured.textContent = myCap;
    els.opponentCaptured.textContent = oppCap;
  }

  function updateGameEndState() {
    if (!state.chess) return;
    if (state.chess.in_checkmate()) {
      state.gameOver = true;
      var loser = state.chess.turn();
      els.gameStatus.textContent = (loser === "w" ? "Siyah" : "Beyaz") + " mat ile kazandı!";
    } else if (state.chess.in_draw() || state.chess.in_stalemate() || state.chess.in_threefold_repetition()) {
      state.gameOver = true;
      els.gameStatus.textContent = "Oyun berabere bitti.";
    } else if (state.chess.in_check()) {
      els.gameStatus.textContent = (state.chess.turn() === "w" ? "Beyaz" : "Siyah") + " şah altında!";
    } else if (!state.gameOver) {
      els.gameStatus.textContent = state.chess.turn() === state.myColor ? "Sıra sende." : "Rakip hamlesi bekleniyor...";
    }
  }

  function onSquareClick(e) {
    if (!state.chess || state.gameOver) return;
    if (state.chess.turn() !== state.myColor) {
      showToast("Şu an hamle sırası rakipte.");
      return;
    }

    var sq = e.currentTarget.dataset.square;
    if (!sq) return;

    if (state.selectedSquare) {
      var moveObj = state.chess.move({
        from: state.selectedSquare,
        to: sq,
        promotion: "q"
      });

      state.selectedSquare = null;
      state.possibleMoves = [];

      if (moveObj) {
        sendMsg({ type: "move", from: moveObj.from, to: moveObj.to, promotion: moveObj.promotion || "q" });
        renderBoardAndInfo();
        return;
      }
    }

    var piece = state.chess.get(sq);
    if (piece && piece.color === state.myColor) {
      state.selectedSquare = sq;
      state.possibleMoves = state.chess.moves({ square: sq, verbose: true });
    } else {
      state.selectedSquare = null;
      state.possibleMoves = [];
    }

    renderBoardAndInfo();
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "hello") {
      if (msg.code) {
        state.remoteCode = String(msg.code).toUpperCase();
        state.verificationCode = computeVerificationCode(state.myCode, state.remoteCode);
        if (state.stage === "verify") {
          els.verificationCode.textContent = state.verificationCode;
        }
      }
      return;
    }

    if (msg.type === "verify") {
      state.enemyVerified = true;
      checkVerificationComplete();
      return;
    }

    if (msg.type === "dice") {
      state.enemyDice = Number(msg.value);
      els.enemyDice.textContent = String(state.enemyDice);
      els.enemyDiceStatus.textContent = "Zar atıldı";
      resolveDiceIfReady();
      return;
    }

    if (msg.type === "move" && state.chess) {
      var applied = state.chess.move({
        from: msg.from,
        to: msg.to,
        promotion: msg.promotion || "q"
      });
      if (applied) {
        state.selectedSquare = null;
        state.possibleMoves = [];
        renderBoardAndInfo();
      }
      return;
    }

    if (msg.type === "draw_offer") {
      var accepted = window.confirm("Rakip beraberlik teklif ediyor. Kabul ediyor musun?");
      sendMsg({ type: "draw_response", accepted: accepted });
      if (accepted) {
        state.gameOver = true;
        els.gameStatus.textContent = "Beraberlik kabul edildi.";
      }
      return;
    }

    if (msg.type === "draw_response") {
      if (msg.accepted) {
        state.gameOver = true;
        els.gameStatus.textContent = "Beraberlik teklifin kabul edildi.";
      } else {
        showToast("Beraberlik teklifi reddedildi.");
      }
      return;
    }

    if (msg.type === "resign") {
      state.gameOver = true;
      els.gameStatus.textContent = "Rakip pes etti. Kazandın!";
      showToast("Rakip pes etti!");
      return;
    }

    if (msg.type === "replay_request") {
      showToast("Rakip yeni zar ile tekrar oynamak istiyor.");
      enterDiceStage();
      return;
    }

    if (msg.type === "ping") {
      sendMsg({ type: "pong", t: msg.t });
      return;
    }

    if (msg.type === "pong") {
      var rttMs = Math.max(1, Math.round(performance.now() - Number(msg.t || state.lastPingSent)));
      els.rtt.textContent = rttMs + " ms";
    }
  }

  function startPing() {
    stopPing();
    state.pingTimer = setInterval(function () {
      state.lastPingSent = performance.now();
      sendMsg({ type: "ping", t: state.lastPingSent });
    }, 3000);
  }

  function stopPing() {
    if (state.pingTimer) {
      clearInterval(state.pingTimer);
      state.pingTimer = null;
    }
  }

  function resetToMatch(message) {
    stopPing();
    state.conn = null;
    state.remoteCode = "";
    state.myDice = null;
    state.enemyDice = null;
    state.gameOver = false;
    if (message) {
      els.matchMessage.textContent = message;
    }
    showPanel("match");
  }

  // Kamera ve QR okuma
  function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Tarayıcı kamera API'sini desteklemiyor.");
      return;
    }

    stopCamera();
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: state.facingMode },
        audio: false
      })
      .then(function (stream) {
        state.stream = stream;
        els.cameraVideo.srcObject = stream;
        els.cameraPip.classList.remove("hidden");
        els.scanStatus.textContent = "QR kod aranıyor...";

        var track = stream.getVideoTracks()[0];
        var settings = track && track.getSettings ? track.getSettings() : {};
        els.cameraInfo.textContent = JSON.stringify({
          label: track ? track.label : "Bilinmiyor",
          facingMode: settings.facingMode || state.facingMode,
          width: settings.width || null,
          height: settings.height || null
        }, null, 2);

        startQrScanLoop();
      })
      .catch(function (err) {
        setError(err);
        showToast("Kamera açılamadı.");
      });
  }

  function stopCamera() {
    if (state.scanTimer) {
      clearInterval(state.scanTimer);
      state.scanTimer = null;
    }
    if (state.stream) {
      var tracks = state.stream.getTracks();
      for (var i = 0; i < tracks.length; i++) {
        tracks[i].stop();
      }
      state.stream = null;
    }
    if (els.cameraPip) {
      els.cameraPip.classList.add("hidden");
    }
  }

  function startQrScanLoop() {
    var hasBarcodeDetector = typeof window.BarcodeDetector === "function";
    var detector = hasBarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
    var tempCanvas = document.createElement("canvas");
    var tempCtx = tempCanvas.getContext("2d");

    state.scanTimer = setInterval(function () {
      if (!els.cameraVideo.videoWidth || !els.cameraVideo.videoHeight) return;

      if (detector) {
        detector.detect(els.cameraVideo).then(function (codes) {
          if (codes && codes.length && codes[0].rawValue) {
            handleScannedText(codes[0].rawValue);
          }
        }).catch(function () {});
        return;
      }

      if (typeof window.jsQR === "function") {
        tempCanvas.width = els.cameraVideo.videoWidth;
        tempCanvas.height = els.cameraVideo.videoHeight;
        tempCtx.drawImage(els.cameraVideo, 0, 0, tempCanvas.width, tempCanvas.height);
        var imgData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
        var result = window.jsQR(imgData.data, imgData.width, imgData.height);
        if (result && result.data) {
          handleScannedText(result.data);
        }
      } else {
        els.scanStatus.textContent = "QR okuma kütüphanesi (jsQR) ekli değil.";
      }
    }, 350);
  }

  function handleScannedText(raw) {
    var text = String(raw || "").trim().toUpperCase();
    if (!text) return;
    els.scanStatus.textContent = "Okundu: " + text;
    stopCamera();
    if (els.manualCode) {
      els.manualCode.value = text.slice(0, 8);
    }
    connectToCode(text.slice(0, 8));
  }

  function bindEvents() {
    els.connectButton.addEventListener("click", function () {
      connectToCode(els.manualCode.value);
    });

    els.manualCode.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        connectToCode(els.manualCode.value);
      }
    });

    els.cameraButton.addEventListener("click", openCamera);

    els.flipButton.addEventListener("click", function () {
      state.facingMode = state.facingMode === "environment" ? "user" : "environment";
      if (state.stream) {
        openCamera();
      } else {
        showToast("Kamera yönü: " + (state.facingMode === "environment" ? "Arka" : "Ön"));
      }
    });

    els.testButton.addEventListener("click", function () {
      window.open(window.location.href, "_blank");
    });

    els.verifyButton.addEventListener("click", function () {
      state.iVerified = true;
      els.verifyButton.disabled = true;
      sendMsg({ type: "verify" });
      checkVerificationComplete();
    });

    els.rollButton.addEventListener("click", rollDice);

    els.drawButton.addEventListener("click", function () {
      if (state.gameOver) return;
      sendMsg({ type: "draw_offer" });
      showToast("Beraberlik teklifi gönderildi.");
    });

    els.resignButton.addEventListener("click", function () {
      if (state.gameOver) return;
      if (window.confirm("Oyundan pes etmek istediğine emin misin?")) {
        state.gameOver = true;
        els.gameStatus.textContent = "Pes ettin. Rakip kazandı.";
        sendMsg({ type: "resign" });
      }
    });

    els.replayButton.addEventListener("click", function () {
      sendMsg({ type: "replay_request" });
      enterDiceStage();
    });

    els.disconnectButton.addEventListener("click", function () {
      if (state.conn) state.conn.close();
      resetToMatch("Bağlantı sonlandırıldı.");
    });

    els.pipSizeButton.addEventListener("click", function () {
      els.cameraPip.classList.toggle("large");
    });

    els.pipMoveButton.addEventListener("click", function () {
      els.cameraPip.classList.toggle("left");
    });

    els.closeCameraButton.addEventListener("click", stopCamera);

    // Tanılama ve öz testler
    els.reportButton.addEventListener("click", function () {
      var report = {
        time: new Date().toISOString(),
        myCode: state.myCode,
        remoteCode: state.remoteCode,
        stage: state.stage,
        myColor: state.myColor,
        rtt: els.rtt ? els.rtt.textContent : "--",
        lastError: state.lastErrorText,
        userAgent: navigator.userAgent
      };
      var txt = JSON.stringify(report, null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () {
          showToast("Tanılama raporu kopyalandı.");
        }).catch(function () {
          els.testResults.textContent = txt;
        });
      } else {
        els.testResults.textContent = txt;
      }
    });

    els.qrTestButton.addEventListener("click", function () {
      var sample = "ALS18TEST";
      renderQR(els.myQR, sample);
      els.testResults.textContent = "QR test çizimi çalıştırıldı (" + sample + ").";
    });

    els.pieceTestButton.addEventListener("click", function () {
      var preview = ["w", "b"].map(function (c) {
        return c.toUpperCase() + ": " + Object.values(PIECE_UNICODE[c]).join(" ");
      }).join(" | ");
      els.testResults.textContent = "Taş renkleri -> " + preview;
    });

    els.hashTestButton.addEventListener("click", function () {
      var h1 = computeVerificationCode("ABCD1234", "WXYZ5678");
      var h2 = computeVerificationCode("WXYZ5678", "ABCD1234");
      els.testResults.textContent = "Simetri testi -> h1=" + h1 + ", h2=" + h2 + ", eşit=" + (h1 === h2);
    });
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(function (err) {
        setError(err);
      });
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (els.cameraPip) {
      els.cameraPip.classList.add("hidden");
    }
    bindEvents();
    registerServiceWorker();
    initPeer();
  });
})();
