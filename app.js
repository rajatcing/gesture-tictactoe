/**
 * Gesture Tic-Tac-Toe - Main Application
 */

class TicTacToeGame {
    constructor() {
        // Game state
        this.currentScreen = 'welcome'; // welcome, calibration, playing, gameover
        this.board = Array(9).fill(null);
        this.currentPlayer = 'X'; // X always goes first
        this.winner = null;
        this.winningCells = [];

        // Tracking state
        this.handTracker = null;
        this.handsDetected = { left: false, right: false };
        this.lastHands = [];

        // Interaction state
        this.hoverTarget = null;
        this.hoverStartTime = null;
        this.gestureStartTime = null;
        this.currentGesture = null;

        // Two-step selection state
        this.stagedCell = null;      // Cell that has been selected with X/O gesture
        this.stagedMark = null;      // 'X' or 'O' that will be placed
        this.confirmStartTime = null; // When thumbs up started

        // Warning state
        this.handLostTime = null;    // When hand was first lost
        this.HAND_LOST_DELAY = 2000; // Show warning after 2 seconds

        // Configuration
        this.HOVER_CONFIRM_TIME = 500; // ms to confirm hover selection (for buttons)
        this.GESTURE_STAGE_TIME = 400; // Reduced from 600ms
        this.THUMBS_UP_CONFIRM_TIME = 400; // ms to confirm with thumbs up

        // DOM elements
        this.elements = {};

        this.init();
    }

    async init() {
        this.cacheElements();
        this.setupHandTracker();
    }

    cacheElements() {
        this.elements = {
            canvas: document.getElementById('canvas'),
            video: document.getElementById('video'),
            loading: document.getElementById('loading'),
            cameraError: document.getElementById('camera-error'),
            welcomeScreen: document.getElementById('welcome-screen'),
            calibrationScreen: document.getElementById('calibration-screen'),
            gameScreen: document.getElementById('game-screen'),
            startButton: document.getElementById('start-button'),
            readyButton: document.getElementById('ready-button'),
            restartButton: document.getElementById('restart-button'),
            turnIndicator: document.getElementById('turn-indicator'),
            turnSymbol: document.getElementById('turn-symbol'),
            gestureHint: document.getElementById('gesture-hint'),
            gameGrid: document.getElementById('game-grid'),
            gridCells: document.querySelectorAll('.grid-cell'),
            handIndicatorLeft: document.getElementById('hand-left'),
            handIndicatorRight: document.getElementById('hand-right'),
            gameOverOverlay: document.getElementById('game-over-overlay'),
            winnerText: document.getElementById('winner-text'),
            winnerSymbol: document.getElementById('winner-symbol'),
            handWarning: document.getElementById('hand-warning'),
            gestureAlert: document.getElementById('gesture-alert'),
            winningMomentContainer: document.getElementById('winning-moment-container'),
            winningPhoto: document.getElementById('winning-photo'),
            gameOverActions: document.getElementById('game-over-actions'),
            downloadBtn: document.getElementById('download-moment')
        };

        // DOM Event Listeners
        this.elements.downloadBtn.addEventListener('click', () => this.downloadMoment());

        // Alert timeout tracker
        this.alertTimeout = null;
    }

    showGestureAlert(message) {
        // Clear any existing timeout
        if (this.alertTimeout) {
            clearTimeout(this.alertTimeout);
        }

        // Update and show alert
        this.elements.gestureAlert.textContent = message;
        this.elements.gestureAlert.classList.remove('hidden');

        // Auto-hide after 2 seconds
        this.alertTimeout = setTimeout(() => {
            this.elements.gestureAlert.classList.add('hidden');
        }, 2000);
    }

    async setupHandTracker() {
        try {
            this.handTracker = new HandTracker(
                this.elements.video,
                this.elements.canvas,
                (hands) => this.onHandsDetected(hands)
            );

            await this.handTracker.initialize();
            await this.handTracker.start();

            this.elements.loading.style.display = 'none';
            this.showScreen('welcome');

        } catch (error) {
            console.error('Failed to initialize hand tracker:', error);
            this.elements.loading.style.display = 'none';
            this.elements.cameraError.classList.remove('hidden');
        }
    }

    showScreen(screenName) {
        this.currentScreen = screenName;

        // Hide all screens
        this.elements.welcomeScreen.classList.add('hidden');
        this.elements.calibrationScreen.classList.add('hidden');
        this.elements.gameScreen.classList.add('hidden');

        // Show requested screen
        switch (screenName) {
            case 'welcome':
                this.elements.welcomeScreen.classList.remove('hidden');
                break;
            case 'calibration':
                this.elements.calibrationScreen.classList.remove('hidden');
                this.handsDetected = { left: false, right: false };
                this.updateHandIndicators();
                break;
            case 'playing':
                this.elements.gameScreen.classList.remove('hidden');
                this.elements.gameOverOverlay.classList.add('hidden');
                this.updateTurnIndicator();
                break;
            case 'gameover':
                this.elements.gameScreen.classList.remove('hidden');
                this.showGameOver();
                break;
        }
    }

    onHandsDetected(hands) {
        this.lastHands = hands;

        // Update hand warning visibility with delay (only show after 2 seconds of no hand)
        if (this.currentScreen === 'playing') {
            const hasAnyHand = hands.length > 0;
            if (hasAnyHand) {
                this.handLostTime = null;
                this.elements.handWarning.classList.remove('visible');
            } else {
                if (this.handLostTime === null) {
                    this.handLostTime = Date.now();
                }
                const elapsed = Date.now() - this.handLostTime;
                if (elapsed > this.HAND_LOST_DELAY) {
                    this.elements.handWarning.classList.add('visible');
                }
            }
        } else {
            this.handLostTime = null;
            this.elements.handWarning.classList.remove('visible');
        }

        // Process based on current screen
        switch (this.currentScreen) {
            case 'welcome':
                this.processWelcomeScreen(hands);
                break;
            case 'calibration':
                this.processCalibrationScreen(hands);
                break;
            case 'playing':
                this.processGameScreen(hands);
                break;
            case 'gameover':
                this.processGameOverScreen(hands);
                break;
        }
    }

    // ============ WELCOME SCREEN ============
    processWelcomeScreen(hands) {
        const button = this.elements.startButton;
        this.processButtonHover(hands, button, () => {
            this.showScreen('calibration');
        });
    }

    // ============ CALIBRATION SCREEN ============
    processCalibrationScreen(hands) {
        // Track which hands are detected
        const leftHand = hands.find(h => h.center.x < 0.5);
        const rightHand = hands.find(h => h.center.x >= 0.5);

        this.handsDetected.left = !!leftHand;
        this.handsDetected.right = !!rightHand;
        this.updateHandIndicators();

        // Only show ready button when both hands detected
        if (this.handsDetected.left && this.handsDetected.right) {
            this.elements.readyButton.style.display = 'block';
            this.processButtonHover(hands, this.elements.readyButton, () => {
                this.startGame();
            });
        } else {
            this.elements.readyButton.style.display = 'none';
        }
    }

    updateHandIndicators() {
        const leftIndicator = this.elements.handIndicatorLeft;
        const rightIndicator = this.elements.handIndicatorRight;

        leftIndicator.classList.toggle('detected', this.handsDetected.left);
        rightIndicator.classList.toggle('detected', this.handsDetected.right);

        leftIndicator.querySelector('.status').textContent =
            this.handsDetected.left ? 'Detected!' : 'Waiting...';
        rightIndicator.querySelector('.status').textContent =
            this.handsDetected.right ? 'Detected!' : 'Waiting...';
    }

    // ============ GAME SCREEN ============
    startGame() {
        this.board = Array(9).fill(null);
        this.currentPlayer = 'X';
        this.winner = null;
        this.winningCells = [];
        this.resetCellStates();
        this.showScreen('playing');
    }

    processGameScreen(hands) {
        // Process restart button with ANY hand
        this.processRestartButton(hands);

        // Find the current player's hand
        const playerHand = hands.find(h => h.player === this.currentPlayer);

        if (!playerHand) {
            this.clearCellHovers();
            // Reset gesture staging progress
            this.resetGestureStaging();

            // User requested: Instant removal of staged selection when hand is removed
            if (this.stagedCell !== null) {
                this.clearStagedCell();
                this.updateTurnIndicator(); // Reset hint text
            }
            return;
        }

        // Determine which cell is being hovered
        const hoveredCell = this.getCellFromPosition(playerHand.pointer);

        // Update cell hover states
        this.updateCellHovers(hoveredCell);

        // TWO-STEP SELECTION FLOW:
        // Step 1: Make X/O gesture over empty cell to STAGE it
        // Step 2: Do thumbs up to CONFIRM and place the mark

        const expectedGesture = this.currentPlayer === 'X' ? 'victory' : 'ok';

        // Check if we have a staged cell waiting for confirmation
        if (this.stagedCell !== null) {
            // Player has staged a cell, now waiting for thumbs up to confirm
            if (playerHand.gesture === 'thumbsup') {
                this.processThumbsUpConfirmation();
            } else {
                // Reset thumbs up timer if gesture changed
                this.confirmStartTime = null;

                // Allow re-staging a different cell
                if (hoveredCell !== null &&
                    hoveredCell !== this.stagedCell &&
                    this.board[hoveredCell] === null &&
                    playerHand.gesture === expectedGesture) {
                    this.processGestureStaging(hoveredCell);
                }
            }
        } else {
            // No staged cell - check for X/O gesture to stage
            if (hoveredCell !== null && this.board[hoveredCell] === null) {
                if (playerHand.gesture === expectedGesture) {
                    this.processGestureStaging(hoveredCell);
                } else if (playerHand.gesture === 'thumbsup') {
                    // User is doing thumbs up without selecting a cell first
                    const gestureNeeded = this.currentPlayer === 'X' ? 'V sign' : 'OK sign';
                    this.showGestureAlert(`First make ${gestureNeeded} over a cell!`);
                    this.resetGestureStaging();
                } else {
                    this.resetGestureStaging();
                }
            } else {
                // Not hovering over a valid cell
                if (playerHand.gesture === 'thumbsup') {
                    const gestureNeeded = this.currentPlayer === 'X' ? 'V sign' : 'OK sign';
                    this.showGestureAlert(`First make ${gestureNeeded} over a cell!`);
                }
                this.resetGestureStaging();
            }
        }
    }

    processRestartButton(hands) {
        const button = this.elements.restartButton;
        let isHovering = false;

        for (const hand of hands) {
            const buttonRect = button.getBoundingClientRect();
            const canvasRect = this.elements.canvas.getBoundingClientRect();

            // Convert normalized hand position to viewport coordinates
            const handX = hand.pointer.x * canvasRect.width + canvasRect.left;
            const handY = hand.pointer.y * canvasRect.height + canvasRect.top;

            // Very large padding for easier selection
            const padding = 60;
            if (handX >= buttonRect.left - padding && handX <= buttonRect.right + padding &&
                handY >= buttonRect.top - padding && handY <= buttonRect.bottom + padding) {
                isHovering = true;

                // Just hovering is enough - no pinch needed!
                if (this.hoverTarget !== button) {
                    this.hoverTarget = button;
                    this.hoverStartTime = Date.now();
                }

                const elapsed = Date.now() - this.hoverStartTime;
                const progress = Math.min(elapsed / 1500, 1); // 1.5 second hover to confirm

                button.classList.add('hovering');
                button.style.setProperty('--hover-progress', progress);

                if (progress >= 1) {
                    // Activate restart
                    button.classList.add('active');
                    this.hoverTarget = null;
                    this.hoverStartTime = null;
                    this.resetAllGameState();
                    this.startGame();
                    button.classList.remove('active', 'hovering');
                    button.style.setProperty('--hover-progress', 0);
                    return;
                }
                break;
            }
        }

        if (!isHovering) {
            // Reset when not hovering
            this.hoverTarget = null;
            this.hoverStartTime = null;
        }

        if (!isHovering) {
            button.classList.remove('hovering', 'active');
            button.style.setProperty('--hover-progress', 0);
            this.hoverTarget = null;
            this.hoverStartTime = null;
        }
    }

    resetAllGameState() {
        this.stagedCell = null;
        this.stagedMark = null;
        this.confirmStartTime = null;
        this.gestureStartTime = null;
        this.currentGesture = null;

        // Hide celebration elements
        this.elements.winningMomentContainer.classList.add('hidden');
        this.elements.gameOverActions.classList.add('hidden');
        this.elements.winningPhoto.src = '';
    }

    getCellFromPosition(pointer) {
        // Get actual grid element position from DOM
        const gridRect = this.elements.gameGrid.getBoundingClientRect();
        const canvasRect = this.elements.canvas.getBoundingClientRect();

        // Convert normalized pointer to viewport coordinates
        const screenX = pointer.x * canvasRect.width + canvasRect.left;
        const screenY = pointer.y * canvasRect.height + canvasRect.top;

        // Check if pointer is within grid (with padding for easier selection)
        const padding = 20;
        if (screenX < gridRect.left - padding || screenX > gridRect.right + padding ||
            screenY < gridRect.top - padding || screenY > gridRect.bottom + padding) {
            return null;
        }

        // Clamp to grid bounds
        const clampedX = Math.max(gridRect.left, Math.min(gridRect.right, screenX));
        const clampedY = Math.max(gridRect.top, Math.min(gridRect.bottom, screenY));

        // Calculate cell index
        const cellWidth = gridRect.width / 3;
        const cellHeight = gridRect.height / 3;
        const col = Math.min(2, Math.floor((clampedX - gridRect.left) / cellWidth));
        const row = Math.min(2, Math.floor((clampedY - gridRect.top) / cellHeight));

        return row * 3 + col;
    }

    updateCellHovers(hoveredCell) {
        this.elements.gridCells.forEach((cell, index) => {
            cell.classList.toggle('hovering', index === hoveredCell && this.board[index] === null);
        });
    }

    clearCellHovers() {
        this.elements.gridCells.forEach(cell => {
            cell.classList.remove('hovering');
        });
    }

    resetCellStates() {
        this.elements.gridCells.forEach(cell => {
            cell.classList.remove('x', 'o', 'hovering', 'winning', 'staged');
            cell.textContent = '';
            cell.style.opacity = 1;
        });
    }

    processGestureStaging(cellIndex) {
        if (this.currentGesture !== cellIndex) {
            // Clear previous gesture preview if it exists
            if (this.currentGesture !== null) {
                const oldCell = this.elements.gridCells[this.currentGesture];
                if (this.board[this.currentGesture] === null && this.stagedCell !== this.currentGesture) {
                    oldCell.textContent = '';
                    oldCell.style.opacity = 1;
                }
            }

            this.currentGesture = cellIndex;
            this.gestureStartTime = Date.now();
        }

        const elapsed = Date.now() - this.gestureStartTime;
        const progress = Math.min(elapsed / this.GESTURE_STAGE_TIME, 1);

        // Visual feedback on the cell
        const cell = this.elements.gridCells[cellIndex];

        // Show preview of the mark as progress increases
        if (progress > 0.2) {
            cell.textContent = this.currentPlayer;
            cell.style.opacity = 0.3 + (progress * 0.4);
        }

        // Cell is staged when gesture held long enough
        if (progress >= 1) {
            this.stageCell(cellIndex);
        }
    }

    stageCell(cellIndex) {
        // Clear any previously staged cell
        if (this.stagedCell !== null && this.stagedCell !== cellIndex) {
            const oldCell = this.elements.gridCells[this.stagedCell];
            oldCell.classList.remove('staged');
            if (this.board[this.stagedCell] === null) {
                oldCell.textContent = '';
                oldCell.style.opacity = 1;
            }
        }

        this.stagedCell = cellIndex;
        this.stagedMark = this.currentPlayer;
        this.confirmStartTime = null;

        const cell = this.elements.gridCells[cellIndex];
        cell.textContent = this.currentPlayer;
        cell.classList.add('staged');
        cell.style.opacity = 0.7;

        // Update hint to show thumbs up is needed
        this.updateTurnIndicator();

        // Reset gesture tracking
        this.currentGesture = null;
        this.gestureStartTime = null;
    }

    resetGestureStaging() {
        if (this.currentGesture !== null && this.stagedCell !== this.currentGesture) {
            const cell = this.elements.gridCells[this.currentGesture];
            if (this.board[this.currentGesture] === null && this.stagedCell !== this.currentGesture) {
                cell.textContent = '';
                cell.style.opacity = 1;
            }
        }
        this.currentGesture = null;
        this.gestureStartTime = null;
    }

    // Step 2: Confirm with thumbs up
    processThumbsUpConfirmation() {
        if (this.confirmStartTime === null) {
            this.confirmStartTime = Date.now();
        }

        const elapsed = Date.now() - this.confirmStartTime;
        const progress = Math.min(elapsed / this.THUMBS_UP_CONFIRM_TIME, 1);

        // Visual feedback on staged cell
        const cell = this.elements.gridCells[this.stagedCell];
        cell.style.opacity = 0.7 + (progress * 0.3);

        // Add pulsing effect as confirmation progresses
        if (progress > 0.5) {
            cell.classList.add('confirming');
        }

        if (progress >= 1) {
            cell.classList.remove('confirming', 'staged');
            this.makeMove(this.stagedCell);
        }
    }

    clearStagedCell() {
        if (this.stagedCell !== null) {
            const cell = this.elements.gridCells[this.stagedCell];
            cell.classList.remove('staged', 'confirming');
            if (this.board[this.stagedCell] === null) {
                cell.textContent = '';
                cell.style.opacity = 1;
            }
        }
        this.stagedCell = null;
        this.stagedMark = null;
        this.confirmStartTime = null;
    }

    makeMove(cellIndex) {
        // Place the mark
        this.board[cellIndex] = this.currentPlayer;
        const cell = this.elements.gridCells[cellIndex];
        cell.textContent = this.currentPlayer;
        cell.classList.add(this.currentPlayer.toLowerCase());
        cell.style.opacity = 1;

        // Reset all staging state
        this.stagedCell = null;
        this.stagedMark = null;
        this.confirmStartTime = null;
        this.currentGesture = null;
        this.gestureStartTime = null;
        this.clearCellHovers();

        // Check for winner
        const result = this.checkWinner();

        if (result.winner) {
            this.winner = result.winner;
            this.winningCells = result.cells;
            this.highlightWinningCells();
            setTimeout(() => this.showScreen('gameover'), 500);
        } else if (this.board.every(cell => cell !== null)) {
            // Tie game
            this.winner = 'TIE';
            setTimeout(() => this.showScreen('gameover'), 500);
        } else {
            // Switch player
            this.currentPlayer = this.currentPlayer === 'X' ? 'O' : 'X';
            this.updateTurnIndicator();
        }
    }

    checkWinner() {
        const lines = [
            [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
            [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
            [0, 4, 8], [2, 4, 6]              // Diagonals
        ];

        for (const line of lines) {
            const [a, b, c] = line;
            if (this.board[a] && this.board[a] === this.board[b] && this.board[a] === this.board[c]) {
                return { winner: this.board[a], cells: line };
            }
        }

        return { winner: null, cells: [] };
    }

    highlightWinningCells() {
        this.winningCells.forEach(index => {
            this.elements.gridCells[index].classList.add('winning');
        });
    }

    updateTurnIndicator() {
        this.elements.turnSymbol.textContent = this.currentPlayer;
        this.elements.turnSymbol.className = 'player-symbol ' + this.currentPlayer.toLowerCase();

        // Show different hint based on whether cell is staged
        if (this.stagedCell !== null) {
            this.elements.gestureHint.textContent = 'Thumbs up to CONFIRM!';
            this.elements.gestureHint.classList.add('confirm-hint');
        } else {
            const gestureText = this.currentPlayer === 'X' ? 'Victory (V) sign' : 'OK sign';
            this.elements.gestureHint.textContent = `${gestureText} over cell to select`;
            this.elements.gestureHint.classList.remove('confirm-hint');
        }
    }

    // ============ GAME OVER ============
    showGameOver() {
        this.elements.gameOverOverlay.classList.remove('hidden');

        // Capture the moment!
        this.captureMoment();

        // Trigger confetti celebration
        this.triggerConfetti();

        if (this.winner === 'TIE') {
            this.elements.winnerText.textContent = "It's a Tie!";
            this.elements.winnerSymbol.textContent = '=';
            this.elements.winnerSymbol.className = 'winner tie';
        } else {
            this.elements.winnerText.textContent = 'Winner!';
            this.elements.winnerSymbol.textContent = this.winner;
            this.elements.winnerSymbol.className = 'winner ' + this.winner.toLowerCase();
        }
    }

    captureMoment() {
        // Draw the current video frame to the canvas (without landmarks if possible, or with them is fine too)
        // Actually, capturing what's currently on the canvas (video + overlay) is best for context
        const dataUrl = this.elements.canvas.toDataURL('image/jpeg', 0.8);

        // Show the photo
        this.elements.winningPhoto.src = dataUrl;
        this.elements.winningMomentContainer.classList.remove('hidden');
        this.elements.gameOverActions.classList.remove('hidden');
    }

    triggerConfetti() {
        const duration = 3000;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 100 };

        const randomInRange = (min, max) => Math.random() * (max - min) + min;

        const interval = setInterval(() => {
            const timeLeft = animationEnd - Date.now();

            if (timeLeft <= 0) {
                return clearInterval(interval);
            }

            const particleCount = 50 * (timeLeft / duration);

            // multiple origins
            confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
            confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
        }, 250);
    }

    downloadMoment() {
        const link = document.createElement('a');
        link.download = `tic-tac-toe-winner-${Date.now()}.jpg`;
        link.href = this.elements.winningPhoto.src;
        link.click();
    }

    processGameOverScreen(hands) {
        // Allow restart via restart button
        this.processRestartButton(hands);
    }

    // ============ BUTTON HOVER PROCESSING ============
    // Hover with index finger for 1.5 seconds to activate (no pinch needed)
    processButtonHover(hands, button, onActivate) {
        let isHovering = false;

        for (const hand of hands) {
            const buttonRect = button.getBoundingClientRect();
            const canvasRect = this.elements.canvas.getBoundingClientRect();

            // Convert normalized hand position to viewport coordinates
            const handX = hand.pointer.x * canvasRect.width + canvasRect.left;
            const handY = hand.pointer.y * canvasRect.height + canvasRect.top;

            // Check if hand is over button (with large padding)
            const padding = 50;
            if (handX >= buttonRect.left - padding && handX <= buttonRect.right + padding &&
                handY >= buttonRect.top - padding && handY <= buttonRect.bottom + padding) {
                isHovering = true;

                // Just hovering is enough - no gesture needed!
                if (this.hoverTarget !== button) {
                    this.hoverTarget = button;
                    this.hoverStartTime = Date.now();
                }

                const elapsed = Date.now() - this.hoverStartTime;
                const progress = Math.min(elapsed / 1500, 1); // 1.5 seconds to confirm

                button.style.setProperty('--hover-progress', progress);
                button.classList.add('hovering');

                if (progress >= 1) {
                    button.classList.add('active');
                    this.hoverTarget = null;
                    this.hoverStartTime = null;
                    button.classList.remove('active', 'hovering');
                    button.style.setProperty('--hover-progress', 0);
                    onActivate();
                    return;
                }
                break;
            }
        }

        if (!isHovering) {
            button.classList.remove('hovering', 'active');
            button.style.setProperty('--hover-progress', 0);
            if (this.hoverTarget === button) {
                this.hoverTarget = null;
                this.hoverStartTime = null;
            }
        }
    }
}

// Initialize the game when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.game = new TicTacToeGame();
});
