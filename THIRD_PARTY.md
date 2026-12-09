# Third-party code and assets

Everything here is used as a regular dependency or as a starting point; nothing was copied from
other projects' source.

## App (`app/`)

| What | Source | License | How it's used |
|---|---|---|---|
| Project scaffold | `create-expo-app` template `blank-typescript`, Expo SDK 58 | MIT | Starting `package.json`, `tsconfig.json`, `.gitignore` and the placeholder icons in `app/assets/`. The template's `App.tsx`, `index.ts`, `AGENTS.md` and Claude plugin config were removed |
| Inter typeface | `@expo-google-fonts/inter` 0.4.2 (Rasmus Andersson) | OFL-1.1 (font), MIT (package) | App font, loaded at startup |
| Expo / React Native | `expo` 58, `expo-router`, `react-native` 0.88, `react-native-web` | MIT | Runtime and navigation |
| `@tanstack/react-query` 5 | npm | MIT | Server state, caching, retries |
| `react-native-svg` 15, `react-native-qrcode-svg` 6 | npm | MIT | Icons, chart, Pix QR Code |
| `react-native-nfc-manager` 4 | npm | MIT | Detects a contactless card tap (detection only, no card data is read) |
| `expo-secure-store`, `expo-print`, `expo-sharing`, `expo-clipboard`, `expo-crypto`, `expo-haptics` | npm | MIT | Token storage, receipt PDF, share, copy Pix code, idempotency keys, haptics |

Icons in `app/src/ui/icons.tsx` and the logo mark were drawn for this project.

## API (`api/`)

Crates are listed in `api/Cargo.toml` and pinned in `api/Cargo.lock`. All use permissive licenses:
mostly MIT and/or Apache-2.0, plus Unicode-3.0, BSD-3-Clause, Zlib and ISC in a few transitive ones.
The Pix BR Code layout follows the public Banco Central "Manual de Padrões para Iniciação do Pix".
