# Canopy-OS-Extension

A clean, lightweight browser extension that transforms your new tab page into an intuitive, desktop-like operating system.

## Features

- **Desktop Environment:** Turn every new tab into a clean, functional workspace.
- **Fast & Lightweight:** Designed to stay snappy without slowing down your browser.
- **Easy Setup:** Simple build process for Chromium-based browsers and Firefox.

## Prerequisites

Make sure you have **Node.js** and **npm** installed on your machine before starting.

## Installation & Build

1. **Download or clone the repository:**
   ```bash
   git clone https://github.com/kevinW0W/Canopy-OS-Extension/
   cd Canopy-OS-Extension
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Build the extension:**
   ```bash
   npm run build
   ```
   This will generate the production folder (usually named `dist` or `build`).

## How to Load the Extension

### Chrome, Edge, & Brave
1. Open your browser and go to the extensions page:
   - **Chrome:** `chrome://extensions`
   - **Edge:** `edge://extensions`
   - **Brave:** `brave://extensions`
2. Enable **Developer mode** using the toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select the generated `dist` (or `build`) folder.
5. Open a **New Tab** to launch Canopy OS.

### Firefox
1. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**
3. Open the generated `dist` (or `build`) folder and select the `manifest.json` file.
4. Open a **New Tab** to launch Canopy OS.
