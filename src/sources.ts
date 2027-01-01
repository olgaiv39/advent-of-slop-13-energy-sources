export const groups = [
  { title: 'Physical', tone: '#dca578', sources: [
    ['Sleep', 'Softness and stillness'], ['Food', 'Body and fullness'], ['Coffee', 'Amber pulses'],
    ['Tea', 'Silken curves'], ['Physical activity', 'Directional momentum'], ['Nature', 'Organic branches'],
  ] },
  { title: 'Emotional', tone: '#cca3af', sources: [
    ['Music', 'Rhythmic ripples'], ['Art', 'Pigment and colour'], ['Cinema', 'Light and shadow'],
    ['Travelling', 'Long flowing paths'], ['Love and intimacy', 'Paired ribbons'],
    ['Friends and family', 'Meeting points'], ['Solitude', 'Space around the centre'],
  ] },
  { title: 'Intellectual', tone: '#a9c8b3', sources: [
    ['Reading', 'Page-like arcs'], ['Learning', 'Growing spirals'], ['Chess and strategy', 'A threaded lattice'],
    ['Solving complex problems', 'Nested geometry'], ['Creating something new', 'Split ribbons'],
    ['Professional achievements', 'Etched orbits'],
  ] },
] as const;

export const sources = groups.flatMap(group => [...group.sources]);
export const neutral = () => sources.map(() => 0);
export const presets = [
  { name: 'The Artist', values: [38,20,45,13,-12,32,82,100,66,8,47,25,-36,23,34,-23,-58,83,-25] },
  { name: 'The Engineer', values: [64,34,32,-32,-53,18,-32,-47,36,-55,-22,27,73,71,91,100,83,56,52] },
  { name: 'The Explorer', values: [-36,43,9,-30,91,100,52,36,-39,100,51,63,-74,-33,45,-49,21,49,-61] },
  { name: 'The Quiet Morning', values: [100,47,-46,93,13,56,-17,15,-52,-75,29,-24,90,77,13,-42,-23,18,-82] },
] as const;

export function valuesFrom(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length !== sources.length) return null;
  const values = [...value];
  return values.every(n => Number.isInteger(n) && n >= -100 && n <= 100) ? values : null;
}

export function toHash(values: readonly number[]) {
  const packed = btoa(String.fromCharCode(...values.map(n => n + 100)));
  return '#energy-v1=' + packed.replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_');
}

export function fromHash(hash: string) {
  const encoded = /^#energy-v1=([A-Za-z0-9_-]{26})$/.exec(hash)?.[1];
  if (!encoded) return null;
  try {
    const values = Array.from(atob(encoded.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0) - 100);
    return valuesFrom(values);
  } catch {
    return null;
  }
}
