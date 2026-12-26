# Android APK & Backend Deployment Guide — FPL AI Coach

## 1. Deploy the Express Backend
The Android APK runs the frontend locally inside a Capacitor WebView, so it needs a hosted backend URL for live FPL API proxying and Gemini AI Coach requests.

1. Deploy this repository to **Render**, **Railway**, **Fly.io**, or any Node.js 22+ host:
   - **Start Command:** `npm start`
   - **Environment Variables:**
     - `PORT=3000` (or platform default)
     - `GEMINI_API_KEY=your_google_gemini_api_key` *(optional — smart live-data fallback works without a key)*
2. Copy your deployed HTTPS URL (e.g. `https://fpl-ai-coach.onrender.com`).

## 2. Configure the App for Android
You can point the APK to your deployed backend in either of two ways:
- **In-App Settings (Recommended):** Tap the **⚙️ Settings** icon in the top header, enter your deployed backend URL, and tap **Save Settings**.
- **Pre-configured Default:** Edit `public/config.js` and set `DEFAULT_API_BASE_URL` before running `npx cap sync android`.

## 3. Build the APK Automatically via GitHub Actions
1. Push this project to a GitHub repository on `main` or `master`.
2. Open the **Actions** tab in GitHub and select **Build Android APK** (triggers automatically on push, or manually via **Run workflow**).
3. Once complete, download the **fpl-ai-coach-debug-apk** artifact containing `app-debug.apk`.

## 4. Build the APK Locally (Optional)
Requirements: Node.js 22+, Java 21, Android SDK.
```bash
npm install
npx cap sync android
cd android
./gradlew assembleDebug
```
The APK will be generated at:
`android/app/build/outputs/apk/debug/app-debug.apk`
