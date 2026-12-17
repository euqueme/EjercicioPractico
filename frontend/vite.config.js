import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(function (_a) {
    var _b;
    var mode = _a.mode;
    // Carga las variables con prefijo VITE_ (desde .env / .env.local / entorno)
    var env = loadEnv(mode, process.cwd(), 'VITE_');
    return {
        plugins: [react()],
        server: {
            port: 5173,
            host: true,
            // Proxy de desarrollo: /api → backend (evita CORS en local)
            proxy: {
                '/api': {
                    target: 'http://localhost:3000',
                    changeOrigin: true,
                },
            },
        },
        build: {
            outDir: 'dist',
            sourcemap: false,
        },
        // Expone explícitamente la config para diagnóstico en build
        define: {
            __API_URL__: JSON.stringify((_b = env.VITE_API_URL) !== null && _b !== void 0 ? _b : ''),
        },
    };
});
