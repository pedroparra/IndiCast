// Lo publica el shell en `remotes.config.js`: la página de rendimiento lo usa para saber de qué
// remote es cada script (add-insight-pages, D5).
interface Window {
  __INDICAST_REMOTES__?: Record<string, string>;
}
