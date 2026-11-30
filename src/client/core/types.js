// The Object type of a theme, from the mapping file. Pure: no DOM, no three.js.

// Returns { type, error }.
// If the theme has no entry, or its entry is not in types, type is null and error says why.
// The Object is then drawn with no type.
export function typeFor(theme, mapping) {
  if (!Object.hasOwn(mapping.themes, theme)) {
    return { type: null, error: `theme "${theme}" has no Object type in the mapping file` };
  }
  const type = mapping.themes[theme];
  if (!mapping.types.includes(type)) {
    return { type: null, error: `theme "${theme}" maps to "${type}", which is not in types` };
  }
  return { type, error: null };
}
