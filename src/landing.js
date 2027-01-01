/**
 * Landing page helper: shows the "Open this page on your Windows PC" card
 * when a mobile phone opens the landing page without a room code.
 */

import { getLandingUrl, isPhoneDevice, parseRoomIdFromSearch } from './audio-utils.js?v=4';

const hasRoom = Boolean(parseRoomIdFromSearch(window.location.hash || window.location.search));

if (!hasRoom && isPhoneDevice(navigator)) {
  const heroCta = document.getElementById('hero-cta');
  const phoneCard = document.getElementById('phone-visitor-card');
  const copyBtn = document.getElementById('landing-copy-btn');
  const shareBtn = document.getElementById('landing-share-btn');

  if (heroCta) heroCta.classList.add('hidden');
  if (phoneCard) phoneCard.classList.remove('hidden');

  const landingUrl = getLandingUrl(window.location.href);

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(landingUrl);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyBtn.textContent = 'Copy link';
        }, 1500);
      } catch {
        window.prompt('Copy this link:', landingUrl);
      }
    });
  }

  if (shareBtn) {
    if (typeof navigator.share === 'function') {
      shareBtn.addEventListener('click', () => {
        navigator.share({
          title: 'Micaroo',
          text: 'Your mic is already in your pocket.',
          url: landingUrl
        }).catch(() => {});
      });
    } else {
      shareBtn.classList.add('hidden');
    }
  }
}
