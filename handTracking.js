/**
 * Hand Tracking Module
 * Sets up MediaPipe Hands for real-time hand detection
 */

class HandTracker {
    constructor(videoElement, canvasElement, onResults) {
        this.video = videoElement;
        this.canvas = canvasElement;
        this.ctx = canvasElement.getContext('2d');
        this.onResultsCallback = onResults;
        this.hands = null;
        this.camera = null;
        this.isRunning = false;

        // Smoothing state - store previous positions for interpolation
        this.smoothedHands = {}; // keyed by hand side (left/right)
        this.SMOOTHING_FACTOR = 0.4; // 0 = no smoothing, 1 = max smoothing (slower response)

        // Gesture Debouncing state
        this.gestureHistory = { left: [], right: [] };
        this.HISTORY_LENGTH = 5; // Reduced from 8 for faster response
        this.CONSISTENCY_THRESHOLD = 4; // Reduced from 6

        // Game state for filtering
        this.currentPlayer = null; // 'X' or 'O'
        this.allowedGestures = null; // null = all, or array like ['victory', 'thumbsup']
    }

    // Set current player and allowed gestures for filtering
    setGameState(currentPlayer, allowedGestures) {
        this.currentPlayer = currentPlayer;
        this.allowedGestures = allowedGestures;
    }

    // Smooth a position using exponential moving average
    smoothPosition(current, previous, factor) {
        if (!previous) return current;
        return {
            x: previous.x + (current.x - previous.x) * (1 - factor),
            y: previous.y + (current.y - previous.y) * (1 - factor)
        };
    }

    async initialize() {
        // Set canvas to window size
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());

        // Initialize MediaPipe Hands
        this.hands = new Hands({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
            }
        });

        this.hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.7,
            minTrackingConfidence: 0.5
        });

        this.hands.onResults((results) => this.processResults(results));

        // Set up camera
        this.camera = new Camera(this.video, {
            onFrame: async () => {
                if (this.isRunning) {
                    await this.hands.send({ image: this.video });
                }
            },
            width: 1280,
            height: 720
        });
    }

    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    async start() {
        this.isRunning = true;
        await this.camera.start();
    }

    stop() {
        this.isRunning = false;
        if (this.camera) {
            this.camera.stop();
        }
    }

    processResults(results) {
        // Clear canvas
        this.ctx.save();
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw camera feed (mirrored)
        this.ctx.scale(-1, 1);
        this.ctx.translate(-this.canvas.width, 0);
        this.ctx.drawImage(results.image, 0, 0, this.canvas.width, this.canvas.height);
        this.ctx.restore();

        // Process detected hands
        const handsData = [];
        const currentHandKeys = new Set();

        if (results.multiHandLandmarks && results.multiHandedness) {
            // Process all detected hands
            for (let i = 0; i < results.multiHandLandmarks.length; i++) {
                const landmarks = results.multiHandLandmarks[i];
                const handedness = results.multiHandedness[i];

                // Mirror x coordinates since video is mirrored
                const mirroredLandmarks = landmarks.map(point => ({
                    x: 1 - point.x,
                    y: point.y,
                    z: point.z
                }));

                const rawCenter = GestureRecognition.getHandCenter(mirroredLandmarks);
                const depth = GestureRecognition.getHandDepth(mirroredLandmarks);

                // Use MediaPipe's handedness label directly - it correctly identifies left/right
                // Convert to lowercase for consistency
                const side = handedness.label.toLowerCase();

                currentHandKeys.add(side);

                const rawPointer = GestureRecognition.getPointerPosition(mirroredLandmarks);

                // Determine allowed gestures based on player
                let gesturesForThisHand = this.allowedGestures;
                if (this.currentPlayer) {
                    const isCurrentPlayer = (side === 'left' && this.currentPlayer === 'X') ||
                        (side === 'right' && this.currentPlayer === 'O');
                    if (!isCurrentPlayer) {
                        // Not current player - only allow thumbsup (for spectating) or none
                        gesturesForThisHand = [];
                    }
                }

                // Get raw gesture
                const rawGesture = GestureRecognition.detectGesture(mirroredLandmarks, gesturesForThisHand);

                // Apply Debouncing / Temporal Consistency
                // --------------------------------------
                if (!this.gestureHistory[side]) {
                    this.gestureHistory[side] = [];
                }

                // Add new gesture to history
                this.gestureHistory[side].push(rawGesture);
                // Keep history within size limit
                if (this.gestureHistory[side].length > this.HISTORY_LENGTH) {
                    this.gestureHistory[side].shift();
                }

                // Determine stable gesture (must appear in CONSISTENCY_THRESHOLD frames)
                const gestureCounts = {};
                let maxCount = 0;
                let mostFrequentGesture = 'none';

                for (const g of this.gestureHistory[side]) {
                    gestureCounts[g] = (gestureCounts[g] || 0) + 1;
                    if (gestureCounts[g] > maxCount) {
                        maxCount = gestureCounts[g];
                        mostFrequentGesture = g;
                    }
                }

                // If the most frequent gesture meets the threshold, use it. Otherwise 'none'.
                // Exception: 'none' is the default if we aren't confident.
                const gesture = (maxCount >= this.CONSISTENCY_THRESHOLD) ? mostFrequentGesture : 'none';

                // Apply smoothing to positions
                const prevData = this.smoothedHands[side];
                const smoothedCenter = this.smoothPosition(rawCenter, prevData?.center, this.SMOOTHING_FACTOR);
                const smoothedPointer = this.smoothPosition(rawPointer, prevData?.pointer, this.SMOOTHING_FACTOR);

                // Store smoothed data for next frame
                this.smoothedHands[side] = {
                    center: smoothedCenter,
                    pointer: smoothedPointer
                };

                // Draw simple pointer cursor
                const color = side === 'left' ? '#ef4444' : '#3b82f6';
                this.drawPointerCursor(smoothedPointer.x, smoothedPointer.y, color, gesture);

                // Draw gesture label near hand
                if (gesture !== 'none') {
                    this.drawGestureIndicator(smoothedCenter.x, smoothedCenter.y, gesture, color);
                }

                // DEBUG: Show raw vs stable
                // this.ctx.font = '12px Arial';
                // this.ctx.fillStyle = 'white';
                // const debugX = smoothedCenter.x * this.canvas.width;
                // const debugY = (smoothedCenter.y * this.canvas.height) + 40;
                // this.ctx.fillText(`Raw: ${rawGesture}`, debugX, debugY);

                handsData.push({
                    landmarks: mirroredLandmarks,
                    handedness: handedness.label,
                    gesture: gesture,
                    center: smoothedCenter,
                    pointer: smoothedPointer,
                    depth: depth,
                    player: side === 'left' ? 'X' : 'O'
                });
            }
        }

        // Clear smoothed data and history for hands that are no longer detected
        for (const key of Object.keys(this.smoothedHands)) {
            if (!currentHandKeys.has(key)) {
                delete this.smoothedHands[key];
                // Also clear history so we don't carry over old state when hand re-appears
                delete this.gestureHistory[key];
            }
        }

        // Sort by x position (leftmost first)
        handsData.sort((a, b) => a.center.x - b.center.x);

        // Call the callback with processed data
        if (this.onResultsCallback) {
            this.onResultsCallback(handsData);
        }
    }

    drawPointerCursor(x, y, color, gesture) {
        const screenX = x * this.canvas.width;
        const screenY = y * this.canvas.height;

        // Draw outer glow
        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, 20, 0, 2 * Math.PI);
        this.ctx.fillStyle = color + '40'; // 25% opacity
        this.ctx.fill();

        // Draw inner circle
        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, 12, 0, 2 * Math.PI);
        this.ctx.fillStyle = color;
        this.ctx.fill();

        // Draw center dot
        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, 4, 0, 2 * Math.PI);
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fill();
    }

    // Draw a visual indicator for gestures
    drawGestureIndicator(x, y, gesture, color) {
        const screenX = x * this.canvas.width;
        const screenY = y * this.canvas.height;

        this.ctx.save();
        this.ctx.fillStyle = color;
        this.ctx.font = 'bold 24px Arial';
        this.ctx.textAlign = 'center';

        let text = '';
        switch (gesture) {
            case 'pinch':
                text = 'SELECT';
                break;
            case 'victory':
                text = 'X';
                break;
            case 'ok':
                text = 'O';
                break;
            case 'thumbsup':
                text = 'CONFIRM';
                break;
        }

        if (text) {
            this.ctx.fillText(text, screenX, screenY - 30);
        }

        this.ctx.restore();
    }
}

// Export for use in other modules
window.HandTracker = HandTracker;
