export type SliderControl = {
  input: HTMLInputElement
  set(value: number): void
}

export function createSlider(
  parent: HTMLElement,
  id: string,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
  onInput: (value: number) => void,
  digits = 2,
): SliderControl {
  const row = document.createElement('label')
  row.className = 'podium-slider'
  const name = document.createElement('span')
  name.textContent = label
  const input = document.createElement('input')
  input.type = 'range'
  input.id = id
  input.min = String(min)
  input.max = String(max)
  input.step = String(step)
  const output = document.createElement('output')
  output.htmlFor = id
  output.textContent = value.toFixed(digits)
  input.value = String(value)
  input.addEventListener('input', () => {
    const next = Number(input.value)
    output.textContent = next.toFixed(digits)
    onInput(next)
  })
  row.append(name, input, output)
  parent.append(row)
  return {
    input,
    set(next: number) {
      input.value = String(next)
      output.textContent = next.toFixed(digits)
    },
  }
}

export function createToggle(
  parent: HTMLElement,
  id: string,
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
) {
  const row = document.createElement('label')
  row.className = 'podium-check'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.id = id
  input.checked = checked
  input.addEventListener('change', () => onChange(input.checked))
  row.append(input, document.createTextNode(label))
  parent.append(row)
  return input
}
