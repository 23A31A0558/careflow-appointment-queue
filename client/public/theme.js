const preference = matchMedia('(prefers-color-scheme: dark)')
function applyTheme() {
  const mode = localStorage.getItem('theme') || 'system'
  document.documentElement.dataset.theme =
    mode === 'system' ? (preference.matches ? 'dark' : 'light') : mode
}
preference.addEventListener('change', applyTheme)
window.addEventListener('theme', applyTheme)
applyTheme()
