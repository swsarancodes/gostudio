<script lang="ts">
  import Header from '$lib/Header.svelte';
  import Footer from '$lib/Footer.svelte';
  import { GITHUB } from '$lib/links';

  const updated = 'October 4, 2026';
</script>

<svelte:head>
  <title>Privacy Policy · goStudio</title>
  <meta name="description" content="How goStudio handles your data. Short version: your projects stay on your Mac, and your prompts go only to the AI provider you choose." />
  <link rel="canonical" href="https://gostudio.goml.io/privacy" />
</svelte:head>

<Header />

<main class="wrap legal">
  <h1>Privacy Policy</h1>
  <p class="meta">Last updated {updated}</p>

  <h2>What goStudio processes</h2>
  <p>
    goStudio opens and edits video projects on your computer. Project files, imported media, renders, and settings are stored locally. We never see them, and there is no goStudio server that receives them.
  </p>

  <h2>AI providers</h2>
  <p>
    The agent features are powered by Claude Code, Codex, or an OpenAI-compatible endpoint you configure. When you send a prompt, goStudio transmits that prompt and the files the agent needs to your chosen provider using your own credentials. We do not proxy, store, or log this traffic. How each provider retains and uses that data is governed by their terms:
    <a href="https://www.anthropic.com/privacy" target="_blank" rel="noopener">Anthropic</a>,
    <a href="https://openai.com/policies/privacy-policy" target="_blank" rel="noopener">OpenAI</a>.
    If you use a local model, nothing leaves your machine.
  </p>
  <p>
    API keys you enter are encrypted with the macOS keychain via Electron's safeStorage and stay on your device.
  </p>

  <h2>Updates</h2>
  <p>
    On launch, the app checks GitHub Releases for a newer version. This request contains your current app version and the standard information any HTTP request carries, such as your IP address. GitHub's <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">privacy statement</a> applies.
  </p>

  <h2>This website</h2>
  <p>
    gostudio.goml.io is a static site served by Cloudflare. We use <a href="https://www.cloudflare.com/web-analytics/" target="_blank" rel="noopener">Cloudflare Web Analytics</a> to count page views. It sets no cookies and does not track you across sites. Cloudflare may also log requests to operate the network. The download button links to GitHub Releases.
  </p>

  <h2>Children</h2>
  <p>goStudio is not directed at children under 13, and we do not knowingly collect information from them.</p>

  <h2>Changes</h2>
  <p>
    If we add something that touches your data, such as accounts or opt-in crash reports, we will update this page and the date above before it ships. The source is <a href={GITHUB} target="_blank" rel="noopener">on GitHub</a>, so you can see every change.
  </p>

  <h2>Contact</h2>
  <p>goML · <a href="mailto:hello@goml.io">hello@goml.io</a></p>
</main>

<Footer />

<style>
  .legal { max-width: 68ch; padding-block: 120px 96px; }
  .legal h1 { font-size: clamp(30px, 4vw, 44px); }
  .meta { margin-top: 12px; color: var(--tx-3); font-size: var(--fs-md); }
  .legal h2 { margin-top: 40px; font-size: var(--fs-xl); letter-spacing: -0.01em; }
  .legal p { margin-top: 12px; font-size: var(--fs-lg); line-height: 1.6; color: var(--tx-2); text-wrap: pretty; }
  .legal a { color: var(--tx); text-decoration: underline; text-decoration-color: var(--line-strong); text-underline-offset: 3px; }
  .legal a:hover { text-decoration-color: var(--tx); }
</style>
