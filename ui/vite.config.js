import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import tailwind from 'tailwindcss';

const ui = fileURLToPath(new URL('.', import.meta.url));
const modules = fileURLToPath(new URL('../node_modules', import.meta.url));
export default defineConfig({
  root: ui,
  server: { fs: { allow: [ui, modules] } },
  css: {
    postcss: { plugins: [tailwind({
      content: [ui.replaceAll('\\', '/') + 'src/**/*.{js,jsx}', ui.replaceAll('\\', '/') + 'index.html'],
      darkMode: 'class',
      corePlugins: { preflight: false },
    })] },
  },
});
