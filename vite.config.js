import { defineConfig } from "vite";

export default defineConfig({
  // The app is always served from the domain root. Absolute assets keep
  // nested SPA entries such as /admin/login working after a direct reload.
  base: "/",
  server: { proxy: { "/api": "http://127.0.0.1:3001" } },
  esbuild: {
    jsxFactory: "React.createElement",
    jsxFragment: "React.Fragment",
  },
});
