import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: [
    {
      entry: ["src/extension.ts"],
      dts: false,
      format: ["cjs"],
      platform: "node",
      fixedExtension: false,
      deps: {
        neverBundle: ["vscode"],
        // Workspace packages export raw `.ts` source; tsdown externalizes `dependencies` by
        // default, but the extension host can't load `.ts` files, so force everything in.
        alwaysBundle: [/./],
        onlyBundle: false,
      },
      outDir: "dist",
    },
    {
      entry: ["src/language/main.ts"],
      dts: false,
      format: ["esm"],
      platform: "node",
      fixedExtension: true,
      deps: {
        alwaysBundle: [/./],
        onlyBundle: false,
      },
      outDir: "dist/language",
    },
    {
      // React app for the explorer sidebar and details panels. One bundle (webview.js + webview.css)
      // serves every webview; the page's `data-view` attribute picks the view.
      entry: { webview: "src/webview/main.tsx" },
      dts: false,
      format: ["iife"],
      platform: "browser",
      tsconfig: "src/webview/tsconfig.json",
      // Production React build; it also replaces `process.env.NODE_ENV`, which does not exist in a webview.
      env: { NODE_ENV: "production" },
      outputOptions: { entryFileNames: "[name].js" },
      css: { fileName: "webview.css" },
      deps: {
        alwaysBundle: [/./],
        onlyBundle: false,
      },
      copy: [
        { from: "node_modules/@vscode/codicons/dist/codicon.css", to: "dist/webview" },
        { from: "node_modules/@vscode/codicons/dist/codicon.ttf", to: "dist/webview" },
        // WebAPI definitions for the API tester, read at runtime from dist/webapi-spec/<kind>/.
        // Only the REST API has a tab so far; Agents data is copied in when it gets one.
        {
          from: "node_modules/@ejfasting/webapi-spec/data/rest/*.json",
          to: "dist/webapi-spec/rest",
        },
      ],
      outDir: "dist/webview",
    },
  ],
});
