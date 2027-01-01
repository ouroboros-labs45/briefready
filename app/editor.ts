export function returnOffset(
  current: number,
  target: number,
  dirty: boolean,
  confirmLeave: () => boolean,
) {
  return current !== target && dirty && !confirmLeave() ? current - target : 0;
}

export function confirmLeave() {
  return window.confirm("Leave this editor and discard your unsaved changes?");
}

export function dirtyEditor() {
  return !!document.querySelector(
    "article form[data-dirty], .split form[data-dirty]",
  );
}
