# Gesture Tic-Tac-Toe

A touch-free Tic-Tac-Toe game controlled entirely by hand gestures using your webcam!

## 🎮 How to Play

The game uses **MediaPipe** for hand tracking. You can play against a friend locally (sitting side-by-side) or purely solo logic (currently hotseat multiplayer).

### Controls & Gestures

There are two steps to making a move: **Select** and **Confirm**.

1.  **Select a Cell**:
    *   **Player X**: Make a **Victory (V) Sign** ✌️ over an empty cell.
    *   **Player O**: Make an **OK Sign** 👌 over an empty cell.
    *   Hold the gesture until the cell shows your mark (faintly).

2.  **Confirm Move**:
    *   Once a cell is selected (highlighted green), make a **Thumbs Up** 👍 gesture to confirm.
    *   The mark will be placed permanently.

### Other Actions
*   **Restart Game**: Hover your index finger ☝️ over the "Restart" button for 1.5 seconds.

## 🚀 How to Run

Since this application uses the camera, it requires a secure context (localhost or HTTPS). You can run it easily using Python's built-in server or any other static file server.

### Using Python (Pre-installed on macOS/Linux)

1.  Open your terminal.
2.  Navigate to the project folder:
    ```bash
    cd /path/to/gesture-tictactoe
    ```
3.  Start the server:
    ```bash
    python3 -m http.server 8081
    ```
4.  Open your browser and visit: [http://localhost:8081](http://localhost:8081)

### Using Node.js (npx)

```bash
npx http-server .
```

## 🛠 Troubleshooting

*   **Hands not detected?** Ensure you have good lighting and both hands are visible in the frame.
*   **Gestures not triggering?**
    *   **V Sign**: Keep index and middle fingers straight and spread apart. Curl ring and pinky fingers.
    *   **OK Sign**: Make a tight circle with thumb and index tip. Extend the other three fingers.
    *   **Thumbs Up**: Ensure thumb is pointing UP relative to your hand.
*   **Selection slow?** The game uses a "debounce" filter to prevent accidental moves. Hold the gesture steady for about half a second.

## 📜 Rules

1.  The game is played on a 3x3 grid.
2.  Player X goes first.
3.  Players take turns placing their marks (X or O) in empty squares.
4.  The first player to get 3 of their marks in a row (up, down, across, or diagonally) is the winner.
5.  If all 9 squares are full and no player has 3 in a row, the game ends in a tie.
