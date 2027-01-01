# Micaroo

**Your mic is already in your pocket.**

Turn your phone into a PC mic. No phone app to install. No program from us on your PC. Just a web page and one audio driver from VB-Audio.

## What You Need
- A Windows PC (Chrome or Edge)
- An Android phone (Chrome)
- Both devices on the same Wi-Fi
- One administrator install and one Windows restart (Part 1 below)

## Part 1: One-Time Windows Setup
1. Download **VB-CABLE** from [vb-audio.com/Cable](https://vb-audio.com/Cable/) (`VBCABLE_Driver_Pack46.zip`).
2. Extract the ZIP file.
3. Right-click `VBCABLE_Setup_x64.exe` and choose **Run as administrator**.
4. Click **Install Driver** and restart Windows once.
5. **Set your default speakers back:** After restarting, Windows may switch your default speaker to `CABLE Input`. Switch your taskbar speaker back to your real speakers or headphones, or YouTube, notifications, and other voices will go straight into your call.

*VB-CABLE is donationware made by VB-Audio. It is free to try. Please donate if you find it useful. Use at work requires a licence from VB-Audio. We are not connected to VB-Audio.*

## Part 2: Daily Use
1. Open Micaroo in **Windows Chrome or Edge**.
2. Click **Check for VB-Cable** and choose **Allow while visiting the site** so Chrome can read audio device names.
3. Scan the QR code with **Android Chrome** and tap **Start Mic**.
4. In Google Meet, Zoom, Discord, or your avatar app, choose **CABLE Output** as your microphone.

## Run Automated Tests
```bash
node --test tests/*.test.mjs
```

## Licence & Privacy
- See [LICENSE](./LICENSE) — Copyright (c) 2027 Luke Rayan. All rights reserved.
- See [PRIVACY.md](./PRIVACY.md) — We do not record your voice.
