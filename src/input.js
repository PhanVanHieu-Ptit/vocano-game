export class Input {
  constructor() {
    this.keys = new Set(); this.touch = new Set(); this.previousJump = false;
    window.addEventListener('keydown', e => { if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code) && !document.querySelector('dialog[open]')) e.preventDefault(); this.keys.add(e.code); });
    window.addEventListener('keyup', e => {if(e.code==='Space')this.pendingJump=true;this.keys.delete(e.code);});
    window.addEventListener('blur', () => this.clear());
    document.querySelectorAll('[data-action]').forEach(button => {
      const end = e => { e.preventDefault(); if(e.type==='pointerup'&&button.dataset.action==='jump')this.pendingJump=true;this.touch.delete(button.dataset.action); button.classList.remove('pressed'); };
      button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); this.touch.add(button.dataset.action); button.classList.add('pressed'); });
      for (const event of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(event, end);
    });
  }
  update() {
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p?.connected), pressed = n => !!pad?.buttons[n]?.pressed;
    const axis = Math.abs(pad?.axes[0] || 0) > .16 ? pad.axes[0] : 0;
    this.steer = Math.max(-1, Math.min(1, (this.has('left','KeyA','ArrowLeft') ? -1 : 0) + (this.has('right','KeyD','ArrowRight') ? 1 : 0) + axis));
    this.crouch = this.has('crouch','KeyW','ArrowUp') || pressed(7); this.brake = this.has('brake','KeyS','ArrowDown') || pressed(6);
    this.boost = this.has('boost','ShiftLeft','ShiftRight') || pressed(1); this.jump = this.has('jump','Space') || pressed(0); this.grab = this.has('grab','KeyG') || pressed(2);
    this.lookBack = this.has('look','KeyQ') || pressed(4);
    this.flip = (this.keys.has('KeyW')||this.touch.has('crouch')&&this.touch.has('grab') ? 1 : this.keys.has('KeyS')||this.touch.has('brake')&&this.touch.has('grab') ? -1 : 0) || (Math.abs(pad?.axes[1] || 0) > .3 ? -pad.axes[1] : 0);
    this.jumpPressed = !this.previousJump && this.jump; this.jumpReleased = this.pendingJump || this.previousJump && !this.jump; this.pendingJump=false;this.previousJump = this.jump;
    this.padStart = pressed(0) && !this.padJump; this.padJump = pressed(0);
    this.pausePressed = pressed(9) && !this.padPause; this.padPause = pressed(9);
  }
  has(action, ...codes) { return this.touch.has(action) || codes.some(code => this.keys.has(code)); }
  clear() { this.keys.clear(); this.touch.clear(); this.pendingJump=false;this.previousJump = false; document.querySelectorAll('.pressed').forEach(el => el.classList.remove('pressed')); }
}
