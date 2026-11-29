export function orderedNavigation(keys, saved, defaults = []) {
  const allowed = new Set(keys);
  return [...new Set([...(Array.isArray(saved) ? saved : []), ...defaults, ...keys])].filter(
    (key) => allowed.has(key),
  );
}
export function moveNavigation(keys, key, target) {
  if (!keys.includes(key) || !keys.includes(target) || key === target) return [...keys];
  const result = keys.filter((k) => k !== key);
  result.splice(keys.indexOf(target), 0, key);
  return result;
}
