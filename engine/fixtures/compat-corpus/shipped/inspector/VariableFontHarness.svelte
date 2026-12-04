<script lang="ts">
  import { untrack } from 'svelte';
  import type { GoStudioAPI } from 'gostudio';
  import ContentSection from './ContentSection.svelte';
  import { provideInspectorContext } from './context';

  let { api, layer }: { api: GoStudioAPI; layer: any } = $props();
  provideInspectorContext(untrack(() => api));
</script>

<ContentSection {layer} />
