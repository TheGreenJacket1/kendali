export function revertById<T extends { id: string }>(current: T[], before: T[], ids: string[]): T[] {
  const touched = new Set(ids);
  const previous = new Map(before.filter((item) => touched.has(item.id)).map((item) => [item.id, item]));
  const kept = current.flatMap((item) => {
    if (!touched.has(item.id)) return [item];
    const old = previous.get(item.id);
    return old ? [old] : [];
  });
  const present = new Set(kept.map((item) => item.id));
  return [...kept, ...Array.from(previous.values()).filter((item) => !present.has(item.id))];
}
