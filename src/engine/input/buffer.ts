/** Short press window so a Use or Jump pressed just before it becomes legal still fires once. */
export class ActionBuffer {
  private until = -1

  press(time: number, window = 0.15) {
    this.until = time + window
  }

  active(time: number) {
    return time <= this.until
  }

  consume() {
    this.until = -1
  }

  clear() {
    this.until = -1
  }
}
