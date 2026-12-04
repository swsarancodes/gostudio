import type { GoStudioAPI } from 'gostudio';

import { KEYMAP_DEFAULT } from './keymap';

export default function activate(api: GoStudioAPI): void {
  for (const definition of KEYMAP_DEFAULT) api.keybindings.bind(definition);
}
