import type { Config } from "jest";

/** Tests unitarios de `lib/` con ts-jest. Los e2e (Playwright) viven en `tests/e2e` y no los ejecuta Jest. */
const config: Config = {
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/unit/**/*.test.ts"],
  moduleNameMapper: {
    // `server-only` lanza un error fuera de un React Server Component; en Jest se sustituye por un módulo vacío.
    "^server-only$": "<rootDir>/tests/stubs/server-only.ts",
    "^@/(.*)$": "<rootDir>/$1",
  },
  transform: {
    "^.+\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          moduleResolution: "node",
          target: "ES2022",
          jsx: "react-jsx",
          esModuleInterop: true,
          strict: true,
          skipLibCheck: true,
          isolatedModules: true,
        },
      },
    ],
  },
  clearMocks: true,
};

export default config;
