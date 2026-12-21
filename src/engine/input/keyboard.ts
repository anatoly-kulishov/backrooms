/** Held-key state shared by movement and game actions. */
export class KeyState {
  private readonly held = new Set<string>()

  add(code: string) {
    this.held.add(code)
  }

  release(code: string) {
    this.held.delete(code)
  }

  has(code: string) {
    return this.held.has(code)
  }

  /** 0 or 1, ready for movement input axes. */
  down(code: string) {
    return Number(this.held.has(code))
  }

  clear() {
    this.held.clear()
  }
}
