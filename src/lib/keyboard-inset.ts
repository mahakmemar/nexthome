// How much of the bottom of the screen the on-screen keyboard covers, in pixels.
// Pure, so it can be tested without a browser.
//
// On phones the keyboard doesn't shrink the page: it slides over it. The "visual viewport" is the
// part of the screen you can actually see, so what is missing at the bottom is the keyboard.
// Small differences (the address bar sliding away) are not a keyboard and are ignored.

const MIN_KEYBOARD_PX = 100;

export function keyboardInset(layoutHeight: number, visibleHeight: number, visibleOffsetTop: number) {
  const covered = Math.round(layoutHeight - visibleHeight - visibleOffsetTop);
  return covered >= MIN_KEYBOARD_PX ? covered : 0;
}
