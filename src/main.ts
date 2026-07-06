import { Game } from './Game';

/**
 * Vite entry point: grab the canvas and boot the game. Kept intentionally
 * tiny — all real logic lives in Game and the systems it owns.
 */
const canvas = document.getElementById('renderCanvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('renderCanvas element not found — check index.html');
}

const game = new Game(canvas);
game.init().catch((error) => {
  console.error('Failed to initialize Jungle FPS:', error);
});

// Dev-only escape hatch for inspecting the live scene from the browser
// console / automated tests. Stripped from production builds by Vite, so the
// "no window.* game state" rule still holds for the shipped game.
if (import.meta.env.DEV) {
  (window as unknown as { __game: Game }).__game = game;
}
