export class Input {
  keys = new Set<string>();
  mouseDown = false;
  mouseX = 0;
  mouseY = 0;
  private pressedThisFrame = new Set<string>();
  private clickedThisFrame = false;

  constructor(el: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressedThisFrame.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouseDown = true;
        this.clickedThisFrame = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pressed(code: string): boolean {
    return this.pressedThisFrame.has(code);
  }
  clicked(): boolean {
    return this.clickedThisFrame;
  }
  endFrame() {
    this.pressedThisFrame.clear();
    this.clickedThisFrame = false;
  }
  moveAxis(): { x: number; z: number } {
    let x = 0, z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z };
  }
}
