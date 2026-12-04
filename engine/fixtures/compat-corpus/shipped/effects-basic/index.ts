import type { GoStudioAPI } from 'gostudio';

import { EFFECTS } from './effects';

export default function activate(api: GoStudioAPI): void {
  for (const definition of EFFECTS) api.effects.register(definition);
}
