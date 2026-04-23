const road = document.getElementById("road");
const playerCar = document.getElementById("playerCar");
const startButton = document.getElementById("startButton");
const menuStartButton = document.getElementById("menuStartButton");
const pauseButton = document.getElementById("pauseButton");
const boostButton = document.getElementById("boostButton");
const modeSelect = document.getElementById("modeSelect");
const menuPanel = document.getElementById("menuPanel");
const menuTitle = document.getElementById("menuTitle");
const menuSubtitle = document.getElementById("menuSubtitle");
const lastScoreDisplay = document.getElementById("lastScore");
const menuHighScoreDisplay = document.getElementById("menuHighScore");
const scoreDisplay = document.getElementById("score");
const highScoreDisplay = document.getElementById("highScore");
const levelDisplay = document.getElementById("level");
const livesDisplay = document.getElementById("lives");
const nitroDisplay = document.getElementById("nitro");
const message = document.getElementById("message");
const leftButton = document.getElementById("leftButton");
const rightButton = document.getElementById("rightButton");

const laneCount = 3;
const enemyCount = 5;
const highScoreKey = "carDodgingHighScore";

const game = {
  active: false,
  paused: false,
  score: 0,
  speed: 4.5,
  level: 1,
  lives: 3,
  nitro: 100,
  boostActive: false,
  boostUntil: 0,
  playerLane: 1,
  enemies: [],
  frameId: null,
  lastTime: 0,
  lastDamageAt: 0,
  highScore: Number(localStorage.getItem(highScoreKey) || 0)
};

const modeConfig = {
  normal: { label: "Normal", speedMul: 1, scoreMul: 1 },
  hard: { label: "Hard", speedMul: 1.2, scoreMul: 1.25 },
  pro: { label: "Pro", speedMul: 1.4, scoreMul: 1.55 }
};

function laneCenter(laneIndex) {
  const laneWidth = road.clientWidth / laneCount;
  return laneWidth * laneIndex + laneWidth / 2;
}

function playTone(frequency, duration, type = "square", volume = 0.04) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const context = playTone.audioContext || new AudioCtx();
  playTone.audioContext = context;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.value = volume;
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration);
}

function playMoveSound() {
  playTone(220, 0.06, "triangle", 0.03);
}

function playCrashSound() {
  playTone(95, 0.18, "sawtooth", 0.06);
}

function playPointSound() {
  playTone(540, 0.03, "sine", 0.014);
}

function playBoostSound() {
  playTone(280, 0.08, "square", 0.028);
}

function setPlayerLane(laneIndex, turnClass = "") {
  game.playerLane = Math.max(0, Math.min(laneCount - 1, laneIndex));
  playerCar.style.left = `${laneCenter(game.playerLane)}px`;
  playerCar.classList.remove("turning-left", "turning-right");
  if (turnClass) {
    playerCar.classList.add(turnClass);
    setTimeout(() => playerCar.classList.remove(turnClass), 130);
  }
}

function createEnemy() {
  const enemy = document.createElement("div");
  enemy.className = "car enemy-car";
  road.appendChild(enemy);
  return enemy;
}

function randomLane(excludeLane) {
  const options = [0, 1, 2].filter((lane) => lane !== excludeLane);
  return options[Math.floor(Math.random() * options.length)];
}

function resetEnemies() {
  game.enemies.forEach((enemyObj) => enemyObj.element.remove());
  game.enemies = [];
  for (let i = 0; i < enemyCount; i += 1) {
    const lane = Math.floor(Math.random() * laneCount);
    const enemy = createEnemy();
    const y = -120 - i * 180;
    enemy.style.left = `${laneCenter(lane)}px`;
    enemy.style.transform = "translateX(-50%)";
    enemy.style.top = `${y}px`;
    game.enemies.push({
      element: enemy,
      lane,
      y,
      speedMul: 0.8 + Math.random() * 1.1,
      nearMissGiven: false,
      hitGiven: false
    });
  }
}

function updateHud() {
  scoreDisplay.textContent = String(Math.floor(game.score));
  levelDisplay.textContent = String(game.level);
  livesDisplay.textContent = String(game.lives);
  nitroDisplay.textContent = `${Math.floor(game.nitro)}%`;
}

function openMenu(isGameOver = false) {
  menuPanel.hidden = false;
  const modeText = modeConfig[modeSelect.value].label;
  if (isGameOver) {
    menuTitle.textContent = "Run Finished";
    menuSubtitle.textContent = `Mode: ${modeText}. Tune settings and race again.`;
    menuStartButton.textContent = "Play Again";
  } else {
    menuTitle.textContent = "Ready to Drive?";
    menuSubtitle.textContent = `Mode: ${modeText}. Select your challenge and start.`;
    menuStartButton.textContent = "Start Run";
  }
}

function closeMenu() {
  menuPanel.hidden = true;
}

function intersecting(enemyEl) {
  const ra = playerCar.getBoundingClientRect();
  const rb = enemyEl.getBoundingClientRect();
  return !(ra.bottom < rb.top || ra.top > rb.bottom || ra.right < rb.left || ra.left > rb.right);
}

function nearMiss(enemyEl) {
  const ra = playerCar.getBoundingClientRect();
  const rb = enemyEl.getBoundingClientRect();
  const verticalNear = Math.abs(ra.top - rb.bottom) < 28 || Math.abs(ra.bottom - rb.top) < 28;
  const horizontalNear = Math.abs((ra.left + ra.right) / 2 - (rb.left + rb.right) / 2) < ra.width * 0.85;
  return verticalNear && horizontalNear;
}

function triggerHitFeedback() {
  road.classList.remove("hit");
  void road.offsetWidth;
  road.classList.add("hit");
}

function loseLife() {
  const now = performance.now();
  if (now - game.lastDamageAt < 900) return;
  game.lastDamageAt = now;
  game.lives -= 1;
  triggerHitFeedback();
  playCrashSound();
  message.classList.add("warning");
  message.textContent = `Collision! ${game.lives} lives left.`;
  setTimeout(() => message.classList.remove("warning"), 550);
  if (game.lives <= 0) {
    endGame();
  }
}

function endGame() {
  game.active = false;
  game.paused = false;
  cancelAnimationFrame(game.frameId);
  road.classList.remove("paused");
  message.textContent = `Game over! Final score: ${Math.floor(game.score)} | Level ${game.level}. Press Start Game to try again.`;
  message.classList.add("game-over");
  startButton.disabled = false;
  pauseButton.disabled = true;
  boostButton.disabled = true;
  pauseButton.textContent = "Pause";
  const finalScore = Math.floor(game.score);
  lastScoreDisplay.textContent = String(finalScore);
  if (game.score > game.highScore) {
    game.highScore = finalScore;
    localStorage.setItem(highScoreKey, String(game.highScore));
    highScoreDisplay.textContent = String(game.highScore);
    menuHighScoreDisplay.textContent = String(game.highScore);
  }
  openMenu(true);
}

function activateBoost() {
  if (!game.active || game.paused || game.nitro < 15) return;
  game.boostActive = true;
  game.boostUntil = performance.now() + 2000;
  game.nitro = Math.max(0, game.nitro - 15);
  playBoostSound();
}

function recalculateLevel() {
  game.level = Math.min(12, 1 + Math.floor(game.score / 120));
}

function recycleEnemy(enemyObj) {
  enemyObj.y = -130 - Math.random() * 240;
  enemyObj.lane = randomLane(enemyObj.lane);
  enemyObj.speedMul = 0.8 + Math.random() * 1.1;
  enemyObj.nearMissGiven = false;
  enemyObj.hitGiven = false;
  enemyObj.element.style.left = `${laneCenter(enemyObj.lane)}px`;
  enemyObj.element.style.transform = "translateX(-50%)";
  playPointSound();
}

function update(deltaMs) {
  const deltaFactor = deltaMs / 16.67;
  recalculateLevel();
  const selectedMode = modeConfig[modeSelect.value];
  const baseSpeed = (4.2 + game.level * 0.32) * selectedMode.speedMul;
  const boostMul = game.boostActive ? 1.55 : 1;
  game.speed = baseSpeed * boostMul;
  game.score += deltaFactor * (0.19 + game.level * 0.02) * boostMul * selectedMode.scoreMul;

  if (game.boostActive && performance.now() >= game.boostUntil) {
    game.boostActive = false;
  }
  if (!game.boostActive) {
    game.nitro = Math.min(100, game.nitro + deltaFactor * 0.22);
  } else {
    game.nitro = Math.max(0, game.nitro - deltaFactor * 0.45);
    if (game.nitro <= 0) game.boostActive = false;
  }

  for (const enemyObj of game.enemies) {
    enemyObj.y += game.speed * enemyObj.speedMul * deltaFactor;
    enemyObj.element.style.top = `${enemyObj.y}px`;

    if (enemyObj.y > road.clientHeight + 110) {
      recycleEnemy(enemyObj);
      continue;
    }

    if (!enemyObj.nearMissGiven && nearMiss(enemyObj.element)) {
      enemyObj.nearMissGiven = true;
      game.score += 6 + game.level;
      message.textContent = "Near miss bonus!";
      playPointSound();
    }

    if (!enemyObj.hitGiven && intersecting(enemyObj.element)) {
      enemyObj.hitGiven = true;
      loseLife();
      if (!game.active) return;
      recycleEnemy(enemyObj);
    }
  }

  updateHud();
}

function gameLoop(timestamp) {
  if (!game.active || game.paused) return;
  if (!game.lastTime) game.lastTime = timestamp;
  const delta = Math.min(40, timestamp - game.lastTime);
  game.lastTime = timestamp;
  update(delta);
  game.frameId = requestAnimationFrame(gameLoop);
}

function startGame() {
  game.active = true;
  game.paused = false;
  game.score = 0;
  game.level = 1;
  game.lives = 3;
  game.nitro = 100;
  game.boostActive = false;
  game.lastTime = 0;
  message.textContent = "Race started. Dodge traffic, use Boost, and survive!";
  message.classList.remove("game-over", "warning");
  startButton.disabled = true;
  pauseButton.disabled = false;
  boostButton.disabled = false;
  pauseButton.textContent = "Pause";
  closeMenu();
  road.classList.remove("paused");
  setPlayerLane(1, "");
  resetEnemies();
  updateHud();
  game.frameId = requestAnimationFrame(gameLoop);
}

function togglePause() {
  if (!game.active) return;
  game.paused = !game.paused;
  road.classList.toggle("paused", game.paused);
  pauseButton.textContent = game.paused ? "Resume" : "Pause";
  message.textContent = game.paused
    ? "Game paused. Press Pause or Space to continue."
    : "Back on track!";
  if (!game.paused) {
    game.lastTime = 0;
    game.frameId = requestAnimationFrame(gameLoop);
  }
}

function moveLeft() {
  if (!game.active || game.paused) return;
  setPlayerLane(game.playerLane - 1, "turning-left");
  playMoveSound();
}

function moveRight() {
  if (!game.active || game.paused) return;
  setPlayerLane(game.playerLane + 1, "turning-right");
  playMoveSound();
}

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    togglePause();
    return;
  }
  if (event.key === "Shift") {
    activateBoost();
    return;
  }
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") moveLeft();
  else if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") moveRight();
});

leftButton.addEventListener("click", moveLeft);
rightButton.addEventListener("click", moveRight);
boostButton.addEventListener("click", activateBoost);
startButton.addEventListener("click", startGame);
menuStartButton.addEventListener("click", startGame);
pauseButton.addEventListener("click", togglePause);

highScoreDisplay.textContent = String(game.highScore);
menuHighScoreDisplay.textContent = String(game.highScore);
lastScoreDisplay.textContent = "0";
pauseButton.disabled = true;
boostButton.disabled = true;
updateHud();
setPlayerLane(1, "");
openMenu(false);
