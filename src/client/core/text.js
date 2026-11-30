// Compares strings by code unit, so the same input always gives the same order.
export const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
