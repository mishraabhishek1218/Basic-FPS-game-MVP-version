import { Observable } from '@babylonjs/core';

/**
 * Central keyboard/mouse abstraction. Systems subscribe to action observables
 * instead of reading DOM events directly, so control remapping and input
 * freezing (on game over) only ever need to happen in this one class.
 */
export class InputManager {
  readonly onJumpPressed = new Observable<void>();
  readonly onWeaponSwitch = new Observable<void>();
  readonly onPrimaryAction = new Observable<void>();
  readonly onSecondaryAction = new Observable<void>();
  readonly onCrouchToggle = new Observable<void>();
  readonly onRestartPressed = new Observable<void>();

  /** When false, gameplay actions are swallowed (used in LOSS/VICTORY states). */
  enabled = true;

  private readonly keysDown = new Set<string>();
  private readonly handleKeyDown: (e: KeyboardEvent) => void;
  private readonly handleKeyUp: (e: KeyboardEvent) => void;
  private readonly handleMouseDown: (e: MouseEvent) => void;
  private readonly handleContextMenu: (e: Event) => void;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.handleKeyDown = (e) => {
      // Ignore OS key-repeat so held keys emit a single action event.
      if (e.repeat) return;
      this.keysDown.add(e.code);

      // R must work even when gameplay input is frozen (restart on end screens).
      if (e.code === 'KeyR') this.onRestartPressed.notifyObservers();
      if (!this.enabled) return;

      if (e.code === 'Space') {
        e.preventDefault();
        this.onJumpPressed.notifyObservers();
      }
      if (e.code === 'KeyQ') this.onWeaponSwitch.notifyObservers();
      // Axe throw lives on F (right-click switches weapons, per project owner).
      if (e.code === 'KeyF') this.onSecondaryAction.notifyObservers();
      if (e.code === 'KeyC') this.onCrouchToggle.notifyObservers();
      // Arrow keys move the player; stop the browser from scrolling the page.
      if (e.code.startsWith('Arrow')) e.preventDefault();
    };

    this.handleKeyUp = (e) => this.keysDown.delete(e.code);

    this.handleMouseDown = (e) => {
      // Weapon actions only make sense while the camera owns the pointer;
      // otherwise the click is the pointer-lock engagement click.
      if (!this.enabled || document.pointerLockElement !== this.canvas) return;
      if (e.button === 0) this.onPrimaryAction.notifyObservers();
      // Right-click toggles gun/axe (per project owner; throw is on F).
      if (e.button === 2) this.onWeaponSwitch.notifyObservers();
    };

    this.handleContextMenu = (e) => e.preventDefault();

    // NOTE: the scroll wheel is intentionally NOT bound to weapon switching.
    // A single scroll gesture emits many wheel events, which toggled the
    // weapon several times per flick and felt broken. Q and right-click only.
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  /** Sprint is polled (not event-driven) because it is a held modifier. */
  get isSprinting(): boolean {
    return this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight');
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
