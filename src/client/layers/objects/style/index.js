// The Object styles. A style turns one Object record into a drawing: a piece of markup plus the spot it stands on.
// Adding a style means adding one entry here; the layer, the painter and the page stay the same.
import { inkObject } from './ink/index.js';

export const STYLES = Object.freeze({
  ink: { id: 'ink', object: inkObject },
});

export const STYLE_NAMES = Object.keys(STYLES);
export const DEFAULT_STYLE = 'ink';

export function objectStyle(name = DEFAULT_STYLE) {
  const style = STYLES[name];
  if (!style) throw new Error(`unknown Object style "${name}"`);
  return style;
}
