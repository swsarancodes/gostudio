import type { GoStudioAPI } from 'gostudio';

import { BUILTIN_TRANSITIONS } from './transitions';

export default function activate(api: GoStudioAPI): void {
  for (const definition of BUILTIN_TRANSITIONS) api.transitions.register(definition);
}
