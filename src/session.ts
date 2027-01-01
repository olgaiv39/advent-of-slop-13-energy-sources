import { valuesFrom } from './sources.ts';

export const sessionKey = 'what-keeps-us-going-v1';

export type PortraitDraft = { values: number[]; title: string };
type Readable =
  | { kind: 'missing'; raw: null }
  | { kind: 'saved' | 'damaged'; raw: string; draft?: Partial<PortraitDraft> }
  | { kind: 'unsupported'; raw: string };
type Observation = Readable | { kind: 'unavailable' };
export type SaveProblem = 'conflict' | 'damaged' | 'unsupported' | 'unavailable' | 'write';

function decode(raw: string | null): Readable {
  if (raw === null) return { kind: 'missing', raw };
  let saved: unknown;
  try { saved = JSON.parse(raw); }
  catch { return { kind: 'damaged', raw }; }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { kind: 'damaged', raw };
  const entry = saved as Record<string, unknown>;
  if (Object.hasOwn(entry, 'version') && entry.version !== 1) return { kind: 'unsupported', raw };
  const values = valuesFrom(entry.values);
  const title = typeof entry.title === 'string' ? entry.title.slice(0, 60) : undefined;
  if (values && (entry.title === undefined || title !== undefined)) {
    return { kind: 'saved', raw, draft: { values, title: title ?? '' } };
  }
  const draft = values || title !== undefined ? { values: values ?? undefined, title } : undefined;
  return { kind: 'damaged', raw, draft };
}

export class PortraitStorage {
  readonly startup: Observation;
  private storage: () => Storage;
  private expected: string | null | undefined;
  private reviewed: Observation | undefined;
  private blocked: SaveProblem | undefined;

  constructor(storage: () => Storage) {
    this.storage = storage;
    const initial = this.startup = this.read();
    this.trust(initial);
  }

  get problem() { return this.blocked; }

  private read(): Observation {
    try { return decode(this.storage().getItem(sessionKey)); }
    catch { return { kind: 'unavailable' }; }
  }

  private trust(state: Observation) {
    if (state.kind === 'saved' || state.kind === 'missing') {
      this.expected = state.raw;
      this.blocked = undefined;
    } else {
      this.expected = undefined;
      this.blocked = state.kind;
    }
  }

  externalChange() {
    this.expected = undefined;
    this.reviewed = undefined;
    this.blocked = 'conflict';
  }

  private verify(expected: string | null): true | SaveProblem {
    try {
      if (this.storage().getItem(sessionKey) === expected) return true;
    } catch { return 'unavailable'; }
    this.externalChange();
    return 'conflict';
  }

  private write(draft: PortraitDraft): true | SaveProblem {
    const raw = JSON.stringify(draft);
    try { this.storage().setItem(sessionKey, raw); }
    catch { return 'write'; }
    this.expected = raw;
    this.blocked = undefined;
    this.reviewed = undefined;
    return true;
  }

  save(draft: PortraitDraft): true | SaveProblem {
    if (this.expected === undefined) return this.blocked ?? 'conflict';
    const observed = this.verify(this.expected);
    return observed === true ? this.write(draft) : observed;
  }

  review(): Observation {
    return this.reviewed = this.read();
  }

  private checkReview(review: Observation): true | SaveProblem {
    if (review !== this.reviewed) return 'conflict';
    this.reviewed = undefined;
    if (review.kind === 'unavailable') return 'unavailable';
    return this.verify(review.raw);
  }

  replace(draft: PortraitDraft, review: Observation): true | SaveProblem {
    const observed = this.checkReview(review);
    return observed === true ? this.write(draft) : observed;
  }

  restore(review: Observation): true | SaveProblem {
    const observed = this.checkReview(review);
    if (observed === true) this.trust(review);
    return observed;
  }
}
