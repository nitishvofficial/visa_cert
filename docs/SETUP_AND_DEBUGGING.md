# Project Bala — Setup, Environment & Debugging Guide

**Document ID:** `DOC-SETUP-001`  
**Current Version:** `1.0.0` (Milestone 3 Baseline)  
**Last Updated:** 2026-10-17T23:57:00+05:30  

---

## 1. System Requirements & Runtime Environment

The application has been verified in the following environment:
- **Operating System:** Windows 10 / Windows 11 (PowerShell terminal).
- **Node.js Version:** `v24.x` (or `v20.x+` LTS).
- **Package Manager:** `npm` (`v10.x+`).
- **Browser:** Any modern Chromium (Chrome, Edge), Firefox, or Safari browser supporting ES Modules and `sessionStorage`.

---

## 2. Setup & Installation Commands

From the workspace root (`e:\CA`):

```powershell
# 1. Install all dependencies from package.json
npm install

# 2. Run the complete unit test suite
npm test

# 3. Perform static TypeScript typechecking (zero errors expected)
npm run typecheck

# 4. Compile the production bundle (dist/)
npm run build

# 5. Launch the local development server with Fast Refresh
npm run dev
```

---

## 3. How to Verify Application Health

1. **Unit Test Verification:**
   ```powershell
   npm test
   ```
   *Expected Outcome:* Exits with code 0. Exactly 75 tests passing across 17 test suites (~300–450ms).
2. **Type Safety Verification:**
   ```powershell
   npm run typecheck
   ```
   *Expected Outcome:* `tsc --noEmit` exits with code 0 and no output.
3. **Production Build Verification:**
   ```powershell
   npm run build
   ```
   *Expected Outcome:* Vite builds `dist/index.html` and bundled CSS/JS assets in under 300ms.
4. **Local Dev Server Execution:**
   ```powershell
   npm run dev
   ```
   *Expected Outcome:* Vite opens `http://localhost:3000` locally.

---

## 4. Common Errors & Diagnostic Procedures

### 1. PowerShell Syntax Error: `The token '&&' is not a valid statement separator`
* **Symptom:** Running chained commands like `npm test && npm run typecheck` fails in Windows PowerShell.
* **Cause:** Traditional Windows PowerShell does not use `&&` as a command separator.
* **Solution:** Use `;` instead:
  ```powershell
  npm test; npm run typecheck
  ```

### 2. TypeScript Error: `Cannot find module or type declarations for side-effect import of './index.css'`
* **Symptom:** `tsc --noEmit` errors when compiling `src/main.tsx` on line `import './index.css';`.
* **Cause:** TypeScript compiler does not recognize `.css` files as ES modules without Vite client ambient declarations.
* **Solution:** Verify that `src/vite-env.d.ts` exists and contains:
  ```typescript
  /// <reference types="vite/client" />
  ```

### 3. Wizard "Next / Continue" Button Does Not Advance
* **Symptom:** Clicking "Next" on Tab 1, 2, or 3 appears unresponsive.
* **Cause:** The active step validation guard detected invalid or missing mandatory fields.
* **Diagnostics:**
  - Inspect the form card for red inline error messages (e.g., `"CA Name must be at least 2 characters"`, `"Firm Registration Number (FRN) is mandatory when capacity is 'partner'"`).
  - Open browser DevTools $\rightarrow$ Console to check for uncaught exceptions.
  - Review the active values in React DevTools.

### 4. Stored Draft Discrepancy or Outdated State
* **Symptom:** UI displays older draft data after modifying schemas.
* **Cause:** Previous draft is cached in browser tab `sessionStorage`.
* **Solution:** Click the red **"Clear Draft / Reset"** button in the wizard footer, or run in browser DevTools Console:
  ```javascript
  sessionStorage.removeItem('project_bala_draft');
  location.reload();
  ```

### 5. Private Browsing Storage Warning Banner
* **Symptom:** Yellow warning banner displays:  
  `"⚠️ Warning: Browser session storage is disabled or unavailable. Draft data will remain available while navigating, but will be lost if you refresh or close this page."`
* **Cause:** Strict browser privacy configuration or third-party storage blocking.
* **Behavior:** This is expected defensive behavior. The app automatically degrades to in-memory state so the CA can complete their certificate without crashing.
