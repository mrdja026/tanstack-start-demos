import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import viteTsConfigPaths from 'vite-tsconfig-paths'
import tailwindcss from '@tailwindcss/vite'
import reactCompiler from 'babel-plugin-react-compiler'

const config = defineConfig({
  plugins: [
    // this is the plugin that enables path aliases
    viteTsConfigPaths({
      projects: ['./tsconfig.json'],
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact({
      babel: {
        plugins: [
          // React Compiler must run before other Babel transforms
          [
            reactCompiler,
            {
              compilationMode: 'annotation', // Only optimize modules with "use memo" directive
            },
          ],
        ],
      },
    }),
  ],
})

export default config
