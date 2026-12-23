# Snake and Food Collector

A garden-themed Snake game for the browser, built with HTML5 Canvas, CSS and plain JavaScript. It needs no libraries, installation or internet connection.

**[Play the game online](https://rajababu-sharma.github.io/snake-food-collector/)**

![The game being played](screenshot.png)

## How to run

Play it online using the link above, or download the project and open `index.html` in a modern browser such as Chrome, Edge or Firefox, then press **Play**.

## How to play

Eat apples to grow and score points. The game ends if you hit a wall, a rock or your own tail. Fill the whole board to win.

| Action | Keyboard | Touch |
|---|---|---|
| Move | Arrow keys or W A S D | Swipe or on-screen arrows |
| Start / play again | Enter, Space or P | Play button |
| Pause / resume | P or Space | Pause button |
| Mute / unmute | M | Speaker button |

The speaker button can also be clicked with a mouse.

## Rules

- **Apple:** 10 points × the current level.
- **Golden star:** 50 points. It has a 25% chance of appearing after an apple and disappears after 6 seconds.
- **Levels:** you go up one level for every 5 apples. Each level makes the snake faster, up to a limit, and adds 3 rocks, up to 24.

## Features

- Best score and sound setting are saved in the browser
- Pauses automatically when you switch tabs
- Sound effects generated with the Web Audio API, so there are no audio files
- Board resizes to fit the window

## Project files

| File | Purpose |
|---|---|
| `index.html` | Page structure: score bar, canvas, overlay and buttons |
| `style.css` | Garden theme and responsive layout |
| `script.js` | Game logic, input, drawing, sound and saving |
| `screenshot.png` | Image used in this README |

## Changing the settings

The main settings are constants at the top of `script.js`:

| Constant | Meaning | Default |
|---|---|---|
| `FOODS_PER_LEVEL` | Apples needed to level up | 5 |
| `BASE_DELAY` | Time per move at level 1 (ms) | 150 |
| `MIN_DELAY` | Time per move at top speed (ms) | 60 |
| `SPEED_STEP` | Time removed per level (ms) | 10 |
| `BONUS_CHANCE` | Chance of a star after an apple | 0.25 |
| `BONUS_LIFETIME` | How long a star stays (ms) | 6000 |
| `OBSTACLES_PER_LEVEL` | Rocks added per level | 3 |
| `MAX_OBSTACLES` | Most rocks on the board | 24 |
