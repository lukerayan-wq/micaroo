# PhoneMic

Use your Android phone as a Windows microphone over Wi-Fi with zero phone app install.

## One-Time Windows Setup (2 Minutes)
1. Download free **VB-Cable** from [vb-audio.com/Cable](https://vb-audio.com/Cable/).
2. Extract the ZIP file.
3. Right-click `VBCABLE_Setup_x64.exe` and choose **Run as administrator**.
4. Click **Install Driver** and restart Windows once.

## Daily Use
1. Open the PhoneMic link in **Windows Chrome or Edge**.
2. Click **Refresh** under **Route to VB-Cable** and select `CABLE Input (VB-Audio Virtual Cable)`.
3. Scan the QR code with **Android Chrome** and tap **Start Mic**.
4. In Google Meet, Zoom, Discord, or your avatar app, pick `CABLE Output (VB-Audio Virtual Cable)` as your microphone.

## Run Automated Tests
```bash
node --test tests/*.test.mjs
```
