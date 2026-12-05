import { defineConfig } from "@hey-api/openapi-ts";

/** Input comes from `pnpm gen:api`. Never edit `src/generated` by hand. */
export default defineConfig({
  input: "./openapi.json",
  output: "src/generated",
  plugins: [
    "@hey-api/client-fetch",
    "@hey-api/typescript",
    "zod",
    { name: "@hey-api/sdk", validator: true },
    "@tanstack/react-query",
  ],
});
