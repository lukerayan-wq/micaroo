# Privacy Policy — Micaroo

**Last updated:** 1 January 2027

## Short Version
We do not receive, record, or store your voice.
Your audio goes straight from your phone to your PC whenever your network allows it.
If your router or firewall blocks a direct link, your browser uses an encrypted PeerJS relay server that cannot hear or decrypt your voice.
The optional 8-second test clip stays in your browser tab and is removed when you close or refresh the tab.

## What Services Can See
| Service | What it can see | Can it hear audio? |
| :--- | :--- | :--- |
| PeerJS signalling & encrypted relay (`0.peerjs.com`) | IP addresses, temporary room code, connection details, and encrypted audio packets only if direct Wi-Fi is blocked | No (end-to-end encrypted). A compromised signalling server could attempt a man-in-the-middle attack. |
| Google STUN server (`stun.l.google.com`) | IP address only (helps your phone and PC find each other) | No (never relays audio) |
| GitHub Pages (hosting) | IP address, pages visited (room codes stay after `#` and are not sent to GitHub) | No |

All JavaScript libraries (PeerJS and QRCode.js) are self-hosted in `vendor/`. No third-party CDN scripts run on the app page.

## Third-Party Apps & Drivers
- Apps that use your microphone (such as Zoom, Google Meet, Discord, or AI avatars) may record you under their own policies. Micaroo has no control over them.
- **VB-CABLE** is donationware made by VB-Audio. It is free to try. Please donate if you find it useful. Use at work requires a licence from VB-Audio. We are not connected to VB-Audio.

## Contact
Open an issue at https://github.com/lukerayan-wq/phonemic/issues for privacy questions.
