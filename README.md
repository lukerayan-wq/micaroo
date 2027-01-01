<div align="center">

<a href="https://lukerayan-wq.github.io/micaroo/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./micaroo-logo-on-dark.svg">
    <img src="./micaroo-logo.svg" alt="Micaroo" width="320">
  </picture>
</a>

### Your mic is already in your pocket.

Turn your phone into a PC mic. No phone app to install.

<a href="https://lukerayan-wq.github.io/micaroo/"><img src="./micaroo-open-button.png" alt="Open Micaroo on your PC" width="270"></a>

**[lukerayan-wq.github.io/micaroo](https://lukerayan-wq.github.io/micaroo/)**

<a href="https://lukerayan-wq.github.io/micaroo/"><img src="./micaroo-demo.gif" alt="Animation: the PC has no mic. You set up the PC once, scan a code with your phone, choose CABLE Output in your call app, and the phone becomes the mic." width="720"></a>

</div>

## How it works

| 1. Set up once | 2. Scan | 3. Talk |
| :--- | :--- | :--- |
| Install one free-to-try audio driver on your PC. Restart Windows. | Open Micaroo on your PC. Scan the QR code with your phone. Tap the orange circle. | Choose **CABLE Output** as the microphone in Zoom, Google Meet or Discord. |

> [!NOTE]
> The QR code is on the website, not on this page. Your PC makes a new private code each time.

## What you need

- A Windows PC with Chrome or Edge
- An Android phone with Chrome
- Wi-Fi (or PC Mobile Hotspot / mobile data if your router blocks local audio)
- Administrator access on the PC, for the one-time driver install

## Your privacy

We do not record your voice. Your voice goes straight from your phone to your PC. It does not pass through a relay server. To connect, your browser shares its IP address with PeerJS and Google. Read the [privacy policy](https://lukerayan-wq.github.io/micaroo/privacy.html).

<details>
<summary><b>Full setup steps</b></summary>

### One time only

1. Download **VB-CABLE** from [vb-audio.com/Cable](https://vb-audio.com/Cable/).
2. Extract the ZIP file.
3. Right-click `VBCABLE_Setup_x64.exe` and choose **Run as administrator**.
4. Click **Install Driver**, then restart Windows.
5. Check your speakers. Windows may change your default speaker to `CABLE Input`. Change it back to your real speakers or headphones. If you do not, your PC sound will go into your call.

### Each time

1. Open [Micaroo](https://lukerayan-wq.github.io/micaroo/app.html) on your PC in Chrome or Edge.
2. Click **Check for VB-CABLE** and choose **Allow while visiting the site**.
3. Scan the QR code with your phone. Tap the orange circle (**Tap to start**).
4. In your call app, choose **CABLE Output** as your microphone.

VB-CABLE is donationware made by VB-Audio. It is free to try. Use at work requires a licence from VB-Audio. We are not connected to VB-Audio.

</details>

<details>
<summary><b>For developers</b></summary>

Plain HTML, CSS and JavaScript, with no build step. Run the tests with:

```bash
node --test tests/*.test.mjs
```

</details>

---

Made by Luke Rayan, with AI tools writing the code. If Micaroo helped you, you can [support my work on Ko-fi](https://ko-fi.com/lukerayan).

Copyright © 2027 Luke Rayan. All rights reserved. Free to use on the official website. Please do not copy, change or republish it. See the [LICENSE](./LICENSE).
