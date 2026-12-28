export function dragButton(event: { readonly button: number; readonly ctrlKey: boolean }): boolean {
  return event.button === 0 || event.button === 1 || (event.button === 2 && event.ctrlKey)
}

export function freesAspect(
  event: { readonly ctrlKey: boolean; getModifierState(name: string): boolean },
  fnHeld: boolean,
): boolean {
  return event.ctrlKey || fnHeld || event.getModifierState("Fn")
}
