// Twitter Content Script - Automates posting videos to Twitter/X

(function () {
  'use strict';

  console.log('Twitter automation script loaded');

  let isPosting = false;
  let currentVideo = null;

  // Listen for background messages
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'postVideo') {
      // Handle manual trigger if needed
    }
  });

  // Check state on load
  async function init() {
    const data = await chrome.storage.local.get(['currentlyPosting', 'isScheduling']);

    if (data.isScheduling && data.currentlyPosting) {
      currentVideo = data.currentlyPosting;
      startPostingProcess(data.currentlyPosting);
    }
  }

  // Main posting workflow
  async function startPostingProcess(video) {
    if (isPosting) return;
    isPosting = true;
    console.log('Starting posting process for:', video);

    try {
      // 1. Wait for compose area
      const composeArea = await waitForElement('[data-testid="tweetTextarea_0"]', 15000);
      if (!composeArea) throw new Error('Compose area not found');

      // 2. Create instruction overlay
      const overlay = createOverlay(video);

      // 3. Highlight media button
      const mediaBtn = await findMediaButton();
      if (mediaBtn) {
        highlightElement(mediaBtn);
        // Optional: click it to open file picker immediately (might be blocked by popup blocker, but usually works on user interaction chains)
        // mediaBtn.click(); 
      }

      // 4. Auto-fill caption
      await fillCaption(composeArea, video);

      // 5. Watch for upload completion
      await waitForUploadAndPost();

      // 6. Cleanup
      overlay.remove();
      notifyComplete(true);

    } catch (error) {
      console.error('Posting failed:', error);
      notifyComplete(false, error.message);
    }
  }

  // Find the media button
  async function findMediaButton() {
    const btn = await waitForElement('[aria-label="Add photos or video"]', 5000);
    return btn || document.querySelector('[data-testid="fileInput"]');
  }

  // Fill caption
  async function fillCaption(element, video) {
    element.focus();
    // Simple hashtags for now since we don't have the original caption
    const text = `Check out this reel! 🎥 #viral #trending #video\n\nSource: Instagram`;

    // Simulate typing
    document.execCommand('insertText', false, text);
  }

  // Watch for upload and then click post
  function waitForUploadAndPost() {
    return new Promise((resolve, reject) => {
      let checkCount = 0;
      const maxChecks = 120; // 1 minute max for upload

      const interval = setInterval(() => {
        checkCount++;

        // Check for video attachment (usually a div with specific testids or just video tag)
        const attachments = document.querySelectorAll('[data-testid="attachments"] video, [data-testid="videoPlayer"]');
        const postButton = document.querySelector('[data-testid="tweetButton"]');

        if (attachments.length > 0) {
          // Video is attached!
          updateOverlayStatus('Video detected! Uploading...');

          // Check if post button is enabled (not disabled)
          if (postButton && !postButton.disabled && postButton.getAttribute('aria-disabled') !== 'true') {
            clearInterval(interval);
            updateOverlayStatus('Posting...');
            setTimeout(() => {
              postButton.click();
              resolve();
            }, 1000);
          }
        }

        if (checkCount > maxChecks) {
          clearInterval(interval);
          // Don't fail, just let user finish manually
          updateOverlayStatus('Auto-post timed out. Please click Post manually.');
          resolve();
        }
      }, 500);
    });
  }

  // Helpers
  function waitForElement(selector, timeout) {
    return new Promise(resolve => {
      const el = document.querySelector(selector);
      if (el) return resolve(el);

      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) {
          observer.disconnect();
          resolve(el);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeout);
    });
  }

  function highlightElement(el) {
    el.style.outline = '4px solid #667eea';
    el.style.outlineOffset = '2px';
    el.style.boxShadow = '0 0 20px rgba(102, 126, 234, 0.6)';
    el.style.transition = 'all 0.3s ease';

    // Pulse animation
    let scale = 1;
    const interval = setInterval(() => {
      if (!document.body.contains(el)) {
        clearInterval(interval);
        return;
      }
      scale = scale === 1 ? 1.1 : 1;
      el.style.transform = `scale(${scale})`;
    }, 800);
  }

  function updateOverlayStatus(text) {
    const el = document.getElementById('scheduler-status-text');
    if (el) el.textContent = text;
  }

  function notifyComplete(success, error) {
    chrome.runtime.sendMessage({
      action: 'twitterPostComplete',
      success,
      error
    });

    if (success) {
      setTimeout(() => window.close(), 3000);
    }
  }

  function createOverlay(video) {
    const div = document.createElement('div');
    div.id = 'scheduler-overlay';
    div.innerHTML = `
        <div style="
            position: fixed;
            top: 20px;
            right: 20px;
            width: 300px;
            background: #15202b;
            color: white;
            padding: 20px;
            border-radius: 16px;
            font-family: system-ui, -apple-system, sans-serif;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            border: 1px solid #38444d;
            z-index: 10000;
        ">
            <h3 style="margin: 0 0 10px 0; color: #1da1f2;">🐦 Auto Scheduler</h3>
            <p style="margin: 0 0 15px 0; font-size: 14px; opacity: 0.9;">
                <strong>Action Required:</strong><br>
                Please select the video file:
            </p>
            <div style="
                background: #192734;
                padding: 10px;
                border-radius: 8px;
                font-family: monospace;
                font-size: 12px;
                margin-bottom: 15px;
                border: 1px dashed #38444d;
                word-break: break-all;
            ">
                Downloads/instagram_reels/<br>
                <span style="color: #1da1f2; font-weight: bold;">${video.id}.mp4</span>
            </div>
            <div id="scheduler-status-text" style="
                font-size: 13px;
                color: #8899a6;
                font-style: italic;
            ">Waiting for file selection...</div>
            <button id="skip-btn" style="
                margin-top: 15px;
                width: 100%;
                padding: 8px;
                background: transparent;
                border: 1px solid #ef4444;
                color: #ef4444;
                border-radius: 6px;
                cursor: pointer;
            ">Skip this post</button>
        </div>
    `;
    document.body.appendChild(div);

    document.getElementById('skip-btn').onclick = () => {
      div.remove();
      notifyComplete(false, 'Skipped by user');
    };

    return div;
  }

  // Start logic
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
